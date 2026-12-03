// Libellés de rôle — repris à l'identique de roleLabel() dans l'application actuelle.
export const ROLE_LABELS = {
  rex: 'REX',
  dr: 'Dir. Régional',
  cg: 'Contrôleur de gestion',
  df: 'Direction Financière',
  dg: 'Direction (DG, directeurs opérationnels)',
  pdg: 'Président (PDG)',
  admin: 'Admin',
  gardes: 'Appli Gardes seulement',
  demo: 'Démonstration'
};

export function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

// Libellé affiché pour une personne : sa fonction si elle en a une (ex. « Responsable administratif Rhône-Alpes »), sinon son rôle
export function libellePersonne(profile) {
  return (profile && profile.fonction) || roleLabel(profile && profile.role);
}
