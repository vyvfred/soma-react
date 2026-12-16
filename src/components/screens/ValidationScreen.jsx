import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { loadBudgetsForValidation, submitDecision, submitCommentaire } from '../../lib/budgetApi.js';
import { budgetData, migrateAgency } from '../../domain/budgetMapper.js';
import { agency } from '../../domain/calculations.js';
import {
  ensureValidation, enAttenteDe, VALIDATOR_LABELS
} from '../../domain/validationEngine.js';
import { ficheDecisions, lignesFiche, statAgence } from '../../domain/ficheDecisions.js';
import { avecCacheMoteur } from '../../domain/calculations.js';
import { euro, pct } from '../../domain/format.js';
import { useNav } from '../../context/NavContext.jsx';
import { toast as toaster } from '../Toast.jsx';
import ReperesBloc from '../ReperesBloc.jsx';
import { chargerReperes } from '../../lib/reperesApi.js';
import { etatCircuit } from '../../domain/suiviValidation.js';
import { societeDe } from '../../config/agences.js';
import RevueCodir from '../RevueCodir.jsx';

const dateCourte = (d) => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('fr-FR') + ' ' + x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };

// Avis, validations et commentaires depuis la dernière soumission (cycle en cours)
export function avisDuCycle(v) {
  const h = (v && v.historique) || [];
  let debut = 0;
  h.forEach((e, i) => { if (e.type === 'soumission' || e.type === 'resoumission') debut = i + 1; });
  return h.slice(debut).filter((e) => e.type === 'decision' || e.type === 'commentaire');
}

function ListeAvis({ v }) {
  const l = avisDuCycle(v);
  if (!l.length) return null;
  return (
    <div data-testid="val-avis" style={{ margin: '10px 0', padding: '8px 10px', borderLeft: '3px solid var(--blue2, #3d6fd6)', background: 'var(--card2)', fontSize: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--blue2, #3d6fd6)', marginBottom: 4 }}>Avis et commentaires depuis la soumission</div>
      {l.map((e, i) => (
        <div key={i} style={{ padding: '3px 0' }}>
          <b>{e.par || VALIDATOR_LABELS[e.role] || e.role}</b> <span style={{ color: 'var(--ink65)' }}>({VALIDATOR_LABELS[e.role] || e.role}, {dateCourte(e.date)})</span>{' : '}
          {e.type === 'commentaire' ? <span>💬 {e.commentaire}</span> : <>
            <span style={{ color: 'var(--green)', fontWeight: 600 }}>{e.codir ? '✓ Validé au nom du CODIR' : e.definitive ? '✓ Validé définitivement' : '✓ Avis favorable'}</span>
            {e.commentaireCodir ? <div style={{ marginLeft: 10 }}>Commentaire du CODIR : « {e.commentaireCodir} »</div> : null}
            {e.commentaire ? <div style={{ marginLeft: 10 }}>{e.codir ? 'Commentaire de ' + (e.par || 'l\'auteur') + ' : ' : ''}« {e.commentaire} »</div> : null}
          </>}
        </div>
      ))}
    </div>
  );
}

// Commentaire sans décision (membres du CODIR et autres valideurs)
function Commenter({ agence, role, parNom, onDone }) {
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) return <button type="button" data-testid="val-commenter" onClick={() => setOuvert(true)} style={{ width: 'auto', margin: '6px 0 0', padding: '4px 10px', fontSize: 12 }}>💬 Commenter sans décider</button>;
  return (
    <div style={{ marginTop: 8 }}>
      <textarea className="valCardComment" rows={2} placeholder="Votre commentaire (visible par les autres membres du CODIR, le DR et le CG)…" value={t} disabled={busy} onChange={(e) => setT(e.target.value)} data-testid="val-commentaire-libre" />
      <button type="button" disabled={busy || !t.trim()} data-testid="val-commentaire-envoyer" style={{ width: 'auto', margin: '4px 6px 0 0', padding: '4px 10px', fontSize: 12 }}
        onClick={async () => { setBusy(true); try { const r = await submitCommentaire({ agence, role, texte: t, parNom }); onDone(r.message, r.ok ? 'success' : 'warn'); } catch (e) { onDone(e.message || 'Échec', 'error'); setBusy(false); } }}>Enregistrer le commentaire</button>
      <button type="button" onClick={() => { setOuvert(false); setT(''); }} style={{ width: 'auto', margin: '4px 0 0', padding: '4px 10px', fontSize: 12 }}>Annuler</button>
    </div>
  );
}

// Bloc de décision : avis déjà donnés, puis avis / validation (en mon nom ou au nom du CODIR) / refus / commentaire.
// Partagé par la fiche de validation et la Revue CODIR.
export function DecisionBloc({ agence, v, role, parNom, onDecided, consultatif, signataire }) {
  const dernierRefus = (v.historique || []).filter((h) => h.type === 'refus').pop();
  const [comment, setComment] = useState('');
  const [commentCodir, setCommentCodir] = useState('');
  const [auNomCodir, setAuNomCodir] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const codir = signataire && auNomCodir;
  const pret = codir ? !!(comment.trim() || commentCodir.trim()) : !!comment.trim();
  async function decide(decision) {
    if (decision === 'refuse' ? !comment.trim() : !pret) { setMsg(codir && decision !== 'refuse' ? 'Saisissez le commentaire du CODIR, le vôtre, ou les deux.' : 'Un commentaire est obligatoire.'); return; }
    if (decision === 'refuse' && !window.confirm('Refuser ce budget ?\n\nIl repart chez le REX et les avis déjà donnés sont effacés.')) return;
    if (decision === 'valide' && signataire && !window.confirm((codir ? 'Valider ce budget au nom du CODIR ?' : 'Valider ce budget en votre nom ?') + '\n\nLa validation est définitive : le budget sort du circuit.')) return;
    setBusy(true); setMsg(null);
    try {
      const res = await submitDecision({ agence, role, decision, commentaire: comment, parNom, signataire: !!signataire && decision === 'valide', codir: codir && decision === 'valide', commentaireCodir: commentCodir });
      if (!res.ok) { setMsg(res.message); setBusy(false); return; }
      setComment(''); setCommentCodir(''); setBusy(false);
      onDecided(res.message, res.refus ? 'info' : 'success');
    } catch (err) { setMsg(err.message || 'Échec de l\'enregistrement.'); setBusy(false); }
  }
  const enCours = v.statut === 'en_cours';
  return (
    <div data-testid="val-decision-bloc">
      {dernierRefus ? (
        <div className="valCardRefus">⚠ Déjà refusé le {new Date(dernierRefus.date).toLocaleDateString('fr-FR')} par {VALIDATOR_LABELS[dernierRefus.role] || dernierRefus.role} : « {dernierRefus.commentaire} »</div>
      ) : null}
      <ListeAvis v={v} />
      {!enCours ? <div className="valCardMeta" style={{ marginTop: 8 }}>{v.statut === 'valide' ? '✓ Budget validé définitivement.' : 'Ce budget n\'est pas en validation.'}</div>
      : consultatif ? (
        <div data-testid="val-consultatif" className="valCardMeta" style={{ marginTop: 10 }}>Profil consultatif : vous voyez la fiche et les écrans ; la validation définitive revient à Bruno Sauvage ou Michaël Bouigeon.</div>
      ) : <>
      {signataire ? (
        <div data-testid="val-mode" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0 6px', fontSize: 12 }}>
          <button type="button" data-testid="val-mode-perso" onClick={() => setAuNomCodir(false)} style={{ width: 'auto', margin: 0, padding: '4px 10px', fontSize: 12, fontWeight: !auNomCodir ? 700 : 400, opacity: !auNomCodir ? 1 : 0.7 }}>En mon nom</button>
          <button type="button" data-testid="val-mode-codir" onClick={() => setAuNomCodir(true)} style={{ width: 'auto', margin: 0, padding: '4px 10px', fontSize: 12, fontWeight: auNomCodir ? 700 : 400, opacity: auNomCodir ? 1 : 0.7 }}>Au nom du CODIR</button>
        </div>
      ) : null}
      {codir ? <>
        <label className="valCardCommentLabel">Commentaire commun du CODIR</label>
        <textarea className="valCardComment" data-testid="val-comment-codir" rows={2} placeholder="Position et remarques du CODIR…" value={commentCodir} disabled={busy} onChange={(e) => setCommentCodir(e.target.value)} />
        <label className="valCardCommentLabel">Votre commentaire personnel (facultatif si le commentaire du CODIR est rempli)</label>
      </> : <label className="valCardCommentLabel">Commentaire (obligatoire)</label>}
      <textarea className="valCardComment" rows={2} placeholder={signataire ? 'Votre commentaire…' : 'Votre avis, justifié…'} value={comment} disabled={busy} onChange={(e) => setComment(e.target.value)} />
      {msg ? <div style={{ fontSize: 12, color: 'var(--orange, #c45300)', margin: '6px 0' }}>{msg}</div> : null}
      <div className="valCardActions" data-visite="val-decision">
        <button className="valBtnValider" data-testid="val-ok" disabled={busy || !pret} onClick={() => decide('valide')}>{codir ? '✓ Valider au nom du CODIR' : signataire ? '✓ Valider définitivement' : '✓ Avis favorable'}</button>
        <button className="valBtnRefuser" data-testid="val-no" disabled={busy || !comment.trim()} title={!comment.trim() ? 'Un commentaire est nécessaire pour refuser' : undefined} onClick={() => decide('refuse')}>✗ Refuser</button>
      </div>
      {!signataire ? <div className="valCardMeta" style={{ marginTop: 6 }}>Votre avis est enregistré sans bloquer le circuit ; la validation définitive revient à Bruno Sauvage ou Michaël Bouigeon (en leur nom ou au nom du CODIR).</div> : null}
      </>}
      {!consultatif && enCours ? <Commenter agence={agence} role={role} parNom={parNom} onDone={onDecided} /> : null}
    </div>
  );
}

// Chiffres clés du budget 2027 (fiche de validation, Revue CODIR)
export function ChiffresCles({ f }) {
  const tuile = (lib, val, note, ton) => (
    <div className="kpi" style={{ margin: 0 }}><div className="label">{lib}</div><div className="value" style={{ color: ton }}>{val}</div><div className="note">{note || ''}</div></div>
  );
  return (
    <div data-testid="val-chiffres-cles" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, margin: '10px 0' }}>
      {tuile('CA 2027', euro(f.ca), f.histCA > 0 ? (f.ca >= f.histCA ? '+' : '') + pct((f.ca / f.histCA - 1) * 100) + ' vs CA 2026' : '')}
      {tuile('Résultat net', euro(f.net), f.ca ? pct((f.net / f.ca) * 100) + ' du CA' : '', f.net < 0 ? 'var(--orange, #c45300)' : 'var(--green, #2e7d6f)')}
      {tuile('Masse salariale / CA', f.tauxMS + ' %', '')}
      {tuile('Heures sup', (Math.round(f.hsParSalSem * 10) / 10).toLocaleString('fr-FR') + ' h', 'par salarié roulant et par semaine')}
    </div>
  );
}

function BudgetCard({ item, role, parNom, onDecided, autres, onConsulter, onRevue, consultatif, repere, signataire }) {
  const { agence, v, d } = item;
  const f = item.fiche || ficheDecisions(d, autres);
  const lignes = lignesFiche(f);
  const icone = { warn: '⚠', choix: '◆', ok: '✓', neutre: '·' };
  return (
    <div className="valCard" data-testid={'val-card-' + agence} data-visite="val-fiche">
      <div className="valCardHead">
        <div className="valCardTitle">{agence} 2027</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {onRevue ? <button className="valCardDetail" data-testid="revue-agence" onClick={() => onRevue(agence)}>▶ Présenter en revue CODIR</button> : null}
          <button className="valCardDetail" data-testid="voir-ecrans" onClick={() => onConsulter(agence)}>▸ Voir tous les écrans</button>
        </div>
      </div>
      <ChiffresCles f={f} />
      <div data-testid="fiche-contexte" style={{ margin: '8px 0', padding: '8px 10px', borderLeft: '3px solid var(--violet)', background: 'var(--card2)', fontSize: 13 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--violet)', marginBottom: 3 }}>Perspectives &amp; contexte 2027 du REX</div>
        {String(d.perspectives || '').trim() ? <div style={{ whiteSpace: 'pre-wrap' }}>{d.perspectives}</div> : <i style={{ color: 'var(--ink65)' }}>Non rédigé</i>}
      </div>
      <DecisionBloc agence={agence} v={v} role={role} parNom={parNom} onDecided={onDecided} consultatif={consultatif} signataire={signataire} />
      <details data-testid="val-detail" style={{ marginTop: 12, border: '1px solid var(--border)' }}>
        <summary style={{ cursor: 'pointer', padding: '8px 12px', fontWeight: 600, fontSize: 13 }}>Repères 2026, points d'attention et détail de la fiche</summary>
        <div style={{ padding: '4px 12px 12px' }}>
          <div className="ficheDepart">
            <span className="ficheDepartLabel">Point de départ</span>{' '}
            {f.histCA > 0 ? <>CA réalisé 2026 : <b>{euro(f.histCA)}</b> · </> : null}
            <b>{f.nbRoulants}</b> salariés roulants · activité {f.activites.length ? f.activites.join(' + ') : 'sanitaire'}
          </div>
          <ReperesBloc a={d} r={repere} />
          <div className="ficheLignes">
            {lignes.map((l) => (
              <div className="ficheLigne" key={l.titre}>
                <div className="ficheLigneTitre">{l.titre}</div>
                <div className="ficheLigneVal" dangerouslySetInnerHTML={{ __html: l.valeur }} />
                {l.verdict ? <div className={'ficheVerdict ' + l.type}><span>{icone[l.type]}</span> {l.verdict}</div> : null}
              </div>
            ))}
          </div>
          {item.updated ? <div className="valCardMeta">Mis à jour le {new Date(item.updated).toLocaleDateString('fr-FR')}</div> : null}
        </div>
      </details>
    </div>
  );
}

export default function ValidationScreen() {
  const { profile } = useAuth();
  const [state, setState] = useState({ loading: true, error: null, aValider: [], traites: [], noRegion: false, tous: [] });
  const navigate = useNav();
  const parNom = profile.nom || profile.email || profile.role;
  // Repères 2026 du tableau de bord (information pour la décision)
  const [reperes, setReperes] = useState({});
  const [ouvert, setOuvert] = useState(null);
  useEffect(() => { chargerReperes().then(setReperes); }, []);

  const load = useCallback(() => {
    let active = { on: true };
    setState((prev) => ({ ...prev, loading: true }));
    loadBudgetsForValidation(profile)
      .then(({ budgets, noRegion }) => {
        if (!active.on) return;
        const role = profile.role;
        const aValider = [], traites = [];
        // Données normalisées (valeurs par défaut d'une agence) : un budget incomplet ne casse pas la fiche
        const norm = (b) => { const d = budgetData(b.data); try { return migrateAgency({ ...agency(b.agence), ...JSON.parse(JSON.stringify(d)), name: b.agence }); } catch (e) { return d; } };
        // Calculé une seule fois (et mémorisé) : repères de chaque agence, puis fiche de chaque budget à afficher.
        // Avant, chaque fiche recalculait les 26 autres agences : bloquant dès que la Direction voit tout le réseau.
        avecCacheMoteur(() => {
          const tous = budgets.map((b) => { const d = norm(b); let st = null; try { st = statAgence(d); } catch (e) { st = null; } return { agence: b.agence, d, st }; });
          const parNom = {}; tous.forEach((x) => { parNom[x.agence] = x; });
          budgets.forEach((b) => {
            // Jamais soumis (pas de data.validation) : rien à valider
            if (!b.data || !b.data.validation) return;
            const v = ensureValidation(b.data.validation);
            const d = parNom[b.agence].d;
            const item = { agence: b.agence, v, d, updated: b.updated_at, etat: etatCircuit(b) };
            const attend = enAttenteDe(v, role, !!profile.signataire_codir);
            const traite = !attend && ((v.decisions[role] && v.decisions[role].decision) || (profile.signataire_codir && v.statut === 'valide'));
            if (!attend && !traite) return;
            const autresStats = tous.filter((x) => x.agence !== b.agence && x.st && societeDe(x.agence) === societeDe(b.agence)).map((x) => x.st);
            try { item.fiche = ficheDecisions(d, autresStats); } catch (e) { item.fiche = null; }
            (attend ? aValider : traites).push(item);
          });
        });
        const tous = [];
        aValider.sort((x, y) => y.etat.jours - x.etat.jours);
        setState({ loading: false, error: null, aValider, traites, noRegion, tous });
      })
      .catch((err) => { if (active.on) setState({ loading: false, error: err.message || 'Erreur de chargement', aValider: [], traites: [], noRegion: false }); });
    return active;
  }, [profile]);

  useEffect(() => {
    const active = load();
    return () => { active.on = false; };
  }, [load]);

  const onDecided = useCallback((message, type) => { toaster(message, type || 'success'); load(); }, [load]);
  // Revue CODIR : agences en validation et déjà traitées, par ordre alphabétique
  const [revue, setRevue] = useState(null);
  const itemsRevue = state.aValider.concat(state.traites);
  const ordreRevue = itemsRevue.map((it) => it.agence).sort((x, y) => x.localeCompare(y, 'fr'));
  const signataireUI = !!profile.signataire_codir && !profile.consultatif;
  if (revue && ordreRevue.length) {
    return <RevueCodir agences={revue.ordre} depart={revue.depart} onFermer={() => setRevue(null)}
      renduDecision={(nom) => { const it = itemsRevue.find((x) => x.agence === nom);
        return it ? <DecisionBloc key={nom} agence={nom} v={it.v} role={profile.role} parNom={parNom} onDecided={onDecided} consultatif={!!profile.consultatif} signataire={signataireUI} />
          : <p className="hint">Ce budget n'est plus dans le circuit de validation (renvoyé au REX).</p>; }} />;
  }
  const nbValides = state.traites.filter((it) => (it.v.decisions[profile.role] && it.v.decisions[profile.role].decision === 'valide') || (profile.signataire_codir && it.v.statut === 'valide')).length;
  const nbRefuses = state.traites.length - nbValides;

  if (state.loading) return <div className="card"><h2>Budgets à valider</h2><p className="hint">Chargement…</p></div>;
  if (state.error) return <div className="card"><h2>Budgets à valider</h2><p className="hint">Erreur : {state.error}</p></div>;
  if (state.noRegion) return <div className="card"><h2>Budgets à valider</h2><p className="hint">Aucune agence affectée à votre région. Contactez le contrôleur de gestion.</p></div>;

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 4 }}>
        <h2 style={{ margin: 0 }}>Validation des budgets</h2>
        {ordreRevue.length ? <button type="button" data-testid="revue-lancer" onClick={() => setRevue({ ordre: ordreRevue, depart: ordreRevue[0] })}
          style={{ width: 'auto', margin: 0, padding: '9px 16px', fontSize: 14, fontWeight: 700 }} title="Synthèse de chaque agence en plein écran, agence par agence">▶ Revue CODIR ({ordreRevue.length} budgets)</button> : null}
      </div>
      <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--ink65)' }} data-testid="val-intro">
        {profile.signataire_codir
          ? 'Vous validez définitivement les budgets, en votre nom ou au nom du CODIR. Les avis du DR, du contrôle de gestion et des autres directeurs s\'affichent sur chaque fiche ; ils ne bloquent pas votre décision.'
          : 'Vous donnez votre avis (' + (VALIDATOR_LABELS[profile.role] || profile.role) + ') dès que le budget est soumis, sans attendre les autres. La validation définitive revient à Bruno Sauvage ou Michael Bouigeon.'}
      </p>
      <div className="kpis" style={{ marginBottom: 16 }} data-testid="val-kpis" data-visite="val-kpis">
        {[['À valider', state.aValider.length, state.aValider.length ? 'en attente de vous' : '✓ rien'], ['Validés par vous', nbValides, ''], ['Refusés par vous', nbRefuses, '']].map(([l, v, n]) => (
          <div className="kpi" key={l}><div className="label">{l}</div><div className="value">{v}</div><div className="note">{n}</div></div>
        ))}
      </div>
      <div style={{ padding: '12px 16px', background: 'var(--bg2)', border: '1px solid var(--border)', fontSize: 13, color: 'var(--ink65)', marginBottom: 16 }}>
        💬 {state.aValider.length ? <><b>{state.aValider.length} budget{state.aValider.length > 1 ? 's' : ''}</b> attend{state.aValider.length > 1 ? 'ent' : ''} {profile.consultatif ? 'la décision du directeur financier (profil consultatif : lecture seule)' : 'votre décision'}.{state.aValider[0].etat.jours ? <> Le plus ancien, <b>{state.aValider[0].agence}</b>, attend depuis {state.aValider[0].etat.approx ? 'au moins ' : ''}{state.aValider[0].etat.jours} jour{state.aValider[0].etat.jours > 1 ? 's' : ''} ouvré{state.aValider[0].etat.jours > 1 ? 's' : ''}.</> : null}</> : 'Aucun budget n\'attend votre décision pour le moment. ' + (profile.role === 'dr' ? 'Les budgets de vos agences arrivent ici dès que le REX les soumet. Leur avancement est dans Consolidation région.' : 'Un budget arrive ici une fois validé à l\'étape précédente. L\'avancement est dans Consolidation.')}
      </div>

      {state.aValider.map((it) => {
        const carte = <BudgetCard signataire={!!profile.signataire_codir && !profile.consultatif} consultatif={!!profile.consultatif} repere={reperes[it.agence]} key={it.agence} item={it} role={profile.role} parNom={parNom} onDecided={onDecided}
          autres={[]} onConsulter={(ag) => navigate('__consulter', ag)} onRevue={(ag) => setRevue({ ordre: ordreRevue, depart: ag })} />;
        // Plus de 3 budgets : liste compacte, une fiche ouverte à la fois (calculée seulement à l'ouverture)
        if (state.aValider.length <= 3) return carte;
        const nAvis = avisDuCycle(it.v).filter((e) => e.type === 'decision').length;
        const ouverte = ouvert === it.agence;
        return (
          <div key={it.agence} style={{ marginBottom: 8 }}>
            <button type="button" data-testid={'val-ligne-' + it.agence} onClick={() => setOuvert(ouverte ? null : it.agence)}
              style={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', justifyContent: 'space-between', gap: 8, cursor: 'pointer', padding: '10px 12px', border: '1px solid var(--border)', background: ouverte ? 'var(--card2)' : 'var(--bg1, #fff)', fontSize: 14 }}>
              <span><b>{ouverte ? '▾' : '▸'} {it.agence}</b> <span style={{ fontSize: 12, color: 'var(--ink65)' }}>· {nAvis ? nAvis + ' avis' : 'aucun avis'}{it.fiche ? ' · résultat net ' + euro(it.fiche.net) : ''}</span></span>
              <span style={{ fontSize: 12, color: it.etat.alerte ? 'var(--orange, #c45300)' : 'var(--ink65)', whiteSpace: 'nowrap' }}>{it.etat.jours} j</span>
            </button>
            {ouverte ? carte : null}
          </div>
        );
      })}

      {state.traites.length ? (
        <details style={{ border: '1px solid var(--border)', marginTop: 16 }} data-testid="val-traites">
          <summary style={{ cursor: 'pointer', padding: '10px 14px', fontWeight: 600, fontSize: 14 }}>Budgets déjà traités</summary>
          <div style={{ padding: '0 14px 10px' }}>
            {state.traites.map((it) => {
              const dec = it.v.decisions[profile.role] || {};
              const final = it.v.statut === 'valide';
              return (
                <div key={it.agence} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <b>{it.agence}</b> · {final ? <span style={{ color: 'var(--green)' }}>✓ validé définitivement</span> : dec.decision === 'valide' ? <span style={{ color: 'var(--green)' }}>✓ votre avis favorable, en attente de la validation définitive</span> : <span style={{ color: 'var(--orange)' }}>✗ refusé</span>}
                  {dec.commentaire ? <span style={{ color: 'var(--ink65)' }}> · {dec.commentaire}</span> : null}
                  <ListeAvis v={it.v} />
                  {!profile.consultatif && it.v.statut === 'en_cours' ? <Commenter agence={it.agence} role={profile.role} parNom={parNom} onDone={onDecided} /> : null}
                </div>
              );
            })}
          </div>
        </details>
      ) : null}
    </div>
  );
}
