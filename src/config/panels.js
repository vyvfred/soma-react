// Navigation par rôle — reprise fidèle des constantes panels* et de la logique
// de setupUI() dans l'application actuelle. Chaque entrée = [id, libellé].
//
// NB : les écrans eux-mêmes ne sont pas encore migrés (Sprint 0 = socle).
// Ces panneaux pilotent la coquille ; leur contenu sera porté écran par écran
// dans les sprints suivants.

export const PANELS_REX = [
  ['objectif', 'Objectif'],
  ['refs', 'Références CA'],
  ['cal', 'Calendrier'],
  ['team', 'Équipe'],
  ['rh', 'Présence & HS'],
  ['charges', 'Charges'],
  ['previsionnel', 'Prévisionnel'],
  ['finance', 'Synthèse'],
  ['conges', 'Départs en congés'],
  ['aide', 'Aide']
];

export const PANELS_CG = [
  ['cgdash', 'Tableau de bord'],
  ['refagences', 'Données agences'],
  ['periodes', 'Périodes de paie'],
  ['variablesdec', 'Variables déc. 2026'],
  ['affectation', 'Affectation DR'],
  ['comparative', 'Vue comparative'],
  ['graphiques', 'Graphiques'],
  ['consolidation', 'Consolidation'],
  ['reperes', 'Tableau de bord 2026'],
  ['objectif', 'Ouvrir une agence'],
  ['cg', 'Charges CG'],
  ['rex', 'Prévisionnel'],
  ['finance', 'Synthèse'],
  ['justif', 'Détail des calculs'],
  ['controle', 'Contrôles'],
  ['validation', 'Budgets à valider'],
  ['suivivalidation', 'Suivi des validations'],
  ['aide', 'Aide']
];

export const PANELS_DR = [
  ['validation', 'Budgets à valider'],
  ['suivivalidation', 'Suivi des validations'],
  ['suivi', 'Suivi des REX'],
  ['reperes', 'Tableau de bord 2026'],
  ['saisie', 'Saisir pour un REX'],
  ['consolidation', 'Consolidation région'],
  ['conges', 'Départs en congés'],
  ['aide', 'Aide']
];

// Directions nationales : un seul écran de plus, en lecture seule, pour le détail des calculs de chaque agence
export const PANELS_DG = [
  ['validation', 'Budgets à valider'],
  ['suivivalidation', 'Suivi des validations'],
  ['consolidation', 'Consolidation réseau'],
  ['evolution', 'Évolution 2026 → 2027'],
  ['reperes', 'Tableau de bord 2026'],
  ['auteurs', 'Qui a écrit les budgets'],
  ['justif', 'Détail des calculs'],
  ['aide', 'Aide']
];
// Titres de groupes du menu (déc. 2026) : affichés au-dessus du premier écran de chaque groupe
export const SECTIONS_DG = { validation: 'Décider', consolidation: 'Analyser le réseau', justif: 'Comprendre' };

export const PANELS_ADMIN = [
  ['admin', 'Utilisateurs & Budgets'],
  ['journal', 'Journal des connexions'],
  ['consolidation', 'Consolidation réseau'],
  ['affectation', 'Affectation DR'],
  ['cg', 'Charges du réseau'],
  ['objectif', 'Modifier un budget'],
  ['conges', 'Départs en congés'],
  ['aide', 'Aide']
];

// Directeur financier : écrans de suivi et de validation du CG, sans la préparation des données ;
// les périodes de paie (et le détail du calcul de la masse salariale) en lecture seule
// (ancienne liste des écrans de préparation retirés au DF : ils lui sont désormais ouverts)
// Le directeur financier a tous les accès du contrôleur de gestion, et valide en plus (nov. 2026)
export const PANELS_DF = [
  ['validation', 'Budgets à valider'],
  ['suivivalidation', 'Suivi des validations'],
  ['cgdash', 'Tableau de bord'],
  ['consolidation', 'Consolidation'],
  ['evolution', 'Évolution 2026 → 2027'],
  ['reperes', 'Tableau de bord 2026'],
  ['comparative', 'Vue comparative'],
  ['graphiques', 'Graphiques'],
  ['auteurs', 'Qui a écrit les budgets'],
  ['objectif', 'Ouvrir une agence'],
  ['finance', 'Synthèse'],
  ['rex', 'Prévisionnel'],
  ['justif', 'Détail des calculs'],
  ['controle', 'Contrôles'],
  ['refagences', 'Données agences'],
  ['periodes', 'Périodes de paie'],
  ['variablesdec', 'Variables déc. 2026'],
  ['affectation', 'Affectation DR'],
  ['cg', 'Charges CG'],
  ['aide', 'Aide']
];
export const SECTIONS_DF = { validation: 'Décider', cgdash: 'Analyser le réseau', objectif: 'Une agence', refagences: 'Préparer', aide: 'Aide' };

// Rôle -> panneaux + écran d'atterrissage (repris de setupUI()).
export function navForRole(role) {
  switch (role) {
    case 'rex':
      return { panels: PANELS_REX, landing: 'objectif', group: 'REX exploitation' };
    case 'cg':
      return { panels: PANELS_CG, landing: 'cgdash', group: 'Contrôleur de gestion' };
    case 'df':
      // Le DF partage l'interface du CG (suivi, consultation des agences, validation) ; la préparation reste au CG.
      return { panels: PANELS_DF, landing: 'cgdash', group: 'Direction financière', sections: SECTIONS_DF };
    case 'dr':
      return { panels: PANELS_DR, landing: 'validation', group: 'Directeur Régional' };
    case 'dg':
    case 'pdg':
      return { panels: PANELS_DG, landing: 'validation', group: 'Direction (DG, directeurs opérationnels)', sections: SECTIONS_DG };
    case 'admin':
      return { panels: PANELS_ADMIN, landing: 'admin', group: 'Administration' };
    case 'gardes':
      return { panels: [['aide', 'Aide']], landing: 'aide', group: 'Appli Gardes seulement' };
    default:
      return { panels: [['aide', 'Aide']], landing: 'aide', group: '' };
  }
}
