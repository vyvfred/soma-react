// Suivi des validations (déc. 2026) : où en est chaque budget dans le circuit, depuis quand, qui doit encore décider,
// et la vie du budget (soumissions, décisions, refus et motifs). Fonctions PURES sur les lignes brutes des budgets
// ({ agence, statut, data: { validation, meta, … }, updated_at }).
// Le journal complet existe depuis le 3 décembre 2026 ; avant, il est reconstitué à partir des refus passés et des
// décisions du cycle en cours (marqué « reconstitué »).
import { ensureValidation, VALIDATION_STAGES, VALIDATOR_ROLES } from './validationEngine.js';

export const SEUIL_ATTENTE_JOURS = 3;   // jours ouvrés d'attente avant alerte
export const SEUIL_REFUS_JOURS = 5;     // jours ouvrés sans nouvelle soumission après un refus

export const COLONNES = [
  { cle: 'brouillon', lib: 'Brouillon' },
  { cle: 'refuse', lib: 'Refusé, à corriger' },
  { cle: 'e1', lib: 'Soumis, sans avis' },
  { cle: 'e2', lib: 'Avis en cours' },
  { cle: 'valide', lib: 'Validé' }
];

export const LIB_ROLE = { dr: 'DR', cg: 'Contrôle de gestion', df: 'Directeur financier', dg: 'DG / directeurs opérationnels', pdg: 'Président (PDG)', final: 'Validation définitive (Bruno Sauvage ou Michael Bouigeon)' };

// Jours ouvrés (lundi-vendredi) entre deux dates
export function joursOuvres(de, a) {
  const d0 = new Date(de), d1 = new Date(a);
  if (isNaN(d0) || isNaN(d1) || d1 <= d0) return 0;
  let n = 0; const d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate()));
  const fin = Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth(), d1.getUTCDate());
  while (d.getTime() < fin) { d.setUTCDate(d.getUTCDate() + 1); const j = d.getUTCDay(); if (j !== 0 && j !== 6) n++; }
  return n;
}

const libEtage = (e) => { const s = VALIDATION_STAGES.find((x) => x.etage === e); return s ? s.label : 'étape ' + e; };

// Journal d'un budget, du plus ancien au plus récent
export function journalBudget(row) {
  const v = ensureValidation(JSON.parse(JSON.stringify((row && row.data && row.data.validation) || null)));
  const ev = [];
  (v.historique || []).forEach((h) => {
    if (h.type === 'soumission' || h.type === 'resoumission') ev.push({ date: h.date, type: h.type, lib: h.type === 'soumission' ? 'Soumis' : 'Soumis à nouveau', par: h.par, version: h.version });
    else if (h.type === 'decision') ev.push({ date: h.date, type: 'decision', lib: h.codir ? 'Validé au nom du CODIR' : h.definitive ? 'Validé définitivement' : 'Avis favorable (' + (LIB_ROLE[h.role] || h.role) + ')', role: h.role, par: h.par, commentaire: [h.commentaireCodir ? 'CODIR : ' + h.commentaireCodir : '', h.commentaire].filter(Boolean).join(' · '), etage: h.etage });
    else if (h.type === 'commentaire') ev.push({ date: h.date, type: 'commentaire', lib: 'Commentaire (' + (LIB_ROLE[h.role] || h.role) + ')', role: h.role, par: h.par, commentaire: h.commentaire });
    else if (h.type === 'refus') ev.push({ date: h.date, type: 'refus', lib: 'Refusé (' + (LIB_ROLE[h.role] || h.role) + ')', role: h.role, par: h.par, commentaire: h.commentaire, etage: h.etage });
    else if (h.type === 'modif_cg') ev.push({ date: h.date, type: 'modif', lib: 'Modifié par ' + (h.role === 'df' ? 'la direction financière' : 'le contrôle de gestion') + (h.rubriques && h.rubriques.length ? ' (' + h.rubriques.join(', ') + ')' : ''), par: h.par, version: h.version });
    else if (h.type === 'retour_brouillon') ev.push({ date: h.date, type: 'retour', lib: 'Repassé en brouillon : ' + (h.action === 'suppression' ? 'ligne de masse salariale supprimée' : 'ligne de masse salariale ajoutée ou modifiée') + ' (' + (h.lignes || []).join(', ') + ')', par: h.par, version: h.version, commentaire: h.motif || '' });
    else if (h.type === 'etage_validé') ev.push({ date: h.date, type: 'etage', lib: h.etage >= 3 ? 'Budget validé définitivement' : 'Étape validée : ' + libEtage(h.etage), etage: h.etage });
  });
  // Décisions du cycle en cours absentes du journal (budgets antérieurs au journal) : reconstituées
  Object.keys(v.decisions || {}).forEach((role) => {
    const d = v.decisions[role];
    if (!d || d.decision !== 'valide') return;
    if (ev.some((e) => e.type === 'decision' && e.role === role && e.date === d.date)) return;
    ev.push({ date: d.date, type: 'decision', lib: 'Validé (' + (LIB_ROLE[role] || role) + ')', role, par: d.par, commentaire: d.commentaire, reconstitue: true });
  });
  ev.sort((x, y) => String(x.date).localeCompare(String(y.date)));
  // Soumission antérieure au journal : signalée sans date
  const enCircuit = row && row.statut && row.statut !== 'brouillon';
  if ((enCircuit || ev.length) && !ev.some((e) => e.type === 'soumission' || e.type === 'resoumission')) ev.unshift({ date: null, type: 'soumission', lib: 'Soumis', reconstitue: true });
  return ev;
}

// État d'un budget dans le circuit
export function etatCircuit(row, maintenant = new Date().toISOString()) {
  if (!row) return { colonne: 'brouillon', nonCommence: true, journal: [], manquants: [], jours: 0, nbRefus: 0 };
  const v = ensureValidation(JSON.parse(JSON.stringify((row.data && row.data.validation) || null)));
  const journal = journalBudget(row);
  const nbRefus = journal.filter((e) => e.type === 'refus').length;
  const st = row.statut || 'brouillon';
  const dernier = (types) => { for (let i = journal.length - 1; i >= 0; i--) if (types.includes(journal[i].type) && journal[i].date) return journal[i]; return null; };
  let colonne, depuis = null, approx = false, manquants = [], valides = [];
  if (st === 'valide_pdg' || st === 'valide' || v.statut === 'valide') {
    colonne = 'valide'; const e = dernier(['etage']); depuis = e && e.date;
  } else if (st === 'brouillon') {
    const r = dernier(['refus']), s = dernier(['soumission', 'resoumission']);
    if (r && (!s || r.date > s.date)) { colonne = 'refuse'; depuis = r.date; } else { colonne = 'brouillon'; depuis = row.updated_at || null; }
  } else {
    // Circuit en parallèle (déc. 2026) : avis libres, validation définitive par un signataire du CODIR
    valides = VALIDATOR_ROLES.filter((r) => v.decisions[r] && v.decisions[r].decision === 'valide');
    colonne = valides.length ? 'e2' : 'e1';
    manquants = ['final'];
    const s = dernier(['soumission', 'resoumission']);
    depuis = s && s.date;
    if (!depuis) { depuis = row.updated_at || null; approx = true; }
  }
  const jours = depuis ? joursOuvres(depuis, maintenant) : 0;
  const alerte = (colonne.startsWith('e') && jours > SEUIL_ATTENTE_JOURS) || (colonne === 'refuse' && jours > SEUIL_REFUS_JOURS);
  return { colonne, etage: v.etage, depuis, approx, jours, alerte, manquants, valides, nbRefus, journal, version: row.data && row.data.meta && row.data.meta.submittedVersion };
}

// Délais moyens (jours ouvrés) de chaque étape, sur les cycles où l'entrée et la sortie sont connues
function delaisEtapes(etats) {
  const acc = [];
  etats.forEach(({ journal }) => {
    let entree = null;
    journal.forEach((e) => {
      if (!e.date) return;
      if (e.type === 'soumission' || e.type === 'resoumission') entree = e.date;
      else if (e.type === 'refus' || e.type === 'retour') entree = null;
      else if (e.type === 'etage' && e.etage >= 3 && entree) { acc.push(joursOuvres(entree, e.date)); entree = null; }
    });
  });
  return { moy: acc.length ? acc.reduce((s, x) => s + x, 0) / acc.length : null, n: acc.length };
}

// rows : lignes brutes des budgets ; agences : noms à suivre ; drParAgence : { agence: nom du DR }
export function suiviValidations(rows, agences, drParAgence = {}, maintenant = new Date().toISOString()) {
  const parNom = {}; (rows || []).forEach((r) => { parNom[r.agence] = r; });
  const lignes = agences.map((nom) => ({ nom, dr: drParAgence[nom] || null, ...etatCircuit(parNom[nom] || null, maintenant) }));
  const compteurs = {}; COLONNES.forEach((c) => { compteurs[c.cle] = lignes.filter((l) => l.colonne === c.cle).length; });
  compteurs.nonCommence = lignes.filter((l) => l.nonCommence).length;
  // Décisions en attente par valideur (le DR est nommé agence par agence)
  const attente = {};
  lignes.forEach((l) => l.manquants.forEach((role) => {
    const cle = role === 'dr' ? 'dr:' + (l.dr || 'non affecté') : role;
    if (!attente[cle]) attente[cle] = { cle, role, nom: role === 'dr' ? (l.dr || 'DR non affecté') : LIB_ROLE[role], budgets: [] };
    attente[cle].budgets.push({ nom: l.nom, jours: l.jours, approx: l.approx, alerte: l.alerte });
  }));
  const valideurs = Object.values(attente).map((x) => ({ ...x, budgets: x.budgets.sort((p, q) => q.jours - p.jours), plusAncien: Math.max(...x.budgets.map((b) => b.jours)) }))
    .sort((p, q) => q.plusAncien - p.plusAncien);
  return { lignes, compteurs, valideurs, delais: delaisEtapes(lignes), alertes: lignes.filter((l) => l.alerte).length };
}

// Message de relance prêt à copier pour un valideur
export function messageRelance(v) {
  const liste = v.budgets.map((b) => '- ' + b.nom + ' (en attente depuis ' + b.jours + ' jour' + (b.jours > 1 ? 's' : '') + ' ouvré' + (b.jours > 1 ? 's' : '') + ')').join('\n');
  return 'Bonjour,\n\n' + (v.budgets.length > 1 ? v.budgets.length + ' budgets 2027 attendent' : 'Un budget 2027 attend') + ' votre décision dans SOMA :\n' + liste + '\n\nVous les trouverez dans « Budgets à valider ».\n\nMerci,';
}
