import { describe, it, expect } from 'vitest';
import { amount, ann, lignesSIG, sig, M, agency as makeAgency } from './calculations.js';

function agence(nom) {
  const a = makeAgency(nom);
  a.rex['Produits exceptionnels'] = { mode: 'annual', annual: 12000, allocationKey: 'monthly12', values: Array(12).fill(null) };
  return a;
}

describe('Impôt sur les sociétés calculé — Taxi Plus', () => {
  it('impôt du mois = 25 % × (RCAI + exceptionnel) du mois, et résultat net cohérent', () => {
    const a = agence('TAXI PLUS');
    a.rex['Charges exceptionnelles'] = { mode: 'month', values: [5000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    for (let m = 0; m < 12; m++) {
      const r = sig(a, m), base = r['RESULTAT COURANT AVANT IMPOT'] + r['RESULTAT EXCEPTIONNEL'];
      expect(amount(a, 'Impôt sur les sociétés', m)).toBeCloseTo(0.25 * base, 6);
      expect(r['RESULTAT NET']).toBeCloseTo(0.75 * base, 6);
    }
    expect(amount(a, 'Impôt sur les sociétés', 0)).toBeCloseTo(0.25 * (1000 - 5000 + amount(a, 'RESULTAT COURANT AVANT IMPOT', 0)), 6);
    expect(amount(a, 'Impôt sur les sociétés', 1)).toBeCloseTo(0.25 * (1000 + amount(a, 'RESULTAT COURANT AVANT IMPOT', 1)), 6);
  });
  it('la ligne est visible pour Taxi Plus, pas pour une agence VYV', () => {
    expect(lignesSIG(agence('TAXI PLUS'), 'cg').some((r) => r.label === 'Impôt sur les sociétés')).toBe(true);
    expect(lignesSIG(agence('TAXI PLUS'), 'cg').some((r) => r.label === 'Participation aux bénéfices')).toBe(false);
    expect(lignesSIG(agence('LAVAL'), 'cg').some((r) => r.label === 'Impôt sur les sociétés')).toBe(false);
  });
  it('une saisie manuelle éventuelle est ignorée pour Taxi Plus, conservée ailleurs', () => {
    const t = agence('TAXI PLUS'); const auto = amount(t, 'Impôt sur les sociétés', 0);
    t.rex['Impôt sur les sociétés'] = { mode: 'annual', annual: 999999, allocationKey: 'monthly12', values: Array(12).fill(null) };
    expect(amount(t, 'Impôt sur les sociétés', 0)).toBeCloseTo(auto, 6);
    const s = agence('SIEGE');
    s.rex['Impôt sur les sociétés'] = { mode: 'annual', annual: 1200, allocationKey: 'monthly12', values: Array(12).fill(null) };
    expect(amount(s, 'Impôt sur les sociétés', 0)).toBe(100);
  });
});

describe('Affichage de la ligne d\'impôt (écrans Prévisionnel, Synthèse, Contrôle)', () => {
  it('la ligne affichée est l\'impôt calculé, et net = RCAI + exceptionnel − impôt', async () => {
    const { montant, annuel } = await import('./memoSIG.js');
    const a = agence('TAXI PLUS');
    for (let m = 0; m < 12; m++) {
      const is = montant(a, 'Impôt sur les sociétés', m);
      expect(is).toBeCloseTo(amount(a, 'Impôt sur les sociétés', m), 6);
      expect(montant(a, 'RESULTAT NET', m)).toBeCloseTo(montant(a, 'RESULTAT COURANT AVANT IMPOT', m) + montant(a, 'RESULTAT EXCEPTIONNEL', m) - is, 6);
    }
    expect(annuel(a, 'Impôt sur les sociétés')).not.toBe(0);
  });
});
