// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { useTri, ThTri } from '../components/Tri.jsx';
import { comparaisonsLignes, LIGNES_TDB, LIGNES_COMPARAISON } from '../domain/reperes.js';
import { evolutionReseau, INDICATEURS_EVOLUTION } from '../domain/evolution2027.js';
import { agenceReference } from '../domain/__fixtures__/agenceReference.js';

function Table({ rows }) {
  const t = useTri();
  return <table><thead><tr><ThTri t={t} cle="nom" texte>Agence</ThTri><ThTri t={t} cle="v">Valeur</ThTri></tr></thead>
    <tbody>{t.trier(rows, (r, c) => r[c]).map((r) => <tr key={r.nom}><td data-testid="ligne">{r.nom}</td></tr>)}</tbody></table>;
}
const ordre = (q) => q.getAllByTestId('ligne').map((x) => x.textContent).join(',');

it('tri : du plus élevé au plus faible, puis l’inverse ; valeurs vides en bas', () => {
  cleanup();
  const q = render(<Table rows={[{ nom: 'B', v: 2 }, { nom: 'A', v: null }, { nom: 'C', v: 5 }, { nom: 'D', v: -1 }]} />);
  fireEvent.click(q.getByTestId('tri-v')); expect(ordre(q)).toBe('C,B,D,A');
  fireEvent.click(q.getByTestId('tri-v')); expect(ordre(q)).toBe('D,B,C,A');
  fireEvent.click(q.getByTestId('tri-nom')); expect(ordre(q)).toBe('A,B,C,D');
});

it('comparaison complète : les 43 lignes du tableau de bord, jusqu’au résultat net', () => {
  const a = agenceReference();
  expect(LIGNES_TDB.length).toBe(43);
  const c = comparaisonsLignes(a, null, null, true);
  expect(c.length).toBe(43); expect(c[c.length - 1].label).toBe('RESULTAT NET');
  expect(c.find((l) => l.label === "Chiffre d'affaires").r2027).toBeCloseTo(100, 6);
  expect(comparaisonsLignes(a, null, null).length).toBe(LIGNES_COMPARAISON.length);
});

it('évolution : résultat d’exploitation en valeur et en % du CA (écart en points)', () => {
  expect(INDICATEURS_EVOLUTION.map((i) => i.cle)).toEqual(['ca', 'ms', 'txr', 'ebe', 'rex', 'rexpct']);
  const a = agenceReference(); a.name = 'LAVAL';
  const ev = evolutionReseau({ LAVAL: { statut: 'soumis', data: a } }, {}, [{ nom: 'LAVAL' }]);
  const l = ev.lignes[0];
  expect(l.rex.v27).toBeTypeOf('number');
  expect(l.rexpct.v27).toBeCloseTo(l.rex.v27 / l.ca.v27 * 100, 6);
  expect(l.rexpct.pct).toBe(null);
});
