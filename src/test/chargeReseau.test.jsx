// @vitest-environment jsdom
import { it, vi, expect } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { lireValeurCharge, valeurChargeTexte } from '../domain/classeurCharges.js';

const P = 'Crédit bail et location véhicules';
const ecrits = [];
const budget = (statut, x) => ({ statut, data: { versions: { v1: { rex: { [P]: x } }, v2: { rex: { [P]: x } } }, meta: { activeVersion: 'v1', submittedVersion: 'v1' } } });
vi.mock('../lib/budgetApi.js', () => ({
  loadBudgetsBruts: async () => [
    { agence: 'LAVAL', ...budget('soumis', { mode: 'annual', annual: 40000, allocationKey: 'monthly12' }) },
    { agence: 'ANGERS', ...budget('brouillon', { mode: 'pct', pct: 2.5 }) },
    { agence: 'TOURS', ...budget('brouillon', { mode: 'annual', annual: 30000, saisieREX: true }) }
  ],
  ecrireChargesImportees: async (noms, lignes, appliquer) => { ecrits.push({ noms, lignes, appliquer }); return { ok: noms, ko: [] }; }
}));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ profile: { role: 'cg', nom: 'RAUTURIER Florent' } }) }));
import ChargeReseauCard from '../components/ChargeReseauCard.jsx';

it('lecture des valeurs : annuel, prorata CA, % du CA, erreur', () => {
  expect(lireValeurCharge('48 000', P)).toEqual({ ligne: { mode: 'annual', annual: 48000, allocationKey: 'monthly12' } });
  expect(lireValeurCharge('48000 prorata CA', P)).toEqual({ ligne: { mode: 'annual', annual: 48000, allocationKey: 'ca' } });
  expect(lireValeurCharge('3,2 %', P)).toEqual({ ligne: { mode: 'pct', pct: 3.2 } });
  expect(lireValeurCharge('', P)).toBe(null);
  expect(lireValeurCharge('abc', P).erreur).toMatch(/illisible/);
  expect(valeurChargeTexte({ mode: 'pct', pct: 2.5 })).toBe('2,5 %');
});

it('tout le réseau : valeurs actuelles, saisie, enregistrement de toutes les versions', async () => {
  cleanup(); vi.spyOn(window, 'confirm').mockReturnValue(true);
  const q = render(<ChargeReseauCard />);
  fireEvent.change(q.getByTestId('charge-reseau-poste'), { target: { value: P } });
  await waitFor(() => q.getByTestId('charge-reseau-LAVAL'));
  expect(q.getByTestId('charge-reseau-LAVAL').textContent).toMatch(/40000/);
  expect(q.getByTestId('charge-reseau-TOURS').textContent).toMatch(/saisi par le REX/);
  fireEvent.change(q.getByTestId('charge-reseau-val-LAVAL'), { target: { value: '48000' } });
  fireEvent.change(q.getByTestId('charge-reseau-val-ANGERS'), { target: { value: '3 %' } });
  fireEvent.click(q.getByTestId('charge-reseau-enregistrer'));
  await waitFor(() => expect(ecrits.length).toBe(1));
  expect(ecrits[0].noms).toEqual(['ANGERS', 'LAVAL'].sort((a, b) => ecrits[0].noms.indexOf(a) - ecrits[0].noms.indexOf(b)));
  expect(ecrits[0].lignes.LAVAL[P]).toEqual({ mode: 'annual', annual: 48000, allocationKey: 'monthly12' });
  const d = ecrits[0].appliquer(budget('soumis', { mode: 'annual', annual: 40000, allocationKey: 'monthly12' }).data, ecrits[0].lignes.LAVAL).data;
  expect(d.versions.v1.rex[P].annual).toBe(48000); expect(d.versions.v2.rex[P].annual).toBe(48000);
  expect(window.confirm.mock.calls[0][0]).toMatch(/LAVAL/);
});
