import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { agencesOps } from '../config/agences.js';
import { STRUCTURES } from '../domain/calculations.js';
import { budgetData } from '../domain/budgetMapper.js';
import { postesClasseur, posteAutorise, appliquerChargesBudget, lireValeurCharge, valeurChargeTexte } from '../domain/classeurCharges.js';
import { loadBudgetsBruts, ecrireChargesImportees } from '../lib/budgetApi.js';
import { statutLabel } from '../config/statut.js';

// Modifier un poste de charges pour tout le réseau, en ligne (déc. 2026) : toutes les agences sur un écran,
// valeur actuelle et nouvelle valeur, puis un seul enregistrement. Même chemin que le classeur des charges :
// toutes les versions, budgets soumis compris (sans retour en brouillon), trace dans le suivi de validation.
const entites = () => agencesOps().map((x) => x.nom).concat(STRUCTURES);

export default function ChargeReseauCard({ agenceOuverte, onImporte }) {
  const { profile } = useAuth();
  const [poste, setPoste] = useState('');
  const [rows, setRows] = useState(null); // [{ nom, statut, actuel, saisieREX, absent }]
  const [val, setVal] = useState({});
  const [partout, setPartout] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function charger(p) {
    setPoste(p); setRows(null); setVal({}); setMsg(null);
    if (!p) return;
    setBusy(true);
    try {
      const map = {};
      (await loadBudgetsBruts()).forEach((b) => { map[b.agence] = b; });
      setRows(entites().filter((nom) => posteAutorise(nom, p)).map((nom) => {
        const b = map[nom];
        const d = b ? budgetData(b.data) : null;
        const x = d && d.rex ? d.rex[p] : null;
        return { nom, statut: b ? (b.statut || 'brouillon') : null, actuel: valeurChargeTexte(x), saisieREX: !!(x && x.saisieREX), absent: !b };
      }));
    } catch (e) { setMsg({ t: 'Chargement impossible : ' + (e.message || e), err: true }); }
    setBusy(false);
  }

  const lus = rows ? rows.map((r) => ({ ...r, lu: r.absent || r.saisieREX ? null : lireValeurCharge(val[r.nom], poste) })) : [];
  const erreurs = lus.filter((r) => r.lu && r.lu.erreur);
  const aEcrire = lus.filter((r) => r.lu && r.lu.ligne);

  async function enregistrer() {
    if (!aEcrire.length || erreurs.length) return;
    const soumis = aEcrire.filter((r) => r.statut && r.statut !== 'brouillon');
    if (!window.confirm('Enregistrer « ' + poste + ' » pour ' + aEcrire.length + ' entité' + (aEcrire.length > 1 ? 's' : '') + ' ?'
      + (soumis.length ? '\n\nBudgets déjà soumis (' + soumis.map((r) => r.nom).join(', ') + ') : mis à jour dans toutes leurs versions, sans retour en brouillon, et noté dans leur suivi de validation.' : ''))) return;
    setBusy(true); setMsg(null);
    const lignes = {}; aEcrire.forEach((r) => { lignes[r.nom] = { [poste]: r.lu.ligne }; });
    try {
      const { ok, ko } = await ecrireChargesImportees(aEcrire.map((r) => r.nom), lignes, appliquerChargesBudget, (profile && profile.nom) || null);
      setMsg({ t: '✓ « ' + poste + ' » enregistré pour ' + ok.length + ' entité' + (ok.length > 1 ? 's' : '') + (ko.length ? ' ; échec : ' + ko.join(', ') : '') + '.', err: !!ko.length });
      if (agenceOuverte && ok.includes(agenceOuverte) && onImporte) onImporte();
      await charger(poste);
    } catch (e) { setMsg({ t: 'Échec : ' + (e.message || e), err: true }); }
    setBusy(false);
  }

  const td = { padding: '5px 8px', borderTop: '1px solid var(--border)', fontSize: 13 };
  return (
    <div className="card" data-testid="charge-reseau" style={{ marginBottom: 16 }}>
      <h2 style={{ marginBottom: 8 }}>Modifier une charge pour tout le réseau</h2>
      <p className="hint" style={{ margin: '0 0 10px' }}>
        Choisissez une ligne de charges : toutes les agences s'affichent avec leur valeur actuelle. Tapez la nouvelle valeur là où elle change
        (montant annuel « 48000 », réparti au prorata du CA « 48000 prorata CA », ou « 3,2 % » du CA), puis enregistrez. Une case vide ne change rien.
      </p>
      <select data-testid="charge-reseau-poste" value={poste} disabled={busy} onChange={(e) => charger(e.target.value)} style={{ maxWidth: 420 }}>
        <option value="">Choisir une ligne de charges…</option>
        {postesClasseur().filter((p) => p !== "Chiffre d'affaires" && p !== 'Charges de personnel').map((p) => <option key={p} value={p}>{p}</option>)}
      </select>
      {busy && !rows ? <p className="hint">Chargement des budgets…</p> : null}
      {rows ? <>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '12px 0 8px' }}>
          <input data-testid="charge-reseau-partout" value={partout} onChange={(e) => setPartout(e.target.value)} placeholder="Même valeur pour toutes" style={{ width: 200, margin: 0 }} />
          <button type="button" className="secondary" disabled={!partout.trim()} onClick={() => setVal(Object.fromEntries(rows.filter((r) => !r.absent && !r.saisieREX && !STRUCTURES.includes(r.nom)).map((r) => [r.nom, partout])))}
            style={{ width: 'auto', margin: 0, padding: '6px 12px', fontSize: 12 }}>Copier dans toutes les agences</button>
          <button type="button" className="secondary" onClick={() => setVal({})} style={{ width: 'auto', margin: 0, padding: '6px 12px', fontSize: 12 }}>Tout effacer</button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr style={{ color: 'var(--ink65)', fontSize: 12 }}><th style={{ textAlign: 'left', padding: '4px 8px' }}>Agence</th><th style={{ textAlign: 'left', padding: '4px 8px' }}>Statut</th><th style={{ textAlign: 'right', padding: '4px 8px' }}>Actuel (annuel)</th><th style={{ textAlign: 'left', padding: '4px 8px' }}>Nouvelle valeur</th></tr></thead>
            <tbody>
              {lus.map((r) => (
                <tr key={r.nom} data-testid={'charge-reseau-' + r.nom}>
                  <td style={td}><b>{r.nom}</b></td>
                  <td style={{ ...td, color: 'var(--ink65)', fontSize: 12 }}>{r.absent ? 'non commencé' : statutLabel(r.statut)}</td>
                  <td style={{ ...td, textAlign: 'right', fontFamily: 'DM Mono, monospace' }}>{r.actuel || '—'}</td>
                  <td style={td}>
                    {r.absent ? <span className="hint" style={{ fontSize: 12 }}>budget non créé</span>
                      : r.saisieREX ? <span className="hint" style={{ fontSize: 12 }}>saisi par le REX : à modifier dans son budget</span>
                      : <>
                        <input data-testid={'charge-reseau-val-' + r.nom} value={val[r.nom] || ''} onChange={(e) => setVal((v) => ({ ...v, [r.nom]: e.target.value }))} placeholder="inchangé" style={{ width: 170, margin: 0 }} />
                        {r.lu && r.lu.erreur ? <span style={{ color: 'var(--red, #c0392b)', fontSize: 12, marginLeft: 6 }}>{r.lu.erreur}</span> : null}
                      </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
          <button type="button" data-testid="charge-reseau-enregistrer" disabled={busy || !aEcrire.length || !!erreurs.length} onClick={enregistrer} style={{ width: 'auto', margin: 0 }}>
            Enregistrer ({aEcrire.length} entité{aEcrire.length > 1 ? 's' : ''})
          </button>
          {erreurs.length ? <span style={{ color: 'var(--red, #c0392b)', fontSize: 12 }}>Corrigez les valeurs illisibles avant d'enregistrer.</span> : null}
        </div>
      </> : null}
      {msg ? <div data-testid="charge-reseau-msg" style={{ marginTop: 8, fontSize: 13, color: msg.err ? 'var(--red, #c0392b)' : 'var(--green, #2e7d6f)' }}>{msg.t}</div> : null}
    </div>
  );
}
