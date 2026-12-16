// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { estErreurVersion, signalerNouvelleVersion } from '../lib/nouvelleVersion.js';
import BandeauNouvelleVersion from '../components/BandeauNouvelleVersion.jsx';

it('reconnaît un fichier de l\'ancienne version introuvable', () => {
  expect(estErreurVersion(new TypeError('Failed to fetch dynamically imported module: https://x/assets/exportExcel-2LrsDAvB.js'))).toBe(true);
  expect(estErreurVersion(new TypeError('Importing a module script failed.'))).toBe(true);
  expect(estErreurVersion(new Error('vide'))).toBe(false);
});

it('bandeau affiché quand une nouvelle version est signalée', () => {
  cleanup();
  const q = render(<BandeauNouvelleVersion />);
  expect(q.queryByTestId('nouvelle-version')).toBe(null);
  act(() => signalerNouvelleVersion());
  expect(q.getByTestId('nouvelle-version').textContent).toMatch(/nouvelle version de SOMA/);
});
