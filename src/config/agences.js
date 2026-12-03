// Liste des agences du réseau — extraite verbatim de l'application actuelle.
export const AGENCES =[
  {nom:'ANGOULEME',zone:'A'},{nom:'COGNAC',zone:'A'},{nom:'CHATELLERAULT',zone:'A'},{nom:'PARTHENAY',zone:'A'},
  {nom:'POITIERS',zone:'A'},{nom:'CLERMONT',zone:'A'},{nom:'DIJON',zone:'A'},{nom:'BOURG EN BRESSE',zone:'A'},
  {nom:'CHAMBERY',zone:'A'},{nom:'THYEZ',zone:'A'},{nom:'ANNECY',zone:'A'},{nom:'LIMOGES',zone:'A'},
  {nom:'BRIVE',zone:'A'},{nom:'TULLE',zone:'A'},{nom:'SAINT GILLES CROIX DE VIE',zone:'B'},
  {nom:'NANTES',zone:'B'},{nom:'ANGERS',zone:'B'},{nom:'LAVAL',zone:'B'},{nom:'LE MANS',zone:'B'},
  {nom:'RENNES',zone:'B'},{nom:'VANNES',zone:'B'},{nom:'EVREUX',zone:'B'},{nom:'TOURS',zone:'B'},
  {nom:'CAHORS',zone:'C'},{nom:'MOISSAC',zone:'C'},{nom:'TOULOUSE',zone:'C'},
  // Autre société du groupe (déc. 2026) : une seule agence, mêmes écrans et même circuit, chiffres séparés de VYV Ambulance
  {nom:'TAXI PLUS',zone:'A',societe:'TAXI_PLUS'},
  // Entités hors agences opérationnelles
  {nom:'SIEGE',zone:'B',type:'hors-agence'},
  {nom:'CENTRE DE FORMATION',zone:'B',type:'hors-agence'},
  {nom:'EXCEPTIONNEL',zone:'B',type:'hors-agence'},
  {nom:'RESEAU ADHERENT',zone:'B',type:'hors-agence'}
];


// Sociétés (déc. 2026). Les structures (siège, formation…) appartiennent à VYV Ambulance.
export const SOCIETES = [
  { cle: 'VYV', lib: 'VYV Ambulance', structures: true },
  { cle: 'TAXI_PLUS', lib: 'Taxi Plus', structures: false }
];
export const SOCIETE_DEFAUT = 'VYV';
export function societeDe(nom) {
  const a = AGENCES.find((x) => x.nom === nom);
  return (a && a.societe) || 'VYV';
}
export function libSociete(cle) { const s = SOCIETES.find((x) => x.cle === cle); return s ? s.lib : cle; }

// Agences opérationnelles (exclut les entrées non-opérationnelles marquées `type`).
// societe : 'VYV', 'TAXI_PLUS'… ; sans argument ou 'toutes' : toutes les sociétés (listes de choix d'agence)
export function agencesOps(societe) {
  return AGENCES.filter((a) => !a.type && (!societe || societe === 'toutes' || (a.societe || 'VYV') === societe));
}
