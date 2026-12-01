// Évolution 2026 → budget 2027 par agence (déc. 2026) : CA, masse salariale (charges de personnel), TXR et EBE,
// en valeur et en %. 2026 = atterrissage (réalisé des mois clos + estimation du contrôle de gestion, à défaut budget 2026).
// EBE 2026 : réalisé des mois clos + budget 2026 des mois restants (pas d'estimation du CG pour l'EBE) : provisoire.
// TXR 2026 : saisi par le contrôle de gestion (Données agences) ; TXR 2027 : TXR moyen appliqué au budget.
import { ann, txrEffectif, monthCA, STRUCTURES } from './calculations.js';
import { atterrissage2026, valRep, serieRep, completerAtterrissageCA } from './reperes.js';
import { entiteDepuisBudget } from './consolideSIG.js';
import { statutLabel } from '../config/statut.js';

const EBE = "EXCEDENT BRUT D'EXPLOITATION";

export const INDICATEURS_EVOLUTION = [
  { cle: 'ca', lib: "Chiffre d'affaires", fmt: 'eur' },
  { cle: 'ms', lib: 'Masse salariale', fmt: 'eur' },
  { cle: 'txr', lib: 'TXR', fmt: 'txr' },
  { cle: 'ebe', lib: 'EBE', fmt: 'eur' }
];

function ebe2026(r) {
  if (!r || !r.reel) return { val: null, provisoire: false };
  const mc = r.moisClos || 0, re = r.reel[EBE] || [], bu = (r.budget && r.budget[EBE]) || [];
  if (!re.length && !bu.length) return { val: null, provisoire: false };
  let t = 0; for (let m = 0; m < 12; m++) t += (m < mc ? valRep(re[m]) : valRep(bu[m])) || 0;
  return { val: t, provisoire: mc < 12 };
}

const ecart = (v26, v27) => (v26 === null || v26 === undefined || v27 === null || v27 === undefined) ? { delta: null, pct: null }
  : { delta: v27 - v26, pct: v26 ? (v27 - v26) / Math.abs(v26) * 100 : null };

// map : budgets du réseau { nom: { statut, data } } ; reperes : { nom: ligne du tableau de bord } ; ops : [{ nom }]
export function evolutionReseau(map, reperes, ops) {
  const lignes = [];
  ops.forEach(({ nom }) => {
    if (STRUCTURES.includes(nom)) return;
    const b = map[nom];
    let a = null; try { a = b && b.data ? entiteDepuisBudget(nom, b.data) : null; } catch (e) { a = null; }
    if (!a || !a.cal) { lignes.push({ nom, vide: true, statut: b ? statutLabel(b.statut) : 'non commencé' }); return; }
    const r = completerAtterrissageCA(reperes && reperes[nom], a.histCA);
    const v = {};
    let ca27 = 0; for (let m = 0; m < 12; m++) ca27 += monthCA(a, m);
    const ca26 = r && r.reel ? atterrissage2026(r, 'ca') : null, ms26 = r && r.reel ? atterrissage2026(r, 'perso') : null, e26 = ebe2026(r);
    v.ca = { v26: ca26 ? ca26.val : null, v27: ca27, provisoire: !!(ca26 && ca26.manquants) };
    v.ms = { v26: ms26 ? ms26.val : null, v27: ann(a, 'Charges de personnel'), provisoire: !!(ms26 && ms26.manquants) };
    v.txr = { v26: +a.histTXR2026 > 0 ? +a.histTXR2026 : (+a.histTXR > 0 ? +a.histTXR : null), v27: txrEffectif(a) || null };
    v.ebe = { v26: e26.val, v27: ann(a, EBE), provisoire: e26.provisoire };
    Object.keys(v).forEach((k) => Object.assign(v[k], ecart(v[k].v26, v[k].v27)));
    lignes.push({ nom, statut: statutLabel(b.statut), ...v });
  });
  // Réseau : total (CA, MS, EBE) ou moyenne pondérée (TXR, par le CA 2027), et moyenne simple des écarts par agence
  const pleines = lignes.filter((l) => !l.vide);
  const res = {};
  INDICATEURS_EVOLUTION.forEach(({ cle }) => {
    const ok = pleines.filter((l) => l[cle].v26 !== null && l[cle].v27 !== null);
    let v26, v27;
    if (cle === 'txr') {
      const p = ok.reduce((s, l) => s + (l.ca.v27 || 0), 0);
      v26 = p ? ok.reduce((s, l) => s + l.txr.v26 * (l.ca.v27 || 0), 0) / p : null;
      v27 = p ? ok.reduce((s, l) => s + l.txr.v27 * (l.ca.v27 || 0), 0) / p : null;
    } else { v26 = ok.reduce((s, l) => s + l[cle].v26, 0); v27 = ok.reduce((s, l) => s + l[cle].v27, 0); }
    const pcts = ok.map((l) => l[cle].pct).filter((x) => x !== null);
    const deltas = ok.map((l) => l[cle].delta);
    res[cle] = { v26: ok.length ? v26 : null, v27: ok.length ? v27 : null, ...ecart(ok.length ? v26 : null, ok.length ? v27 : null), n: ok.length,
      deltaMoyen: deltas.length ? deltas.reduce((s, x) => s + x, 0) / deltas.length : null,
      pctMoyen: pcts.length ? pcts.reduce((s, x) => s + x, 0) / pcts.length : null };
  });
  return { lignes, reseau: res };
}
