import { useEffect, useState } from 'react';
import StatutConsultable from '../StatutConsultable.jsx';
import { loadNetworkBudgets } from '../../lib/budgetApi.js';
import { agencesOps } from '../../config/agences.js';
import { statutLabel } from '../../config/statut.js';
import { computeComparative } from '../../domain/comparative.js';
import { useTri, ThTri } from '../Tri.jsx';

function Kpi({ label, value, note }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="note">{note || ''}</div>
    </div>
  );
}

// Cellule colorée selon l'écart à la médiane (port fidèle de cellVal).
function Cell({ val, median, unit, higherIsBad }) {
  if (val === null || val === undefined || isNaN(val)) {
    return <td style={{ color: 'var(--ink30)', textAlign: 'right' }}>—</td>;
  }
  const isBad = (higherIsBad && val > median * 1.15) || (!higherIsBad && val < median * 0.85);
  const isGood = (!higherIsBad && val > median * 1.10) || (higherIsBad && val < median * 0.85);
  const color = isBad ? 'var(--orange, #c45300)' : isGood ? 'var(--green, #2e7d6f)' : 'var(--ink)';
  const indicator = isBad ? ' ▲' : isGood ? ' ▼' : '';
  return (
    <td style={{ textAlign: 'right', fontFamily: 'DM Mono, monospace', color, fontWeight: isBad || isGood ? 700 : 400 }}>
      {val}{unit}{indicator}
    </td>
  );
}

export default function ComparativeScreen() {
  const [state, setState] = useState({ loading: true, error: null, map: null });
  const [k, setK] = useState(0);
  const t = useTri();

  useEffect(() => {
    let active = true;
    loadNetworkBudgets()
      .then((map) => { if (active) setState({ loading: false, error: null, map }); })
      .catch((err) => { if (active) setState({ loading: false, error: err.message || 'Erreur de chargement', map: null }); });
    return () => { active = false; };
  }, [k]);

  if (state.loading) return <div className="card"><h2>Vue comparative</h2><p className="hint">Chargement des budgets du réseau…</p></div>;
  if (state.error) return <div className="card"><h2>Vue comparative</h2><p className="hint">Impossible de charger les budgets : {state.error}</p></div>;

  const ops = agencesOps('VYV');
  const { rows, withData, medians, atypiques } = computeComparative(state.map || {}, ops);

  let insight = '';
  if (withData.length >= 2) {
    insight = '<b>' + withData.length + ' agences</b> disposent de données comparables. ';
    if (atypiques.length === 0) {
      insight += "Aucune agence ne s'écarte nettement de la médiane du réseau.";
    } else {
      const ex = atypiques.slice(0, 3).map((a) => '<b>' + a.nom + '</b> (' + a.signaux[0] + ')');
      insight += '<b>' + atypiques.length + '</b> se distingue' + (atypiques.length > 1 ? 'nt' : '') + ' de la médiane : ' + ex.join(', ') + (atypiques.length > 3 ? ', …' : '') + '. En orange, les écarts à regarder.';
    }
  }

  const fmt = (v, d, u) => (v !== null && v !== undefined ? v.toFixed(d) + u : '—');

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}><h2 style={{ margin: 0 }}>Vue comparative du réseau</h2><button data-testid="actualiser" onClick={() => setK((x) => x + 1)} style={{ width: 'auto', margin: 0, fontSize: 11, padding: '6px 12px' }}>↺ Actualiser</button></div>

      <div className="kpis" style={{ marginBottom: 16 }}>
        <Kpi label="TXR médian réseau" value={fmt(medians.txr, 1, ' €/h')} note="2026" />
        <Kpi label="Absentéisme médian" value={fmt(medians.mal, 1, ' %')} note="cible" />
        <Kpi label="Coût horaire médian" value={fmt(medians.ch, 2, ' €/h')} />
        <Kpi label="ETP roulant médian" value={fmt(medians.etp, 2, '')} />
        <Kpi label="Taux HS/CA médian" value={medians.tauxHS !== null ? medians.tauxHS + '%' : '—'} note="budgété" />
        <Kpi label="Agences avec données" value={withData.length + '/' + rows.length} />
      </div>

      {insight ? (
        <div style={{ padding: '12px 16px', background: 'var(--bg2)', border: '1px solid var(--border)', fontSize: 13, lineHeight: 1.6, color: 'var(--ink65)', marginBottom: 16 }}
          dangerouslySetInnerHTML={{ __html: insight }} />
      ) : null}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              <ThTri t={t} cle="nom" texte style={{ textAlign: 'left', padding: '6px 8px' }}>Agence</ThTri>
              <ThTri t={t} cle="zone" texte style={{ padding: '6px 8px' }}>Zone</ThTri>
              <ThTri t={t} cle="statut" texte style={{ padding: '6px 8px' }}>Statut</ThTri>
              <ThTri t={t} cle="txr" style={{ textAlign: 'right', padding: '6px 8px' }} title="TXR moyen réalisé 2026">TXR 2026</ThTri>
              <ThTri t={t} cle="mal" style={{ textAlign: 'right', padding: '6px 8px' }} title="Taux absentéisme cible">Absent.</ThTri>
              <ThTri t={t} cle="ch" style={{ textAlign: 'right', padding: '6px 8px' }} title="Coût horaire moyen agence">Coût h.</ThTri>
              <ThTri t={t} cle="etp" style={{ textAlign: 'right', padding: '6px 8px' }} title="ETP roulants">ETP</ThTri>
              <ThTri t={t} cle="tauxHS" style={{ textAlign: 'right', padding: '6px 8px' }} title="Taux HS / capacité max budgétée">HS/CA</ThTri>
              <ThTri t={t} cle="rexV" style={{ textAlign: 'right', padding: '6px 8px' }} title="Résultat d'exploitation du budget 2027">REX 2027</ThTri>
              <ThTri t={t} cle="rexPct" style={{ textAlign: 'right', padding: '6px 8px' }} title="Résultat d'exploitation 2027 en % du CA 2027">REX/CA</ThTri>
            </tr>
          </thead>
          <tbody>
            {t.trier(rows, (r, c) => r[c]).map((r) => {
              const st = r.statut === '—' ? 'brouillon' : r.statut;
              return (
                <tr key={r.nom}>
                  <td style={{ padding: '4px 8px' }}><b>{r.nom}</b></td>
                  <td style={{ textAlign: 'center', padding: '4px 8px' }}>{r.zone}</td>
                  <td style={{ padding: '4px 8px' }}>{r.statut === '—' ? <span className={'statut ' + st}>{statutLabel(st)}</span> : <StatutConsultable agence={r.nom} statut={st} />}</td>
                  <Cell val={r.txr} median={medians.txr} unit=" €/h" higherIsBad={false} />
                  <Cell val={r.mal} median={medians.mal} unit=" %" higherIsBad={true} />
                  <Cell val={r.ch} median={medians.ch} unit=" €/h" higherIsBad={true} />
                  <Cell val={r.etp} median={medians.etp} unit="" higherIsBad={false} />
                  <Cell val={r.tauxHS} median={medians.tauxHS} unit=" %" higherIsBad={true} />
                  <td className="num" style={{ textAlign: 'right', padding: '4px 8px', color: r.rexV < 0 ? 'var(--orange, #c45300)' : undefined }}>{r.rexV === null ? '—' : Math.round(r.rexV / 1000).toLocaleString('fr-FR') + ' k€'}</td>
                  <td className="num" style={{ textAlign: 'right', padding: '4px 8px', color: r.rexPct < 0 ? 'var(--orange, #c45300)' : undefined }}>{r.rexPct === null ? '—' : (Math.round(r.rexPct * 10) / 10).toLocaleString('fr-FR') + ' %'}</td>
                </tr>
              );
            })}
          </tbody>
          {(() => { const av = rows.filter((r) => r.rexV !== null); const rv = av.reduce((x, r) => x + r.rexV, 0), ca = av.reduce((x, r) => x + (r.ca27 || 0), 0); return av.length ? (
            <tfoot><tr data-testid="comparative-total" style={{ borderTop: '2px solid var(--border)', fontWeight: 700 }}>
              <td style={{ padding: '4px 8px' }} colSpan={8}>Réseau ({av.length} budgets)</td>
              <td className="num" style={{ textAlign: 'right', padding: '4px 8px' }}>{Math.round(rv / 1000).toLocaleString('fr-FR')} k€</td>
              <td className="num" style={{ textAlign: 'right', padding: '4px 8px' }}>{ca ? (Math.round(rv / ca * 1000) / 10).toLocaleString('fr-FR') + ' %' : '—'}</td>
            </tr></tfoot>) : null; })()}
        </table>
        <p className="hint" style={{ fontSize: 11, marginTop: 6 }}>Touchez un en-tête pour trier : ▼ du plus élevé au plus faible, ▲ l'inverse.</p>
      </div>
    </div>
  );
}
