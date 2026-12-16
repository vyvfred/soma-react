// Évolution 2026 → budget 2027 par agence (déc. 2026) : CA, masse salariale (charges de personnel), TXR et EBE,
// en valeur et en %. 2026 = atterrissage (réalisé des mois clos + estimation du contrôle de gestion, à défaut budget 2026).
// EBE 2026 : réalisé des mois clos + budget 2026 des mois restants (pas d'estimation du CG pour l'EBE) : provisoire.
// TXR 2026 : saisi par le contrôle de gestion (Données agences) ; TXR 2027 : TXR moyen appliqué au budget.
import { ann, txrEffectif, monthCA, STRUCTURES, avecCacheMoteur } from './calculations.js';
import { atterrissage2026, valRep, serieRep, completerAtterrissageCA } from './reperes.js';
import { entite } from './consolideSIG.js';
import { statutLabel } from '../config/statut.js';

const EBE = "EXCEDENT BRUT D'EXPLOITATION";

// Vue « Essentiel » par défaut pour la direction : CA, masse salariale, résultat d'exploitation
export const ESSENTIEL_EVOLUTION = ['ca', 'ms', 'rex'];
export const INDICATEURS_EVOLUTION = [
  { cle: 'ca', lib: "Chiffre d'affaires", fmt: 'eur' },
  { cle: 'ms', lib: 'Masse salariale', fmt: 'eur' },
  { cle: 'txr', lib: 'TXR', fmt: 'txr' },
  { cle: 'ebe', lib: 'EBE', fmt: 'eur' },
  { cle: 'rex', lib: "Résultat d'exploitation", fmt: 'eur' },
  { cle: 'rexpct', lib: 'Résultat d\'exploitation / CA', fmt: 'pct' }
];
const REX = "RESULTAT D'EXPLOITATION";

function ebe2026(r) {
  if (!r || !r.reel) return { val: null, provisoire: false };
  const mc = r.moisClos || 0, re = r.reel[EBE] || [], bu = (r.budget && r.budget[EBE]) || [];
  if (!re.length && !bu.length) return { val: null, provisoire: false };
  let t = 0; for (let m = 0; m < 12; m++) t += (m < mc ? valRep(re[m]) : valRep(bu[m])) || 0;
  return { val: t, provisoire: mc < 12 };
}

// % d'évolution seulement sur une base 2026 positive : sur un résultat négatif ou nul, un % ne veut rien dire (déc. 2026)
const ecart = (v26, v27) => (v26 === null || v26 === undefined || v27 === null || v27 === undefined) ? { delta: null, pct: null }
  : { delta: v27 - v26, pct: v26 > 0 ? (v27 - v26) / v26 * 100 : null };

// map : budgets du réseau { nom: { statut, data } } ; reperes : { nom: ligne du tableau de bord } ; ops : [{ nom }]
export function evolutionReseau(map, reperes, ops) {
  return avecCacheMoteur(() => evolutionReseauCalc(map, reperes, ops));
}
function evolutionReseauCalc(map, reperes, ops) {
  const lignes = [], clos = {};
  ops.forEach(({ nom }) => {
    if (STRUCTURES.includes(nom)) return;
    const b = map[nom];
    let a = null; try { a = b && b.data ? entite(nom, b.data) : null; } catch (e) { a = null; }
    if (!a || !a.cal) { lignes.push({ nom, vide: true, statut: b ? statutLabel(b.statut) : 'non commencé' }); return; }
    const r = completerAtterrissageCA(reperes && reperes[nom], a.histCA);
    if (r && r.reel) clos[r.moisClos || 0] = (clos[r.moisClos || 0] || 0) + 1;
    const v = {};
    let ca27 = 0; for (let m = 0; m < 12; m++) ca27 += monthCA(a, m);
    const ca26 = r && r.reel ? atterrissage2026(r, 'ca') : null, ms26 = r && r.reel ? atterrissage2026(r, 'perso') : null, e26 = ebe2026(r);
    v.ca = { v26: ca26 ? ca26.val : null, v27: ca27, provisoire: !!(ca26 && ca26.manquants) };
    v.ms = { v26: ms26 ? ms26.val : null, v27: ann(a, 'Charges de personnel'), provisoire: !!(ms26 && ms26.manquants) };
    v.txr = { v26: +a.histTXR2026 > 0 ? +a.histTXR2026 : (+a.histTXR > 0 ? +a.histTXR : null), v27: txrEffectif(a) || null };
    v.ebe = { v26: e26.val, v27: ann(a, EBE), provisoire: e26.provisoire };
    // Résultat d'exploitation (déc. 2026) : atterrissage = réalisé des mois clos + estimation du CG, à défaut budget 2026
    const rx26 = r && r.reel ? atterrissage2026(r, 'rex') : null, rx27 = ann(a, REX);
    v.rex = { v26: rx26 ? rx26.val : null, v27: rx27, provisoire: !!(rx26 && rx26.manquants) };
    v.rexpct = { v26: rx26 && v.ca.v26 ? rx26.val / v.ca.v26 * 100 : null, v27: ca27 ? rx27 / ca27 * 100 : null, provisoire: v.rex.provisoire };
    Object.keys(v).forEach((k) => Object.assign(v[k], ecart(v[k].v26, v[k].v27)));
    v.rexpct.pct = null; // écart d'un ratio : en points (delta), pas en %
    lignes.push({ nom, statut: statutLabel(b.statut), ...v });
  });
  // Réseau : total (CA, MS, EBE) ou moyenne pondérée (TXR, par le CA 2027), et moyenne simple des écarts par agence
  const pleines = lignes.filter((l) => !l.vide);
  const res = {};
  INDICATEURS_EVOLUTION.forEach(({ cle }) => {
    const ok = pleines.filter((l) => l[cle].v26 !== null && l[cle].v27 !== null);
    let v26, v27;
    if (cle === 'rexpct') {
      const c26 = ok.reduce((s, l) => s + (l.ca.v26 || 0), 0), c27 = ok.reduce((s, l) => s + (l.ca.v27 || 0), 0);
      v26 = c26 ? ok.reduce((s, l) => s + (l.rex.v26 || 0), 0) / c26 * 100 : null;
      v27 = c27 ? ok.reduce((s, l) => s + (l.rex.v27 || 0), 0) / c27 * 100 : null;
    } else if (cle === 'txr') {
      const p = ok.reduce((s, l) => s + (l.ca.v27 || 0), 0);
      v26 = p ? ok.reduce((s, l) => s + l.txr.v26 * (l.ca.v27 || 0), 0) / p : null;
      v27 = p ? ok.reduce((s, l) => s + l.txr.v27 * (l.ca.v27 || 0), 0) / p : null;
    } else { v26 = ok.reduce((s, l) => s + l[cle].v26, 0); v27 = ok.reduce((s, l) => s + l[cle].v27, 0); }
    const pcts = ok.map((l) => l[cle].pct).filter((x) => x !== null);
    const deltas = ok.map((l) => l[cle].delta);
    res[cle] = { v26: ok.length ? v26 : null, v27: ok.length ? v27 : null, ...ecart(ok.length ? v26 : null, ok.length ? v27 : null), n: ok.length,
      deltaMoyen: deltas.length ? deltas.reduce((s, x) => s + x, 0) / deltas.length : null,
      pctMoyen: pcts.length ? pcts.reduce((s, x) => s + x, 0) / pcts.length : null };
    if (cle === 'rexpct') { res[cle].pct = null; res[cle].pctMoyen = null; }
  });
  // Nombre de mois clos le plus fréquent dans les tableaux de bord (affiché dans la méthode de calcul)
  const mc = Object.keys(clos).sort((x, y) => clos[y] - clos[x])[0];
  return { lignes, reseau: res, moisClos: mc === undefined ? null : +mc };
}

// Méthode de calcul de chaque indicateur, affichée à la direction depuis l'en-tête de colonne (ⓘ).
export const METHODES_EVOLUTION = {
  ca: {
    v26: "Atterrissage 2026 : CA réalisé des mois clos (tableau de bord du contrôle de gestion), puis, pour les mois restants, l'estimation du CG. Si le CG a saisi un « CA 2026 » dans Données agences, l'écart avec le réalisé est réparti sur les mois restants comme le budget 2026. À défaut, budget 2026 de ces mois.",
    v27: "Somme des 12 mois du CA calculé par SOMA dans le budget de l'agence : activité prévue au calendrier × TXR, plus le CA funéraire s'il y en a.",
    sens: "Une hausse est favorable (vert)."
  },
  ms: {
    v26: "Atterrissage 2026 de la ligne « Charges de personnel » : réalisé des mois clos, puis estimation du CG pour les mois restants, à défaut budget 2026.",
    v27: "Ligne « Charges de personnel » du compte de résultat 2027 de l'agence : masse salariale de l'équipe roulante (heures travaillées chargées, heures sup majorées, maintien sur arrêts, précarité CDD), improductifs, indemnités (repas, IDJF), plus les quote-parts MS siège et régulation mutualisée.",
    sens: "Une hausse est défavorable (orange)."
  },
  txr: {
    v26: "TXR 2026 saisi par le contrôle de gestion dans Données agences (à défaut, le TXR historique).",
    v27: "TXR moyen du budget 2027 : CA de l'activité ÷ heures de besoin de l'année, tel que calculé par SOMA (à défaut, le TXR cible saisi).",
    sens: "En €/h. Une hausse est favorable (vert). Ligne réseau : moyenne pondérée par le CA 2027 de chaque agence."
  },
  ebe: {
    v26: "EBE réalisé des mois clos, plus le budget 2026 des mois restants (le CG ne saisit pas d'estimation d'EBE). Provisoire tant que l'année n'est pas close (*).",
    v27: "Excédent brut d'exploitation du compte de résultat 2027 de l'agence (avant amortissements, résultat financier et exceptionnel).",
    sens: "Une hausse est favorable (vert)."
  }
};
METHODES_EVOLUTION.rex = {
  v26: "Atterrissage 2026 du résultat d'exploitation : réalisé des mois clos (tableau de bord), puis l'estimation du contrôle de gestion pour les mois restants, à défaut le budget 2026 (*).",
  v27: "Ligne « Résultat d'exploitation » du compte de résultat 2027 de l'agence : EBE, moins dotations aux amortissements et autres charges, plus reprises et autres produits.",
  sens: "Une hausse est favorable (vert)."
};
METHODES_EVOLUTION.rexpct = {
  v26: "Résultat d'exploitation 2026 (atterrissage) ÷ CA 2026 (atterrissage).",
  v27: "Résultat d'exploitation 2027 ÷ CA 2027 du budget.",
  sens: "L'écart est en points de CA (pas de % d'un %). Ligne Réseau : total des résultats ÷ total des CA. Une hausse est favorable (vert)."
};
export const METHODE_COMMUNE = "Écart = 2027 − 2026. % = écart ÷ 2026, seulement quand 2026 est positif (sur un résultat négatif ou nul, le % n'a pas de sens : « — »). Ligne Réseau : total des agences qui ont les deux années (moyenne pondérée pour le TXR). « Moyenne par agence » : moyenne simple des écarts de chaque agence, pour voir la tendance sans l'effet des plus grosses agences.";
