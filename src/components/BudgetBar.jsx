import { retourEnAttente } from '../domain/lignesMSReseau.js';
import { derniereModifPilotage } from '../domain/modifPilotage.js';
import { useState } from 'react';
import { useBudget } from '../context/BudgetContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { vueExploitation } from '../domain/calculations.js';
import { statutLabel } from '../config/statut.js';
import { VALIDATOR_LABELS } from '../domain/validationEngine.js';
import { VERSIONS, VERSION_LABELS, refusAAfficher, ecartAbsenteisme } from '../domain/versions.js';
import { euro, pct } from '../domain/format.js';
import { toast } from './Toast.jsx';
import { soumettreAvecConfirmations } from './soumission.js';
import { BLOCS_VERSION, VERSIONS_SUPPRIMABLES } from '../domain/blocsVersion.js';

// Barre de version et de statut du budget (écran Objectif) — port de renderVersionBar,
// updateStatutBar et renderRefusREX : onglets V1/V2/V3, description, dupliquer, comparer,
// version de soumission, statut, soumission au DR, bandeau de refus.

const btn = { width: 'auto', margin: 0, fontSize: 12, padding: '7px 12px' };

function CompareModal({ cols, nom, onClose, expl }) {
  const toutes = [
    ['Chiffre d\'affaires', (c) => euro(c.ca)],
    ['Charges de personnel', (c) => euro(c.ms)],
    ['MS / CA', (c) => pct(c.msRatio)],
    ['Résultat d\'exploitation', (c) => euro(c.rexpl)],
    ['Résultat net', (c) => euro(c.net), true],
    ['Résultat net / CA', (c) => pct(c.netRatio), true],
    ['Effectif (ETP)', (c) => c.etp.toFixed(1)],
    ['Nombre de salariés', (c) => c.nbSal],
    ['Heures supplémentaires', (c) => Math.round(c.hs) + ' h'],
    ['CP générés', (c) => c.cpG.toFixed(0) + ' J'],
    ['CP planifiés', (c) => c.cpP.toFixed(0) + ' J']
  ];
  // Le REX d'une agence ne voit pas les lignes sous le résultat d'exploitation
  const lignes = expl ? toutes.filter((l) => !l[2]) : toutes;
  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ padding: 20 }}>
      <div className="modalCard" style={{ width: '100%', maxWidth: 800, maxHeight: '88vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 10 }}>
          <h2 style={{ margin: 0 }}>Comparaison des versions · {nom}</h2>
          <button onClick={onClose} style={{ ...btn, background: 'transparent', border: '1px solid var(--border)', color: 'var(--ink65)' }} aria-label="Fermer">✕</button>
        </div>
        <p className="hint" style={{ marginBottom: 18 }}>★ : version choisie pour la soumission.</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: 10 }}>Indicateur</th>
                {cols.map((c) => <th key={c.v} style={{ padding: 10, minWidth: 120 }}>{VERSION_LABELS[c.v]}{c.submitted ? <span style={{ color: 'var(--green)' }}> ★</span> : null}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: '8px 10px', fontStyle: 'italic', color: 'var(--ink65)', fontSize: 12 }}>Description</td>
                {cols.map((c) => <td key={c.v} style={{ padding: '8px 10px', fontSize: 11, color: 'var(--ink65)', fontStyle: 'italic' }}>{c.desc || '—'}</td>)}
              </tr>
              {lignes.map(([l, f]) => (
                <tr key={l} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '9px 10px', fontWeight: 600, fontSize: 13 }}>{l}</td>
                  {cols.map((c) => <td key={c.v} style={{ padding: '9px 10px', fontFamily: 'DM Mono, monospace', fontSize: 13 }}>{f(c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Reprise de données d'une autre version vers la version active, par bloc
function RepriseModal({ active, sources, onClose, onValider }) {
  const [source, setSource] = useState(sources[0]);
  const [ids, setIds] = useState(['equipe']);
  const bascule = (id) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ padding: 20 }}>
      <div className="modalCard" data-testid="reprise-modal" style={{ width: '100%', maxWidth: 560 }}>
        <h2 style={{ marginTop: 0 }}>Reprendre les données d'une autre version</h2>
        <p className="hint">Les blocs cochés remplacent ceux de la version {VERSION_LABELS[active]}. Le paramétrage du contrôle de gestion, commun à toutes les versions, n'est pas touché. ↶ annule la reprise.</p>
        <label style={{ display: 'block', margin: '12px 0', fontSize: 13 }}>Version source{' '}
          <select data-testid="reprise-source" value={source} onChange={(e) => setSource(e.target.value)}>
            {sources.map((v) => <option key={v} value={v}>{VERSION_LABELS[v]}</option>)}
          </select>
        </label>
        {BLOCS_VERSION.map((b) => (
          <label key={b.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" data-testid={'reprise-' + b.id} checked={ids.includes(b.id)} onChange={() => bascule(b.id)} style={{ width: 'auto', marginTop: 3 }} />
            <span><b>{b.label}</b><br /><span style={{ color: 'var(--ink65)', fontSize: 12 }}>{b.detail}</span></span>
          </label>
        ))}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button onClick={onClose} className="secondary" style={btn}>Annuler</button>
          <button onClick={() => onValider(source, ids)} disabled={!ids.length} className="ok" style={btn} data-testid="reprise-valider">↧ Reprendre dans la {VERSION_LABELS[active]}</button>
        </div>
      </div>
    </div>
  );
}

export default function BudgetBar() {
  const { profile } = useAuth();
  const {
    agency: a, agenceNom, statut, editable, versionsModifiables, modifHorsCircuit, budgetId, activeVersion, meta, versionsRemplies, validation,
    saisieDR, lectureSeule, switchVersion, duplicateVersion, reprendreVersion, deleteVersion, setVersionDesc, chooseSubmittedVersion, compareVersions, submit
  } = useBudget();
  const [busy, setBusy] = useState(false);
  const [cols, setCols] = useState(null);
  const [reprise, setReprise] = useState(false);
  // Le DR (et les valideurs) voient aussi les versions quand ils saisissent pour un REX ou consultent un budget
  if (!a || !profile || !(['rex', 'cg', 'df', 'admin'].includes(profile.role) || saisieDR || lectureSeule)) return null;

  const run = (f) => async (...args) => { if (busy) return; setBusy(true); try { await f(...args); } catch (e) { toast('Échec : ' + (e.message || 'erreur'), 'error'); } finally { setBusy(false); } };

  const onSwitch = run(async (v) => { const msg = await switchVersion(v); if (msg) toast(msg, msg.includes('vide') ? 'warn' : 'info'); });
  const onDup = run(async () => {
    if (!window.confirm('Dupliquer la version ' + VERSION_LABELS[activeVersion] + ' dans la prochaine version libre ?')) return;
    const r = await duplicateVersion();
    toast(r.message, r.ok ? 'success' : 'warn');
  });
  const onCompare = run(async () => {
    const c = await compareVersions();
    if (c.length < 2) { toast('Il faut deux versions pour comparer. Dupliquez d\'abord celle-ci.', 'warn'); return; }
    setCols(c);
  });
  const onReprise = run(async (source, ids) => {
    const libelles = BLOCS_VERSION.filter((b) => ids.includes(b.id)).map((b) => b.label).join(', ');
    if (!window.confirm('Remplacer dans la ' + VERSION_LABELS[activeVersion] + ' : ' + libelles + ', par les données de la ' + VERSION_LABELS[source] + ' ?')) return;
    const r = await reprendreVersion(source, ids, (alerte) => window.confirm(alerte + '\n\nReprendre quand même ?'));
    if (r.annule) return;
    toast(r.message, r.ok ? 'success' : 'warn');
    if (r.ok) setReprise(false);
  });
  const onDelete = run(async (v) => {
    if (!window.confirm('Supprimer définitivement la version ' + VERSION_LABELS[v] + ' et toutes ses saisies ? Cette action ne peut pas être annulée.')) return;
    const r = await deleteVersion(v);
    toast(r.message, r.ok ? 'success' : 'warn');
  });
  const onChoose = run(async () => { await chooseSubmittedVersion(); toast('Version ' + VERSION_LABELS[activeVersion] + ' choisie pour la soumission', 'success'); });
  const onSubmit = run(() => soumettreAvecConfirmations({ a, agenceNom, activeVersion, submit, parNom: profile.nom }));

  const autresRemplies = VERSIONS.filter((v) => v !== activeVersion && versionsRemplies[v]);
  const refus = profile.role === 'rex' && statut === 'brouillon' ? refusAAfficher(validation) : null;
  const retour = statut === 'brouillon' ? retourEnAttente(validation) : null;
  const peutSoumettre = ['rex', 'cg', 'df'].includes(profile.role) && versionsModifiables;
  const libelleSoumettre = statut === 'brouillon' ? 'Soumettre à validation' : 'Re-soumettre à validation';

  return (
    <div className="budgetBar" data-testid="budget-bar" style={{ marginBottom: 16 }}>
      {refus ? (
        <div className="rexRefusBanner" data-testid="refus-banner" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 16px', marginBottom: 12, border: '1px solid var(--orange)', background: 'var(--orange-light, rgba(196,83,0,.10))', fontSize: 13, lineHeight: 1.6 }}>
          <span style={{ fontSize: 20 }}>↩</span>
          <div>
            <b>Budget renvoyé pour correction</b><br />
            Refusé par {VALIDATOR_LABELS[refus.role] || refus.role} le {new Date(refus.date).toLocaleDateString('fr-FR')} : « {refus.commentaire} »<br />
            <span style={{ color: 'var(--ink65)' }}>Corrigez votre budget puis resoumettez-le.</span>
          </div>
        </div>
      ) : null}

      {retour ? (
        <div data-testid="retour-banner" style={{ padding: '10px 14px', marginBottom: 12, border: '1px solid var(--orange)', background: 'var(--orange-light, rgba(196,83,0,.10))', fontSize: 13, lineHeight: 1.6 }}>
          <b>Budget repassé en brouillon</b> le {new Date(retour.date).toLocaleDateString('fr-FR')} par {retour.par || 'le contrôle de gestion'} : masse salariale modifiée ({(retour.lignes || []).join(', ')}).{retour.motif ? ' « ' + retour.motif + ' »' : ''} Le contrôle de gestion le soumettra à nouveau.
        </div>
      ) : null}

      {budgetId ? (
        <div data-visite="versions"  style={{ padding: '12px 14px', border: '1px solid var(--border)', background: 'var(--bg2)', marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink65)' }}>Version</span>
            {VERSIONS.map((v) => {
              const actif = v === activeVersion, rempli = versionsRemplies[v];
              return (
                <button key={v} onClick={() => onSwitch(v)} disabled={busy || (!editable && !rempli)} title={!editable && !rempli ? 'Version vide' : undefined} data-testid={'version-' + v}
                  style={{ ...btn, fontWeight: 700, background: actif ? 'linear-gradient(135deg,var(--violet),var(--violet2))' : (rempli ? 'var(--bg3)' : 'transparent'), color: actif ? '#fff' : (rempli ? 'var(--ink)' : 'var(--ink30)'), border: actif ? 'none' : '1px solid var(--border)' }}>
                  {VERSION_LABELS[v]}{meta.submittedVersion === v ? ' ★' : ''}
                </button>
              );
            })}
            <span style={{ flex: 1 }} />
            {versionsModifiables ? <button onClick={onDup} disabled={busy} style={btn}>⎘ Dupliquer la version active</button> : null}
            <button onClick={onCompare} disabled={busy} style={btn}>⇄ Comparer les versions</button>
            {versionsModifiables && autresRemplies.length ? <button onClick={() => setReprise(true)} disabled={busy || !editable} style={btn} data-testid="reprise-ouvrir">↧ Reprendre d'une autre version</button> : null}
            {versionsModifiables && VERSIONS.filter((v) => versionsRemplies[v]).length > 1 && VERSIONS_SUPPRIMABLES.filter((v) => versionsRemplies[v]).map((v) => (
              <button key={v} onClick={() => onDelete(v)} disabled={busy || !editable || meta.submittedVersion === v}
                title={meta.submittedVersion === v ? 'C\'est la version choisie pour la soumission. Choisissez-en une autre avant de la supprimer.' : 'Supprimer définitivement la ' + VERSION_LABELS[v]}
                style={{ ...btn, color: 'var(--red, #b42318)', borderColor: 'var(--red, #b42318)' }} data-testid={'version-supprimer-' + v}>🗑 Supprimer la {VERSION_LABELS[v]}</button>
            ))}
          </div>
          {!lectureSeule && profile && profile.role !== 'rex' && meta.activeVersion && meta.activeVersion !== activeVersion ? (
            <div data-testid="version-autre-que-rex" style={{ fontSize: 12, color: 'var(--orange, #c45300)', marginBottom: 8 }}>
              ⚠ Vous êtes sur la {VERSION_LABELS[activeVersion]} ; le REX travaille sur la {VERSION_LABELS[meta.activeVersion]}. Vos saisies vont dans la {VERSION_LABELS[activeVersion]} ; sa version de travail ne change pas.
            </div>
          ) : null}
          {lectureSeule ? (
            <div data-testid="versions-consultation" style={{ fontSize: 12, color: 'var(--ink65)', marginBottom: 8 }}>
              {VERSIONS.filter((v) => versionsRemplies[v]).length > 1
                ? 'Le REX a préparé ' + VERSIONS.filter((v) => versionsRemplies[v]).length + ' versions. Cliquez sur une version pour la parcourir, rien ne change chez lui.'
                : 'Une seule version pour l\'instant. Votre consultation ne change rien chez le REX.'}
            </div>
          ) : null}
          <input type="text" value={(meta.descriptions && meta.descriptions[activeVersion]) || ''} onChange={(e) => setVersionDesc(e.target.value)} disabled={!editable}
            placeholder={'Description de la version ' + VERSION_LABELS[activeVersion] + ' (ex. : scénario avec renfort estival)'} style={{ width: '100%', marginBottom: 8 }} />
          <div style={{ fontSize: 12 }}>
            {meta.submittedVersion === activeVersion
              ? <span style={{ color: 'var(--green)', fontWeight: 600 }}>★ Version choisie pour la soumission.</span>
              : <>
                  {meta.submittedVersion ? <span style={{ color: 'var(--ink65)' }}>La version {VERSION_LABELS[meta.submittedVersion]} est actuellement choisie pour la soumission. </span> : null}
                  {versionsModifiables ? <button className="ok" onClick={onChoose} disabled={busy} style={{ ...btn, fontSize: 11, padding: '5px 10px' }}>Choisir cette version pour la soumission</button> : null}
                </>}
          </div>
        </div>
      ) : null}

      <div data-visite="soumettre" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 14px', border: '1px solid var(--border)' }}>
        <span style={{ fontSize: 13 }}>Statut du budget :</span>
        <span className={'statut ' + statut} data-testid="statut-badge">{statutLabel(statut)}</span>
        <span style={{ flex: 1 }} />
        {peutSoumettre && budgetId ? <button className={statut === 'brouillon' ? 'ok' : 'warn'} onClick={onSubmit} disabled={busy} style={btn}>{libelleSoumettre}</button> : null}
        {!editable ? <span style={{ fontSize: 12, color: 'var(--blue2)' }}>{lectureSeule ? 'Consultation, lecture seule' : 'En validation, lecture seule'}</span> : null}
        {modifHorsCircuit ? <span data-testid="modif-hors-circuit" style={{ fontSize: 12, color: 'var(--orange, #c45300)', fontWeight: 600 }}>✎ Budget soumis, modifiable par le {profile.role === 'df' ? 'directeur financier' : 'contrôle de gestion'} : il reste à son étape de validation, et chaque modification est reportée dans toutes ses versions.</span> : null}
      </div>

      {(() => {
        const mp = derniereModifPilotage(validation);
        if (!mp) return null;
        const d = new Date(mp.date);
        const quand = isNaN(d) ? '' : ' le ' + d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        return (
          <div data-testid="bandeau-modif-pilotage" style={{ marginTop: 8, padding: '8px 14px', fontSize: 12, border: '1px solid var(--orange, #c45300)', color: 'var(--orange, #c45300)' }}>
            ✎ Modifié depuis la soumission par {mp.par || 'le contrôle de gestion'} ({mp.role === 'df' ? 'direction financière' : 'contrôle de gestion'}){quand}
            {mp.rubriques && mp.rubriques.length ? ' : ' + mp.rubriques.join(', ') : ''}. Le budget est resté à son étape de validation ; les chiffres affichés tiennent compte de ces changements.
          </div>
        );
      })()}

      {reprise ? <RepriseModal active={activeVersion} sources={autresRemplies} onClose={() => setReprise(false)} onValider={onReprise} /> : null}
      {cols ? <CompareModal cols={cols} nom={agenceNom} expl={vueExploitation(a, profile.role)} onClose={() => setCols(null)} /> : null}
    </div>
  );
}
