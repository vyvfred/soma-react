// Écran Administration (déc. 2026) : familles de comptes, statut des budgets et points « À régler ».
import { agencesOps } from '../config/agences.js';

// Familles affichées dans l'onglet Personnes, dans cet ordre
export const FAMILLES = [
  { cle: 'direction', lib: 'Direction', roles: ['pdg', 'dg', 'df'], couleur: '#1A5276' },
  { cle: 'cg', lib: 'Contrôle de gestion', roles: ['cg'], couleur: 'var(--blue)' },
  { cle: 'dr', lib: 'Directeurs régionaux', roles: ['dr'], couleur: '#2C3E7A' },
  { cle: 'rex', lib: 'REX', roles: ['rex'], couleur: 'var(--violet)' },
  { cle: 'gardes', lib: 'Gardes', roles: ['gardes'], couleur: '#7A5C1E' },
  { cle: 'admin', lib: 'Admin', roles: ['admin', 'demo'], couleur: '#555B70' }
];
export function familleDe(role) {
  return FAMILLES.find((f) => f.roles.includes(role)) || FAMILLES[FAMILLES.length - 1];
}

// Description des rôles pour la création guidée
export const ROLES_GUIDE = [
  { role: 'rex', lib: 'REX', voit: 'Prépare le budget de son agence (ou de plusieurs).' },
  { role: 'dr', lib: 'Directeur régional', voit: 'Suit et valide les budgets des agences de sa région.' },
  { role: 'cg', lib: 'Contrôleur de gestion', voit: 'Prépare les données du réseau, contrôle et ajuste les budgets.' },
  { role: 'df', lib: 'Direction financière', voit: 'Suit tout le réseau et valide les budgets.' },
  { role: 'dg', lib: 'Direction', voit: 'Consulte les budgets du réseau ; peut valider s\'il est signataire CODIR.' },
  { role: 'pdg', lib: 'Président', voit: 'Consulte et valide définitivement.' },
  { role: 'gardes', lib: 'Appli Gardes', voit: 'Uniquement l\'appli Gardes, aucun budget.' },
  { role: 'admin', lib: 'Admin', voit: 'Gère les comptes et les réglages de SOMA.' }
];

// Étape du circuit de validation d'un budget : 0 pas commencé, 1 brouillon, 2 soumis DR, 3 validé DR, 4 en validation CODIR, 5 validé
export const ETAPES = ['Pas commencé', 'Brouillon', 'Soumis DR', 'Validé DR', 'Validation CODIR', 'Validé'];
export function etapeBudget(statut) {
  const s = statut || '';
  if (!s) return 0;
  if (s === 'brouillon') return 1;
  if (s === 'valide' || s === 'valide_pdg') return 5;
  if (/^(soumis|complement|refuse)_dr$/.test(s)) return 2;
  if (s === 'valide_dr') return 3;
  return 4;
}
export function budgetBloque(statut) {
  return /^(refuse|complement)_/.test(statut || '');
}

// Agences d'un compte REX (principale + supplémentaires)
export function agencesDe(u) {
  return [u.agence, ...(u.agences_supp || [])].filter(Boolean);
}

const NOMS = (liste) => liste.map((x) => x.nom || x);

// Points « À régler » : chaque point porte la liste concernée et où aller pour le régler
export function alertesAdmin({ users = [], connexions = null, budgets = [], agMap = {} }) {
  const ops = agencesOps();
  const rex = users.filter((u) => u.role === 'rex' || (u.roles_supp || []).includes('rex'));
  const couvertes = new Set(rex.flatMap(agencesDe));
  const drs = users.filter((u) => u.role === 'dr');
  const regionsDr = new Set(drs.map((d) => d.region_id).filter((x) => x != null));
  const regionsAgences = new Set(Object.values(agMap).filter((x) => x != null));
  const parAgence = Object.fromEntries(budgets.map((b) => [b.agence, b]));
  const out = [];

  const sansRex = ops.filter((a) => !couvertes.has(a.nom));
  if (sansRex.length) out.push({ cle: 'sans-rex', titre: sansRex.length + ' agence' + (sansRex.length > 1 ? 's' : '') + ' sans REX', liste: NOMS(sansRex), aller: { onglet: 'budgets', filtre: 'sans-rex' } });

  const sansDr = ops.filter((a) => !agMap[a.nom] || !regionsDr.has(agMap[a.nom]));
  if (sansDr.length) out.push({ cle: 'sans-dr', titre: sansDr.length + ' agence' + (sansDr.length > 1 ? 's' : '') + ' sans DR', liste: NOMS(sansDr), aller: { ecran: 'affectation' } });

  const drSeuls = drs.filter((d) => d.region_id == null || !regionsAgences.has(d.region_id));
  if (drSeuls.length) out.push({ cle: 'dr-sans-agence', titre: drSeuls.length + ' DR sans agence', liste: NOMS(drSeuls), aller: { ecran: 'affectation' } });

  if (connexions) {
    const jamais = users.filter((u) => u.role !== 'demo' && !connexions[u.id]);
    if (jamais.length) out.push({ cle: 'jamais', titre: jamais.length + ' compte' + (jamais.length > 1 ? 's' : '') + ' jamais connecté' + (jamais.length > 1 ? 's' : ''), liste: NOMS(jamais), aller: { onglet: 'personnes', filtre: 'jamais' } });
  }

  const bloques = budgets.filter((b) => budgetBloque(b.statut));
  if (bloques.length) out.push({ cle: 'bloques', titre: bloques.length + ' budget' + (bloques.length > 1 ? 's' : '') + ' refusé' + (bloques.length > 1 ? 's' : '') + ' ou à compléter', liste: bloques.map((b) => b.agence), aller: { onglet: 'budgets', filtre: 'bloques' } });

  const pasCommences = ops.filter((a) => !parAgence[a.nom]);
  if (pasCommences.length) out.push({ cle: 'pas-commence', titre: pasCommences.length + ' budget' + (pasCommences.length > 1 ? 's' : '') + ' pas commencé' + (pasCommences.length > 1 ? 's' : ''), liste: NOMS(pasCommences), aller: { onglet: 'budgets', filtre: 'pas-commence' } });

  if (!users.some((u) => u.signataire_codir && ['df', 'dg', 'pdg'].includes(u.role))) out.push({ cle: 'signataire', titre: 'Aucun signataire CODIR', liste: [], aller: { onglet: 'personnes', filtre: 'direction' } });

  return out;
}

// « il y a 3 j », « jamais »… : dernière activité (connexion, session renouvelée ou SOMA ouvert)
export function depuis(iso, maintenant = Date.now()) {
  if (!iso) return 'Jamais connecté';
  const j = Math.floor((maintenant - new Date(iso).getTime()) / 86400000);
  if (j <= 0) return 'Actif aujourd\'hui';
  if (j === 1) return 'Actif hier';
  if (j < 30) return 'Actif il y a ' + j + ' j';
  const m = Math.floor(j / 30);
  return 'Actif il y a ' + (m < 12 ? m + ' mois' : 'plus d\'un an');
}
