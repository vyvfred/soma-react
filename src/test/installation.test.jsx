// @vitest-environment jsdom
import { it, expect, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import BoutonInstaller from '../components/BoutonInstaller.jsx';
import { installerPwa, modeInstallation } from '../lib/pwa.js';

const UA = navigator.userAgent;
const setUA = (ua) => Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
afterEach(() => { cleanup(); setUA(UA); });
installerPwa('/');

it('ne montre rien sur un navigateur qui ne sait pas installer', () => {
  const r = render(<BoutonInstaller />);
  expect(r.queryByTestId('btn-installer')).toBeNull();
});

it('iPhone : bouton puis marche à suivre Safari', () => {
  setUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1');
  const r = render(<BoutonInstaller />);
  fireEvent.click(r.getByTestId('btn-installer'));
  expect(r.getByTestId('aide-installation').textContent).toMatch(/Sur l'écran d'accueil/);
});

it('PC / Android : le bouton lance l\'installation proposée par Chrome ou Edge, puis disparaît', async () => {
  const r = render(<BoutonInstaller />);
  expect(r.queryByTestId('btn-installer')).toBeNull();
  const ev = new Event('beforeinstallprompt', { cancelable: true });
  ev.prompt = vi.fn(async () => {});
  ev.userChoice = Promise.resolve({ outcome: 'accepted' });
  act(() => { window.dispatchEvent(ev); });
  expect(ev.defaultPrevented).toBe(true);
  expect(modeInstallation()).toBe('invite');
  await act(async () => { fireEvent.click(r.getByTestId('btn-installer')); });
  expect(ev.prompt).toHaveBeenCalledOnce();
  expect(r.queryByTestId('btn-installer')).toBeNull();
});
