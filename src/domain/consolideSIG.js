// Compte de résultat consolidé (demande du CG, nov. 2026) — port fidèle de
// sigAnnuelEntite / entiteDepuisBudget / consolideReseau du mono-fichier.
// Somme des agences et des 4 structures, version soumise sinon active (budgetData).
import { convertirCPOuvrables, arrondirCPEntiers } from './rafraichirConges.js';
import { T, sig, manual, refs, STRUCTURES, LIB_STRUCTURES, libLigneSIG, amount, avecCacheMoteur } from './calculations.js';
import { budgetData } from './budgetMapper.js';

export function sigAnnuelEntite(a) {
  const out = {}; T.forEach((r) => { out[r.label] = 0; });
  for (let m = 0; m < 12; m++) {
    const sg = sig(a, m);
    T.forEach((r) => {
      out[r.label] += (r.type === 'subtotal' || r.label === "Chiffre d'affaires" || r.label === 'Charges de personnel') ? (sg[r.label] || 0) : r.label === 'Impôt sur les sociétés' ? amount(a, r.label, m) : manual(a, r.label, m);
    });
  }
  return out;
}

// Entités déjà converties, par budget chargé : la consolidation et le tableau MS/CA lisent les mêmes objets,
// ce qui permet de partager les calculs mémorisés (avecCacheMoteur). Ces entités ne sont jamais modifiées ensuite.
const ENTITES = new WeakMap();
export function entite(nom, raw) {
  if (!raw || typeof raw !== 'object') return entiteDepuisBudget(nom, raw);
  let m = ENTITES.get(raw); if (!m) { m = {}; ENTITES.set(raw, m); }
  if (!(nom in m)) m[nom] = entiteDepuisBudget(nom, raw);
  return m[nom];
}

export function entiteDepuisBudget(nom, raw) {
  const d = budgetData(raw);
  if (!d || !Object.keys(d).length) return null;
  const a = JSON.parse(JSON.stringify(d));
  a.name = nom;
  if (!a.rex) a.rex = {};
  if (!a.refs) a.refs = { san: refs(), sai: refs(), tp: refs() };
  if (!a.employees) a.employees = []; if (!a.presence) a.presence = {};
  if (!a.sick) a.sick = Array(12).fill(null); if (!a.hs50) a.hs50 = Array(12).fill(null);
  if (!a.cal) a.cal = [];
  convertirCPOuvrables(a); // CP saisis avant en jours ouvrés → jours ouvrables
  arrondirCPEntiers(a); // congés en jours entiers
  return a;
}

const zero = () => { const o = {}; T.forEach((r) => { o[r.label] = 0; }); return o; };

// map : { agence: { statut, data } } ; ops : agences opérationnelles [{ nom }]
// sansStructures : vue d'un DR, limitée aux agences de sa région
export function consolideReseau(map, ops, sansStructures = false) {
  return avecCacheMoteur(() => consolideReseauCalc(map, ops, sansStructures));
}
function consolideReseauCalc(map, ops, sansStructures) {
  const agences = zero(), structures = {}, erreurs = [];
  let nbAgences = 0;
  ops.forEach((ag) => {
    const b = map[ag.nom]; if (!b) return;
    try {
      const a = entite(ag.nom, b.data); if (!a) return;
      const s = sigAnnuelEntite(a); T.forEach((r) => { agences[r.label] += s[r.label]; }); nbAgences++;
    } catch (e) { erreurs.push(ag.nom); }
  });
  (sansStructures ? [] : STRUCTURES).forEach((nom) => {
    const b = map[nom]; let s = zero();
    if (b) { try { const a = entite(nom, b.data); if (a) s = sigAnnuelEntite(a); } catch (e) { erreurs.push(nom); } }
    structures[nom] = { s, present: !!b, statut: b ? b.statut : null, lib: LIB_STRUCTURES[nom] };
  });
  const total = zero();
  T.forEach((r) => { total[r.label] = agences[r.label] + Object.keys(structures).reduce((x, n) => x + structures[n].s[r.label], 0); });
  return { agences, nbAgences, structures, total, erreurs };
}

// Feuille Excel « Compte de résultat »
export function feuilleConsolide(c, region = false) {
  if (region) {
    const lr = [['Rubrique', 'Région']];
    T.forEach((r) => lr.push([libLigneSIG(r.label), Math.round(c.agences[r.label])]));
    return { nom: 'Compte de résultat', lignes: lr, largeurs: [46, 14] };
  }
  const lignes = [['Rubrique', 'Agences'].concat(STRUCTURES.map((n) => LIB_STRUCTURES[n])).concat(['Consolidé'])];
  T.forEach((r) => lignes.push([libLigneSIG(r.label), Math.round(c.agences[r.label])].concat(STRUCTURES.map((n) => Math.round(c.structures[n].s[r.label]))).concat([Math.round(c.total[r.label])])));
  return { nom: 'Compte de résultat', lignes, largeurs: [46, 14, 14, 14, 16, 14, 14] };
}

// Masse salariale / CA par agence et par mois (déc. 2026) : charges de personnel (quotes-parts comprises) ÷ CA du mois
export function msCaParMois(map, ops) {
  return avecCacheMoteur(() => msCaParMoisCalc(map, ops));
}
function msCaParMoisCalc(map, ops) {
  const lignes = [], totMS = Array(12).fill(0), totCA = Array(12).fill(0);
  ops.forEach(({ nom }) => {
    if (STRUCTURES.includes(nom)) return;
    const b = map[nom]; if (!b) return;
    let a = null; try { a = entite(nom, b.data); } catch (e) { a = null; }
    if (!a || !a.cal) return;
    const ms = [], ca = [];
    for (let m = 0; m < 12; m++) { ms.push(amount(a, 'Charges de personnel', m)); ca.push(amount(a, "Chiffre d'affaires", m)); totMS[m] += ms[m]; totCA[m] += ca[m]; }
    const sMS = ms.reduce((s, v) => s + v, 0), sCA = ca.reduce((s, v) => s + v, 0);
    lignes.push({ nom, ms, ca, pct: ms.map((v, m) => (ca[m] ? v / ca[m] * 100 : null)), an: { ms: sMS, ca: sCA, pct: sCA ? sMS / sCA * 100 : null } });
  });
  const sMS = totMS.reduce((s, v) => s + v, 0), sCA = totCA.reduce((s, v) => s + v, 0);
  return { lignes, total: { ms: totMS, ca: totCA, pct: totMS.map((v, m) => (totCA[m] ? v / totCA[m] * 100 : null)), an: { ms: sMS, ca: sCA, pct: sCA ? sMS / sCA * 100 : null } } };
}
