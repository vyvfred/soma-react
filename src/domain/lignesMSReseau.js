// Lignes de masse salariale ajoutées par le contrôle de gestion, pour tout le réseau (déc. 2026) — fonctions PURES.
// La ligne est écrite dans toutes les versions remplies de chaque budget (lignesMSPlus). Un budget soumis ou validé
// repasse en brouillon : l'historique du circuit est conservé, avec les chiffres d'avant et d'après.
import { ann, avecCacheMoteur, lignesMSPlus, STRUCTURES } from './calculations.js';
import { entiteDepuisBudget } from './consolideSIG.js';
import { ensureValidation } from './validationEngine.js';
import { donneesSoumission, estModifiable } from './versions.js';

export const MODES_MS = [
  ['fixe', 'Montant fixe chaque mois', '€ / mois', 'fixe'],
  ['mois', 'Montant différent selon les mois', '€', 'fixe'],
  ['annuel', 'Montant annuel réparti sur la période', '€ / an', 'fixe'],
  ['pctCA', '% du chiffre d\'affaires', '% du CA', 'variable'],
  ['pctMS', '% de la masse salariale', '% de la MS', 'variable'],
  ['etp', 'Montant par ETP et par mois', '€ / ETP / mois', 'variable']
];
const copie = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const pleine = (v) => !!(v && Object.keys(v).length);
const memeLigne = (x, y) => { const k = (l) => JSON.stringify([l.nom, l.mode, +l.montant || 0, l.mode === 'mois' ? (l.valeurs || []).map((v) => +v || 0) : null, +l.debut || 0, l.fin === null || l.fin === undefined ? 11 : +l.fin]); return k(x) === k(y); };

export function budgetCommence(data) {
  if (!data) return false;
  return data.versions ? Object.values(data.versions).some(pleine) : Object.keys(data).some((k) => k !== 'meta' && k !== 'validation');
}

// Pose, remplace (même id) ou retire (ligne null) une ligne dans toutes les versions remplies. Renvoie { data, change }.
export function poserLigne(data, id, ligne) {
  const d = copie(data) || {};
  let change = false;
  (d.versions ? Object.values(d.versions).filter(pleine) : [d]).forEach((v) => {
    const ls = Array.isArray(v.lignesMSPlus) ? v.lignesMSPlus : [], i = ls.findIndex((l) => l && l.id === id);
    if (!ligne) { if (i >= 0) { v.lignesMSPlus = ls.filter((l) => l && l.id !== id); change = true; } return; }
    if (i >= 0 && memeLigne(ls[i], ligne)) return;
    v.lignesMSPlus = i >= 0 ? ls.map((l, k) => (k === i ? copie(ligne) : l)) : ls.concat([copie(ligne)]);
    change = true;
  });
  return { data: d, change };
}

// CA, masse salariale et REX de la version officielle (soumise, sinon active)
export function chiffres(nom, data) {
  const a = entiteDepuisBudget(nom, data);
  if (!a) return null;
  return avecCacheMoteur(() => ({ ca: Math.round(ann(a, "Chiffre d'affaires")), ms: Math.round(ann(a, 'Charges de personnel')), rex: Math.round(ann(a, "RESULTAT D'EXPLOITATION")) }));
}
const memesChiffres = (x, y) => !!x && !!y && ['ca', 'ms', 'rex'].every((k) => Math.abs((+x[k] || 0) - (+y[k] || 0)) <= 1);

// Dernier retour en brouillon qui n'a pas encore été suivi d'une nouvelle soumission, ou null
export function retourEnAttente(validation) {
  const h = (validation && validation.historique) || [];
  for (let i = h.length - 1; i >= 0; i--) {
    if (h[i].type === 'retour_brouillon') return h[i];
    if (['soumission', 'resoumission', 'refus'].includes(h[i].type)) return null;
  }
  return null;
}

// Application à un budget de la base. Renvoie null si rien ne change, sinon { data, statut, retour }.
export function appliquerLigneBudget({ agence, statut, data }, id, ligne, { par, role, motif = '', nom = '', date = new Date().toISOString() } = {}) {
  const r = poserLigne(data, id, ligne);
  if (!r.change) return null;
  const st = statut || 'brouillon', d = r.data;
  const avant = chiffres(agence, data), apres = chiffres(agence, d);
  const libelle = (ligne && ligne.nom) || nom || 'ligne';
  if (!estModifiable(st)) {
    const v = ensureValidation(copie(d.validation));
    v.historique.push({ type: 'retour_brouillon', date, par: par || 'Contrôle de gestion', role: role || 'cg', motif, action: ligne ? 'ligne' : 'suppression', lignes: [libelle],
      statutAvant: st, version: (d.meta && d.meta.submittedVersion) || null, avant, apres });
    v.statut = 'retour'; v.etage = 1; v.decisions = { dr: null, cg: null, df: null, dg: null, pdg: null };
    d.validation = v;
    return { data: d, statut: 'brouillon', retour: true, avant, apres };
  }
  // Budget déjà repassé en brouillon par une ligne précédente : le même retour couvre aussi cette ligne
  const ev = retourEnAttente(d.validation);
  if (ev) {
    if (!memesChiffres(avant, ev.apres)) ev.modifie = true;
    ev.apres = apres; ev.lignes = [...new Set([...(ev.lignes || []), libelle])];
    if (motif) ev.motif = [ev.motif, motif].filter(Boolean).join(' · ');
  }
  return { data: d, statut: st, retour: false, avant, apres };
}

// Lignes existantes du réseau, regroupées par identifiant
export function lignesDuReseau(budgets) {
  const m = new Map();
  (budgets || []).forEach((b) => {
    const a = entiteDepuisBudget(b.agence, b.data);
    lignesMSPlus(a).forEach((l) => { if (!m.has(l.id)) m.set(l.id, { id: l.id, nom: l.nom, mode: l.mode, debut: +l.debut || 0, fin: l.fin === null || l.fin === undefined ? 11 : +l.fin, agences: {} }); m.get(l.id).agences[b.agence] = l; });
  });
  return [...m.values()].sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
}

// Effet d'une ligne avant enregistrement. lignes : { agence: ligne ou null (retirée) }
export function apercuLigne(budgets, id, lignes) {
  return budgets.filter((b) => b.agence in lignes && STRUCTURES.indexOf(b.agence) < 0).map((b) => {
    const r = poserLigne(b.data, id, lignes[b.agence]);
    if (!r.change) return null;
    return { agence: b.agence, statut: b.statut || 'brouillon', retour: !estModifiable(b.statut || 'brouillon'), avant: chiffres(b.agence, b.data), apres: chiffres(b.agence, r.data) };
  }).filter(Boolean);
}

// Budgets repassés en brouillon à soumettre à nouveau ; modifie = chiffres changés par quelqu'un depuis le retour
export function aResoumettre(budgets) {
  return (budgets || []).map((b) => {
    if ((b.statut || 'brouillon') !== 'brouillon') return null;
    const ev = retourEnAttente(b.data && b.data.validation);
    if (!ev) return null;
    const c = chiffres(b.agence, b.data);
    return { agence: b.agence, date: ev.date, lignes: ev.lignes || [], statutAvant: ev.statutAvant, avant: ev.avant, actuel: c, modifie: !!ev.modifie || !memesChiffres(c, ev.apres) };
  }).filter(Boolean);
}

// Nouvelle soumission de la version qui était soumise. Renvoie null si le budget n'attend plus de soumission.
export function resoumettre(b, par, date) {
  if ((b.statut || 'brouillon') !== 'brouillon' || !retourEnAttente(b.data && b.data.validation)) return null;
  const meta = b.data.meta || {}, vs = b.data.versions || {};
  const v = [meta.submittedVersion, meta.activeVersion, 'v1', 'v2', 'v3'].find((x) => x && (!b.data.versions || pleine(vs[x]))) || 'v1';
  return { data: donneesSoumission(b.data, v, par || 'Contrôle de gestion', date), statut: 'soumis_dr' };
}
