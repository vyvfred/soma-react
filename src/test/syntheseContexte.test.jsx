// @vitest-environment jsdom
import { it, vi, expect } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { agenceReference } from '../domain/__fixtures__/agenceReference.js';

let A = null, ROLE = 'dg';
vi.mock('../context/BudgetContext.jsx', () => ({ useBudget: () => ({ agency: A, loading: false, error: null, agenceNom: 'LAVAL' }) }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ profile: { role: ROLE } }) }));
vi.mock('../lib/reperesApi.js', () => ({ chargerReperes: async () => ({}) }));
import SyntheseScreen from '../components/screens/SyntheseScreen.jsx';

it('Synthèse : perspectives & contexte 2027 du REX affichées en haut', () => {
  cleanup(); A = agenceReference(); A.name = 'LAVAL'; A.perspectives = 'Ouverture d’un second site en mars.\nDépart en retraite de deux DEA.';
  const q = render(<SyntheseScreen />);
  const b = q.getByTestId('synthese-contexte');
  expect(b.textContent).toMatch(/1\. Perspectives & contexte 2027 · rédigé par le REX/);
  expect(b.textContent).toMatch(/second site en mars/);
  expect(b.compareDocumentPosition(q.getByTestId('synthese-vue')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
it('Synthèse : « Non rédigé » si le REX n’a rien écrit', () => {
  cleanup(); A = agenceReference(); A.name = 'LAVAL'; A.perspectives = '';
  expect(render(<SyntheseScreen />).getByTestId('synthese-contexte').textContent).toMatch(/Non rédigé/);
});
