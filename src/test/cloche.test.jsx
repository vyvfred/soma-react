// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react';

const lues = [];
vi.mock('../lib/notificationsApi.js', () => ({
  chargerNotifications: vi.fn(async () => [
    { id: 2, agence: 'ANGERS', type: 'refus', titre: 'ANGERS : budget refusé', message: 'Refusé par X.', created_at: new Date(Date.now() - 120000).toISOString(), lue_at: null },
    { id: 1, agence: 'LAVAL', type: 'valide', titre: 'LAVAL : budget validé définitivement', message: '', created_at: new Date(Date.now() - 2 * 86400000).toISOString(), lue_at: '2026-12-01' },
  ]),
  marquerLues: vi.fn(async (ids) => { lues.push(...ids); }),
}));
import Cloche, { depuis } from '../components/Cloche.jsx';

it('compteur des non lues, liste, ouverture et « lu »', async () => {
  cleanup();
  const ouvrir = vi.fn();
  const q = render(<Cloche onOuvrir={ouvrir} />);
  await waitFor(() => expect(q.getByTestId('cloche-compteur').textContent).toBe('1'));
  fireEvent.click(q.getByTestId('cloche'));
  expect(q.getByTestId('cloche-liste').textContent).toMatch(/ANGERS : budget refusé.*il y a 2 min.*LAVAL/);
  fireEvent.click(q.getByTestId('notif-2'));
  expect(ouvrir).toHaveBeenCalledWith(expect.objectContaining({ agence: 'ANGERS' }));
  expect(lues).toEqual([2]);
  expect(q.queryByTestId('cloche-compteur')).toBe(null);
});

it('dates relatives', () => {
  const n = Date.parse('2026-12-17T12:00:00Z');
  expect(depuis('2026-12-17T11:59:30Z', n)).toBe("à l'instant");
  expect(depuis('2026-12-17T09:00:00Z', n)).toBe('il y a 3 h');
  expect(depuis('2026-12-16T11:00:00Z', n)).toBe('hier');
});
