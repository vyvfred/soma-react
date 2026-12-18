import { sb } from './supabase.js';
import { budgetData as budgetDataOf, migrateAgency } from '../domain/budgetMapper.js';

// Organisation des départs en congés (déc. 2026) : table organisation_conges, une ligne par agence et par année
const ANNEE = 2027;
export async function chargerOrgaConges(agence) {
  const { data, error } = await sb.from('organisation_conges').select('data,updated_at').eq('agence', agence).eq('annee', ANNEE).maybeSingle();
  if (error) throw error;
  return (data && data.data) || {};
}
export async function enregistrerOrgaConges(agence, data) {
  const { error } = await sb.from('organisation_conges').upsert({ agence, annee: ANNEE, data }, { onConflict: 'agence,annee' });
  if (error) throw error;
}
// Budget validé de l'agence (version soumise et validée), prêt pour le calcul
export async function chargerBudgetValide(agence) {
  const { data, error } = await sb.from('budgets').select('statut,data').eq('agence', agence).eq('annee', ANNEE).maybeSingle();
  if (error) throw error;
  if (!data) return { statut: null, agency: null };
  let a = budgetDataOf(data.data);
  try { a = migrateAgency(a); } catch (e) { /* budget ancien : utilisé tel quel */ }
  if (a && !a.name) a.name = agence;
  return { statut: data.statut, agency: a };
}
