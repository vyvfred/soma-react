import { useState } from 'react';
import { sb } from '../lib/supabase.js';
import { preparerPublication } from '../domain/publierResult.js';
import { statutLabel } from '../config/statut.js';

const ANNEE = 2027;
const URL_RESULT = 'https://vyv-result.netlify.app/';

// Contrôle de gestion et admin : envoie le budget de chaque entité (version soumise, sinon active) dans RESULT.
// Republiable autant que nécessaire : chaque publication remplace le budget 2027 précédent dans RESULT.
export default function BoutonPublierResult({ map }) {
  const [etat, setEtat] = useState(null);

  async function publier() {
    const nb = Object.keys(map || {}).length;
    if (!nb) return;
    if (!window.confirm(`Publier le budget ${ANNEE} des ${nb} entités dans RESULT ?\n\nC'est la version en cours de chaque budget (soumise, sinon active). Le budget ${ANNEE} déjà présent dans RESULT est remplacé.`)) return;
    setEtat({ cours: true, msg: 'Calcul des budgets…' });
    try {
      const { data: ents, error: e1 } = await sb.from('result_entites').select('code,nom_soma');
      if (e1) throw e1;
      const codes = Object.fromEntries((ents || []).filter((x) => x.nom_soma).map((x) => [x.nom_soma, x.code]));
      // Laisser l'écran se rafraîchir avant le calcul
      await new Promise((r) => setTimeout(r, 30));
      const p = preparerPublication(map, codes, ANNEE);
      if (p.ecarts.length) throw new Error('écart de résultat net entre SOMA et RESULT pour ' + p.ecarts.map((x) => x.nom).join(', ') + '. Rien n\'a été publié.');
      setEtat({ cours: true, msg: 'Envoi vers RESULT…' });
      const resume = {
        annee: ANNEE, source: 'soma', moisReel: [], moisBudget: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        entites: p.entites.map((x) => ({ nom: x.nom, statut: x.statut })), nbEntites: p.entites.length
      };
      const { error } = await sb.rpc('result_importer', { p_fichier: `SOMA — budgets ${ANNEE}`, p_resume: resume, p_valeurs: p.valeurs });
      if (error) throw error;
      // Tailles (ETP) : mises à jour, sauf celles que le contrôle de gestion a corrigées dans RESULT
      let msgTailles = '';
      if (p.tailles.length) {
        const { data: corrigees } = await sb.from('result_tailles').select('entite').eq('annee', ANNEE).eq('source', 'saisie');
        const garder = new Set((corrigees || []).map((x) => x.entite));
        const aEnvoyer = p.tailles.filter((t) => !garder.has(t.entite)).map((t) => ({ ...t, source: 'soma', maj_le: new Date().toISOString() }));
        const { error: eT } = aEnvoyer.length ? await sb.from('result_tailles').upsert(aEnvoyer) : { error: null };
        msgTailles = eT ? ' Tailles (ETP) non mises à jour : ' + eT.message + '.' : ` ETP mis à jour pour ${aEnvoyer.length} agences${garder.size ? ` (${garder.size} corrigées dans RESULT conservées)` : ''}.`;
      }
      const parStatut = {};
      p.entites.forEach((x) => { const s = statutLabel(x.statut); parStatut[s] = (parStatut[s] || 0) + 1; });
      let msg = `Publié dans RESULT : ${p.entites.length} entités (${Object.entries(parStatut).map(([s, n]) => n + ' ' + s.toLowerCase()).join(', ')}).`;
      if (p.absentes.length) msg += ` Non reconnues dans RESULT : ${p.absentes.join(', ')}.`;
      if (p.erreurs.length) msg += ` Non calculables : ${p.erreurs.join(', ')}.`;
      msg += msgTailles;
      setEtat({ ok: true, msg });
    } catch (e) {
      setEtat({ erreur: true, msg: 'Publication impossible : ' + (e.message || e) });
    }
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button data-testid="publier-result" disabled={!!(etat && etat.cours)} onClick={publier}
        title="Envoie le compte de résultat mensuel de chaque budget dans RESULT, l'outil de suivi réel / budget"
        style={{ width: 'auto', margin: 0, fontSize: 11, padding: '6px 12px' }}>
        {etat && etat.cours ? '⏳ ' + etat.msg : '📤 Publier dans RESULT'}
      </button>
      {etat && !etat.cours ? (
        <span data-testid="publier-result-msg" style={{ fontSize: 11, color: etat.erreur ? 'var(--orange, #c45300)' : 'var(--green, #2e7d6f)' }}>
          {etat.msg} {etat.ok ? <a href={URL_RESULT} target="_blank" rel="noreferrer">Ouvrir RESULT</a> : null}
        </span>
      ) : null}
    </span>
  );
}
