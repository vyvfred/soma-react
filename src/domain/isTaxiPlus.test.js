import { describe, it, expect } from 'vitest';
import { amount, ann, lignesSIG, sig, M, agency as makeAgency } from './calculations.js';

function agence(nom) {
  const a = makeAgency(nom);
  a.rex['Produits exceptionnels'] = { mode: 'annual', annual: 12000, allocationKey: 'monthly12', values: Array(12).fill(null) };
  return a;
}

describe('Impôt sur les sociétés calculé — Taxi Plus', () => {
  it('impôt = 25 % × (RCAI + exceptionnel) annuels, ÷ 12, et résultat net cohérent', () => {
    const a = agence('TAXI PLUS');
    const base = M.reduce((s, _, m) => s + amount(a, 'RESULTAT COURANT AVANT IMPOT', m) + amount(a, 'RESULTAT EXCEPTIONNEL', m), 0);
    const is = amount(a, 'Impôt sur les sociétés', 0);
    expect(is).toBeCloseTo(0.25 * base / 12, 6);
    expect(amount(a, 'Impôt sur les sociétés', 7)).toBeCloseTo(is, 6);
    expect(ann(a, 'RESULTAT NET')).toBeCloseTo(base - 0.25 * base, 4);
    for (let m = 0; m < 12; m++) {
      const r = sig(a, m);
      expect(r['RESULTAT NET']).toBeCloseTo(r['RESULTAT COURANT AVANT IMPOT'] + r['RESULTAT EXCEPTIONNEL'] - is, 6);
    }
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
