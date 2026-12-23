import { it, vi, expect } from 'vitest';
// Base simulée : une ligne, un verrou sur updated_at, et des droits
const db = vi.hoisted(() => ({ row: null, droit: true, concurrence: 0, bi: [], maj: [] }));
vi.mock('./biApi.js', () => ({ majBIAgence: async (n) => { db.bi.push(n); } }));
vi.mock('./supabase.js', () => ({ ecrire: (x) => x, sb: { from: () => {
  const f = {}; let patch = null;
  const q = { select: () => (patch ? Promise.resolve(fin()) : q), update: (p) => { patch = p; return q; }, eq: (k, v) => { f[k] = v; return q; }, is: () => q,
    maybeSingle: async () => { const data = JSON.parse(JSON.stringify(db.row)); if (db.concurrence-- > 0) db.row.updated_at += 'x'; return { data }; } };
  const fin = () => { if (!db.droit || f.updated_at !== db.row.updated_at) return { data: [] }; Object.assign(db.row, patch); db.maj.push(patch); return { data: [{ id: 1 }] }; };
  return q;
} } }));
import { transformerBudgets } from './budgetApi.js';
const init = (x) => Object.assign(db, { row: { id: 1, agence: 'LAVAL', statut: 'valide_pdg', data: { n: 0 }, updated_at: 'a' }, droit: true, concurrence: 0, bi: [], maj: [] }, x);
const f = (b) => ({ data: { n: b.data.n + 1 }, statut: 'brouillon' });

it('écrit données et statut ensemble, puis met la BI à jour', async () => {
  init(); expect((await transformerBudgets(['LAVAL'], f)).ok).toEqual(['LAVAL']);
  expect(db.maj).toHaveLength(1); expect(db.maj[0]).toMatchObject({ data: { n: 1 }, statut: 'brouillon' }); expect(db.bi).toEqual(['LAVAL']);
});
it('budget enregistré par un autre entre-temps : relu puis écrit', async () => {
  init({ concurrence: 1 }); expect((await transformerBudgets(['LAVAL'], f)).ok).toEqual(['LAVAL']); expect(db.row.data.n).toBe(1);
});
it('droit refusé : signalé, rien d\'écrit', async () => {
  init({ droit: false }); const r = await transformerBudgets(['LAVAL'], f);
  expect(r.ok).toEqual([]); expect(r.ko[0]).toMatch(/LAVAL.*refusé/); expect(db.row.statut).toBe('valide_pdg'); expect(db.bi).toEqual([]);
});
it('rien à changer : rien d\'écrit', async () => { init(); expect((await transformerBudgets(['LAVAL'], () => null)).inchanges).toEqual(['LAVAL']); expect(db.maj).toEqual([]); });
