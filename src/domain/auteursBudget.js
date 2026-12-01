// Qui a écrit le budget (déc. 2026) : pour un budget d'agence, part des champs remplis par le REX et par le DR.
// Seules les saisies du DR « à la place du REX » sont tracées (a.saisiesDR et e._dr, valeurs en orange) : un champ rempli
// sans marque DR est compté au REX (y compris l'équipe importée par le contrôle de gestion et non modifiée).
// Un champ = une valeur saisie non vide (texte, montant, taux, jours) dans les écrans du REX.
import { LIGNES_CHARGES_REX } from './calculations.js';

const ECRANS = [
  { cle: 'objectif', lib: 'Objectif' },
  { cle: 'refs', lib: 'Références CA' },
  { cle: 'equipe', lib: 'Équipe' },
  { cle: 'presence', lib: 'Présence & HS' },
  { cle: 'charges', lib: 'Charges' }
];
const CHAMPS_SALARIE = ['name', 'nom', 'qual', 'hours', 'contract', 'pctRoulant', 'dateEntree', 'dateSortie'];

const rempli = (v) => !(v === undefined || v === null || v === '' || v === 0 || v === false || (typeof v === 'number' && !isFinite(v)));

// Feuilles remplies d'un sous-arbre : [[chemin, valeur]]
function feuilles(v, chemin, out) {
  if (v !== null && typeof v === 'object') { Object.keys(v).forEach((k) => feuilles(v[k], chemin + '.' + k, out)); return out; }
  if (rempli(v)) out.push(chemin);
  return out;
}

// Le DR a-t-il saisi ce chemin (ou l'un de ses parents, quand il a remplacé un bloc entier) ?
function parDR(marques, chemin) {
  if (!marques) return false;
  const p = chemin.split('.');
  for (let i = p.length; i > 0; i--) if (marques[p.slice(0, i).join('.')]) return true;
  return false;
}

export function auteursBudget(a) {
  const m = (a && a.saisiesDR) || {};
  const par = {}; ECRANS.forEach((e) => { par[e.cle] = { total: 0, dr: 0 }; });
  const compter = (ecran, chemins) => chemins.forEach((c) => { par[ecran].total++; if (parDR(m, c)) par[ecran].dr++; });
  if (!a) return { total: 0, dr: 0, rex: 0, pctDR: 0, pctREX: 0, ecrans: [] };
  // Objectif
  compter('objectif', ['perspectives', 'targetCA', 'targetTXR', 'actSan', 'actSai', 'actTP', 'actFun'].filter((k) => rempli(a[k])));
  if (Array.isArray(a.txrMois)) compter('objectif', feuilles(a.txrMois, 'txrMois', []));
  // Références CA et ajustements du calendrier
  compter('refs', feuilles(a.refs || {}, 'refs', []));
  compter('refs', feuilles(a.ajustJours || {}, 'ajustJours', []));
  if (a.caFuneraire) compter('refs', feuilles(a.caFuneraire, 'caFuneraire', []));
  // Équipe : marque par salarié (e._dr = champs saisis par le DR)
  (a.employees || []).forEach((e) => {
    if (!e) return;
    const dr = Array.isArray(e._dr) ? e._dr : [];
    CHAMPS_SALARIE.forEach((k) => { if (rempli(e[k])) { par.equipe.total++; if (dr.includes(k)) par.equipe.dr++; } });
  });
  // Présence & HS : absentéisme, congés et absences, HS, indemnités, improductifs
  ['sick', 'presence', 'hs50', 'hsImproductif', 'repasRoulant', 'repasNonRoulant', 'idjfRoulant', 'idjfNonRoulant'].forEach((k) => {
    if (a[k]) compter('presence', feuilles(a[k], k, []));
  });
  if (a.cpNR && a.cpNR.jours) compter('presence', feuilles(a.cpNR.jours, 'cpNR.jours', []));
  // Charges du REX (six postes)
  LIGNES_CHARGES_REX.forEach(([lib]) => { const x = a.rex && a.rex[lib]; if (x) compter('charges', feuilles(x, 'rex.' + lib, []).filter((c) => !/\.(mode|type|allocationKey)$/.test(c))); });
  const ecrans = ECRANS.map((e) => ({ ...e, total: par[e.cle].total, dr: par[e.cle].dr, rex: par[e.cle].total - par[e.cle].dr, pctDR: par[e.cle].total ? par[e.cle].dr / par[e.cle].total * 100 : 0 }));
  const total = ecrans.reduce((s, e) => s + e.total, 0), dr = ecrans.reduce((s, e) => s + e.dr, 0);
  return { total, dr, rex: total - dr, pctDR: total ? dr / total * 100 : 0, pctREX: total ? (total - dr) / total * 100 : 0, ecrans };
}

export { ECRANS as ECRANS_AUTEURS };
