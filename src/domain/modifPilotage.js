// Modification d'un budget soumis par le contrôle de gestion ou la direction financière (déc. 2026).
// Le budget garde son statut et son étape de validation. Chaque changement fait sur la version ouverte est
// reporté dans toutes les autres versions remplies de l'agence (choix de la direction), puis tracé dans le
// journal de validation (« Modifié par le contrôle de gestion »). Fonctions PURES.

const J = (v) => JSON.stringify(v === undefined ? null : v);
const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const copie = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Chemins modifiés entre deux états d'une version : au plus fin pour les objets et les listes de même
// longueur ; une liste qui change de longueur (salarié ajouté ou retiré) est reportée en entier.
export function cheminsModifies(avant, apres, prefixe = [], out = []) {
  if (J(avant) === J(apres)) return out;
  if (estObjet(avant) && estObjet(apres)) {
    const cles = new Set([...Object.keys(avant), ...Object.keys(apres)]);
    cles.forEach((k) => cheminsModifies(avant[k], apres[k], prefixe.concat(k), out));
    return out;
  }
  if (Array.isArray(avant) && Array.isArray(apres) && avant.length === apres.length) {
    apres.forEach((x, i) => cheminsModifies(avant[i], x, prefixe.concat(i), out));
    return out;
  }
  out.push(prefixe);
  return out;
}

function lire(o, chemin) { return chemin.reduce((x, k) => (x === null || x === undefined ? undefined : x[k]), o); }
function ecrire(o, chemin, v) {
  if (!chemin.length) return;
  let x = o;
  for (let i = 0; i < chemin.length - 1; i++) {
    const k = chemin[i], suivant = chemin[i + 1];
    if (x[k] === null || typeof x[k] !== 'object') x[k] = typeof suivant === 'number' ? [] : {};
    x = x[k];
  }
  const fin = chemin[chemin.length - 1];
  if (v === undefined) { if (Array.isArray(x)) x[fin] = null; else delete x[fin]; } else x[fin] = v;
}

// Reporte dans les autres versions remplies chaque changement fait sur la version active.
// Modifie `versions` en place ; renvoie les rubriques (clés de premier niveau) touchées.
export function reporterToutesVersions(versions, active, avant, apres) {
  const chemins = cheminsModifies(avant || {}, apres || {});
  if (!chemins.length) return [];
  Object.keys(versions || {}).forEach((v) => {
    const x = versions[v];
    if (v === active || !x || !Object.keys(x).length) return;
    chemins.forEach((c) => { if (c.length) ecrire(x, c, copie(lire(apres, c))); });
  });
  return [...new Set(chemins.map((c) => String(c[0])).filter((k) => k && k !== 'undefined'))];
}

// Libellés des rubriques, pour le journal et le bandeau
const LIB_RUBRIQUES = {
  employees: 'équipe', rex: 'charges', refs: 'activité', cal: 'calendrier', presence: 'congés et absences',
  targetCA: 'objectif de CA', targetTXR: 'TXR', histTXR: 'TXR', targetAbsRate: 'absentéisme', hs50: 'heures sup',
  hs50Mode: 'heures sup', periodesPaie: 'périodes de paie', indemnites: 'indemnités', costHour: 'coût horaire',
  tauxHoraireBrut: 'coût horaire', tauxChargePatronal: 'coût horaire', histCA: 'données agences', histCA2025: 'données agences',
  histTXR2026: 'données agences', ratioMaintien: 'données agences', msNRBrutMensuel: 'improductifs', msNRTauxCharges: 'improductifs', etpNR: 'improductifs', lignesMSPlus: 'lignes de masse salariale'
};
const IGNOREES = ['cpEntiers', 'uniteCP', 'calScolaire', 'cgLocked', 'name'];
export function libRubriques(cles) {
  return [...new Set((cles || []).filter((k) => !IGNOREES.includes(k)).map((k) => LIB_RUBRIQUES[k] || 'paramètres'))];
}

// Trace dans le journal de validation. Plusieurs enregistrements de la même personne le même jour
// forment une seule ligne (sinon chaque frappe ajouterait une entrée).
export function tracerModifPilotage(validation, { par, role, version, rubriques, date = new Date().toISOString() }) {
  const val = validation ? JSON.parse(JSON.stringify(validation)) : {};
  const h = Array.isArray(val.historique) ? val.historique : [];
  const libs = libRubriques(rubriques);
  if (!libs.length) return val;
  const der = h[h.length - 1];
  if (der && der.type === 'modif_cg' && der.par === par && String(der.date).slice(0, 10) === date.slice(0, 10)) {
    der.date = date; der.rubriques = [...new Set([...(der.rubriques || []), ...libs])];
  } else h.push({ type: 'modif_cg', date, par: par || 'Contrôle de gestion', role: role || 'cg', version, rubriques: libs });
  val.historique = h;
  return val;
}

// Dernière modification du pilotage postérieure à la dernière soumission (affichée en bandeau), ou null
export function derniereModifPilotage(validation) {
  const h = (validation && validation.historique) || [];
  let res = null;
  h.forEach((e) => {
    if (e.type === 'soumission' || e.type === 'resoumission' || e.type === 'retour_brouillon') res = null;
    else if (e.type === 'modif_cg') res = res && res.date > e.date ? res : e;
  });
  return res;
}
