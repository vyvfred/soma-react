// Lancement : npm run test:parcours (≈ 4 min). Non inclus dans npm test.
// @vitest-environment jsdom
// Parcours de bout en bout : chaque profil ouvre chacun de ses écrans, sur une base simulée réaliste
// (budgets à plusieurs statuts, vrai tableau de bord 2026 importé). On relève les erreurs et les affichages
// suspects (NaN, undefined, Infinity, [object Object]).
import { it, vi, expect, beforeAll } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import fs from 'fs';
import { creerBase } from './fakeSupabase.js';

const g = globalThis;
vi.mock('../../lib/supabase.js', () => ({
  get sb() { return g.__SB; },
  ecrire: async (req) => { const r = await req.select('id'); return r.data && r.data.length ? r : { data: [], error: { message: 'refusé' } }; },
  HASH_INITIAL: '', LIEN_RECUPERATION: false, LIEN_EXPIRE: false, URL_APPLI: 'https://x/', SUPABASE_URL: 'x', SUPABASE_PUBLISHABLE_KEY: 'x'
}));
vi.mock('../../context/AuthContext.jsx', () => ({
  useAuth: () => g.__AUTH,
  AuthProvider: ({ children }) => children
}));

import { agenceReference } from '../../domain/__fixtures__/agenceReference.js';
import { donneesSoumission } from '../../domain/versions.js';
import { appliquerDecision } from '../../domain/validationEngine.js';
import { lireTableauDeBord } from '../../domain/reperes.js';
import { AGENCES } from '../../config/agences.js';
import { navForRole } from '../../config/panels.js';

function agence(nom, i) {
  const a = agenceReference(); a.name = nom;
  const e = a.employees; for (let k = 0; k < 18; k++) a.employees.push({ ...e[k % e.length], name: 'Salarié ' + k });
  a.histCA = 1800000 + i * 150000; a.histTXR2026 = 58 + i; a.perspectives = 'Perspectives 2027 de ' + nom + ' : ouverture d\'une ligne de nuit, deux départs en retraite.';
  return a;
}
function ligne(nom, i, statut, avis) {
  const a = agence(nom, i);
  let data = { versions: { v1: a, v2: JSON.parse(JSON.stringify(a)) }, meta: { activeVersion: 'v1' } };
  if (statut !== 'brouillon') {
    data = donneesSoumission(data, 'v1', 'REX ' + nom, '2026-12-01T08:00:00Z');
    if (avis) data.validation = appliquerDecision(data.validation, 'dr', 'valide', 'Avis DR favorable', 'DR Ouest').validation;
    if (statut === 'valide') data.validation = appliquerDecision(data.validation, 'df', 'valide', 'OK', 'Bruno', { signataire: true }).validation;
  }
  return { id: 'b-' + nom, agence: nom, annee: 2027, statut: statut === 'valide' ? 'valide_pdg' : statut, data, updated_at: '2026-12-10T10:00:00Z' };
}

let BASE = null;
beforeAll(async () => {
  const budgets = [ligne('LAVAL', 0, 'soumis', true), ligne('ANGERS', 1, 'brouillon'), ligne('TOURS', 2, 'valide'), ligne('NANTES', 3, 'soumis'), ligne('SIEGE', 4, 'brouillon'), ligne('TAXI PLUS', 5, 'brouillon')];
  const profiles = [{ id: 'dr1', nom: 'DR Ouest', role: 'dr', region_id: 1, email: 'dr@x' }];
  const agences = AGENCES.map((x) => ({ nom: x.nom, region_id: ['LAVAL', 'ANGERS', 'NANTES', 'LE MANS'].includes(x.nom) ? 1 : 2 }));
  BASE = { budgets, profiles, agences, regions: [{ id: 1, nom: 'Ouest' }, { id: 2, nom: 'Est' }], reperes: [] };
  g.__SB = creerBase(BASE).sb;
  // Tableau de bord 2026 (fichier du CG, non versionné : chemin dans SOMA_TDB), lu comme dans l'appli
  const chemin = process.env.SOMA_TDB || '/home/claude/tdb/tdb.xlsx';
  if (!fs.existsSync(chemin)) return;
  const XLSX = await import('xlsx');
  const wb = XLSX.read(fs.readFileSync(chemin), { type: 'buffer' });
  const f = {}; wb.SheetNames.forEach((n) => { f[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }); });
  const res = lireTableauDeBord(f, AGENCES.map((x) => x.nom));
  const { enregistrerImportTDB } = await import('../../lib/reperesApi.js');
  await enregistrerImportTDB(res.parAgence, 'TDB_VYV_AMBULANCE.xlsx', res.annee);
  BASE.reperesSnapshot = g.__SB.from('reperes');
}, 120000);

const PROFILS = {
  rex: { id: 'u-rex', nom: 'REX Laval', role: 'rex', agence: 'LAVAL', agences_supp: [] },
  dr: { id: 'u-dr', nom: 'DR Ouest', role: 'dr', region_id: 1 },
  cg: { id: 'u-cg', nom: 'RAUTURIER Florent', role: 'cg' },
  df: { id: 'u-df', nom: 'SAUVAGE Bruno', role: 'df', signataire_codir: true },
  dg: { id: 'u-dg', nom: 'BOUIGEON Michael', role: 'dg', signataire_codir: true },
  dg2: { id: 'u-dg2', nom: 'BLANC Jérôme', role: 'dg' },
  pdg: { id: 'u-pdg', nom: 'SUIRE-DURON Jean-Charles', role: 'pdg' },
  admin: { id: 'u-adm', nom: 'CAVE Frederic', role: 'admin' }
};
const SUSPECTS = /\bNaN\b|\bundefined\b|Infinity|\[object Object\]/;
const attendre = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));

const rapport = [];
for (const [cle, p] of Object.entries(PROFILS)) {
  it('parcours ' + cle, async () => {
    cleanup(); localStorage.clear();
    localStorage.setItem('soma_vision_vue_' + p.id, '1');
    const profile = { rolesDispo: [p.role], rolesConsultatifs: [], consultatif: false, roles_supp: [], agences_supp: [], ...p };
    g.__AUTH = { profile, vraiProfil: profile, session: { user: { id: p.id } }, logout() {}, simRole: null, simuler() {}, recuperation: false, setRecuperation() {}, changerRole() {}, motDePasseOublie: async () => ({}), changerMotDePasse: async () => ({}) };
    const erreurs = []; const orig = console.error; const origW = console.warn;
    console.error = (...a) => { const t = a.map((x) => (x && x.stack) || String(x)).join(' '); if (!/not wrapped in act|ReactDOMTestUtils|act\(\.\.\.\)/.test(t)) erreurs.push(t.slice(0, 400)); };
    console.warn = () => {};
    const { default: AppShell } = await import('../../components/AppShell.jsx');
    const { container } = render(<AppShell />);
    await attendre(800);
    const panels = navForRole(p.role).panels;
    for (const [id, lib] of panels) {
      const avant = erreurs.length;
      const btn = [...container.querySelectorAll('.soma-navbtn')].find((b) => b.textContent.trim().startsWith(lib));
      if (!btn) { rapport.push([cle, lib, 'bouton de menu introuvable']); continue; }
      fireEvent.click(btn);
      await attendre(1500);
      const main = container.querySelector('main') || container;
      const txt = main.textContent;
      const m = SUSPECTS.exec(txt);
      if (m) { const i = txt.indexOf(m[0]); rapport.push([cle, lib, 'affiche « ' + txt.slice(Math.max(0, i - 60), i + 30).replace(/\s+/g, ' ') + ' »']); }
      if (txt.trim().length < 40) rapport.push([cle, lib, 'écran quasi vide : « ' + txt.trim().slice(0, 80) + ' »']);
      const titre = (main.querySelector('h2') || {}).textContent || '(pas de titre)'; rapport.push([cle, lib, 'OK titre: ' + titre.slice(0, 70) + ' | ' + txt.length + ' car.']);
      const vides = [...main.querySelectorAll('button')].filter((b) => !b.textContent.trim() && !b.getAttribute('aria-label') && !b.title);
      if (vides.length) rapport.push([cle, lib, vides.length + ' bouton(s) sans libellé']);
      erreurs.slice(avant).forEach((e) => rapport.push([cle, lib, 'erreur : ' + e.slice(0, 300)]));
    }
    console.error = orig; console.warn = origW;
    fs.writeFileSync('/tmp/rapport_' + cle + '.json', JSON.stringify(rapport.filter((r) => r[0] === cle), null, 1));
    expect(true).toBe(true);
  }, 300000);
}

// Deuxième passe : écrans d'une agence ouverte (CG, DF, direction, admin), consultation d'un budget depuis
// « Budgets à valider » (revue CODIR), saisie du DR pour un REX.
async function ouvrir(p) {
  cleanup(); localStorage.clear(); localStorage.setItem('soma_vision_vue_' + p.id, '1');
  const profile = { rolesDispo: [p.role], rolesConsultatifs: [], consultatif: false, roles_supp: [], agences_supp: [], ...p };
  g.__AUTH = { profile, vraiProfil: profile, session: { user: { id: p.id } }, logout() {}, simRole: null, simuler() {}, recuperation: false, setRecuperation() {}, changerRole() {}, motDePasseOublie: async () => ({}), changerMotDePasse: async () => ({}) };
  const { default: AppShell } = await import('../../components/AppShell.jsx');
  const r = render(<AppShell />); await attendre(800); return r.container;
}
function controler(container, cle, lib, erreurs, avant) {
  const main = container.querySelector('main') || container; const txt = main.textContent;
  const m = SUSPECTS.exec(txt); if (m) { const i = txt.indexOf(m[0]); rapport.push([cle, lib, 'affiche « ' + txt.slice(Math.max(0, i - 70), i + 30).replace(/\s+/g, ' ') + ' »']); }
  const titre = (main.querySelector('h2') || {}).textContent || '(pas de titre)'; rapport.push([cle, lib, 'OK titre: ' + titre.slice(0, 60) + ' | ' + txt.length + ' car.']);
  erreurs.slice(avant).forEach((e) => rapport.push([cle, lib, 'erreur : ' + e.slice(0, 300)]));
}
const clic = (container, lib) => { const b = [...container.querySelectorAll('.soma-navbtn')].find((x) => x.textContent.trim().startsWith(lib)); if (b) fireEvent.click(b); return !!b; };
function piege() { const erreurs = []; const o = console.error; console.error = (...a) => { const t = a.map((x) => (x && x.stack) || String(x)).join(' '); if (!/not wrapped in act|act\(\.\.\.\)/.test(t)) erreurs.push(t.slice(0, 400)); }; return { erreurs, rendre: () => { console.error = o; } }; }

for (const cle of ['cg', 'df', 'dg', 'admin']) {
  it('agence ouverte ' + cle, async () => {
    const p = PROFILS[cle]; const e = piege();
    const c = await ouvrir(p);
    const panels = navForRole(p.role).panels.map((x) => x[1]);
    const cible = panels.find((l) => /Détail des calculs|Ouvrir une agence|Modifier un budget/.test(l));
    clic(c, cible); await attendre(600);
    const sel = c.querySelector('main select'); if (sel) { fireEvent.change(sel, { target: { value: 'LAVAL' } }); await attendre(1500); }
    for (const lib of panels) { const av = e.erreurs.length; if (!clic(c, lib)) continue; await attendre(1500); controler(c, cle + '+LAVAL', lib, e.erreurs, av); }
    e.rendre(); fs.writeFileSync('/tmp/rapport2_' + cle + '.json', JSON.stringify(rapport.filter((r) => r[0] === cle + '+LAVAL'), null, 1));
  }, 300000);
}
for (const cle of ['dg', 'pdg', 'dr']) {
  it('consultation depuis la validation ' + cle, async () => {
    const p = PROFILS[cle]; const e = piege();
    const c = await ouvrir(p);
    clic(c, 'Budgets à valider'); await attendre(2500);
    const v = c.querySelector('[data-testid="voir-ecrans"]');
    if (!v) { rapport.push([cle + '+consult', '-', 'pas de bouton « Voir tous les écrans »']); }
    else {
      fireEvent.click(v); await attendre(1500);
      for (const lib of ['Synthèse', 'Objectif', 'Références CA', 'Calendrier', 'Équipe', 'Présence & HS', 'Charges', 'Prévisionnel']) { const av = e.erreurs.length; if (!clic(c, lib)) { rapport.push([cle + '+consult', lib, 'menu introuvable']); continue; } await attendre(1500); controler(c, cle + '+consult', lib, e.erreurs, av); }
    }
    if (cle === 'dr') { const av = e.erreurs.length; clic(c, 'Saisir pour un REX'); await attendre(1500); controler(c, 'dr+saisie', 'Saisir pour un REX', e.erreurs, av); }
    e.rendre(); fs.writeFileSync('/tmp/rapport3_' + cle + '.json', JSON.stringify(rapport.filter((r) => r[0].startsWith(cle + '+')), null, 1));
  }, 300000);
}

it('revue CODIR (signataire)', async () => {
  const p = PROFILS.dg; const e = piege();
  const c = await ouvrir(p);
  clic(c, 'Budgets à valider'); await attendre(2500);
  const lancer = c.querySelector('[data-testid="revue-lancer"]');
  expect(lancer).toBeTruthy();
  fireEvent.click(lancer); await attendre(4000);
  const acc = document.querySelector('[data-testid="revue-accueil"]');
  expect(acc).toBeTruthy();
  const noms = () => [...acc.querySelectorAll('tbody tr')].map((tr) => tr.getAttribute('data-testid'));
  const avant = noms(); expect(avant.length).toBeGreaterThan(1);
  fireEvent.click(acc.querySelector('[data-testid="tri-ca"]')); await attendre(300);
  rapport.push(['dg+revue', 'accueil', 'OK ' + avant.length + ' agences, total : ' + document.querySelector('[data-testid="revue-accueil-total"]').textContent]);
  expect(/NaN|undefined|Infinity/.test(acc.textContent)).toBe(false);
  fireEvent.click(document.querySelector('[data-testid="revue-commencer"]')); await attendre(2500);
  const titre = () => (document.querySelector('[data-testid="revue-codir"] h2') || {}).textContent || '';
  const t1 = titre(); rapport.push(['dg+revue', 'ouverture', 'OK titre: ' + t1]);
  expect(document.querySelector('[data-testid="revue-decision"] [data-testid="val-decision-bloc"]')).toBeTruthy();
  fireEvent.click(document.querySelector('[data-testid="revue-suiv"]')); await attendre(2500);
  const t2 = titre(); rapport.push(['dg+revue', 'suivante', 'OK titre: ' + t2]);
  expect(t2).not.toBe(t1);
  expect(document.querySelector('[data-testid="revue-position"]').textContent).toMatch(/^2 \//);
  fireEvent.keyDown(document, { key: 'Escape' }); await attendre(300);
  expect(document.querySelector('[data-testid="revue-codir"]')).toBe(null);
  e.erreurs.forEach((x) => rapport.push(['dg+revue', '-', 'erreur : ' + x]));
  e.rendre(); fs.writeFileSync('/tmp/rapport4.json', JSON.stringify(rapport.filter((r) => r[0] === 'dg+revue'), null, 1));
}, 300000);
