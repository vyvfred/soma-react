import { sb } from './supabase.js';
import { lignesBudgetBI, ANNEE_BI } from '../domain/exportBI.js';

// Export BI (déc. 2026) : lecture des budgets, écriture de la table bi_budget_valeurs (une agence à la fois)
async function regionsParAgence() {
  const [{ data: ag }, { data: rg }] = await Promise.all([sb.from('agences').select('nom,region_id'), sb.from('regions').select('id,nom')]);
  const nomR = new Map((rg || []).map((r) => [r.id, r.nom]));
  const m = {}; (ag || []).forEach((a) => { m[a.nom] = nomR.get(a.region_id) || ''; });
  return m;
}
async function ecrireAgence(agence, lignes) {
  const { error } = await sb.rpc('bi_remplacer_agence', { p_agence: agence, p_annee: ANNEE_BI, p_lignes: lignes });
  if (error) throw error;
}

// Tous les budgets : lignes BI (pour l'Excel) + réécriture de la table ; onEtape(texte) pour la progression
export async function exporterToutBI(onEtape = () => {}) {
  onEtape('Lecture des budgets…');
  const [{ data: budgets, error }, regions] = await Promise.all([sb.from('budgets').select('agence,statut,data').eq('annee', ANNEE_BI), regionsParAgence()]);
  if (error) throw error;
  const toutes = [], erreurs = [], echecsTable = [];
  const liste = (budgets || []).slice().sort((x, y) => x.agence.localeCompare(y.agence, 'fr'));
  for (let i = 0; i < liste.length; i++) {
    const b = liste[i];
    onEtape('Calcul ' + (i + 1) + ' / ' + liste.length + ' : ' + b.agence);
    let l = [];
    try { l = lignesBudgetBI(b, { region: regions[b.agence] || '' }); } catch (e) { erreurs.push(b.agence); continue; }
    toutes.push(...l);
    try { await ecrireAgence(b.agence, l); } catch (e) { echecsTable.push(b.agence + ' (' + (e.message || e) + ')'); }
    await new Promise((r) => setTimeout(r, 0)); // laisse respirer l'interface
  }
  return { lignes: toutes, erreurs, echecsTable };
}

// Une agence (appelé après une validation définitive) ; une erreur n'empêche jamais la validation
export async function majBIAgence(agence) {
  try {
    const [{ data: b }, regions] = await Promise.all([sb.from('budgets').select('agence,statut,data').eq('agence', agence).eq('annee', ANNEE_BI).maybeSingle(), regionsParAgence()]);
    if (!b) return;
    await ecrireAgence(agence, lignesBudgetBI(b, { region: regions[agence] || '' }));
  } catch (e) { console.warn('BI', agence, e && e.message); }
}
