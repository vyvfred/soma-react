import { describe, it, expect } from 'vitest';
import { agenceReference } from './__fixtures__/agenceReference.js';
import { joursOuvrables, PERIODES_CONGES, qualifications, semaines, semainesPeriode, salariesEnConge, proposition, valeur, tableauPeriode, htmlNote, classeurConges, fmt, arrondi } from './organisationConges.js';

const agence = () => {
  const a = agenceReference();
  a.employees = [{ name: 'A', qual: 'DEA', hours: 35 }, { name: 'B', qual: 'DEA', hours: 35 }, { name: 'C', qual: 'AA', hours: 35 }, { name: 'D', qual: 'AA', hours: 35, pctRoulant: 0 }, { name: 'E', qual: 'TAXI', hours: 17.5 }, { name: 'F', qual: 'REGULATEUR', hours: 35 }];
  a.presence = {}; const w = semaines(a).find((s) => s.mois === 6 && s.debut.day > 7).week; a.presence[w] = { cp: 15, other: 0 }; a._w = w;
  return a;
};

describe('Organisation des départs en congés', () => {
  it('qualifications roulantes, dans l\'ordre DEA, AA, Taxi', () => {
    expect(qualifications(agence())).toEqual(['DEA', 'AA', 'TAXI']);
  });
  it('les trois périodes couvrent chaque semaine une seule fois', () => {
    const a = agence(); const n = PERIODES_CONGES.reduce((s, p) => s + semainesPeriode(a, p).length, 0);
    expect(n).toBe(semaines(a).length);
  });
  it('15 jours de congé sur une semaine pleine = 2,5 salariés, répartis au prorata des ETP roulants (2 / 1 / 0,5)', () => {
    const a = agence(), w = a._w;
    expect(salariesEnConge(a, w)).toBeCloseTo(2.5, 6);
    expect(proposition(a, w, 'DEA')).toBeCloseTo(2.5 * 2 / 3.5, 6);
    expect(proposition(a, w, 'AA') + proposition(a, w, 'DEA') + proposition(a, w, 'TAXI')).toBeCloseTo(2.5, 6);
  });
  it('la saisie du REX remplace la proposition ; arrondi selon le réglage', () => {
    const a = agence(), w = a._w;
    const orga = { decimales: 1, valeurs: { [w]: { DEA: '2' } } };
    expect(valeur(orga, a, w, 'DEA')).toBe(2);
    const t = tableauPeriode(a, orga, PERIODES_CONGES[0]);
    const l = t.lignes.find((x) => x.week === w);
    expect(l.valeurs).toEqual([2, arrondi(2.5 / 3.5, 1), arrondi(2.5 * 0.5 / 3.5, 1)]);
    expect(fmt(0.714, 1)).toBe('0,7'); expect(fmt(0.714, 0)).toBe('1');
    expect(tableauPeriode(a, {}, PERIODES_CONGES[0]).dec).toBe(0);
  });
  it('note de service : date de réponse et tableau ; Excel une feuille par période', () => {
    const a = agence(); const orga = { dates: { ete: '2027-03-15' } };
    const h = htmlNote(a, orga, PERIODES_CONGES[0], 'LAVAL');
    expect(h).toMatch(/Congés d'été 2027 · LAVAL/); expect(h).toMatch(/lundi 15 mars 2027/); expect(h).toMatch(/<table/);
    expect(classeurConges(a, orga, 'LAVAL').feuilles.map((f) => f.nom)).toEqual(['Congés d\'été', 'Congés d\'hiver', 'Congés de printemps']);
  });
  it('semaine avec jour férié : 6 jours moins les fériés (14 juillet 2027 un mercredi)', () => {
    const a = agence();
    const w = semaines(a).find((s) => s.debut.month === 6 && s.debut.day <= 14 && s.fin.day >= 14).week;
    expect(joursOuvrables(a, w)).toBe(5);
    a.presence[w] = { cp: 15, other: 0 };
    expect(salariesEnConge(a, w)).toBeCloseTo(3, 6);
    expect(joursOuvrables(a, a._w)).toBe(6);
  });
});

describe('Note de service', () => {
  it('exemple : champs remplacés automatiquement (agence, période, date limite) et tableau entre introduction et consignes', async () => {
    const { exempleNote, htmlNote: h, texteNote: t, PERIODES_CONGES: P } = await import('./organisationConges.js');
    const a = agence();
    const orga = { dates: { ete: '2027-03-15' }, notes: { ete: exempleNote(P[0], 'DUPONT Marie') } };
    const html = h(a, orga, P[0], 'LAVAL', new Date(2027, 1, 1));
    expect(html).toMatch(/NOTE DE SERVICE/);
    expect(html).toMatch(/Objet :<\/b> Organisation des départs en congés d'été 2027/);
    expect(html).toMatch(/personnel roulant de l'agence LAVAL/);
    expect(html).toMatch(/au plus tard le lundi 15 mars 2027/);
    expect(html).toMatch(/Fait à LAVAL, le 1 février 2027/);
    expect(html).not.toMatch(/\[/);
    expect(html.indexOf('<table')).toBeGreaterThan(html.indexOf('Afin d'));
    expect(html.indexOf('<table')).toBeLessThan(html.indexOf('ordre des départs'));
    expect(t(a, orga, P[0], 'LAVAL')).toMatch(/^NOTE DE SERVICE[\s\S]*Semaine\tDates[\s\S]*DUPONT Marie/);
  });
});
