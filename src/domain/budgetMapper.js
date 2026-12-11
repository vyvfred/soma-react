import { convertirCPOuvrables, arrondirCPEntiers } from './rafraichirConges.js';
import { fusionnerVersion } from './fusion.js';
// Couche de mapping budget ⇄ Supabase.
// Reproduit fidèlement loadBudgetFromSupabase() et saveBudgetToSupabase() de
// l'application actuelle, mais sous forme de fonctions PURES et testables :
// pas d'accès réseau ici — on transforme des objets.
//
// Modèle de données réel (table `budgets`) :
//   { id, agence, annee, statut, data, updated_at }
// où `data` (jsonb) est soit versionné { meta, versions:{v1,v2,v3}, validation },
// soit « plat » (ancien format) = les champs de l'agence directement.

import { agency, refs, buildPeriodesPaie, T, genCal, LIGNES_QUOTE_PART } from './calculations.js';
import { pickRefCG, appliquerRefCG, reporterSaisieCG, premiereVersionRemplie } from './refCG.js';
import { reporterToutesVersions, tracerModifPilotage } from './modifPilotage.js';

const DEFAULT_META = () => ({
  activeVersion: 'v1',
  submittedVersion: null,
  descriptions: { v1: '', v2: '', v3: '' }
});

// ── Lecture : ligne DB -> métadonnées + données de version ──────────
export function parseBudgetRow(row) {
  const d = (row && row.data) || {};
  const validation = d.validation || null;
  let meta, activeVersion, versionData, versionVide = false;

  if (d.versions) {
    meta = d.meta || DEFAULT_META();
    if (!meta.descriptions) meta.descriptions = { v1: '', v2: '', v3: '' };
    activeVersion = meta.activeVersion || 'v1';
    // Version active supprimée (ex. la V1) : ouvrir la première version remplie
    if (!(d.versions[activeVersion] && Object.keys(d.versions[activeVersion]).length)) {
      const remplie = ['v1', 'v2', 'v3'].find((v) => d.versions[v] && Object.keys(d.versions[v]).length);
      if (remplie) activeVersion = remplie;
    }
    versionData = d.versions[activeVersion] || premiereVersionRemplie(d.versions);
    versionVide = !Object.keys(versionData).length;
    // Références CG laissées au premier niveau par d'anciennes sauvegardes « Données agences »
    const orphelins = pickRefCG(d);
    if (Object.keys(orphelins).length) versionData = appliquerRefCG({ ...versionData }, orphelins);
  } else {
    versionData = d;
    versionVide = !Object.keys(d).length;
    activeVersion = 'v1';
    meta = DEFAULT_META();
  }

  return {
    budgetId: row ? row.id : null,
    statut: row ? row.statut : 'brouillon',
    meta,
    activeVersion,
    versionData,
    versionVide,
    validation
  };
}

// ── Reconstruction de l'objet agence à partir d'une ligne DB ────────
export function agencyFromRow(row) {
  const name = row.agence;
  const { versionData, versionVide } = parseBudgetRow(row);

  if (!versionVide && versionData && Object.keys(versionData).length) {
    // Copie profonde : migrateAgency modifie des sous-objets (CP convertis…), la version lue en base (point de départ de la fusion) doit rester intacte
    const a = { ...agency(name), ...JSON.parse(JSON.stringify(versionData)), name };
    migrateAgency(a);
    return a;
  }

  // Budget vide : pré-remplir les données de référence CG si présentes.
  const a = agency(name);
  const ref = (row && row.data) || {};
  // Paramétrage CG (taux, ligne non-roulante, ratio, variables de décembre) repris tel quel
  Object.assign(a, pickRefCG(versionData));
  migrateAgency(a);
  if (ref.histCA2025) a.histCA2025 = ref.histCA2025;
  if (ref.histCA) a.histCA = ref.histCA;
  if (ref.histTXR2026) {
    a.histTXR2026 = ref.histTXR2026;
    a.histTXR = ref.histTXR2026;
    a.targetTXR = ref.histTXR2026;
  }
  if (ref.targetAbsRate) {
    a.targetAbsRate = ref.targetAbsRate;
    a.sick = Array(12).fill(ref.targetAbsRate);
  }
  return a;
}

// ── Écriture : agence -> jsonb `data` (préserve les autres versions) ─
// Données à écrire : la version active est FUSIONNÉE avec celle relue en base (fusionnerVersion) —
// seules les rubriques modifiées par cette session depuis « base » sont écrites. Idem pour meta.
// Sans « base » (ancien appel), la version locale fait foi.
export function buildBudgetData(existingData, activeVersion, meta, a, base = null, metaBase = null, saisieCG = false, horsCircuit = null) {
  const versions = existingData && existingData.versions ? { ...existingData.versions } : {};
  const distant = existingData && existingData.versions ? existingData.versions[activeVersion] : null;
  const fv = fusionnerVersion(base, a, distant);
  versions[activeVersion] = fv.fusion;
  // Saisie du CG (références, charges) reportée dans les autres versions
  if (saisieCG) reporterSaisieCG(versions, activeVersion, base, a);
  // Budget soumis modifié par le CG ou la DF : chaque changement va dans toutes les versions, et il est tracé
  let rubriques = [];
  if (horsCircuit && base) rubriques = reporterToutesVersions(versions, activeVersion, base, a);
  const fm = metaBase ? fusionnerVersion(metaBase, meta, existingData && existingData.meta) : { fusion: meta };
  const out = { versions, meta: fm.fusion };
  // Conserver l'état de validation (décisions, historique des refus) : sans cela,
  // la première correction du REX après un refus effaçait data.validation.
  if (existingData && existingData.validation) out.validation = existingData.validation;
  if (rubriques.length) out.validation = tracerModifPilotage(out.validation, { ...horsCircuit, version: activeVersion, rubriques });
  Object.defineProperty(out, '_fusion', { value: { version: fv.fusion, distantes: fv.distantes, meta: fm.fusion, validation: out.validation || null }, enumerable: false });
  return out;
}

// ── Migration d'une agence (port fidèle du corps de migrateState) ───
export function migrateAgency(a) {
  if (!a.refs || typeof a.refs !== 'object') a.refs = { san: refs(), sai: refs(), tp: refs() };
  ['san', 'sai', 'tp'].forEach((k) => {
    if (!Array.isArray(a.refs[k]) || a.refs[k].length !== 12) a.refs[k] = refs();
    a.refs[k].forEach((mo, i) => {
      if (!mo || typeof mo !== 'object') a.refs[k][i] = { semaine: null, vacances: null, samedi: null, dimanche: null, ferie: null };
      else ['semaine', 'vacances', 'samedi', 'dimanche', 'ferie'].forEach((t) => { if (!(t in mo)) mo[t] = null; });
    });
  });
  if (!Array.isArray(a.cal)) a.cal = [];
  // Calendrier scolaire officiel 2027 corrigé (nov. 2026) : un calendrier construit avant est régénéré
  if (a.cal.length && a.calScolaire !== 2) genCal(a);
  // TXR de référence saisi par le CG après la création du budget : repris dans les champs vides du REX
  if (a.histTXR2026) { if (a.histTXR === null || a.histTXR === undefined || a.histTXR === '') a.histTXR = a.histTXR2026; if (a.targetTXR === null || a.targetTXR === undefined || a.targetTXR === '') a.targetTXR = a.histTXR2026; }
  a.calScolaire = 2;
  // CP en jours ouvrables (6 par semaine) : budget saisi avant en jours ouvrés converti une fois
  convertirCPOuvrables(a);
  arrondirCPEntiers(a); // congés en jours entiers
  if (!Array.isArray(a.hs50)) a.hs50 = Array(12).fill(null);
  if (a.drCostAnnual === undefined) a.drCostAnnual = 0;
  if (a.tauxHoraireBrut === undefined) a.tauxHoraireBrut = null;
  if (a.tauxChargePatronal === undefined) a.tauxChargePatronal = null;
  if (a.tauxHoraireBrutJuin === undefined) a.tauxHoraireBrutJuin = null;
  if (a.msNRBrutMensuel === undefined) a.msNRBrutMensuel = null;
  if (a.msNRTauxCharges === undefined) a.msNRTauxCharges = null;
  if (a.etpNR === undefined) a.etpNR = null;
  if (a.ratioMaintien === undefined) a.ratioMaintien = null;
  if (a.tauxHoraireBrut !== null && a.tauxChargePatronal !== null && a.costHour === null) {
    a.costHour = Math.round(+a.tauxHoraireBrut * (1 + (+a.tauxChargePatronal || 0) / 100) * 100) / 100;
  }
  if (!a.moisVerrouilles) a.moisVerrouilles = [];
  if (a.cgLocked === undefined) a.cgLocked = false;
  if (a.tauxAbsImproductif === undefined) a.tauxAbsImproductif = null;
  if (!a.hsImproductif) a.hsImproductif = {};
  if (!a.repasRoulant) a.repasRoulant = {};
  if (!a.repasNonRoulant) a.repasNonRoulant = {};
  if (!a.idjfRoulant) a.idjfRoulant = {};
  if (!a.idjfNonRoulant) a.idjfNonRoulant = {};
  if (!a.periodesPaie) a.periodesPaie = buildPeriodesPaie();
  if (a.variablesDec2026 === undefined) a.variablesDec2026 = null;
  if (a.variablesDec2026Detail === undefined) a.variablesDec2026Detail = null;
  if (a.stockCP2026 === undefined) a.stockCP2026 = null; // stock de congés au 31/12/2026 (jours, facultatif)
  if (a.moisActif === undefined) a.moisActif = null;
  if (a.actSan === undefined) a.actSan = true;
  if (a.actSai === undefined) a.actSai = false;
  if (a.actTP === undefined) a.actTP = false;
  if (a.drPct === undefined) a.drPct = 0;
  a.employees = (a.employees || []).map((e) => ({
    qual: e.qual || 'DEA', hoursM: e.hoursM || 0, hsTarget: e.hsTarget || 0,
    pctRoulant: e.pctRoulant !== undefined ? e.pctRoulant : 100,
    joursSem: e.joursSem || 5, coutJour: e.coutJour || 0, ...e
  }));
  if (!a.sick) a.sick = Array(12).fill(+a.targetAbsRate || 5);
  if (!a.presence) a.presence = {};
  if (!a.employees) a.employees = [];
  if (!a.rex) a.rex = {};
  T.forEach((r) => {
    if (r.type !== 'subtotal' && !a.rex[r.label]) {
      a.rex[r.label] = {
        values: Array(12).fill(null),
        mode: r.label === 'Carburant' || LIGNES_QUOTE_PART.indexOf(r.label) >= 0 ? 'annual' : 'month',
        chargeType: LIGNES_QUOTE_PART.indexOf(r.label) >= 0 ? 'fixe' : r.type === 'charge' ? 'variable' : 'fixe',
        allocationKey: r.label === 'Carburant' ? 'ca' : 'monthly12',
        pct: r.label === 'Carburant' ? 5.2 : 0, annual: 0
      };
    }
    if (a.rex[r.label]) {
      const x = a.rex[r.label];
      if (!x.values) x.values = Array(12).fill(null);
      if (!x.mode) x.mode = 'month';
      if (!x.allocationKey) x.allocationKey = 'monthly12';
      if (!x.chargeType) x.chargeType = r.type === 'charge' ? 'variable' : 'fixe';
    }
  });
  return a;
}

// Extraction de la version affichée pour les vues réseau (CG/DR) — port fidèle
// de budgetData(). Diffère de parseBudgetRow : privilégie la version SOUMISE.
export function budgetData(d) {
  if (!d) return {};
  let r = d;
  if (d.versions) {
    const meta = d.meta || {};
    const v = meta.submittedVersion || meta.activeVersion || 'v1';
    r = d.versions[v] || premiereVersionRemplie(d.versions);
  }
  // CP saisis avant en jours ouvrés : copie convertie en jours ouvrables (la donnée lue n'est pas modifiée)
  if (r && r.presence && (r.uniteCP !== 'ouvrables' || !r.cpEntiers)) { r = JSON.parse(JSON.stringify(r)); convertirCPOuvrables(r); arrondirCPEntiers(r); }
  return r;
}
