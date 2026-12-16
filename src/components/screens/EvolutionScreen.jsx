import { useEffect, useState } from 'react';
import { loadNetworkBudgets, loadAgencesRegion } from '../../lib/budgetApi.js';
import { chargerReperes } from '../../lib/reperesApi.js';
import { agencesOps } from '../../config/agences.js';
import SelecteurSociete, { useSociete } from '../SelecteurSociete.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTri, ThTri } from '../Tri.jsx';
import { evolutionReseau, INDICATEURS_EVOLUTION, ESSENTIEL_EVOLUTION, METHODES_EVOLUTION, METHODE_COMMUNE } from '../../domain/evolution2027.js';

const k = (v) => (v === null || v === undefined ? '—' : Math.round(v / 1000).toLocaleString('fr-FR') + ' k€');
const kd = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + Math.round(v / 1000).toLocaleString('fr-FR') + ' k€');
const tx = (v) => (v === null || v === undefined ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' €/h');
const txd = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' €/h');
const pc = (v) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %');
const p1 = (v) => (v === null || v === undefined || !isFinite(v) ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %');
const ptd = (v) => (v === null || v === undefined || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' pt');
const val = (cle, v) => (cle === 'txr' ? tx(v) : cle === 'rexpct' ? p1(v) : k(v));
const dlt = (cle, v) => (cle === 'txr' ? txd(v) : cle === 'rexpct' ? ptd(v) : kd(v));
// Hausse de masse salariale : défavorable ; hausse de CA, TXR, EBE : favorable
const couleur = (cle, d) => (d === null || d === undefined || Math.abs(d) < 1e-9 ? 'var(--ink65)' : ((cle === 'ms' ? -d : d) > 0 ? 'var(--green, #2e7d6f)' : 'var(--orange, #c45300)'));

// Évolution 2026 → budget 2027 de toutes les agences : CA, masse salariale, TXR, EBE (direction générale et financière)
export default function EvolutionScreen() {
  const { profile } = useAuth();
  const [st, setSt] = useState({ loading: true });
  const [ind, setInd] = useState('essentiel');
  const [societe, setSociete] = useSociete();
  useEffect(() => {
    let on = true;
    const estDR = profile && profile.role === 'dr';
    Promise.all([loadNetworkBudgets(), chargerReperes(), estDR ? loadAgencesRegion(profile.region_id) : Promise.resolve(null)])
      .then(([map, rep, region]) => on && setSt({ loading: false, map, rep, region }))
      .catch((e) => on && setSt({ loading: false, error: e.message }));
    return () => { on = false; };
  }, []);
  // Calcul juste après l'affichage (la page ne reste pas figée) ; calculs partagés via avecCacheMoteur
  const [ev, setEv] = useState(null);
  const [methode, setMethode] = useState(null);
  const t = useTri();
  useEffect(() => {
    setEv(null);
    if (!st.map) return undefined;
    const t = setTimeout(() => {
      const ops = st.region ? agencesOps(societe).filter((o) => st.region.includes(o.nom)) : agencesOps(societe);
      try { setEv(evolutionReseau(st.map, st.rep || {}, ops)); } catch (e) { setEv({ erreur: e.message }); }
    }, 30);
    return () => clearTimeout(t);
  }, [st.map, st.rep, st.region, societe]);
  if (st.loading) return <div className="card"><p className="hint">Chargement…</p></div>;
  if (st.error || (ev && ev.erreur)) return <div className="card"><p className="hint">Erreur : {st.error || ev.erreur}</p></div>;
  if (!ev) return <div className="card"><h2 style={{ marginTop: 0 }}>Évolution 2026 → budget 2027</h2><p className="hint" data-testid="evol-calcul">⏳ Calcul des indicateurs de toutes les agences…</p></div>;
  const info = (cle, lib) => (
    <button type="button" data-testid={'evol-info-' + cle} onClick={() => setMethode(methode === cle ? null : cle)} title={'Méthode de calcul : ' + lib} aria-label={'Méthode de calcul : ' + lib}
      style={{ width: 'auto', margin: '0 0 0 6px', padding: '0 6px', fontSize: 11, lineHeight: '16px', borderRadius: 9, fontWeight: 700, opacity: methode === cle ? 1 : 0.75 }}>ⓘ</button>
  );
  const inds = ind === 'tous' ? INDICATEURS_EVOLUTION : ind === 'essentiel' ? INDICATEURS_EVOLUTION.filter((i) => ESSENTIEL_EVOLUTION.includes(i.cle)) : INDICATEURS_EVOLUTION.filter((i) => i.cle === ind);
  const td = { padding: '5px 8px', textAlign: 'right', whiteSpace: 'nowrap' };
  return (
    <div className="card" data-testid="evolution">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}><h2 style={{ margin: 0 }}>Évolution 2026 → budget 2027</h2><SelecteurSociete valeur={societe} onChange={setSociete} /></div>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        2026 = atterrissage : réalisé des mois clos et estimation du contrôle de gestion pour les autres. L'EBE 2026 prend le budget 2026 des mois non clos (*).
        TXR 2026 : valeur des Données agences ; TXR 2027 : TXR moyen du budget. Touchez ⓘ sur un indicateur pour le détail du calcul.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 10, marginBottom: 14, maxWidth: 1280 }}>
        {INDICATEURS_EVOLUTION.map(({ cle, lib }) => {
          const r = ev.reseau[cle];
          return (
            <div key={cle} className="kpi" data-testid={'evol-kpi-' + cle}>
              <div className="label">{lib} {cle === 'txr' ? '(moyenne réseau)' : cle === 'rexpct' ? '(réseau)' : '(total réseau)'}{info(cle, lib)}</div>
              <div className="value" style={{ color: couleur(cle, r.delta) }}>{cle === 'rexpct' ? ptd(r.delta) : pc(r.pct)}</div>
              <div className="note">{val(cle, r.v26)} → {val(cle, r.v27)} · {dlt(cle, r.delta)}</div>
              <div className="note">Moyenne par agence : {dlt(cle, r.deltaMoyen)} · {pc(r.pctMoyen)} ({r.n} agences)</div>
            </div>
          );
        })}
      </div>
      {methode ? (() => { const m = METHODES_EVOLUTION[methode], lib = INDICATEURS_EVOLUTION.find((i) => i.cle === methode).lib; return (
        <div data-testid="evol-methode" style={{ margin: '0 0 12px', padding: '12px 14px', border: '1px solid var(--blue2, #4a9eff)', background: 'rgba(74,158,255,.07)', fontSize: 13, lineHeight: 1.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <b>Comment est calculé : {lib}</b>
            <button type="button" onClick={() => setMethode(null)} aria-label="Fermer" style={{ width: 'auto', margin: 0, padding: '0 8px' }}>✕</button>
          </div>
          <div><b>2026</b> : {m.v26}{methode !== 'txr' && ev.moisClos !== null ? ' Mois clos à ce jour : ' + ev.moisClos + ' sur 12.' : ''}</div>
          <div style={{ marginTop: 4 }}><b>2027</b> : {m.v27}</div>
          <div style={{ marginTop: 4 }}><b>Écart et %</b> : {METHODE_COMMUNE} {m.sens}</div>
        </div>); })() : null}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8, fontSize: 12 }}>
        {[['essentiel', 'Essentiel'], ['tous', 'Tout']].concat(INDICATEURS_EVOLUTION.map((i) => [i.cle, i.lib])).map(([c, l]) => (
          <button key={c} type="button" onClick={() => setInd(c)} style={{ width: 'auto', margin: 0, padding: '4px 10px', fontSize: 12, fontWeight: ind === c ? 700 : 400, opacity: ind === c ? 1 : 0.7 }}>{l}</button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
          <thead>
            <tr><ThTri t={t} cle="nom" texte style={{ ...td, textAlign: 'left' }} rowSpan={2}>Agence</ThTri>{inds.map((i) => <th key={i.cle} colSpan={4} style={{ ...td, textAlign: 'center', borderLeft: '1px solid var(--border)' }}>{i.lib}{info(i.cle, i.lib)}</th>)}</tr>
            <tr>{inds.map((i) => [['v26', '2026'], ['v27', '2027'], ['delta', 'Écart'], ['pct', '%']].map(([c, h], j) => <ThTri t={t} key={i.cle + h} cle={i.cle + '.' + c} style={{ ...td, borderLeft: j ? undefined : '1px solid var(--border)', color: 'var(--ink65)', fontWeight: 400 }}>{h}</ThTri>))}</tr>
          </thead>
          <tbody>
            {t.trier(ev.lignes, (l, c) => { if (c === 'nom') return l.nom; if (l.vide) return null; const [i, f] = c.split('.'); return l[i] ? l[i][f] : null; }).map((l) => (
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
