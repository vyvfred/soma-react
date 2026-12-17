import { it, expect } from 'vitest';
import { lignesAccueil } from '../components/RevueAccueil.jsx';

it('une ligne par agence de la revue, valeurs reprises de l\'évolution 2027', () => {
  const ev = { lignes: [
    { nom: 'ANGERS', statut: 'Soumis', ca: { v27: 1000000, pct: 4.2, provisoire: true }, rexpct: { v27: 6.5 } },
    { nom: 'LAVAL', vide: true, statut: 'non commencé' },
  ] };
  const l = lignesAccueil(ev, ['ANGERS', 'LAVAL', 'TOURS']);
  expect(l.map((r) => r.nom)).toEqual(['ANGERS', 'LAVAL', 'TOURS']);
  expect(l[0]).toMatchObject({ ca: 1000000, rexpct: 6.5, evol: 4.2, provisoire: true });
  expect(l[1]).toMatchObject({ ca: null, rexpct: null, evol: null, statut: 'non commencé' });
  expect(l[2].ca).toBe(null);
});
