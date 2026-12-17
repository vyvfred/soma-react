// SOMA installable comme une application (PC, Android, iPhone) — déc. 2026.
// Enregistre le service worker (public/sw.js) et garde l'invitation d'installation
// proposée par Chrome / Edge pour le bouton « Installer SOMA ».
const EVT = 'soma:installation';
let invitation = null;
let installe = false;

export function estAppInstallee() {
  if (typeof window === 'undefined') return false;
  try {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  } catch (e) { return false; }
}

// 'invite' : Chrome / Edge (PC, Android) proposent l'installation en un clic
// 'ios'    : iPhone / iPad, installation par Partager → Sur l'écran d'accueil
// 'mac'    : Safari sur Mac, Fichier → Ajouter au Dock
// null     : rien à proposer (déjà installée, ou navigateur sans installation)
export function modeInstallation() {
  if (typeof window === 'undefined' || estAppInstallee()) return null;
  if (invitation) return 'invite';
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|EdgA|Edg\//.test(ua);
  if (ios) return 'ios';
  if (safari && /Macintosh/.test(ua)) return 'mac';
  return null;
}

export async function lancerInstallation() {
  if (!invitation) return false;
  const inv = invitation;
  invitation = null;
  try { await inv.prompt(); const r = await inv.userChoice; return !!(r && r.outcome === 'accepted'); }
  catch (e) { return false; }
  finally { signaler(); }
}

function signaler() { try { window.dispatchEvent(new CustomEvent(EVT)); } catch (e) { /* */ } }
export function surChangementInstallation(f) {
  window.addEventListener(EVT, f);
  return () => window.removeEventListener(EVT, f);
}

export function installerPwa(base) {
  if (installe || typeof window === 'undefined') return; installe = true;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitation = e; signaler(); });
  window.addEventListener('appinstalled', () => { invitation = null; signaler(); });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const enregistrer = () => navigator.serviceWorker.register((base || '/') + 'sw.js', { scope: base || '/' }).catch(() => {});
  if (document.readyState === 'complete') enregistrer(); else window.addEventListener('load', enregistrer);
}
