// @vitest-environment jsdom
import { it, vi, expect, beforeEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { agenceReference } from '../domain/__fixtures__/agenceReference.js';
let base;
const profil = vi.hoisted(() => ({ role: 'cg', nom: 'RAUTURIER Florent' }));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ profile: profil }) }));
vi.mock('../lib/budgetApi.js', () => ({
  loadBudgetsBruts: async () => JSON.parse(JSON.stringify(base)),
  transformerBudgets: async (noms, f) => { const ok = []; noms.forEach((n) => { const b = base.find((x) => x.agence === n), r = f(b); if (r) { b.data = r.data; b.statut = r.statut; ok.push(n); } }); return { ok, ko: [], inchanges: [] }; }
}));
import Carte from '../components/LignesMSReseauCard.jsx';
beforeEach(() => {
  cleanup(); profil.role = 'cg';
  const d = () => JSON.parse(JSON.stringify({ versions: { v1: agenceReference() }, meta: { activeVersion: 'v1', submittedVersion: 'v1' }, validation: { statut: 'valide', etage: 3, decisions: {}, historique: [{ type: 'soumission', date: '2026-12-01' }] } }));
  base = [{ id: 1, agence: 'LAVAL', statut: 'valide_pdg', data: d() }, { id: 2, agence: 'ANGERS', statut: 'brouillon', data: { versions: { v1: d().versions.v1 }, meta: { activeVersion: 'v1' } } }];
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
it('parcours complet : créer, voir l\'effet, appliquer, soumettre à nouveau, supprimer', async () => {
  const q = render(<Carte />);
  fireEvent.click(await q.findByTestId('lignes-ms-nouvelle'));
  fireEvent.click(q.getByTestId('lignes-ms-effet'));
  expect(q.getByTestId('lignes-ms-msg').textContent).toMatch(/nom/);
  fireEvent.change(q.getByTestId('lignes-ms-nom'), { target: { value: 'Prime' } });
  fireEvent.change(q.getByTestId('lignes-ms-commun'), { target: { value: '1 500,50' } });
  fireEvent.change(q.getByTestId('lignes-ms-val-ANGERS'), { target: { value: '200' } });
  fireEvent.click(q.getByTestId('lignes-ms-effet'));
  await q.findByTestId('lignes-ms-apercu');
  expect(q.getByTestId('apercu-LAVAL').textContent).toMatch(/→ Brouillon/);
  expect(q.getByTestId('apercu-ANGERS').textContent).not.toMatch(/→ Brouillon/);
  expect(base[0].statut).toBe('valide_pdg'); // l'aperçu n'écrit rien
  fireEvent.click(q.getByTestId('lignes-ms-appliquer'));
  await q.findByTestId('lignes-ms-attente');
  expect(base[0].statut).toBe('brouillon');
  expect(base[0].data.versions.v1.lignesMSPlus[0]).toMatchObject({ nom: 'Prime', mode: 'fixe', montant: 1500.5 });
  expect(base[1].data.versions.v1.lignesMSPlus[0].montant).toBe(200);
  await waitFor(() => expect(q.getByTestId('resoumettre-tout').disabled).toBe(false));
  fireEvent.click(q.getByTestId('resoumettre-tout'));
  await waitFor(() => expect(base[0].statut).toBe('soumis_dr'));
  await waitFor(() => expect(q.queryByTestId('lignes-ms-attente')).toBe(null));
  await waitFor(() => expect(q.getByText('Supprimer').disabled).toBe(false));
  fireEvent.click(q.getByText('Supprimer'));
  await q.findByTestId('lignes-ms-apercu');
  fireEvent.click(q.getByTestId('lignes-ms-appliquer'));
  await waitFor(() => expect(base[0].data.versions.v1.lignesMSPlus).toEqual([]));
});
it('invisible pour un REX', () => { profil.role = 'rex'; expect(render(<Carte />).container.textContent).toBe(''); });
