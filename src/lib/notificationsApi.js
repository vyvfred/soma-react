import { sb } from './supabase.js';

// Notifications SOMA (déc. 2026) : créées par la base à chaque changement de statut d'un budget
// (table notifications, chacun ne voit que les siennes) ; ici la lecture et le « lu ».
export async function chargerNotifications(limite = 40) {
  const { data, error } = await sb.from('notifications').select('id,agence,type,titre,message,acteur_nom,created_at,lue_at')
    .order('created_at', { ascending: false }).limit(limite);
  if (error) throw error;
  return data || [];
}
export async function marquerLues(ids) {
  if (!ids || !ids.length) return;
  const { error } = await sb.from('notifications').update({ lue_at: new Date().toISOString() }).in('id', ids);
  if (error) throw error;
}
