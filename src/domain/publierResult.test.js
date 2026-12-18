import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { preparerPublication, resultatNetResult } from './publierResult.js';
import { consolideReseau } from './consolideSIG.js';
import { budgetData } from './budgetMapper.js';
import { agencesOps } from '../config/agences.js';

describe('formule RESULT', () => {
  it('résultat net', () => {
    expect(resultatNetResult({ CA: 1000, CARBURANT: 100, PERSONNEL: 600, DOTATIONS: 50, IS: 20 })).toBe(230);
  });
});

// Budgets réels 2027 (extraits de la base) : SOMA_BUDGETS=chemin du JSON [{agence, statut, data}]
const F = process.env.SOMA_BUDGETS || '';
const DISPO = !!F && existsSync(F);
describe.runIf(DISPO)('publication des budgets réels', () => {
  if (!DISPO) return;
  const rows = JSON.parse(readFileSync(F, 'utf8'));
  const map = {}; rows.forEach((b) => { map[b.agence] = { statut: b.statut, data: budgetData(b.data) }; });
  const codes = Object.fromEntries(rows.map((b) => [b.agence, b.agence]));
  const p = preparerPublication(map, codes, 2027);

  it('toutes les entités, aucun écart de résultat net', () => {
    console.log('entités', p.entites.length, 'montants', p.valeurs.length, 'erreurs', p.erreurs, 'écarts', p.ecarts);
    expect(p.erreurs).toEqual([]);
    expect(p.ecarts).toEqual([]);
    expect(p.entites.length).toBe(31);
  });
  it('tailles en ETP pour chaque agence (hors structures)', () => {
    expect(p.tailles.length).toBe(27);
    const leMans = p.tailles.find((t) => t.entite === 'LE MANS');
    expect(leMans.etp_roulants).toBeCloseTo(116.6, 1);
    expect(leMans.etp_non_roulants).toBeCloseTo(9.4, 1);
  });
  it('consolidé VYV identique à l\'écran Consolidation de SOMA', () => {
    const c = consolideReseau(map, agencesOps('VYV'), false);
    const somme = (l, filtre) => p.valeurs.filter((v) => v.l === l && filtre(v.e)).reduce((s, v) => s + v.v, 0);
    const vyv = (e) => e !== 'TAXI PLUS';
    expect(somme('CA', vyv)).toBeCloseTo(c.total["Chiffre d'affaires"], -1);
    expect(somme('PERSONNEL', vyv)).toBeCloseTo(c.total['Charges de personnel'], -1);
    console.log('CA 2027', Math.round(c.total["Chiffre d'affaires"]), 'REX', Math.round(c.total["RESULTAT D'EXPLOITATION"]), 'RN', Math.round(c.total['RESULTAT NET']));
  });
});
