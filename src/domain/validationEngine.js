// Moteur de validation collégiale — extrait verbatim de l'application actuelle.
// Fonctions PURES : elles opèrent sur la structure `validation` d'un budget
// (etage, decisions par role, historique) et renvoient un nouvel état + un
// résultat. AUCUNE écriture ni effet de bord : la persistance est faite par
// l'appelant. C'est le cœur du workflow — donc verrouillé par des tests.

const VALIDATION_STAGES = [
  { etage: 1, validateurs: ['dr'],        label: 'Directeur Régional' },
  { etage: 2, validateurs: ['cg','df'],   label: 'Contrôle de gestion & Finances' },
  { etage: 3, validateurs: ['dg','pdg'],  label: 'Direction' }
];
const VALIDATOR_LABELS = { dr:'Directeur Régional', cg:'Contrôleur de gestion', df:'Directeur Financier', dg:'Direction (DG, directeurs opérationnels)', pdg:'Direction (DG, directeurs opérationnels)' };
const VALIDATOR_ROLES = ['dr','cg','df','dg','pdg'];

function newValidation(){
  return {
    etage: 1,
    statut: 'en_cours', // en_cours | valide | refuse
    decisions: { dr:null, cg:null, df:null, dg:null, pdg:null },
    historique: [] // trace des cycles précédents (refus notamment)
  };
}

function ensureValidation(v){
  if(!v || typeof v !== 'object') return newValidation();
  if(!v.decisions) v.decisions = { dr:null, cg:null, df:null, dg:null, pdg:null };
  VALIDATOR_ROLES.forEach(function(r){ if(!(r in v.decisions)) v.decisions[r] = null; });
  if(!v.etage) v.etage = 1;
  if(!v.statut) v.statut = 'en_cours';
  if(!v.historique) v.historique = [];
  return v;
}

function validateursEtage(etage){
  let s = VALIDATION_STAGES.find(function(x){return x.etage === etage;});
  return s ? s.validateurs : [];
}

function etageComplet(v, etage){
  return validateursEtage(etage).every(function(r){
    return v.decisions[r] && v.decisions[r].decision === 'valide';
  });
}

// Circuit en parallèle (déc. 2026) : dès la soumission, DR, contrôle de gestion, direction financière et
// directeurs donnent leur avis dans n'importe quel ordre, sans attendre les autres. La validation devient
// définitive quand un signataire du CODIR (Bruno Sauvage, Michael Bouigeon : profiles.signataire_codir) valide,
// en son nom propre ou au nom du CODIR. Un refus de n'importe quel valideur renvoie le budget au REX.
// opts : { signataire, codir, commentaireCodir }
function appliquerDecision(v, role, decision, commentaire, parNom, opts){
  v = ensureValidation(v);
  opts = opts || {};
  if(!VALIDATOR_ROLES.includes(role)){
    return { ok:false, message:'Votre rôle ne participe pas à la validation des budgets.' };
  }
  if(v.statut !== 'en_cours'){
    return { ok:false, message: v.statut === 'valide' ? 'Ce budget est déjà validé définitivement.' : 'Ce budget n\'est pas en validation.' };
  }
  const codir = !!(opts.codir && opts.signataire && decision === 'valide');
  const comInd = (commentaire || '').trim(), comCodir = codir ? (opts.commentaireCodir || '').trim() : '';
  if(!comInd && !comCodir){
    return { ok:false, message: codir ? 'Saisissez le commentaire du CODIR, votre commentaire, ou les deux.' : 'Le commentaire est obligatoire.' };
  }
  let entry = { decision: decision, commentaire: comInd, date: new Date().toISOString(), par: parNom||'' };
  if(codir){ entry.codir = true; entry.commentaireCodir = comCodir; }
  v.decisions[role] = entry;

  if(decision === 'refuse'){
    v.historique.push({ type:'refus', etage:v.etage, role:role, commentaire:comInd, date:entry.date, par:entry.par });
    v.statut = 'refuse';
    v.decisions = { dr:null, cg:null, df:null, dg:null, pdg:null };
    v.etage = 1;
    return { ok:true, refus:true, message:'Budget refusé. Il retourne au REX pour correction.', validation:v };
  }

  const evt = { type:'decision', decision:decision, etage:v.etage, role:role, commentaire:comInd, date:entry.date, par:entry.par };
  if(codir){ evt.codir = true; evt.commentaireCodir = comCodir; }
  if(opts.signataire) evt.definitive = true;
  v.historique.push(evt);

  if(opts.signataire){
    v.historique.push({ type:'etage_validé', etage:3, date:entry.date, par:entry.par, codir:codir });
    v.etage = 3;
    v.statut = 'valide';
    return { ok:true, definitif:true, message: codir ? 'Budget validé définitivement au nom du CODIR.' : 'Budget validé définitivement.', validation:v };
  }
  return { ok:true, message:'Avis enregistré. La validation définitive revient à Bruno Sauvage ou Michael Bouigeon.', validation:v };
}

// Commentaire d'un membre du CODIR (ou d'un valideur) sans décision : visible dans la fiche et le suivi
function ajouterCommentaire(v, role, texte, parNom){
  v = ensureValidation(v);
  const t = (texte || '').trim();
  if(!t) return { ok:false, message:'Le commentaire est vide.' };
  v.historique.push({ type:'commentaire', role:role, commentaire:t, date:new Date().toISOString(), par:parNom||'' });
  return { ok:true, message:'Commentaire enregistré.', validation:v };
}

function decisionLabel(d) {
  return {valide:'Validé',refuse:'Refusé',complement:'Complément demandé',orientation:'Orientation donnée'}[d]||d;
}

// En attente de cette personne : budget en validation, et pas encore d'avis de son rôle.
// Un signataire du CODIR voit tous les budgets en validation : c'est lui qui les clôt.
function enAttenteDe(v, role, signataire){
  v = ensureValidation(v);
  if(v.statut !== 'en_cours') return false;
  if(signataire) return true;
  if(!VALIDATOR_ROLES.includes(role)) return false;
  return !(v.decisions[role] && v.decisions[role].decision === 'valide');
}

export {
  VALIDATION_STAGES, VALIDATOR_LABELS, VALIDATOR_ROLES,
  newValidation, ensureValidation, validateursEtage, etageComplet,
  appliquerDecision, ajouterCommentaire, decisionLabel, enAttenteDe
};
