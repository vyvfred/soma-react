/* SOMA — service worker (app installable, déc. 2026)

   Règles :
   - Les données ne sont JAMAIS mises en cache : Supabase et tout autre domaine
     passent directement par le réseau, sans que ce fichier n'y touche.
   - La page (index.html) vient toujours du réseau : une nouvelle version publiée
     est donc prise au prochain rechargement, et la détection de version existante
     (lib/nouvelleVersion.js + bandeau « Recharger ») continue de fonctionner.
   - Seuls les fichiers compilés de /assets/ (noms uniques à chaque publication,
     donc jamais périmés) et l'icône de l'écran hors connexion sont gardés. Ils servent aussi à un onglet
     resté ouvert sur l'ancienne version.
   - Sans réseau, on affiche un écran « Hors connexion » au lieu d'une page blanche. */

const CACHE = 'soma-fichiers-v1';
const MAX_FICHIERS = 120;
const BASE = new URL('./', self.registration.scope).pathname; // '/' (Netlify) ou '/soma-react/' (GitHub Pages)

const PAGE_HORS_LIGNE = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>SOMA — hors connexion</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F3F5F9;
font-family:system-ui,sans-serif;color:#151827;text-align:center;padding:24px;box-sizing:border-box}
.c{max-width:380px}img{width:84px;height:84px;border-radius:18px}h1{font-size:20px;margin:16px 0 8px}
p{color:#454B63;line-height:1.5;margin:0 0 20px}button{background:#022C5B;color:#fff;border:0;border-radius:10px;
padding:11px 22px;font-size:15px;cursor:pointer}</style></head><body><div class="c">
<img src="${BASE}soma-192.png" alt=""><h1>Pas de connexion internet</h1>
<p>SOMA a besoin d'internet pour lire et enregistrer les budgets. Vos saisies déjà enregistrées sont conservées.</p>
<button onclick="location.reload()">Réessayer</button></div>
<script>addEventListener('online',function(){location.reload()})</script></body></html>`;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll([BASE + 'soma-192.png', BASE + 'manifest.webmanifest']).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith('soma-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

async function limiter(cache) {
  const cles = await cache.keys();
  for (let i = 0; i < cles.length - MAX_FICHIERS; i++) await cache.delete(cles[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, polices… : réseau direct
  if (!url.pathname.startsWith(BASE)) return;

  // Pages : toujours le réseau ; écran hors connexion si le réseau ne répond pas
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).catch(() => new Response(PAGE_HORS_LIGNE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
    );
    return;
  }

  // Fichiers compilés (nom unique par version) et icônes : cache d'abord
  const statique = url.pathname.startsWith(BASE + 'assets/') || url.pathname === BASE + 'soma-192.png';
  if (!statique || url.search) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const deja = await cache.match(req);
      if (deja) return deja;
      const rep = await fetch(req);
      if (rep.ok && rep.type === 'basic') {
        cache.put(req, rep.clone()).then(() => limiter(cache)).catch(() => {});
      }
      return rep;
    })
  );
});
