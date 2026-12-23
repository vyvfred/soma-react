// Export BI (déc. 2026) : toutes les valeurs des budgets au format long (une ligne = une valeur), avec l'unité,
// la nature (saisie ou calcul SOMA) et l'endroit où la retrouver dans Supabase. Les mêmes lignes alimentent la table
// bi_budget_valeurs, à laquelle un outil de BI pourra se connecter directement.
// Aucune donnée nominative : les effectifs sont agrégés par qualification.
import { T, M, STRUCTURES, LIB_STRUCTURES, amount, payrollMonth, msNRMois, partRoulant, cpPrisMois, cpGeneres, cpPlanifies, caFunMois, txrDuMois, hsRows, hsDuMois, lignesMSPlus, montantLigneMSPlus, totalMSPlusMois } from './calculations.js';
import { entiteDepuisBudget } from './consolideSIG.js';
import { statutLabel } from '../config/statut.js';
import { societeDe, libSociete } from '../config/agences.js';
import { libQualif } from './organisationConges.js';

export const ANNEE_BI = 2027;
export const TABLE_BI = 'bi_budget_valeurs';
export const COLONNES_BI = [
  ['agence', 'Agence ou structure'], ['societe', 'Société'], ['region', 'Région'], ['type_entite', 'Agence ou structure (siège, régulation…)'],
  ['statut', 'Statut du budget'], ['version', 'Version du budget lue (V1, V2…) : la version soumise, sinon la version active'],
  ['annee', 'Année budgétaire'], ['categorie', 'Famille d\'indicateurs'], ['indicateur', 'Nom de la valeur'], ['mois', 'Mois (1 à 12) ; 0 = valeur annuelle sans détail mensuel'],
  ['periode', 'Premier jour du mois (date, pour les axes temps de la BI) ; vide pour une valeur annuelle'], ['valeur', 'La valeur'], ['unite', 'Unité de la valeur'],
  ['nature', 'Saisie (tapée dans SOMA) ou calcul SOMA'], ['source_table', 'Table Supabase où lire la valeur'], ['source_champ', 'Colonne, ou chemin dans le JSON de la colonne data'], ['precision', 'Précisions (mode de saisie, clé de répartition, méthode)'],
];
const CLES = COLONNES_BI.map((c) => c[0]);
const r4 = (x) => { const n = +x; return isFinite(n) ? Math.round(n * 10000) / 10000 : 0; };
const periode = (m) => (m >= 1 ? ANNEE_BI + '-' + String(m).padStart(2, '0') + '-01' : null);
const libQ = (q) => libQualif(q);

export const DEFINITIONS = {
  'Besoin d\'heures': ['h', 'Heures de travail roulant nécessaires pour réaliser l\'activité budgétée'],
  'Heures disponibles': ['h', 'Heures de travail roulant disponibles (contrats, moins congés et absences)'],
  'Heures supplémentaires': ['h', 'Heures supplémentaires budgétées (besoin au-delà des heures disponibles)'],
  'Congés pris': ['jours', 'Congés payés posés dans le mois (jours ouvrables), personnel roulant'],
  'Congés générés (année)': ['jours', 'Congés acquis sur l\'année (jours ouvrables), personnel roulant'],
  'Congés planifiés (année)': ['jours', 'Congés posés sur l\'année (jours ouvrables), personnel roulant'],
  'CA funéraire': ['€', 'Chiffre d\'affaires de l\'activité funéraire, saisi par mois'],
  'Taux de remplissage (TXR)': ['%', 'Taux de remplissage visé du mois'],
  'Masse salariale totale': ['€', 'Charges de personnel de l\'agence (hors quotes-parts siège et régulation), calcul SOMA'],
  'Masse salariale non roulante': ['€', 'Personnel non roulant (régulation, administratif), saisi en mensuel brut chargé'],
  'Masse salariale roulante': ['€', 'Masse salariale totale moins la masse salariale non roulante et les lignes ajoutées par le contrôle de gestion'],
  'Ligne de masse salariale ajoutée': ['€', 'Ligne nommée ajoutée par le contrôle de gestion, comprise dans la masse salariale totale (montant chargé)'],
  'Salariés': ['nombre', 'Nombre de salariés de la qualification dans l\'équipe du budget'],
  'ETP contrat': ['ETP', 'Somme des contrats ÷ 35 h'],
  'ETP roulants': ['ETP', 'Somme des contrats ÷ 35 h × part roulante'],
  'Masse salariale roulante répartie': ['€', 'Masse salariale roulante répartie entre qualifications au prorata des ETP roulants (SOMA utilise un coût horaire unique par agence)'],
};

// Toutes les lignes BI d'un budget (ligne de la table budgets : { agence, statut, data })
export function lignesBudgetBI(b, { region = '' } = {}) {
  const nom = b.agence, structure = STRUCTURES.includes(nom);
  const a = entiteDepuisBudget(nom, b.data);
  if (!a) return [];
  const meta = (b.data && b.data.meta) || {}, v = meta.submittedVersion || meta.activeVersion || 'v1';
  const commun = { agence: nom, societe: libSociete(societeDe(nom)), region, type_entite: structure ? (LIB_STRUCTURES[nom] || 'Structure') : 'Agence', statut: statutLabel(b.statut), version: v.toUpperCase(), annee: ANNEE_BI };
  const calc = { nature: 'Calcul SOMA', source_table: TABLE_BI, source_champ: 'valeur' };
  const out = [];
  const push = (categorie, indicateur, m, valeur, unite, nat, precision) => out.push({ ...commun, categorie, indicateur, mois: m, periode: periode(m), valeur: r4(valeur), unite, ...(nat || calc), precision: precision || '' });
  const mensuel = (categorie, indicateur, f, unite, nat, precision) => { M.forEach((_, m) => { let x = 0; try { x = f(m); } catch (e) { x = 0; } push(categorie, indicateur, m + 1, x, unite, nat, precision); }); };

  // 1. Compte de résultat, 47 lignes
  T.forEach((r) => mensuel('Compte de résultat', r.label, (m) => amount(a, r.label, m), '€', null, r.type === 'subtotal' ? 'Sous-total' : r.type === 'product' ? 'Produit' : 'Charge'));
  if (structure) { saisiesBrutes(a, v, push); return out; }

  // 2. Activité et heures
  const besoin = Array(12).fill(0), dispo = Array(12).fill(0), hs = Array(12).fill(0);
  try {
    hsRows(a).forEach((r) => { for (let m = 0; m < 12; m++) { besoin[m] += r.besoinMois ? (+r.besoinMois[m] || 0) : (m === r.m ? r.hours : 0); dispo[m] += r.dispoMois ? (+r.dispoMois[m] || 0) : (m === r.m ? r.av : 0); hs[m] += hsDuMois(a, r, m); } });
  } catch (e) { /* budget incomplet */ }
  mensuel('Activité et heures', 'Besoin d\'heures', (m) => besoin[m], 'h');
  mensuel('Activité et heures', 'Heures disponibles', (m) => dispo[m], 'h');
  mensuel('Activité et heures', 'Heures supplémentaires', (m) => hs[m], 'h');
  mensuel('Activité et heures', 'Congés pris', (m) => cpPrisMois(a, m), 'jours');
  let cpg = 0, cpp = 0; try { cpg = cpGeneres(a); cpp = cpPlanifies(a); } catch (e) { /* */ }
  push('Activité et heures', 'Congés générés (année)', 0, cpg, 'jours');
  push('Activité et heures', 'Congés planifiés (année)', 0, cpp, 'jours');
  if (a.actFun) mensuel('Activité et heures', 'CA funéraire', (m) => caFunMois(a, m), '€', { nature: 'Saisie', source_table: 'budgets', source_champ: 'data → versions → ' + v + ' → caFuneraire[mois − 1]' });
  mensuel('Activité et heures', 'Taux de remplissage (TXR)', (m) => txrDuMois(a, m), '%', { nature: 'Saisie', source_table: 'budgets', source_champ: 'data → versions → ' + v + ' → txrMois[mois − 1] (à défaut targetTXR)' });

  // 3. Effectifs et masse salariale, par qualification (aucun nom)
  const ms = M.map((_, m) => { try { return payrollMonth(a, m); } catch (e) { return 0; } });
  const nr = M.map((_, m) => { try { return msNRMois(a, m); } catch (e) { return 0; } });
  const plus = M.map((_, m) => { try { return totalMSPlusMois(a, m); } catch (e) { return 0; } });
  mensuel('Effectifs et masse salariale', 'Masse salariale totale', (m) => ms[m], '€');
  mensuel('Effectifs et masse salariale', 'Masse salariale non roulante', (m) => nr[m], '€', { nature: 'Saisie', source_table: 'budgets', source_champ: 'data → versions → ' + v + ' → msNRBrutMensuel × (1 + msNRTauxCharges)' });
  mensuel('Effectifs et masse salariale', 'Masse salariale roulante', (m) => ms[m] - nr[m] - plus[m], '€');
  lignesMSPlus(a).forEach((l) => mensuel('Effectifs et masse salariale', 'Ligne de masse salariale ajoutée · ' + l.nom, (m) => montantLigneMSPlus(a, l, m), '€', null, 'mode ' + l.mode));
  const q = {};
  (a.employees || []).forEach((e) => {
    const k = String(e.qual || 'Autre').toUpperCase(); q[k] = q[k] || { nb: 0, etp: 0, etpR: 0 };
    q[k].nb++; q[k].etp += (+e.hours || 35) / 35; q[k].etpR += ((+e.hours || 35) / 35) * (partRoulant(e) || 0);
  });
  const totR = Object.values(q).reduce((s, x) => s + x.etpR, 0);
  const natEq = { nature: 'Saisie', source_table: 'budgets', source_champ: 'data → versions → ' + v + ' → employees[] (qual, hours, pctRoulant), agrégé par qualification' };
  Object.keys(q).sort().forEach((k) => {
    const x = q[k], lib = libQ(k);
    push('Effectifs et masse salariale', 'Salariés · ' + lib, 0, x.nb, 'nombre', natEq);
    push('Effectifs et masse salariale', 'ETP contrat · ' + lib, 0, x.etp, 'ETP', natEq);
    push('Effectifs et masse salariale', 'ETP roulants · ' + lib, 0, x.etpR, 'ETP', natEq);
    if (totR > 0 && x.etpR > 0) mensuel('Effectifs et masse salariale', 'Masse salariale roulante répartie · ' + lib, (m) => (ms[m] - nr[m] - plus[m]) * x.etpR / totR, '€', null, 'Au prorata des ETP roulants');
  });

  // 4. Saisies brutes
  saisiesBrutes(a, v, push);
  return out;
}

// Chaque poste saisi (a.rex) tel qu'il est stocké : mode, montants ou pourcentages mensuels, montant annuel et clé de répartition
function saisiesBrutes(a, v, push) {
  Object.keys(a.rex || {}).sort().forEach((poste) => {
    const x = a.rex[poste]; if (!x || typeof x !== 'object') return;
    const chemin = 'data → versions → ' + v + ' → rex → "' + poste + '"';
    const nat = (suffixe) => ({ nature: 'Saisie', source_table: 'budgets', source_champ: chemin + suffixe });
    const prec = 'mode ' + (x.mode || '?') + (x.chargeType ? ' · ' + x.chargeType : '') + (x.allocationKey ? ' · répartition ' + x.allocationKey : '') + (x.saisieREX ? ' · saisi par le REX' : '');
    if (x.mode === 'month' && Array.isArray(x.values)) {
      x.values.slice(0, 12).forEach((val, m) => { if (val !== null && val !== undefined && val !== '') push('Saisies brutes', poste, m + 1, +val, '€', nat(' → values[' + m + ']'), prec); });
    } else if ((x.mode === 'pctMois' || x.mode === 'pct') && Array.isArray(x.pcts)) {
      x.pcts.slice(0, 12).forEach((val, m) => { if (val !== null && val !== undefined && val !== '') push('Saisies brutes', poste, m + 1, +val, '% du CA', nat(' → pcts[' + m + ']'), prec); });
    } else if (x.mode === 'pct' || x.mode === 'pctCA') {
      if (+x.pct) push('Saisies brutes', poste, 0, +x.pct, '% du CA', nat(' → pct'), prec);
    } else if (+x.annual) {
      push('Saisies brutes', poste, 0, +x.annual, '€', nat(' → annual'), prec);
    }
  });
}

// Dictionnaire : une ligne par indicateur distinct
export function dictionnaireBI(lignes) {
  const vus = new Map();
  lignes.forEach((l) => {
    const cle = l.categorie + '|' + l.indicateur;
    if (vus.has(cle)) return;
    const base = l.indicateur.split(' · ')[0];
    const def = l.categorie === 'Compte de résultat' ? 'Ligne du compte de résultat (' + (l.precision || '').toLowerCase() + '), calculée par le moteur SOMA'
      : l.categorie === 'Saisies brutes' ? 'Poste tel que saisi dans SOMA (avant calcul) ; le mode de saisie est dans la colonne precision'
      : (DEFINITIONS[base] || DEFINITIONS[l.indicateur] || ['', ''])[1];
    vus.set(cle, { categorie: l.categorie, indicateur: l.indicateur, unite: l.unite, nature: l.nature, source_table: l.source_table, source_champ: l.source_table === 'budgets' ? l.source_champ.replace(/v\d+/, '{version}').replace(/\[\d+\]/, '[mois − 1]') : l.source_champ, definition: def });
  });
  return [...vus.values()];
}

// Classeur Excel (modèle de lib/exportExcel.js) : Lisez-moi, Valeurs (format long), Dictionnaire
export function classeurBI(lignes, { erreurs = [] } = {}) {
  const C = (k, v, fmt) => ({ k, v, fmt });
  const lis = [[C('titre', 'SOMA · Export BI des budgets ' + ANNEE_BI)],
    [C('note', 'Export du ' + new Date().toLocaleString('fr-FR') + ' · ' + new Set(lignes.map((l) => l.agence)).size + ' budgets · ' + lignes.length + ' valeurs' + (erreurs.length ? ' · non lus : ' + erreurs.join(', ') : ''))],
    [], [C('entete', 'Comment lire ce fichier')],
    ['Onglet « Valeurs » : une ligne = une valeur (format long, prêt pour Power BI, Excel Power Query, Looker…). Filtrez par agence, catégorie, indicateur et mois ; additionnez la colonne valeur.'],
    ['La colonne unite donne l\'unité de chaque valeur (€, h, jours, ETP, nombre, %, % du CA). Ne pas additionner des unités différentes.'],
    ['La colonne nature distingue les saisies (tapées dans SOMA) des calculs SOMA (compte de résultat, heures, masse salariale…).'],
    ['Les lignes mois = 0 sont des valeurs annuelles sans détail mensuel (effectifs, congés de l\'année, saisies annuelles) : ne pas les additionner aux mois.'],
    ['Aucune donnée nominative : les effectifs sont agrégés par qualification.'],
    [], [C('entete', 'Où retrouver les valeurs dans Supabase')],
    ['Table ' + TABLE_BI + ' : exactement les colonnes de l\'onglet Valeurs, une ligne par valeur, pour toutes les natures. C\'est la table à brancher dans la BI (connexion PostgreSQL en lecture seule).'],
    ['Table budgets : les saisies d\'origine. Colonne data (JSON) ; le chemin exact de chaque saisie est dans la colonne source_champ (ex. data → versions → v2 → rex → "Carburant" → values[2] = mars).'],
    ['Les calculs SOMA (nature « Calcul SOMA ») ne sont stockés que dans ' + TABLE_BI + ' : ils sont recalculés et réécrits à chaque export BI et à chaque validation définitive d\'un budget.'],
    [], [C('entete', 'Colonnes')]].concat(COLONNES_BI.map(([k, d]) => [k, d]));
  const val = [CLES.map((k) => C('entete', k))].concat(lignes.map((l) => CLES.map((k) => (k === 'valeur' ? C(undefined, l.valeur, l.unite === '€' ? 'eur' : undefined) : l[k] === null ? '' : l[k]))));
  const dic = dictionnaireBI(lignes);
  const dk = ['categorie', 'indicateur', 'unite', 'nature', 'source_table', 'source_champ', 'definition'];
  const dico = [dk.map((k) => C('entete', k))].concat(dic.map((d) => dk.map((k) => d[k])));
  return { feuilles: [
    { nom: 'Lisez-moi', largeurs: [24, 120], lignes: lis },
    { nom: 'Valeurs', largeurs: [16, 12, 16, 12, 16, 8, 7, 24, 40, 6, 11, 14, 9, 13, 18, 52, 34], gel: { x: 0, y: 1 }, filtre: true, lignes: val },
    { nom: 'Dictionnaire', largeurs: [24, 40, 9, 13, 18, 52, 70], gel: { x: 0, y: 1 }, lignes: dico },
  ] };
}
