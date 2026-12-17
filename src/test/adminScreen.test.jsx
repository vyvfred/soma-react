// @vitest-environment jsdom
import { it, vi, expect, beforeEach } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import { alertesAdmin, etapeBudget, depuis } from '../domain/adminInsight.js';
import { agencesOps } from '../config/agences.js';

const appels = [];
const USERS = [
  { id: 'a', nom: 'CAVE Frederic', email: 'f@x.fr', role: 'admin', roles_supp: [], roles_consultatifs: [] },
  { id: 'r1', nom: 'MARQUES Sabrina', email: 's@x.fr', role: 'rex', agence: 'THYEZ', agences_supp: ['TAXI PLUS'], roles_supp: [], roles_consultatifs: [] },
  { id: 'b', nom: 'SAUVAGE Bruno', email: 'b@x.fr', role: 'df', signataire_codir: true, roles_supp: [], roles_consultatifs: [] },
  { id: 'fab', nom: 'VARANGE Fabien', email: 'fv@x.fr', role: 'rex', agence: 'LAVAL', roles_supp: ['dg', 'cg'], roles_consultatifs: ['dg', 'cg'] },
  { id: 'd1', nom: 'DR Ouest', email: 'd@x.fr', role: 'dr', region_id: 9 }
];
vi.mock('../lib/adminApi.js', () => ({
  loadAdminData: async () => ({
    users: USERS, connexions: { a: '2026-12-16T10:00:00Z', r1: '2026-12-10T10:00:00Z', b: null, fab: '2026-12-01T00:00:00Z', d1: null },
    agMap: { LAVAL: 1 }, regions: [],
    budgets: [{ id: 'bt', agence: 'THYEZ', statut: 'valide_dr', targetCA: 1000000, maj: '2026-12-15T00:00:00Z' }, { id: 'bl', agence: 'LAVAL', statut: 'complement_dr', targetCA: 0 }]
  }),
  createAccount: async (x) => { appels.push(['create', x]); return { ok: true, message: 'ok' }; },
  idParEmail: async () => 'nouvel-id',
  updateProfil: async (id, patch) => { appels.push(['update', id, patch]); },
  forceStatut: async (id, s) => { appels.push(['statut', id, s]); },
  resetPassword: async (e) => { appels.push(['mdp', e]); },
  deleteProfile: async (id) => { appels.push(['suppr', id]); }
}));
const simuler = vi.fn();
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ profile: { id: 'a', role: 'admin' }, vraiProfil: { id: 'a', role: 'admin' }, simuler }) }));
const nav = vi.fn();
vi.mock('../context/NavContext.jsx', () => ({ useNav: () => nav }));

const { default: AdminScreen } = await import('../components/screens/AdminScreen.jsx');
const attendre = () => act(() => new Promise((r) => setTimeout(r, 20)));
async function ouvrir() { const r = render(<AdminScreen />); await attendre(); return r; }
beforeEach(() => { cleanup(); appels.length = 0; nav.mockClear(); simuler.mockClear(); });

it('logique : étapes du circuit et dernière connexion', () => {
  expect(etapeBudget(null)).toBe(0); expect(etapeBudget('brouillon')).toBe(1); expect(etapeBudget('refuse_dr')).toBe(2);
  expect(etapeBudget('valide_dr')).toBe(3); expect(etapeBudget('soumis_dg')).toBe(4); expect(etapeBudget('valide')).toBe(5);
  expect(depuis(null)).toBe('Jamais connecté');
  expect(depuis('2026-12-14T12:00:00Z', Date.parse('2026-12-17T12:00:00Z'))).toBe('Connecté il y a 3 j');
});

it('logique : points à régler', () => {
  const a = alertesAdmin({ users: USERS, connexions: { a: 'x', r1: 'x', fab: 'x' }, budgets: [{ agence: 'LAVAL', statut: 'complement_dr' }], agMap: { LAVAL: 1 } });
  const cles = a.map((x) => x.cle);
  expect(cles).toEqual(expect.arrayContaining(['sans-rex', 'sans-dr', 'dr-sans-agence', 'jamais', 'bloques', 'pas-commence']));
  expect(cles).not.toContain('signataire');
  expect(a.find((x) => x.cle === 'sans-rex').liste).not.toContain('THYEZ');
  expect(a.find((x) => x.cle === 'sans-rex').liste).not.toContain('TAXI PLUS');
  expect(a.find((x) => x.cle === 'jamais').liste).toEqual(['SAUVAGE Bruno', 'DR Ouest']);
  expect(a.find((x) => x.cle === 'sans-rex').liste.length).toBe(agencesOps().length - 3);
});

it('la liste se filtre et se recherche, la fiche n\'enregistre qu\'au clic', async () => {
  const r = await ouvrir();
  expect(r.getByTestId('a-regler').textContent).toMatch(/jamais connecté/);
  fireEvent.click(r.getByTestId('filtre-jamais'));
  expect(r.queryByTestId('personne-s@x.fr')).toBeNull();
  expect(r.getByTestId('personne-b@x.fr')).toBeTruthy();
  fireEvent.click(r.getByTestId('filtre-tous'));
  fireEvent.change(r.getByTestId('recherche-personne'), { target: { value: 'taxi plus' } });
  expect(r.getByTestId('personne-s@x.fr')).toBeTruthy();
  expect(r.queryByTestId('personne-b@x.fr')).toBeNull();

  fireEvent.click(r.getByTestId('personne-s@x.fr'));
  expect(r.getByTestId('enregistrer-fiche').disabled).toBe(true);
  fireEvent.change(r.getByTestId('champ-fonction'), { target: { value: 'REX Haute-Savoie' } });
  fireEvent.click(r.getByTestId('extra-dr-consult'));
  expect(appels.length).toBe(0); // rien n'est parti avant « Enregistrer »
  await act(async () => { fireEvent.click(r.getByTestId('enregistrer-fiche')); });
  const [, id, patch] = appels.find((a) => a[0] === 'update');
  expect(id).toBe('r1');
  expect(patch).toMatchObject({ fonction: 'REX Haute-Savoie', role: 'rex', agence: 'THYEZ', agences_supp: ['TAXI PLUS'], roles_supp: ['dr'], roles_consultatifs: ['dr'], signataire_codir: false });
});

it('les rôles consultatifs existants sont conservés tels quels', async () => {
  const r = await ouvrir();
  fireEvent.click(r.getByTestId('personne-fv@x.fr'));
  expect(r.getByTestId('extra-dg-consult').className).toBe('on');
  fireEvent.change(r.getByTestId('champ-fonction'), { target: { value: 'Testeur' } });
  await act(async () => { fireEvent.click(r.getByTestId('enregistrer-fiche')); });
  const patch = appels.find((a) => a[0] === 'update')[2];
  expect(patch.roles_supp.sort()).toEqual(['cg', 'dg']);
  expect(patch.roles_consultatifs.sort()).toEqual(['cg', 'dg']);
});

it('création guidée : rôle, agence obligatoire pour un REX, lien de mot de passe envoyé', async () => {
  const r = await ouvrir();
  fireEvent.click(r.getByTestId('nouvelle-personne'));
  fireEvent.change(r.getByTestId('champ-nom'), { target: { value: 'DUPONT Marie' } });
  fireEvent.change(r.getByTestId('champ-email'), { target: { value: 'Marie.Dupont@vyv-ambulance.com' } });
  await act(async () => { fireEvent.click(r.getByTestId('enregistrer-fiche')); });
  expect(appels.length).toBe(0);
  expect(r.container.textContent).toMatch(/Choisissez l'agence/);
  fireEvent.change(r.getByTestId('champ-agence'), { target: { value: 'NANTES' } });
  await act(async () => { fireEvent.click(r.getByTestId('enregistrer-fiche')); });
  expect(appels[0]).toEqual(['create', { nom: 'DUPONT Marie', email: 'marie.dupont@vyv-ambulance.com', role: 'rex', agence: 'NANTES', consultation: false }]);
  expect(appels.find((a) => a[0] === 'update')[1]).toBe('nouvel-id');
  expect(appels.find((a) => a[0] === 'mdp')[1]).toBe('marie.dupont@vyv-ambulance.com');
});

it('suppression : il faut retaper le nom ; son propre compte ne peut être ni supprimé ni changé de rôle', async () => {
  const r = await ouvrir();
  fireEvent.click(r.getByTestId('personne-b@x.fr'));
  fireEvent.click(r.getByTestId('action-suppr'));
  expect(r.getByTestId('confirmer-suppr').disabled).toBe(true);
  fireEvent.change(r.getByTestId('saisie-suppr'), { target: { value: 'sauvage bruno' } });
  await act(async () => { fireEvent.click(r.getByTestId('confirmer-suppr')); });
  expect(appels).toContainEqual(['suppr', 'b']);
  cleanup();
  const r2 = await ouvrir();
  fireEvent.click(r2.getByTestId('personne-f@x.fr'));
  expect(r2.queryByTestId('action-suppr')).toBeNull();
  expect(r2.queryByTestId('changer-role')).toBeNull();
  expect(r2.queryByTestId('choix-role')).toBeNull();
});

it('budgets : tuiles par étape, statut forcé seulement après confirmation, alerte qui mène au bon filtre', async () => {
  const r = await ouvrir();
  fireEvent.click(r.getByTestId('alerte-bloques'));
  expect(r.getByTestId('tuile-LAVAL')).toBeTruthy();
  expect(r.queryByTestId('tuile-THYEZ')).toBeNull();
  fireEvent.click(r.getByTestId('filtreb-tous'));
  fireEvent.click(r.getByTestId('tuile-THYEZ'));
  fireEvent.change(r.getByTestId('forcer-statut'), { target: { value: 'brouillon' } });
  expect(r.getByTestId('confirmer-statut').disabled).toBe(true);
  fireEvent.click(r.getByText(/Je confirme passer THYEZ/));
  await act(async () => { fireEvent.click(r.getByTestId('confirmer-statut')); });
  expect(appels).toContainEqual(['statut', 'bt', 'brouillon']);
  fireEvent.click(r.getByTestId('alerte-sans-dr'));
  expect(nav).toHaveBeenCalledWith('affectation');
});
