import { useEffect, useMemo, useState } from 'react';
import { loadNetworkBudgets, loadAgencesRegion } from '../../lib/budgetApi.js';
import { chargerReperes } from '../../lib/reperesApi.js';
import { agencesOps } from '../../config/agences.js';
import SelecteurSociete, { useSociete } from '../SelecteurSociete.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { evolutionReseau, INDICATEURS_EVOLUTION } from '../../domain/evolution2027.js';

const k = (v) => (v === null || v === undefined ? '—' : Math.round(v / 1000).toLocaleString('fr-FR') + ' k€');
const kd = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + Math.round(v / 1000).toLocaleString('fr-FR') + ' k€');
const tx = (v) => (v === null || v === undefined ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' €/h');
const txd = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' €/h');
const pc = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %');
const val = (cle, v) => (cle === 'txr' ? tx(v) : k(v));
const dlt = (cle, v) => (cle === 'txr' ? txd(v) : kd(v));
// Hausse de masse salariale : défavorable ; hausse de CA, TXR, EBE : favorable
const couleur = (cle, d) => (d === null || d === undefined || Math.abs(d) < 1e-9 ? 'var(--ink65)' : ((cle === 'ms' ? -d : d) > 0 ? 'var(--green, #2e7d6f)' : 'var(--orange, #c45300)'));

// Évolution 2026 → budget 2027 de toutes les agences : CA, masse salariale, TXR, EBE (direction générale et financière)
export default function EvolutionScreen() {
  const { profile } = useAuth();
  const [st, setSt] = useState({ loading: true });
  const [ind, setInd] = useState('tous');
  const [societe, setSociete] = useSociete();
  useEffect(() => {
    let on = true;
    const estDR = profile && profile.role === 'dr';
    Promise.all([loadNetworkBudgets(), chargerReperes(), estDR ? loadAgencesRegion(profile.region_id) : Promise.resolve(null)])
      .then(([map, rep, region]) => on && setSt({ loading: false, map, rep, region }))
      .catch((e) => on && setSt({ loading: false, error: e.message }));
    return () => { on = false; };
  }, []);
  const ev = useMemo(() => {
    if (!st.map) return null;
    const ops = st.region ? agencesOps(societe).filter((o) => st.region.includes(o.nom)) : agencesOps(societe);
    return evolutionReseau(st.map, st.rep || {}, ops);
  }, [st.map, st.rep, st.region, societe]);
  if (st.loading) return <div className="card"><p className="hint">Chargement…</p></div>;
  if (st.error || !ev) return <div className="card"><p className="hint">Erreur : {st.error}</p></div>;
  const inds = ind === 'tous' ? INDICATEURS_EVOLUTION : INDICATEURS_EVOLUTION.filter((i) => i.cle === ind);
  const td = { padding: '5px 8px', textAlign: 'right', whiteSpace: 'nowrap' };
  return (
    <div className="card" data-testid="evolution">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}><h2 style={{ margin: 0 }}>Évolution 2026 → budget 2027</h2><SelecteurSociete valeur={societe} onChange={setSociete} /></div>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        2026 = atterrissage : réalisé des mois clos et estimation du contrôle de gestion pour les autres. L'EBE 2026 prend le budget 2026 des mois non clos (*).
        TXR 2026 : valeur des Données agences ; TXR 2027 : TXR moyen du budget.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginBottom: 14 }}>
        {INDICATEURS_EVOLUTION.map(({ cle, lib }) => {
          const r = ev.reseau[cle];
          return (
            <div key={cle} className="kpi" data-testid={'evol-kpi-' + cle}>
              <div className="label">{lib} {cle === 'txr' ? '(moyenne réseau)' : '(total réseau)'}</div>
              <div className="value" style={{ color: couleur(cle, r.delta) }}>{pc(r.pct)}</div>
              <div className="note">{val(cle, r.v26)} → {val(cle, r.v27)} · {dlt(cle, r.delta)}</div>
              <div className="note">Moyenne par agence : {dlt(cle, r.deltaMoyen)} · {pc(r.pctMoyen)} ({r.n} agences)</div>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8, fontSize: 12 }}>
        {[['tous', 'Tout']].concat(INDICATEURS_EVOLUTION.map((i) => [i.cle, i.lib])).map(([c, l]) => (
          <button key={c} type="button" onClick={() => setInd(c)} style={{ width: 'auto', margin: 0, padding: '4px 10px', fontSize: 12, fontWeight: ind === c ? 700 : 400, opacity: ind === c ? 1 : 0.7 }}>{l}</button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
          <thead>
            <tr><th style={{ ...td, textAlign: 'left' }} rowSpan={2}>Agence</th>{inds.map((i) => <th key={i.cle} colSpan={4} style={{ ...td, textAlign: 'center', borderLeft: '1px solid var(--border)' }}>{i.lib}</th>)}</tr>
            <tr>{inds.map((i) => ['2026', '2027', 'Écart', '%'].map((h, j) => <th key={i.cle + h} style={{ ...td, borderLeft: j ? undefined : '1px solid var(--border)', color: 'var(--ink65)', fontWeight: 400 }}>{h}</th>))}</tr>
          </thead>
          <tbody>
            {ev.lignes.map((l) => (
              <tr key={l.nom} data-testid={'evol-' + l.nom} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={{ ...td, textAlign: 'left' }}><b>{l.nom}</b>{l.vide ? <span style={{ color: 'var(--ink65)' }}> · {l.statut}</span> : null}</td>
                {l.vide ? <td colSpan={inds.length * 4} /> : inds.map((i) => {
                  const x = l[i.cle];
                  return [
                    <td key={i.cle + 'a'} style={{ ...td, borderLeft: '1px solid var(--border)', color: 'var(--ink65)' }}>{val(i.cle, x.v26)}{x.provisoire ? '*' : ''}</td>,
                    <td key={i.cle + 'b'} style={td}>{val(i.cle, x.v27)}</td>,
                    <td key={i.cle + 'c'} style={{ ...td, color: couleur(i.cle, x.delta) }}>{dlt(i.cle, x.delta)}</td>,
                    <td key={i.cle + 'd'} style={{ ...td, color: couleur(i.cle, x.delta), fontWeight: 700 }}>{pc(x.pct)}</td>
                  ];
                })}
              </tr>
            ))}
            <tr style={{ borderTop: '2px solid var(--border)', fontWeight: 700 }}>
              <td style={{ ...td, textAlign: 'left' }}>Réseau</td>
              {inds.map((i) => { const r = ev.reseau[i.cle]; return [
                <td key={i.cle + 'a'} style={{ ...td, borderLeft: '1px solid var(--border)' }}>{val(i.cle, r.v26)}</td>,
                <td key={i.cle + 'b'} style={td}>{val(i.cle, r.v27)}</td>,
                <td key={i.cle + 'c'} style={{ ...td, color: couleur(i.cle, r.delta) }}>{dlt(i.cle, r.delta)}</td>,
                <td key={i.cle + 'd'} style={{ ...td, color: couleur(i.cle, r.delta) }}>{pc(r.pct)}</td>]; })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
