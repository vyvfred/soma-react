// @vitest-environment jsdom
import { it, vi, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { agency } from '../domain/calculations.js';
const mk = (n) => { const a = agency(n); a.histCA = 1000000; return { statut: 'brouillon', data: a, updatedAt: new Date().toISOString() }; };
vi.mock('../lib/budgetApi.js', () => ({
  loadNetworkBudgets: async () => ({ LAVAL: mk('LAVAL'), 'TAXI PLUS': mk('TAXI PLUS'), SIEGE: mk('SIEGE') }),
  loadAgencesRegion: async () => null,
  loadBudgetsForValidation: async () => ({ budgets: [{ agence: 'LAVAL', statut: 'soumis_dr', data: mk('LAVAL').data, updated_at: new Date().toISOString() }, { agence: 'TAXI PLUS', statut: 'brouillon', data: mk('TAXI PLUS').data, updated_at: new Date().toISOString() }] }),
  loadAffectationData: async () => null,
}));
vi.mock('../lib/reperesApi.js', () => ({ chargerReperes: async () => ({}) }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ profile: { role: 'cg', id: 'x' } }) }));
vi.mock('../context/NavContext.jsx', () => ({ useNav: () => ({ go: () => {} }) }));
vi.mock('../components/DossierOmnisian.jsx', () => ({ default: () => null }));
import ConsolidationScreen from '../components/screens/ConsolidationScreen.jsx';
for (const soc of ['VYV', 'TAXI_PLUS']) it('rendu ' + soc, async () => {
  localStorage.setItem('soma.societe', soc);
  const errs = []; const orig = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 400)); };
  const { container } = render(<ConsolidationScreen />);
  await waitFor(() => expect(container.textContent).not.toMatch(/Chargement/), { timeout: 8000 });
  console.error = orig;
  expect(errs).toEqual([]); expect(container.textContent.length).toBeGreaterThan(100);
  
}, 20000);
import EvolutionScreen from '../components/screens/EvolutionScreen.jsx';
import AuteursScreen from '../components/screens/AuteursScreen.jsx';
import SuiviValidationScreen from '../components/screens/SuiviValidationScreen.jsx';
for (const [nom, C] of [['evolution', EvolutionScreen], ['auteurs', AuteursScreen], ['suivi', SuiviValidationScreen]]) for (const soc of ['VYV', 'TAXI_PLUS']) it(nom + ' ' + soc, async () => {
  localStorage.setItem('soma.societe', soc);
  const errs = []; const orig = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 300)); };
  let container; try { ({ container } = render(<C />)); await new Promise((r) => setTimeout(r, 1500)); } finally { console.error = orig; }
  expect(errs).toEqual([]); expect(container.textContent.length).toBeGreaterThan(100);
  
}, 20000);
import { fireEvent, cleanup } from '@testing-library/react';
it('évolution : le ⓘ ouvre la méthode de calcul', async () => {
  cleanup();
  localStorage.setItem('soma.societe', 'VYV');
  const { container, findByTestId, findAllByTestId } = render(<EvolutionScreen />);
  const boutons = await findAllByTestId('evol-info-ms', {}, { timeout: 5000 });
  expect(boutons.length).toBe(2);
  fireEvent.click(boutons[1]);
  const p = await findByTestId('evol-methode');
  expect(p.textContent).toMatch(/Charges de personnel/);
  expect(p.textContent).toMatch(/Écart = 2027 − 2026/);
  expect(container.textContent.length).toBeGreaterThan(100);
}, 20000);
