import { useEffect, useMemo, useState } from 'react';
import { loadNetworkBudgets } from '../lib/budgetApi.js';
import { chargerReperes } from '../lib/reperesApi.js';
import { evolutionReseau } from '../domain/evolution2027.js';
import { useTri, ThTri } from './Tri.jsx';

// Accueil de la Revue CODIR (déc. 2026) : toutes les agences de la revue d'un coup d'œil — CA 2027 budgété,
// résultat d'exploitation en % du CA, évolution du CA 2027 / 2026 — triables ; un clic ouvre l'agence.
// L'ordre affiché devient l'ordre de passage de la revue (Précédente / Suivante).
const keur = (x) => (x === null || x === undefined ? '—' : Math.round(x / 1000).toLocaleString('fr-FR') + ' k€');
const pct = (x, signe) => (x === null || x === undefined || !isFinite(x) ? '—' : (signe && x > 0 ? '+' : '') + x.toFixed(1).replace('.', ',') + ' %');
const couleur = (x) => (x === null || x === undefined || Math.abs(x) < 0.05 ? 'var(--ink65)' : x > 0 ? 'var(--green, #2e7d6f)' : 'var(--orange, #c45300)');

export function lignesAccueil(ev, agences) {
  const parNom = {}; ((ev && ev.lignes) || []).forEach((l) => { parNom[l.nom] = l; });
  return agences.map((nom) => {
    const l = parNom[nom];
    if (!l || l.vide) return { nom, statut: l ? l.statut : '', ca: null, rexpct: null, evol: null };
    return { nom, statut: l.statut, ca: l.ca.v27, rexpct: l.rexpct.v27, evol: l.ca.pct, provisoire: l.ca.provisoire };
  });
}

export default function RevueAccueil({ agences, onOuvrir, onOrdre }) {
  const [st, setSt] = useState({ loading: true });
  const t = useTri({ cle: 'nom', sens: 1 });
  useEffect(() => {
    let on = true;
    Promise.all([loadNetworkBudgets(), chargerReperes().catch(() => ({}))])
      .then(([map, rep]) => { if (!on) return; let ev = null; try { ev = evolutionReseau(map, rep || {}, agences.map((nom) => ({ nom }))); } catch (e) { ev = { erreur: e.message }; } setSt({ ev }); })
      .catch((e) => on && setSt({ error: e.message }));
    return () => { on = false; };
  }, [agences.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const lignes = useMemo(() => t.trier(lignesAccueil(st.ev, agences), (r, cle) => r[cle]), [st.ev, agences, t.tri]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.ev && onOrdre) onOrdre(lignes.map((r) => r.nom)); }, [lignes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (st.loading) return <div className="card"><p className="hint">Chargement des budgets du réseau…</p></div>;
  if (st.error || (st.ev && st.ev.erreur)) return <div className="card"><p className="hint">Erreur : {st.error || st.ev.erreur}</p></div>;
  const pleines = lignes.filter((r) => r.ca !== null);
  const caTot = pleines.reduce((s, r) => s + r.ca, 0);
  const res = (st.ev && st.ev.reseau) || {};
  const td = { padding: '10px 12px', borderBottom: '1px solid var(--border)', fontSize: 16 };
  const num = { ...td, textAlign: 'right', fontFamily: 'DM Mono, monospace', whiteSpace: 'nowrap' };
  const th = { padding: '8px 12px', fontSize: 13, color: 'var(--ink65)', borderBottom: '2px solid var(--border)' };
  return (
    <div className="card" data-testid="revue-accueil">
      <h2 style={{ margin: '0 0 4px' }}>Vue d'ensemble · {agences.length} budgets</h2>
      <p className="hint" style={{ margin: '0 0 14px', fontSize: 13 }}>
        Touchez un en-tête pour trier (un second toucher inverse) : l'ordre du tableau devient l'ordre de passage de la revue. Touchez une agence pour l'ouvrir.
        Évolution du CA : budget 2027 comparé à l'atterrissage 2026 (réalisé des mois clos + estimation ; * = mois 2026 manquants, estimés).
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr>
            <ThTri cle="nom" t={t} texte style={{ ...th, textAlign: 'left' }}>Agence</ThTri>
            <ThTri cle="ca" t={t} style={{ ...th, textAlign: 'right' }}>CA 2027 budgété</ThTri>
            <ThTri cle="rexpct" t={t} style={{ ...th, textAlign: 'right' }} title="Résultat d'exploitation 2027 en % du CA 2027">Résultat d'exploitation % CA</ThTri>
            <ThTri cle="evol" t={t} style={{ ...th, textAlign: 'right' }} title="(CA 2027 − CA 2026) ÷ CA 2026">Évolution CA 2027 / 2026</ThTri>
          </tr></thead>
          <tbody>
            {lignes.map((r) => (
              <tr key={r.nom} data-testid={'revue-accueil-' + r.nom} onClick={() => onOuvrir(r.nom)} style={{ cursor: 'pointer' }} title={'Ouvrir ' + r.nom}>
                <td style={td}><b>{r.nom}</b>{r.statut ? <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--ink65)' }}>{r.statut}</span> : null}</td>
                <td style={num}>{keur(r.ca)}</td>
                <td style={{ ...num, color: couleur(r.rexpct), fontWeight: 700 }}>{pct(r.rexpct)}</td>
                <td style={{ ...num, color: couleur(r.evol) }}>{pct(r.evol, true)}{r.provisoire ? <span title="2026 en partie estimé" style={{ fontSize: 11, color: 'var(--ink65)' }}> *</span> : null}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr data-testid="revue-accueil-total" style={{ background: 'var(--bg2)' }}>
            <td style={{ ...td, fontWeight: 700 }}>Total {pleines.length} agence{pleines.length > 1 ? 's' : ''}</td>
            <td style={{ ...num, fontWeight: 700 }}>{keur(caTot)}</td>
            <td style={{ ...num, fontWeight: 700, color: couleur(res.rexpct && res.rexpct.v27) }}>{pct(res.rexpct ? res.rexpct.v27 : null)}</td>
            <td style={{ ...num, fontWeight: 700, color: couleur(res.ca && res.ca.pct) }}>{pct(res.ca ? res.ca.pct : null, true)}</td>
          </tr></tfoot>
        </table>
      </div>
    </div>
  );
}
