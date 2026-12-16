// Nouvelle version publiée pendant qu'un onglet SOMA est ouvert (déc. 2026).
// Chaque publication renomme les fichiers chargés à la demande (export Excel, import…) : un onglet resté ouvert
// sur l'ancienne version ne les trouve plus et l'action échoue. On le détecte et on propose de recharger la page.
const EVT = 'soma:nouvelle-version';

export function estErreurVersion(e) {
  const t = String((e && (e.message || e)) || '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload|Failed to fetch dynamically|is not a valid JavaScript MIME type/i.test(t);
}
export function signalerNouvelleVersion() {
  try { window.dispatchEvent(new CustomEvent(EVT)); } catch (e) { /* */ }
}
export function surNouvelleVersion(f) {
  window.addEventListener(EVT, f);
  return () => window.removeEventListener(EVT, f);
}

// Script principal de la page ouverte, et celui de la version en ligne
const scriptPrincipal = (doc) => { const s = doc.querySelector('script[type="module"][src]'); return s ? s.getAttribute('src') : null; };
export async function versionEnLigneDifferente(base) {
  const ici = scriptPrincipal(document);
  if (!ici) return false;
  const r = await fetch((base || '/') + 'index.html?v=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) return false;
  const html = await r.text();
  const m = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/);
  return !!(m && m[1] !== ici);
}

let installe = false;
export function installerDetectionVersion(base) {
  if (installe || typeof window === 'undefined') return; installe = true;
  // Vite signale lui-même l'échec de chargement d'un fichier à la demande
  window.addEventListener('vite:preloadError', (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); signalerNouvelleVersion(); });
  if (!import.meta.env.PROD) return;
  const verifier = () => { versionEnLigneDifferente(base).then((d) => { if (d) signalerNouvelleVersion(); }).catch(() => {}); };
  setInterval(verifier, 5 * 60 * 1000); // toutes les 5 minutes
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier(); }); // retour sur l'onglet
}
