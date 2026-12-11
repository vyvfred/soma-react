// @vitest-environment jsdom
import { it, vi, expect } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { agency } from '../domain/calculations.js';
import { donneesSoumission } from '../domain/versions.js';
import { appliquerDecision } from '../domain/validationEngine.js';

let PROFIL = null;
const budget = () => {
  const a = agency('LAVAL');
  const d = donneesSoumission({ versions: { v1: a }, meta: { activeVersion: 'v1' } }, 'v1', 'REX', '2026-12-10T08:00:00Z');
  d.validation = appliquerDecision(d.validation, 'dr', 'valide', 'Bon budget', 'DR Ouest').validation;
  return [{ agence: 'LAVAL', statut: 'soumis', data: d, updated_at: '2026-12-10T09:00:00Z' }];
};
vi.mock('../lib/budgetApi.js', () => ({ loadBudgetsForValidation: async () => ({ budgets: budget(), noRegion: false }), submitDecision: async () => ({ ok: true }), submitCommentaire: async () => ({ ok: true }) }));
vi.mock('../lib/reperesApi.js', () => ({ chargerReperes: async () => ({}) }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ profile: PROFIL }) }));
vi.mock('../context/NavContext.jsx', () => ({ useNav: () => () => {} }));
import ValidationScreen from '../components/screens/ValidationScreen.jsx';

it('signataire : en mon nom ou au nom du CODIR, avis du DR affiché', async () => {
  cleanup(); PROFIL = { role: 'dg', nom: 'BOUIGEON Michael', signataire_codir: true, id: 'm' };
  const { findByTestId, getByTestId, queryByTestId } = render(<ValidationScreen />);
  await findByTestId('val-card-LAVAL', {}, { timeout: 5000 });
  expect(getByTestId('val-avis').textContent).toMatch(/DR Ouest.*Avis favorable/);
  expect(getByTestId('val-ok').textContent).toMatch(/Valider définitivement/);
  expect(queryByTestId('val-comment-codir')).toBe(null);
  fireEvent.click(getByTestId('val-mode-codir'));
  expect(getByTestId('val-comment-codir')).toBeTruthy();
  expect(getByTestId('val-ok').textContent).toMatch(/au nom du CODIR/);
  fireEvent.change(getByTestId('val-comment-codir'), { target: { value: 'Validé en CODIR' } });
  expect(getByTestId('val-ok').disabled).toBe(false);
}, 20000);

it('autre directeur : avis favorable et commentaire libre', async () => {
  cleanup(); PROFIL = { role: 'dg', nom: 'BLANC Jérôme', signataire_codir: false, id: 'j' };
  const { findByTestId, getByTestId, queryByTestId } = render(<ValidationScreen />);
  await findByTestId('val-card-LAVAL', {}, { timeout: 5000 });
  expect(getByTestId('val-ok').textContent).toMatch(/Avis favorable/);
  expect(queryByTestId('val-mode')).toBe(null);
  fireEvent.click(getByTestId('val-commenter'));
  expect(getByTestId('val-commentaire-libre')).toBeTruthy();
}, 20000);
