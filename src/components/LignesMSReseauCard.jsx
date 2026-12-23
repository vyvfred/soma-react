import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { agencesOps, societeDe, libSociete } from '../config/agences.js';
import { M, ligneStructureVide } from '../domain/calculations.js';
import { MODES_MS, budgetCommence, lignesDuReseau, apercuLigne, appliquerLigneBudget, aResoumettre, resoumettre } from '../domain/lignesMSReseau.js';
import { loadBudgetsBruts, transformerBudgets } from '../lib/budgetApi.js';
import { statutLabel } from '../config/statut.js';
import { euro, pct } from '../domain/format.js';

// Lignes de masse salariale du réseau (déc. 2026, demande de Florent) : le contrôle de gestion crée une ligne, la nomme,
// choisit son mode de calcul, sa période et ses agences, voit l'effet, puis l'applique. Les budgets soumis ou validés
// repassent en brouillon ; il les soumet à nouveau en une fois.
const lire = (t) => { const s = String(t === null || t === undefined ? '' : t).replace(/[\s€%]/g, '').replace(',', '.'); return s === '' ? null : Number(s); };
const texte = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
const signe = (v) => (v > 0 ? '+' : '') + euro(v);
const td = { padding: '5px 8px', borderTop: '1px solid var(--border)', fontSize: 13 };
const num = { ...td, textAlign: 'right', whiteSpace: 'nowrap', fontFamily: 'DM Mono, monospace' };
const petit = { width: 'auto', margin: 0, padding: '6px 12px', fontSize: 12 };
const rouge = 'var(--red, #c0392b)', orange = 'var(--orange, #c45300)';
const s = (n) => (n > 1 ? 's' : '');

export default function LignesMSReseauCard({ agenceOuverte, onImporte, avantEcriture }) {
  const { profile } = useAuth();
  const [budgets, setBudgets] = useState(null);
  const [form, setForm] = useState(null); // { id, nouveau, nom, mode, debut, fin, commun, communMois, motif, choix: {agence: bool}, val: {agence: texte}, valM: {agence: [12]} }
  const [apercu, setApercu] = useState(null);
  const [garder, setGarder] = useState({}); // budgets à soumettre à nouveau, décochés un par un
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState('');
  const peut = !!profile && ['cg', 'df', 'admin'].includes(profile.role) && !profile.consultatif;

  const charger = useCallback(async () => {
    try { setBudgets(await loadBudgetsBruts()); } catch (e) { setMsg({ t: 'Chargement impossible : ' + (e.message || e), err: true }); }
  }, []);
  useEffect(() => { if (peut) charger(); }, [peut, charger]);

  const parNom = useMemo(() => Object.fromEntries((budgets || []).map((b) => [b.agence, b])), [budgets]);
  const agences = useMemo(() => agencesOps().map((a) => ({ nom: a.nom, statut: parNom[a.nom] ? parNom[a.nom].statut || 'brouillon' : null, commence: !!parNom[a.nom] && budgetCommence(parNom[a.nom].data) })), [parNom]);
  const lignes = useMemo(() => lignesDuReseau(budgets), [budgets]);
  const attente = useMemo(() => aResoumettre(budgets), [budgets]);
  if (!peut) return null;

  const maj = (patch) => { setForm((f) => ({ ...f, ...patch })); setApercu(null); setMsg(null); };
  const tous = (f) => Object.fromEntries(agences.filter((a) => a.commence).map((a) => [a.nom, f(a)]));
  const nouvelle = () => { setMsg(null); setApercu(null); setForm({ id: ligneStructureVide('').id, nouveau: true, nom: '', mode: 'fixe', debut: 0, fin: 11, commun: '', communMois: Array(12).fill(''), motif: '', choix: tous(() => true), val: {}, valM: {} }); };
  const modifier = (l) => {
    const noms = Object.keys(l.agences), val = {}, valM = {};
    noms.forEach((n) => { const x = l.agences[n]; if (l.mode === 'mois') valM[n] = Array.from({ length: 12 }, (_, m) => texte(x.valeurs && x.valeurs[m])); else val[n] = texte(x.montant); });
    setMsg(null); setApercu(null);
    setForm({ id: l.id, nouveau: false, nom: l.nom, mode: l.mode, debut: l.debut, fin: l.fin, commun: '', communMois: Array(12).fill(''), motif: '', choix: tous((a) => noms.includes(a.nom)), val, valM });
  };

  // Lecture du formulaire : { lignes: { agence: ligne | null }, erreurs }
  function lireForm() {
    const erreurs = [], out = {}, nom = form.nom.trim();
    if (!nom) erreurs.push('Donnez un nom à la ligne.');
    if (nom && lignes.some((l) => l.id !== form.id && l.nom.trim().toLowerCase() === nom.toLowerCase())) erreurs.push('Une ligne porte déjà ce nom : modifiez-la, ou choisissez un autre nom.');
    if (+form.fin < +form.debut) erreurs.push('Le mois de fin est avant le mois de début.');
    let n = 0;
    agences.filter((a) => a.commence).forEach(({ nom: ag }) => {
      if (!form.choix[ag]) { out[ag] = null; return; }
      n++;
      const base = { id: form.id, nom, mode: form.mode, debut: +form.debut, fin: +form.fin };
      if (form.mode === 'mois') {
        const v = Array.from({ length: 12 }, (_, m) => lire(form.valM[ag] ? form.valM[ag][m] : form.communMois[m]));
        const dans = v.filter((_, m) => m >= +form.debut && m <= +form.fin);
        if (v.some((x) => x !== null && isNaN(x))) erreurs.push(ag + ' : montant illisible.');
        else if (dans.every((x) => x === null)) erreurs.push(ag + ' : aucun montant saisi.');
        out[ag] = { ...base, valeurs: v };
      } else {
        const x = lire(form.val[ag] !== undefined ? form.val[ag] : form.commun);
        if (x === null) erreurs.push(ag + ' : montant manquant.'); else if (isNaN(x)) erreurs.push(ag + ' : montant illisible.');
        out[ag] = { ...base, montant: x };
      }
    });
    if (!n) erreurs.push(form.nouveau ? 'Choisissez au moins une agence.' : 'Aucune agence choisie : utilisez « Supprimer » pour retirer la ligne partout.');
    return { lignes: out, erreurs };
  }

  const attendre = () => new Promise((r) => setTimeout(r, 30)); // laisse l'écran afficher « Calcul… »
  // Relit toujours la base : l'aperçu porte sur les budgets du moment. suppr : ligne à supprimer partout.
  async function voirEffet(suppr) {
    let lus, info;
    if (suppr) { lus = Object.fromEntries(Object.keys(suppr.agences).map((n) => [n, null])); info = { id: suppr.id, nom: suppr.nom, suppression: true }; setForm(null); } else {
      const r = lireForm();
      if (r.erreurs.length) { setMsg({ t: r.erreurs.slice(0, 4).join(' ') + (r.erreurs.length > 4 ? ' (et ' + (r.erreurs.length - 4) + ' autres)' : ''), err: true }); return; }
      lus = r.lignes; info = { id: form.id, nom: form.nom.trim(), suppression: false };
    }
    setBusy('Calcul de l\'effet…'); setMsg(null);
    try {
      if (avantEcriture) await avantEcriture();
      const bs = await loadBudgetsBruts(); setBudgets(bs); await attendre();
      const rows = apercuLigne(bs, info.id, lus);
      if (rows.length) setApercu({ ...info, lignes: lus, rows }); else { setApercu(null); setMsg({ t: 'Rien ne change : aucun budget ne serait modifié.' }); }
    } catch (e) { setMsg({ t: 'Calcul impossible : ' + (e.message || e), err: true }); }
    setBusy('');
  }

  const bilan = (r, verbe) => ({ t: (r.ok.length ? '✓ ' + r.ok.length + ' budget' + s(r.ok.length) + ' ' + verbe + '.' : '') + (r.ko.length ? ' Échec : ' + r.ko.join(', ') + '.' : ''), err: !!r.ko.length });
  async function appliquer() {
    const nr = apercu.rows.filter((r) => r.retour).length;
    if (!window.confirm((apercu.suppression ? 'Supprimer' : 'Appliquer') + ' « ' + apercu.nom + ' » sur ' + apercu.rows.length + ' budget' + s(apercu.rows.length) + ' ?'
      + (nr ? '\n\n' + nr + ' budget' + s(nr) + ' soumis ou validé' + s(nr) + ' ' + (nr > 1 ? 'repasseront' : 'repassera') + ' en brouillon et ' + (nr > 1 ? 'devront' : 'devra') + ' être validé' + s(nr) + ' à nouveau. Les personnes concernées peuvent recevoir une notification.' : ''))) return;
    setBusy('Enregistrement…');
    const opts = { par: profile.nom || null, role: profile.role, motif: (form && form.motif.trim()) || '', nom: apercu.nom };
    try {
      const r = await transformerBudgets(apercu.rows.map((x) => x.agence), (b) => appliquerLigneBudget(b, apercu.id, apercu.lignes[b.agence], opts));
      setMsg(bilan(r, 'mis à jour'));
      setApercu(null); if (!r.ko.length) setForm(null);
      if (agenceOuverte && r.ok.includes(agenceOuverte) && onImporte) onImporte();
      await charger();
    } catch (e) { setMsg({ t: 'Échec : ' + (e.message || e), err: true }); }
    setBusy('');
  }
  const aEnvoyer = attente.filter((x) => (garder[x.agence] === undefined ? !x.modifie : garder[x.agence]));
  async function envoyer() {
    if (!aEnvoyer.length || !window.confirm('Soumettre à nouveau ' + aEnvoyer.length + ' budget' + s(aEnvoyer.length) + ' à la validation ?\n\n' + aEnvoyer.map((x) => x.agence).join(', '))) return;
    setBusy('Soumission…'); setMsg(null);
    try {
      if (avantEcriture) await avantEcriture();
      const r = await transformerBudgets(aEnvoyer.map((x) => x.agence), (b) => resoumettre(b, profile.nom));
      setMsg(bilan(r, 'soumis à nouveau'));
      if (agenceOuverte && r.ok.includes(agenceOuverte) && onImporte) onImporte();
      await charger();
    } catch (e) { setMsg({ t: 'Échec : ' + (e.message || e), err: true }); }
    setBusy('');
  }

  const unite = form ? MODES_MS.find((x) => x[0] === form.mode)[2] : '';
  const somme = (rows, c, k) => rows.reduce((t, r) => t + ((r[c] && r[c][k]) || 0), 0);
  const ratio = (c) => (c && c.ca ? pct(c.ms / c.ca * 100) : '—');
  return (
    <div className="card" data-testid="lignes-ms" style={{ marginBottom: 16 }}>
      <h2 style={{ marginBottom: 8 }}>Lignes de masse salariale</h2>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        Ajoutez une dépense à la masse salariale d'une ou plusieurs agences, en montant <b>déjà chargé</b>. Les calculs se refont dans toutes les versions.
        Un budget soumis ou validé repasse en brouillon.
      </p>

      {attente.length ? (
        <div data-testid="lignes-ms-attente" style={{ border: '1px solid ' + orange, padding: '12px 14px', marginBottom: 14 }}>
          <b>{attente.length} budget{s(attente.length)} repassé{s(attente.length)} en brouillon, à soumettre à nouveau</b>
          <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%', margin: '8px 0' }}><tbody>
            {attente.map((x) => (
              <tr key={x.agence}>
                <td style={td}><label><input type="checkbox" data-testid={'resoumettre-' + x.agence} style={{ width: 'auto', marginRight: 8 }} checked={aEnvoyer.some((y) => y.agence === x.agence)} onChange={(e) => setGarder((g) => ({ ...g, [x.agence]: e.target.checked }))} /><b>{x.agence}</b></label></td>
                <td style={{ ...td, color: 'var(--ink65)' }}>était « {statutLabel(x.statutAvant)} »</td>
                <td style={num}>{x.actuel ? 'MS ' + euro(x.actuel.ms) + ' · REX ' + euro(x.actuel.rex) : '—'}</td>
                <td style={{ ...td, color: orange }}>{x.modifie ? 'Autres changements depuis : à vérifier' : ''}</td>
              </tr>
            ))}
          </tbody></table></div>
          <button type="button" data-testid="resoumettre-tout" disabled={!!busy || !aEnvoyer.length} onClick={envoyer} style={{ width: 'auto', margin: 0 }}>Soumettre à nouveau ({aEnvoyer.length})</button>
        </div>
      ) : null}

      {!budgets ? <p className="hint">Chargement des budgets…</p> : (
        <>
          {lignes.length ? (
            <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 12 }}><tbody>
              {lignes.map((l) => { const n = Object.keys(l.agences).length; return (
                <tr key={l.id} data-testid="lignes-ms-existante">
                  <td style={td}><b>{l.nom}</b></td>
                  <td style={{ ...td, color: 'var(--ink65)' }}>{(MODES_MS.find((x) => x[0] === l.mode) || MODES_MS[0])[1]} · {M[l.debut]} à {M[l.fin]}</td>
                  <td style={td}>{n} agence{s(n)}</td>
                  <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="secondary" disabled={!!busy} onClick={() => modifier(l)} style={petit}>Modifier</button>{' '}
                    <button type="button" className="secondary" disabled={!!busy} onClick={() => voirEffet(l)} style={petit}>Supprimer</button>
                  </td>
                </tr>); })}
            </tbody></table></div>
          ) : null}
          {!form ? <button type="button" data-testid="lignes-ms-nouvelle" disabled={!!busy} onClick={nouvelle} style={{ width: 'auto', margin: 0 }}>+ Nouvelle ligne</button> : null}
        </>
      )}

      {form ? (
        <div style={{ border: '1px solid var(--border)', background: 'var(--bg2)', padding: 14, marginTop: 4 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10 }}>
            <label style={{ fontSize: 12 }}>Nom de la ligne
              <input type="text" data-testid="lignes-ms-nom" value={form.nom} maxLength={80} placeholder="ex : Prime exceptionnelle" onChange={(e) => maj({ nom: e.target.value })} style={{ display: 'block', width: '100%', marginTop: 4 }} /></label>
            <label style={{ fontSize: 12 }}>Calcul
              <select data-testid="lignes-ms-mode" value={form.mode} onChange={(e) => maj({ mode: e.target.value, val: {}, valM: {}, commun: '' })} style={{ display: 'block', width: '100%', marginTop: 4 }}>
                {['fixe', 'variable'].map((g) => <optgroup key={g} label={g === 'fixe' ? 'Montant fixe' : 'Montant variable'}>{MODES_MS.filter((x) => x[3] === g).map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</optgroup>)}
              </select></label>
            {[['debut', 'De'], ['fin', 'À']].map(([k, lib]) => (
              <label key={k} style={{ fontSize: 12 }}>{lib}
                <select data-testid={'lignes-ms-' + k} value={form[k]} onChange={(e) => maj({ [k]: +e.target.value })} style={{ display: 'block', width: '100%', marginTop: 4 }}>{M.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
            ))}
            {form.mode !== 'mois' ? (
              <label style={{ fontSize: 12 }}>Même valeur partout ({unite})
                <input inputMode="decimal" data-testid="lignes-ms-commun" value={form.commun} onChange={(e) => maj({ commun: e.target.value, val: {} })} style={{ display: 'block', width: '100%', marginTop: 4 }} /></label>
            ) : null}
            <label style={{ fontSize: 12 }}>Motif (visible dans le suivi)
              <input type="text" value={form.motif} onChange={(e) => { const motif = e.target.value; setForm((f) => ({ ...f, motif })); }} style={{ display: 'block', width: '100%', marginTop: 4 }} /></label>
          </div>
          {form.mode === 'pctMS' ? <p className="hint" style={{ fontSize: 12, margin: '8px 0 0' }}>Le % porte sur la masse salariale du mois avant les lignes ajoutées, hors quotes-parts siège et régulation.</p> : null}
          {form.mode === 'etp' ? <p className="hint" style={{ fontSize: 12, margin: '8px 0 0' }}>ETP de l'écran Équipe : heures de contrat ÷ 35 des salariés présents dans le mois.</p> : null}

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0 6px' }}>
            <b style={{ fontSize: 13 }}>Agences ({Object.values(form.choix).filter(Boolean).length})</b>
            <button type="button" className="secondary" style={petit} onClick={() => maj({ choix: tous(() => true) })}>Toutes</button>
            <button type="button" className="secondary" style={petit} onClick={() => maj({ choix: {} })}>Aucune</button>
            {[...new Set(agences.map((a) => societeDe(a.nom)))].map((so) => <button key={so} type="button" className="secondary" style={petit} onClick={() => maj({ choix: tous((a) => societeDe(a.nom) === so) })}>{libSociete(so)}</button>)}
          </div>
          <div style={{ overflowX: 'auto', maxHeight: 420, overflowY: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              {form.mode === 'mois' ? <thead>
                <tr><th style={{ ...td, textAlign: 'left' }}>Agence</th>{M.map((m) => <th key={m} style={{ ...td, padding: '3px 2px' }}>{m}</th>)}</tr>
                <tr><td style={td}><b>Mêmes montants partout</b></td>{M.map((m, i) => <td key={m} style={{ ...td, padding: '3px 2px' }}><input inputMode="decimal" data-testid={'lignes-ms-commun-' + i} disabled={i < form.debut || i > form.fin} value={form.communMois[i]} onChange={(e) => maj({ communMois: form.communMois.map((x, k) => (k === i ? e.target.value : x)), valM: {} })} style={{ width: 70, margin: 0, padding: '4px 5px', fontSize: 12 }} /></td>)}</tr>
              </thead> : null}
              <tbody>
                {agences.map((a) => { const on = !!form.choix[a.nom]; return (
                  <tr key={a.nom} style={{ opacity: a.commence ? 1 : 0.55 }}>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}><label><input type="checkbox" data-testid={'lignes-ms-choix-' + a.nom} disabled={!a.commence} checked={on} onChange={(e) => maj({ choix: { ...form.choix, [a.nom]: e.target.checked } })} style={{ width: 'auto', marginRight: 8 }} /><b>{a.nom}</b></label>
                      <span className="hint" style={{ fontSize: 11, marginLeft: 8 }}>{a.commence ? statutLabel(a.statut) : 'budget non commencé'}</span></td>
                    {!a.commence || !on ? <td colSpan={form.mode === 'mois' ? 12 : 1} style={td} />
                      : form.mode === 'mois' ? M.map((m, i) => { const v = form.valM[a.nom] || form.communMois; return <td key={m} style={{ ...td, padding: '3px 2px' }}><input inputMode="decimal" disabled={i < form.debut || i > form.fin} value={v[i]} onChange={(e) => maj({ valM: { ...form.valM, [a.nom]: v.map((x, k) => (k === i ? e.target.value : x)) } })} style={{ width: 70, margin: 0, padding: '4px 5px', fontSize: 12 }} /></td>; })
                        : <td style={td}><input inputMode="decimal" data-testid={'lignes-ms-val-' + a.nom} value={form.val[a.nom] !== undefined ? form.val[a.nom] : form.commun} onChange={(e) => maj({ val: { ...form.val, [a.nom]: e.target.value } })} style={{ width: 110, margin: 0 }} /> <span className="hint" style={{ fontSize: 12 }}>{unite}</span></td>}
                  </tr>); })}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="button" data-testid="lignes-ms-effet" disabled={!!busy} onClick={() => voirEffet(null)} style={{ width: 'auto', margin: 0 }}>Voir l'effet</button>
            <button type="button" className="secondary" disabled={!!busy} onClick={() => { setForm(null); setApercu(null); setMsg(null); }} style={{ width: 'auto', margin: 0 }}>Annuler</button>
          </div>
        </div>
      ) : null}

      {apercu ? (
        <div data-testid="lignes-ms-apercu" style={{ marginTop: 14 }}>
          <b>{apercu.suppression ? 'Suppression de' : 'Effet de'} « {apercu.nom} » sur {apercu.rows.length} budget{s(apercu.rows.length)}</b>
          <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%', margin: '8px 0' }}>
            <thead><tr style={{ fontSize: 12, color: 'var(--ink65)' }}>{['Agence', 'MS avant', 'MS après', 'Écart', 'MS / CA', 'REX avant', 'REX après', 'Statut'].map((h, i) => <th key={h} style={{ padding: '4px 8px', textAlign: i && i < 7 ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
            <tbody>
              {apercu.rows.map((r) => (
                <tr key={r.agence} data-testid={'apercu-' + r.agence}>
                  <td style={td}><b>{r.agence}</b></td>
                  {r.avant && r.apres ? <><td style={num}>{euro(r.avant.ms)}</td><td style={num}>{euro(r.apres.ms)}</td><td style={num}>{signe(r.apres.ms - r.avant.ms)}</td><td style={num}>{ratio(r.avant)} → {ratio(r.apres)}</td><td style={num}>{euro(r.avant.rex)}</td><td style={{ ...num, color: r.apres.rex < 0 ? rouge : undefined }}>{euro(r.apres.rex)}</td></> : <td colSpan={6} style={td}>—</td>}
                  <td style={{ ...td, color: r.retour ? orange : 'var(--ink65)' }}>{r.retour ? statutLabel(r.statut) + ' → Brouillon' : statutLabel(r.statut)}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700 }}><td style={td}>Total</td><td style={num}>{euro(somme(apercu.rows, 'avant', 'ms'))}</td><td style={num}>{euro(somme(apercu.rows, 'apres', 'ms'))}</td><td style={num}>{signe(somme(apercu.rows, 'apres', 'ms') - somme(apercu.rows, 'avant', 'ms'))}</td><td style={num} /><td style={num}>{euro(somme(apercu.rows, 'avant', 'rex'))}</td><td style={num}>{euro(somme(apercu.rows, 'apres', 'rex'))}</td><td style={td}>{apercu.rows.filter((r) => r.retour).length} à valider à nouveau</td></tr>
            </tbody>
          </table></div>
          <button type="button" data-testid="lignes-ms-appliquer" disabled={!!busy} onClick={appliquer} style={{ width: 'auto', margin: 0 }}>{apercu.suppression ? 'Supprimer la ligne' : 'Appliquer'}</button>{' '}
          <button type="button" className="secondary" disabled={!!busy} onClick={() => setApercu(null)} style={{ width: 'auto', margin: 0 }}>{apercu.suppression ? 'Annuler' : 'Corriger'}</button>
        </div>
      ) : null}
      {busy ? <p className="hint" style={{ marginTop: 8 }}>{busy}</p> : null}
      {msg ? <div data-testid="lignes-ms-msg" style={{ marginTop: 8, fontSize: 13, color: msg.err ? rouge : 'var(--green, #2e7d6f)' }}>{msg.t}</div> : null}
    </div>
  );
}
