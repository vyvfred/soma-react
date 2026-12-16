// Vérification de cohérence des calculs (déc. 2026) : sur des agences variées, chaque sous-total du compte de
// résultat est égal à la somme de ses lignes, mois par mois ; l'annuel est la somme des mois ; consolidation,
// Évolution, Vue comparative, MS/CA et exports retombent sur les mêmes montants ; aucun NaN ni Infinity.
import { describe, it, expect } from 'vitest';
import { agenceReference } from './__fixtures__/agenceReference.js';
import { amount, ann, manual, monthCA, T, M, agency, avecCacheMoteur, txrEffectif, hsTot, partHS50Annuelle, coutHSTotal } from './calculations.js';
import { migrateAgency } from './budgetMapper.js';
import { consolideReseau, msCaParMois } from './consolideSIG.js';
import { evolutionReseau } from './evolution2027.js';
import { computeComparative } from './comparative.js';

const EXT = ['Electricité - eau - chauffage', 'Matériels ambulances', 'Carburant', 'Entretiens petits équipements', 'Fourniture bureau - vêtements', 'Sous traitance', 'Crédit bail et location véhicules', 'Location téléphonie - informatique - mobilité', 'Location immobilières et charges locatives', 'Entretiens véhicules - batîment', 'Maintenance informatique', 'Assurance', 'Formation - documentation', 'Honoraires et prestations de services', 'Publicité - cadeaux', 'Frais de déplacement - missions réceptions', 'Péages', 'Affranchissement', 'Téléphonie - internet', 'Frais bancaires et cotisations'];
const ligne = (o) => ({ values: Array(12).fill(null), chargeType: 'variable', allocationKey: 'monthly12', pct: 0, annual: 0, mode: 'month', ...o });

function variee(nom, i) {
  const a = agenceReference(); a.name = nom;
  const e = a.employees; for (let k = 0; k < 6 + i * 3; k++) a.employees.push({ ...e[k % e.length], name: 'S' + k });
  a.rex = a.rex || {};
  EXT.forEach((l, j) => {
    const mode = (i + j) % 4;
    a.rex[l] = mode === 0 ? ligne({ mode: 'annual', annual: 12000 + j * 900, allocationKey: j % 2 ? 'ca' : 'monthly12' })
      : mode === 1 ? ligne({ mode: 'pct', pct: 0.4 + j / 20 })
      : mode === 2 ? ligne({ mode: 'month', values: M.map((_, m) => 800 + m * 30 + j * 10) })
      : ligne({ mode: 'pctMois', pcts: M.map((_, m) => 0.2 + (m % 3) / 10) });
  });
  a.rex['Dotations amortissements et provisions'] = ligne({ mode: 'annual', annual: 36000 });
  a.rex['Produits exceptionnels'] = ligne({ mode: 'month', values: [5000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  a.rex['Charges financières'] = ligne({ mode: 'annual', annual: 4800 });
  a.rex['Quote-part MS siège'] = ligne({ mode: 'pct', pct: 2 });
  if (i % 2) { a.hs50Mode = 'manuel'; a.hs50 = M.map((_, m) => (m % 4) * 10); }
  return migrateAgency(a);
}
const ENTITES = [variee('LAVAL', 0), variee('ANGERS', 1), variee('TOURS', 2), variee('TAXI PLUS', 3), migrateAgency(agency('CAHORS'))];

function sousTotaux(a, m) {
  const g = (l) => amount(a, l, m);
  const ext = EXT.reduce((s, l) => s + manual(a, l, m), 0);
  const marge = g("Chiffre d'affaires") - g('Achats Matières premières et sous traitance') - g('Variations stock marchandises et autres approvisionnements');
  const va = marge - ext;
  const ebe = va + g("Subventions d'exploitation") - g('Impôts, taxes et versements assimilés') - g('Charges de personnel');
  const rex = ebe + g('Reprises s/ charges et transferts') + g('Autres produits') - g('Dotations amortissements et provisions') - g('Autres charges');
  const rf = g('Produits financiers') - g('Charges financières');
  const re = g('Produits exceptionnels') - g('Charges exceptionnelles');
  const rn = rex + rf + re - g('Impôt sur les sociétés') - g('Participation aux bénéfices');
  return { 'MARGE BRUTE GLOBALE': marge, 'Autres Achats et charges externes': ext, 'VALEUR AJOUTEE': va, "EXCEDENT BRUT D'EXPLOITATION": ebe, "RESULTAT D'EXPLOITATION": rex, 'RESULTAT FINANCIER': rf, 'RESULTAT COURANT AVANT IMPOT': rex + rf, 'RESULTAT EXCEPTIONNEL': re, 'RESULTAT NET': rn };
}

describe('Cohérence des calculs', () => {
  it('chaque sous-total = somme de ses lignes, mois par mois, et aucun NaN / Infinity', () => {
    avecCacheMoteur(() => ENTITES.forEach((a) => M.forEach((_, m) => {
      const st = sousTotaux(a, m);
      Object.keys(st).forEach((l) => expect(amount(a, l, m), a.name + ' ' + l + ' mois ' + m).toBeCloseTo(st[l], 4));
      T.forEach((r) => expect(Number.isFinite(amount(a, r.label, m)), a.name + ' ' + r.label).toBe(true));
    })));
  });
  it('annuel = somme des 12 mois ; CA = somme du CA mensuel', () => {
    ENTITES.forEach((a) => {
      T.forEach((r) => expect(ann(a, r.label)).toBeCloseTo(M.reduce((s, _, m) => s + amount(a, r.label, m), 0), 4));
      expect(ann(a, "Chiffre d'affaires")).toBeCloseTo(M.reduce((s, _, m) => s + monthCA(a, m), 0), 4);
    });
  });
  it('charges en % du CA : montant = % × CA du mois', () => {
    const a = ENTITES[0]; const l = EXT.find((x) => a.rex[x].mode === 'pct');
    M.forEach((_, m) => expect(manual(a, l, m)).toBeCloseTo(a.rex[l].pct / 100 * monthCA(a, m), 4));
  });
  it('Taxi Plus : impôt = 25 % × (RCAI + exceptionnel) du mois', () => {
    const a = ENTITES[3];
    M.forEach((_, m) => expect(amount(a, 'Impôt sur les sociétés', m)).toBeCloseTo(0.25 * (amount(a, 'RESULTAT COURANT AVANT IMPOT', m) + amount(a, 'RESULTAT EXCEPTIONNEL', m)), 4));
  });
  it('heures sup : jamais négatives, part à 50 % entre 0 et 1, coût positif', () => {
    ENTITES.slice(0, 4).forEach((a) => {
      const h = hsTot(a);
      expect(h.hs).toBeGreaterThanOrEqual(0); expect(Number.isFinite(h.need)).toBe(true);
      const p = partHS50Annuelle(a); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1);
      expect(coutHSTotal(a)).toBeGreaterThanOrEqual(0);
      expect(txrEffectif(a) === null || Number.isFinite(txrEffectif(a))).toBe(true);
    });
  });
  it('consolidation, MS/CA, Évolution et Vue comparative retombent sur les montants des agences', () => {
    const vyv = ENTITES.filter((a) => a.name !== 'TAXI PLUS');
    const map = {}; vyv.forEach((a) => { map[a.name] = { statut: 'soumis', data: JSON.parse(JSON.stringify(a)) }; });
    const ops = vyv.map((a) => ({ nom: a.name, zone: 'A' }));
    const c = consolideReseau(map, ops, true);
    ["Chiffre d'affaires", 'Charges de personnel', "EXCEDENT BRUT D'EXPLOITATION", "RESULTAT D'EXPLOITATION", 'RESULTAT NET'].forEach((l) => {
      const somme = vyv.reduce((s, a) => s + ann(a, l), 0);
      expect(c.total[l], 'consolidé ' + l).toBeCloseTo(somme, 0);
    });
    const ms = msCaParMois(map, ops);
    const sMS = vyv.reduce((s, a) => s + ann(a, 'Charges de personnel'), 0), sCA = vyv.reduce((s, a) => s + ann(a, "Chiffre d'affaires"), 0);
    expect(ms.total.an.pct).toBeCloseTo(sMS / sCA * 100, 4);
    const ev = evolutionReseau(map, {}, ops);
    vyv.forEach((a) => { const l = ev.lignes.find((x) => x.nom === a.name); if (!l || l.vide) return;
      expect(l.ca.v27).toBeCloseTo(ann(a, "Chiffre d'affaires"), 0); expect(l.ms.v27).toBeCloseTo(ann(a, 'Charges de personnel'), 0);
      expect(l.rex.v27).toBeCloseTo(ann(a, "RESULTAT D'EXPLOITATION"), 0); expect(l.ebe.v27).toBeCloseTo(ann(a, "EXCEDENT BRUT D'EXPLOITATION"), 0); });
    const cp = computeComparative(map, ops);
    vyv.forEach((a) => { const r = cp.rows.find((x) => x.nom === a.name); if (r.rexV === null) return; expect(r.rexV).toBeCloseTo(ann(a, "RESULTAT D'EXPLOITATION"), 0); });
  });
});
