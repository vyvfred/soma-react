import { describe, it, expect } from 'vitest';
import { auteursBudget } from './auteursBudget.js';
import { evolutionReseau } from './evolution2027.js';
import { msCaParMois } from './consolideSIG.js';
import { buildPeriodesPaie, amount } from './calculations.js';
import { agenceReference } from './__fixtures__/agenceReference.js';

const ag = () => { const a = agenceReference(); a.periodesPaie = buildPeriodesPaie(); a.costHour = 18; return a; };

describe('Qui a écrit le budget', () => {
  it('compte les valeurs remplies et la part du DR (marques de chemin, de bloc et de salarié)', () => {
    const a = ag(); a.perspectives = 'Nouveau contrat EHPAD et deux départs';
    const base = auteursBudget(a);
    expect(base.total).toBeGreaterThan(50); expect(base.dr).toBe(0); expect(base.pctREX).toBe(100);
    a.saisiesDR = { targetTXR: 1, 'refs.san': 1 }; a.employees[0] = { ...a.employees[0], _dr: ['hours'] };
    const r = auteursBudget(a);
    const obj = r.ecrans.find((e) => e.cle === 'objectif'), refs = r.ecrans.find((e) => e.cle === 'refs'), eq = r.ecrans.find((e) => e.cle === 'equipe');
    expect(obj.dr).toBe(1); expect(eq.dr).toBe(1); expect(refs.dr).toBeGreaterThan(0);
    expect(r.dr).toBe(obj.dr + refs.dr + eq.dr); expect(r.pctDR + r.pctREX).toBeCloseTo(100, 9);
  });
});

describe('Évolution 2026 → 2027', () => {
  it('écarts par agence et réseau (total, moyenne par agence, TXR pondéré)', () => {
    const a = ag(); a.histTXR2026 = 40;
    const lab = ["Chiffre d'affaires", 'Charges de personnel', "RESULTAT D'EXPLOITATION", "EXCEDENT BRUT D'EXPLOITATION", 'Autres Achats et charges externes'];
    const reel = {}; lab.forEach((l) => { reel[l] = Array(12).fill(1000); }); reel["Chiffre d'affaires"] = Array(12).fill(100000);
    const r = { reel, budget: reel, moisClos: 12 };
    const map = { AGEN: { statut: 'brouillon', data: a }, BRIVE: { statut: 'brouillon', data: ag() } };
    const ev = evolutionReseau(map, { AGEN: r, BRIVE: r }, [{ nom: 'AGEN' }, { nom: 'BRIVE' }, { nom: 'SIEGE' }]);
    expect(ev.lignes.map((l) => l.nom)).toEqual(['AGEN', 'BRIVE']);
    const l = ev.lignes[0];
    expect(l.ca.v26).toBe(1200000); expect(l.ca.delta).toBeCloseTo(l.ca.v27 - 1200000, 6);
    expect(l.ebe.v26).toBe(12000); expect(l.txr.v26).toBe(40);
    expect(ev.reseau.ca.v26).toBe(2400000); expect(ev.reseau.ca.n).toBe(2);
    expect(ev.reseau.ca.deltaMoyen).toBeCloseTo((ev.lignes[0].ca.delta + ev.lignes[1].ca.delta) / 2, 6);
  });
});

describe('Masse salariale / CA par mois', () => {
  it('ratio mensuel et annuel par agence et pour le réseau', () => {
    const a = ag(), map = { AGEN: { statut: 'brouillon', data: a } };
    const x = msCaParMois(map, [{ nom: 'AGEN' }]);
    expect(x.lignes).toHaveLength(1);
    const m = x.lignes[0];
    expect(m.pct[3]).toBeCloseTo(m.ms[3] / m.ca[3] * 100, 9);
    expect(x.total.an.pct).toBeCloseTo(m.an.pct, 9);
    expect(m.ms[3]).toBeGreaterThan(0);
  });
});

describe('Sociétés : Taxi Plus séparée de VYV Ambulance', async () => {
  const { agencesOps, societeDe } = await import('../config/agences.js');
  const { consolideReseau } = await import('./consolideSIG.js');
  it('listes par société, consolidations séparées', () => {
    expect(agencesOps('TAXI_PLUS').map((a) => a.nom)).toEqual(['TAXI PLUS']);
    expect(agencesOps('VYV').some((a) => a.nom === 'TAXI PLUS')).toBe(false);
    expect(agencesOps().some((a) => a.nom === 'TAXI PLUS')).toBe(true);
    expect(societeDe('THYEZ')).toBe('VYV'); expect(societeDe('TAXI PLUS')).toBe('TAXI_PLUS');
    const map = { THYEZ: { statut: 'brouillon', data: ag() }, 'TAXI PLUS': { statut: 'brouillon', data: ag() } };
    const vyv = consolideReseau(map, agencesOps('VYV'), false), tp = consolideReseau(map, agencesOps('TAXI_PLUS'), true);
    expect(vyv.nbAgences).toBe(1); expect(tp.nbAgences).toBe(1);
    expect(Object.keys(tp.structures)).toHaveLength(0);
    expect(tp.total["Chiffre d'affaires"]).toBeGreaterThan(0);
  });
});
