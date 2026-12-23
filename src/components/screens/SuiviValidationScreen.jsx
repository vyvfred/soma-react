import { useEffect, useMemo, useState } from 'react';
import { loadBudgetsForValidation, loadAffectationData } from '../../lib/budgetApi.js';
import { agencesOps, societeDe } from '../../config/agences.js';
import SelecteurSociete, { useSociete } from '../SelecteurSociete.jsx';
import { STRUCTURES } from '../../domain/calculations.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { suiviValidations, COLONNES, LIB_ROLE, SEUIL_ATTENTE_JOURS, SEUIL_REFUS_JOURS, messageRelance } from '../../domain/suiviValidation.js';

const fDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : 'date inconnue');
const jrs = (n) => n + ' j';
const COUL_COL = { brouillon: 'var(--ink65)', refuse: 'var(--orange, #c45300)', e1: 'var(--blue2, #3d6fd6)', e2: 'var(--violet2, #5b4bd6)', e3: 'var(--amber, #b7791f)', valide: 'var(--green, #2e7d6f)' };
const COUL_EV = { soumission: 'var(--blue2, #3d6fd6)', resoumission: 'var(--blue2, #3d6fd6)', decision: 'var(--green, #2e7d6f)', etage: 'var(--green, #2e7d6f)', refus: 'var(--orange, #c45300)', commentaire: 'var(--violet2, #5b4bd6)', modif: 'var(--orange, #c45300)', retour: 'var(--orange, #c45300)' };

function Carte({ l, choisie, onClick }) {
  const attente = l.colonne.startsWith('e');
  return (
    <button type="button" data-testid={'carte-' + l.nom} onClick={onClick}
      style={{ all: 'unset', display: 'block', cursor: 'pointer', background: 'var(--bg1, #fff)', border: '1px solid ' + (choisie ? 'var(--violet2, #5b4bd6)' : 'var(--border)'), borderLeft: '3px solid ' + (l.alerte ? 'var(--orange, #c45300)' : COUL_COL[l.colonne]), borderRadius: 6, padding: '6px 8px', marginBottom: 6, fontSize: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
        <b>{l.nom}</b>
        {(attente || l.colonne === 'refuse') && l.depuis ? <span style={{ color: l.alerte ? 'var(--orange, #c45300)' : 'var(--ink65)', fontWeight: l.alerte ? 700 : 400 }}>{l.approx ? '≥ ' : ''}{jrs(l.jours)}</span> : null}
      </div>
      {attente ? <div style={{ color: 'var(--ink65)', marginTop: 2 }}>
        {l.valides.length ? <>{l.valides.map((r) => LIB_ROLE[r]).join(', ')} : validé · </> : null}attend {l.manquants.map((r) => (r === 'dr' && l.dr ? l.dr : LIB_ROLE[r])).join(', ')}
      </div> : null}
      {l.nonCommence ? <div style={{ color: 'var(--ink65)' }}>pas commencé</div> : null}
      {l.nbRefus ? <div style={{ color: 'var(--orange, #c45300)', marginTop: 2 }}>{l.nbRefus} refus</div> : null}
    </button>
  );
}

function Frise({ l }) {
  return (
    <div data-testid="frise" style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '10px 14px', marginTop: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <b style={{ fontSize: 14 }}>Vie du budget · {l.nom}</b>
        <span style={{ fontSize: 12, color: 'var(--ink65)' }}>{COLONNES.find((c) => c.cle === l.colonne).lib}{l.version ? ' · version soumise ' + l.version.toUpperCase() : ''}{l.dr ? ' · DR : ' + l.dr : ''}</span>
      </div>
      {!l.journal.length ? <p className="hint" style={{ margin: 0 }}>Pas encore soumis.</p> : (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {l.journal.map((e, i) => (
            <li key={i} style={{ display: 'flex', gap: 10, padding: '5px 0', borderTop: i ? '1px dashed var(--border)' : 'none', fontSize: 12 }}>
              <span style={{ width: 9, height: 9, borderRadius: 5, background: COUL_EV[e.type] || 'var(--ink65)', marginTop: 4, flex: 'none' }} />
              <span style={{ width: 92, flex: 'none', color: 'var(--ink65)' }}>{fDate(e.date)}</span>
              <span style={{ flex: 1 }}>
                <b style={{ color: e.type === 'refus' ? 'var(--orange, #c45300)' : undefined }}>{e.lib}</b>
                {e.par ? <> par {e.par}</> : null}{e.version ? <> · {String(e.version).toUpperCase()}</> : null}
                {e.reconstitue ? <span style={{ color: 'var(--ink65)' }}> (reconstitué)</span> : null}
                {e.commentaire ? <div style={{ color: 'var(--ink80, #333)', marginTop: 2, whiteSpace: 'pre-wrap' }}>« {e.commentaire} »</div> : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// Suivi des validations : circuit en colonnes, décisions en attente par valideur, vie de chaque budget
export default function SuiviValidationScreen() {
  const { profile } = useAuth();
  const [st, setSt] = useState({ loading: true });
  const [choix, setChoix] = useState(null);
  const [societe, setSociete] = useSociete();
  const [retardSeul, setRetardSeul] = useState(false);
  const [copie, setCopie] = useState(null);
  useEffect(() => {
    let on = true;
    Promise.all([loadBudgetsForValidation(profile), loadAffectationData().catch(() => null)])
      .then(([{ budgets, noRegion }, aff]) => {
        const drPar = {};
        if (aff) Object.keys(aff.agMap || {}).forEach((nom) => { const d = (aff.drs || []).find((x) => x.region_id && x.region_id === aff.agMap[nom]); if (d) drPar[nom] = d.nom; });
        const noms = profile.role === 'dr' ? budgets.map((b) => b.agence) : agencesOps('toutes').map((o) => o.nom);
        if (on) setSt({ loading: false, rows: budgets, noms: noms.filter((n) => !STRUCTURES.includes(n)), drPar, noRegion });
      })
      .catch((e) => on && setSt({ loading: false, error: e.message }));
    return () => { on = false; };
  }, []);
  const s = useMemo(() => (st.rows ? suiviValidations(st.rows, st.noms.filter((n) => societeDe(n) === societe), st.drPar) : null), [st.rows, st.noms, st.drPar, societe]);
  if (st.loading) return <div className="card"><p className="hint">Chargement des budgets…</p></div>;
  if (st.error) return <div className="card"><p className="hint">Erreur : {st.error}</p></div>;
  if (st.noRegion) return <div className="card"><p className="hint">Aucune agence n'est rattachée à votre région.</p></div>;
  const sel = choix && s.lignes.find((l) => l.nom === choix);
  const visibles = (col) => s.lignes.filter((l) => l.colonne === col && (!retardSeul || l.alerte)).sort((a, b) => b.jours - a.jours || a.nom.localeCompare(b.nom));
  const copier = (v) => { const t = messageRelance(v); try { navigator.clipboard.writeText(t); setCopie(v.cle); setTimeout(() => setCopie(null), 2000); } catch (e) { window.prompt('Message à copier', t); } };
  const d = s.delais;
  return (
    <div className="card" data-testid="suivi-validation">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}><h2 style={{ margin: 0 }}>Suivi des validations</h2><SelecteurSociete valeur={societe} onChange={setSociete} /></div>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        Où en est chaque budget, depuis combien de jours ouvrés, et qui doit encore décider. En orange : plus de {SEUIL_ATTENTE_JOURS} jours sans validation définitive depuis la soumission, ou un refus pas corrigé depuis plus de {SEUIL_REFUS_JOURS} jours. Cliquez sur une agence pour voir la vie de son budget.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, marginBottom: 10 }}>
        {COLONNES.map((c) => <div key={c.cle} className="kpi" data-testid={'compteur-' + c.cle}><div className="label">{c.lib}</div><div className="value" style={{ color: COUL_COL[c.cle] }}>{s.compteurs[c.cle]}</div></div>)}
        <div className="kpi"><div className="label">En retard</div><div className="value" style={{ color: s.alertes ? 'var(--orange, #c45300)' : 'var(--ink65)' }}>{s.alertes}</div></div>
      </div>
      <p style={{ fontSize: 12, color: 'var(--ink65)', margin: '0 0 10px' }}>
        Délai moyen entre la soumission et la validation définitive : {d.moy === null ? '—' : d.moy.toFixed(1) + ' j'} (jours ouvrés{d.n ? ', sur ' + d.n + ' budget' + (d.n > 1 ? 's' : '') : ''}). Circuit en parallèle : DR, contrôle de gestion et directeurs donnent leur avis sans s'attendre ; Bruno Sauvage ou Michael Bouigeon valident définitivement, en leur nom ou au nom du CODIR.
      </p>
      <label style={{ fontSize: 12, display: 'inline-flex', gap: 6, alignItems: 'center', marginBottom: 8 }}><input type="checkbox" checked={retardSeul} onChange={(e) => setRetardSeul(e.target.checked)} style={{ width: 'auto', margin: 0 }} /> En retard seulement</label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, alignItems: 'start' }}>
        {COLONNES.map((c) => (
          <div key={c.cle} data-testid={'colonne-' + c.cle} style={{ background: 'var(--bg2)', borderRadius: 8, padding: 8, minHeight: 60 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: COUL_COL[c.cle], marginBottom: 6 }}>{c.lib} · {visibles(c.cle).length}</div>
            {visibles(c.cle).map((l) => <Carte key={l.nom} l={l} choisie={choix === l.nom} onClick={() => setChoix(choix === l.nom ? null : l.nom)} />)}
          </div>
        ))}
      </div>
      {sel ? <Frise l={sel} /> : null}
      <h3 style={{ fontSize: 15, margin: '18px 0 6px' }}>Décisions en attente</h3>
      {!s.valideurs.length ? <p className="hint" style={{ margin: 0 }}>Aucune décision en attente.</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8 }}>
          {s.valideurs.map((v) => (
            <div key={v.cle} data-testid={'attente-' + v.cle} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '8px 10px', fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'baseline' }}>
                <b>{v.nom}</b><span style={{ color: 'var(--ink65)' }}>{v.budgets.length} budget{v.budgets.length > 1 ? 's' : ''}</span>
              </div>
              <ul style={{ margin: '4px 0 6px', paddingLeft: 16 }}>
                {v.budgets.map((b) => <li key={b.nom} style={{ color: b.alerte ? 'var(--orange, #c45300)' : undefined }}>{b.nom} · {b.approx ? '≥ ' : ''}{jrs(b.jours)}</li>)}
              </ul>
              <button type="button" onClick={() => copier(v)} style={{ width: 'auto', margin: 0, padding: '4px 10px', fontSize: 11 }}>{copie === v.cle ? 'Message copié' : 'Copier une relance'}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
