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
  ['aide', 'Aide']
];

// Directions nationales : un seul écran de plus, en lecture seule, pour le détail des calculs de chaque agence
export const PANELS_DG = [
  ['validation', 'Budgets à valider'],
  ['suivivalidation', 'Suivi des validations'],
  ['consolidation', 'Consolidation réseau'],
  ['evolution', 'Évolution 2026 → 2027'],
  ['auteurs', 'Qui a écrit les budgets'],
  ['reperes', 'Tableau de bord 2026'],
  ['justif', 'Détail des calculs'],
  ['aide', 'Aide']
];

export const PANELS_ADMIN = [
  ['admin', 'Utilisateurs & Budgets'],
  ['journal', 'Journal des connexions'],
  ['consolidation', 'Consolidation réseau'],
  ['affectation', 'Affectation DR'],
  ['cg', 'Charges du réseau'],
  ['objectif', 'Modifier un budget'],
  ['aide', 'Aide']
];

// Directeur financier : écrans de suivi et de validation du CG, sans la préparation des données ;
// les périodes de paie (et le détail du calcul de la masse salariale) en lecture seule
// (ancienne liste des écrans de préparation retirés au DF : ils lui sont désormais ouverts)
// Le directeur financier a tous les accès du contrôleur de gestion, et valide en plus (nov. 2026)
export const PANELS_DF = PANELS_CG.slice(0, PANELS_CG.findIndex((p) => p[0] === 'consolidation') + 1)
  .concat([['evolution', 'Évolution 2026 → 2027'], ['auteurs', 'Qui a écrit les budgets']], PANELS_CG.slice(PANELS_CG.findIndex((p) => p[0] === 'consolidation') + 1));

// Rôle -> panneaux + écran d'atterrissage (repris de setupUI()).
export function navForRole(role) {
  switch (role) {
    case 'rex':
      return { panels: PANELS_REX, landing: 'objectif', group: 'REX exploitation' };
    case 'cg':
      return { panels: PANELS_CG, landing: 'cgdash', group: 'Contrôleur de gestion' };
    case 'df':
      // Le DF partage l'interface du CG (suivi, consultation des agences, validation) ; la préparation reste au CG.
      return { panels: PANELS_DF, landing: 'cgdash', group: 'Direction financière' };
    case 'dr':
      return { panels: PANELS_DR, landing: 'validation', group: 'Directeur Régional' };
    case 'dg':
    case 'pdg':
      return { panels: PANELS_DG, landing: 'validation', group: 'Direction (DG, directeurs opérationnels)' };
    case 'admin':
      return { panels: PANELS_ADMIN, landing: 'admin', group: 'Administration' };
    case 'gardes':
      return { panels: [['aide', 'Aide']], landing: 'aide', group: 'Appli Gardes seulement' };
    default:
      return { panels: [['aide', 'Aide']], landing: 'aide', group: '' };
  }
}
