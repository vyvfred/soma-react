import { useEffect, useMemo, useState } from 'react';
import { loadNetworkBudgets } from '../../lib/budgetApi.js';
import { agencesOps } from '../../config/agences.js';
import SelecteurSociete, { useSociete } from '../SelecteurSociete.jsx';
import { statutLabel } from '../../config/statut.js';
import { STRUCTURES } from '../../domain/calculations.js';
import { entiteDepuisBudget } from '../../domain/consolideSIG.js';
import { auteursBudget, ECRANS_AUTEURS } from '../../domain/auteursBudget.js';
import { useTri, ThTri } from '../Tri.jsx';

const p0 = (v) => Math.round(v) + ' %';

// Qui a écrit les budgets : part des champs remplis par le REX et par le DR, par agence (direction générale et financière)
export default function AuteursScreen() {
  const [st, setSt] = useState({ loading: true, map: null, error: null });
  const [societe, setSociete] = useSociete();
  useEffect(() => { let on = true; loadNetworkBudgets().then((map) => on && setSt({ loading: false, map })).catch((e) => on && setSt({ loading: false, error: e.message })); return () => { on = false; }; }, []);
  const lignes = useMemo(() => {
    if (!st.map) return [];
    return agencesOps(societe).filter((o) => !STRUCTURES.includes(o.nom)).map(({ nom }) => {
      const b = st.map[nom];
      let a = null; try { a = b && b.data ? entiteDepuisBudget(nom, b.data) : null; } catch (e) { a = null; }
      return { nom, statut: b ? statutLabel(b.statut) : 'non commencé', au: a ? auteursBudget(a) : null };
    }).sort((x, y) => ((y.au ? y.au.pctDR : -1) - (x.au ? x.au.pctDR : -1)) || x.nom.localeCompare(y.nom));
  }, [st.map, societe]);
  const t = useTri();
  if (st.loading) return <div className="card"><p className="hint">Chargement des budgets…</p></div>;
  if (st.error) return <div className="card"><p className="hint">Erreur : {st.error}</p></div>;
  const tot = lignes.reduce((s, l) => { if (l.au) { s.t += l.au.total; s.d += l.au.dr; } return s; }, { t: 0, d: 0 });
  const nbDR = lignes.filter((l) => l.au && l.au.dr > 0).length;
  const td = { padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap' };
  return (
    <div className="card" data-testid="auteurs">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}><h2 style={{ margin: 0 }}>Qui a écrit les budgets</h2><SelecteurSociete valeur={societe} onChange={setSociete} /></div>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        Pour chaque budget, la part des valeurs saisies par le REX et celle saisie par le DR à sa place (valeurs en orange dans SOMA).
        Une valeur jamais modifiée par le DR compte pour le REX, y compris l'équipe importée par le contrôle de gestion.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="kpi"><div className="label">Réseau : saisi par les REX</div><div className="value">{tot.t ? p0((tot.t - tot.d) / tot.t * 100) : '—'}</div><div className="note">{(tot.t - tot.d).toLocaleString('fr-FR')} valeurs</div></div>
        <div className="kpi"><div className="label">Réseau : saisi par les DR</div><div className="value">{tot.t ? p0(tot.d / tot.t * 100) : '—'}</div><div className="note">{tot.d.toLocaleString('fr-FR')} valeurs</div></div>
        <div className="kpi"><div className="label">Budgets avec saisie du DR</div><div className="value">{nbDR}</div><div className="note">sur {lignes.filter((l) => l.au).length} budgets</div></div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
          <thead><tr>
            <ThTri t={t} cle="nom" texte style={{ ...td, textAlign: 'left' }}>Agence</ThTri><ThTri t={t} cle="statut" texte style={{ ...td, textAlign: 'left' }}>Statut</ThTri>
            <ThTri t={t} cle="dr" style={{ ...td, minWidth: 180, textAlign: 'left' }}>REX / DR</ThTri><ThTri t={t} cle="rex" style={td}>REX</ThTri><ThTri t={t} cle="dr2" style={td}>DR</ThTri>
            {ECRANS_AUTEURS.map((e) => <ThTri t={t} key={e.cle} cle={'e.' + e.cle} style={td} title="Part saisie par le DR sur cet écran">{e.lib} (DR)</ThTri>)}
          </tr></thead>
          <tbody>
            {t.trier(lignes, (l, k) => { if (k === 'nom') return l.nom; if (k === 'statut') return l.statut; if (!l.au || !l.au.total) return null; if (k === 'rex') return l.au.pctREX; if (k === 'dr' || k === 'dr2') return l.au.pctDR; const e = l.au.ecrans.find((x) => 'e.' + x.cle === k); return e && e.total ? e.pctDR : null; }).map((l) => (
              <tr key={l.nom} data-testid={'auteurs-' + l.nom} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={{ ...td, textAlign: 'left' }}><b>{l.nom}</b></td>
                <td style={{ ...td, textAlign: 'left', color: 'var(--ink65)' }}>{l.statut}</td>
                {l.au && l.au.total ? <>
                  <td style={{ ...td, textAlign: 'left' }}>
                    <div style={{ display: 'flex', height: 10, background: 'var(--bg3)', borderRadius: 3, overflow: 'hidden' }} title={Math.round(l.au.pctREX) + ' % REX, ' + Math.round(l.au.pctDR) + ' % DR'}>
                      <div style={{ width: l.au.pctREX + '%', background: 'var(--violet2, #5b4bd6)' }} /><div style={{ width: l.au.pctDR + '%', background: 'var(--orange, #c45300)' }} />
                    </div>
                  </td>
                  <td style={td}><b>{p0(l.au.pctREX)}</b></td>
                  <td style={{ ...td, color: l.au.dr ? 'var(--orange, #c45300)' : 'var(--ink65)' }}><b>{p0(l.au.pctDR)}</b></td>
                  {l.au.ecrans.map((e) => <td key={e.cle} style={{ ...td, color: e.dr ? 'var(--orange, #c45300)' : 'var(--ink65)' }}>{e.total ? p0(e.pctDR) : '—'}</td>)}
                </> : <td colSpan={3 + ECRANS_AUTEURS.length} style={{ ...td, textAlign: 'left', color: 'var(--ink65)' }}>budget vide</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
