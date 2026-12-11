import { useEffect, useState, useCallback } from 'react';
import StatutConsultable from '../StatutConsultable.jsx';
import {
  loadAdminData, createAccount, updateUserRole, updateSignataireCodir, updateUserAgence, updateUserAgencesSupp,
  forceStatut, resetPassword, deleteProfile
} from '../../lib/adminApi.js';
import { AGENCES, agencesOps } from '../../config/agences.js';
import { STATUT_LABELS, statutLabel } from '../../config/statut.js';
import { roleLabel } from '../../config/roles.js';
import { euro } from '../../domain/format.js';
import { useAuth } from '../../context/AuthContext.jsx';

const ROLES = ['rex', 'dr', 'cg', 'df', 'dg', 'pdg', 'admin', 'gardes'];

export default function AdminScreen() {
  const [state, setState] = useState({ loading: true, error: null, users: [], budgets: [] });
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ nom: '', email: '', role: 'rex', agence: '' });
  const [creating, setCreating] = useState(false);
  const { simuler, profile } = useAuth();
  const lectureConsult = !!(profile || {}).consultatif;

  const load = useCallback(() => {
    setState((p) => ({ ...p, loading: true }));
    loadAdminData()
      .then(({ users, budgets }) => setState({ loading: false, error: null, users, budgets }))
      .catch((err) => setState({ loading: false, error: err.message || 'Erreur de chargement', users: [], budgets: [] }));
  }, []);
  useEffect(() => { load(); }, [load]);

  function flash(text, ok = true) { setMsg({ ok, text }); setTimeout(() => setMsg(null), 5000); }

  async function submitCreate() {
    if (!form.nom.trim() || !form.email.trim()) { flash('Nom et email obligatoires.', false); return; }
    if (form.role === 'rex' && !form.agence) { flash('Sélectionnez une agence pour ce REX.', false); return; }
    setCreating(true);
    try {
      const res = await createAccount({ nom: form.nom.trim(), email: form.email.trim(), role: form.role, agence: form.role === 'rex' ? form.agence : null, consultation: !!form.consultation });
      flash(res.message, res.ok);
      if (res.ok) { setForm({ nom: '', email: '', role: 'rex', agence: '', consultation: false }); load(); }
    } catch (e) { flash(e.message || 'Erreur', false); }
    finally { setCreating(false); }
  }

  async function act(fn, okText) {
    try { await fn(); flash(okText); load(); }
    catch (e) { flash(e.message || 'Erreur', false); }
  }

  if (state.loading) return <div className="card"><h2>Administration</h2><p className="hint">Chargement…</p></div>;
  if (state.error) return <div className="card"><h2>Administration</h2><p className="hint">Erreur : {state.error}</p></div>;

  return (
    <div className="card">
      <h2 style={{ marginBottom: 14 }}>Administration : utilisateurs et budgets</h2>

      {msg ? (
        <div style={{ marginBottom: 16, padding: '10px 14px', border: '1px solid ' + (msg.ok ? 'var(--green, #2e7d6f)' : 'var(--orange, #c45300)'), background: msg.ok ? 'rgba(46,125,111,.10)' : 'rgba(196,83,0,.10)', fontSize: 13, color: msg.ok ? 'var(--green, #2e7d6f)' : 'var(--orange, #c45300)' }}>
          {msg.ok ? '✓ ' : '⚠ '}{msg.text}
        </div>
      ) : null}

      {/* Voir en tant que… (port de simulerRole) */}
      <div data-testid="voir-en-tant-que" style={{ marginBottom: 20, padding: '12px 14px', border: '1px solid var(--border)', background: 'var(--bg2)' }}>
        <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>Voir en tant que…</h3>
        <p className="hint" style={{ fontSize: 12, margin: '0 0 10px' }}>Voir SOMA comme un utilisateur, sans vous déconnecter.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['rex', 'REX Exploitation', 'var(--violet)'], ['cg', 'Contrôleur de gestion', 'var(--blue)'], ['dr', 'Directeur Régional', '#2C3E7A'], ['df', 'Directeur Financier', '#4A235A'], ['dg', 'Direction', '#1A5276']].map(([r, l, c]) => (
            <button key={r} onClick={() => simuler(r)} style={{ width: 'auto', margin: 0, background: c, color: '#fff', border: 'none', fontWeight: 700, fontSize: 12, padding: '7px 12px' }}>{l}</button>
          ))}
        </div>
      </div>

      <fieldset disabled={lectureConsult} data-testid="fieldset-consultation" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      {lectureConsult ? <p className="hint" data-testid="admin-consultation" style={{ fontSize: 12, marginBottom: 16 }}>Administration en consultation : vous voyez les comptes et les budgets, sans pouvoir agir.</p> : null}
      {!lectureConsult ? (<>
      {/* Création de compte */}
      <h3 style={{ fontSize: 14, marginBottom: 10 }}>Créer un compte</h3>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 8 }}>
        <label style={{ fontSize: 12 }}>Nom<br /><input type="text" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} style={{ width: 160 }} /></label>
        <label style={{ fontSize: 12 }}>Email<br /><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ width: 200 }} /></label>
        <label style={{ fontSize: 12 }}>Rôle<br />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
          </select>
        </label>
        {form.role === 'rex' ? (
          <label style={{ fontSize: 12 }}>Agence<br />
            <select value={form.agence} onChange={(e) => setForm({ ...form, agence: e.target.value })}>
              <option value="">— Choisir —</option>
              {agencesOps().map((a) => <option key={a.nom} value={a.nom}>{a.nom}</option>)}
            </select>
          </label>
        ) : null}
        <label data-testid="creer-consultation" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 8px', maxWidth: 260 }}>
          <input type="checkbox" checked={!!form.consultation} onChange={(e) => setForm({ ...form, consultation: e.target.checked })} style={{ width: 'auto', margin: 0 }} />
          <span>Consultation uniquement<br /><span style={{ color: 'var(--ink65)' }}>voit les écrans de tous les rôles, ne saisit ni ne valide</span></span>
        </label>
        <button onClick={submitCreate} disabled={creating}>{creating ? '⏳…' : 'Créer le compte'}</button>
      </div>
      <p className="hint" style={{ fontSize: 12, marginBottom: 24 }}>
        Le compte est créé avec le mot de passe habituel. Nécessite que « Confirm email » soit désactivé dans Supabase (Authentication → Providers → Email).
      </p>

      </>) : null}

      {/* Utilisateurs */}
      <h3 style={{ fontSize: 14, marginBottom: 10 }}>Utilisateurs ({state.users.length})</h3>
      <div style={{ overflowX: 'auto', marginBottom: 24 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead><tr>{['Nom', 'Email', 'Rôle', 'Agence', 'Autres agences (REX)', 'Actions'].map((h) => <th key={h} style={{ textAlign: 'left', padding: '6px 8px' }}>{h}</th>)}</tr></thead>
          <tbody>
            {state.users.map((u) => (
              <tr key={u.id}>
                <td style={{ padding: '4px 8px' }}><b>{u.nom}</b>{u.fonction ? <div style={{ fontSize: 11, color: 'var(--ink65)' }}>{u.fonction}</div> : null}{Array.isArray(u.roles_consultatifs) && u.roles_consultatifs.includes(u.role) ? <span data-testid={'badge-consultation-' + u.id} title="Compte de consultation : tous les rôles en lecture seule" style={{ marginLeft: 6, fontSize: 10, padding: '1px 6px', border: '1px solid var(--border)', color: 'var(--ink65)' }}>👁 consultation</span> : null}</td>
                <td style={{ padding: '4px 8px', fontSize: 11, color: 'var(--ink65)' }}>{u.email}</td>
                <td style={{ padding: '4px 8px' }}>
                  <select value={u.role} onChange={(e) => act(() => updateUserRole(u.id, e.target.value), 'Rôle mis à jour.')}>
                    {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                  </select>
                  {['df', 'dg', 'pdg'].includes(u.role) ? (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, marginTop: 3, whiteSpace: 'nowrap' }} title="Valide définitivement les budgets, en son nom ou au nom du CODIR">
                      <input type="checkbox" data-testid={'signataire-' + u.id} checked={!!u.signataire_codir} disabled={lectureConsult} style={{ width: 'auto', margin: 0 }}
                        onChange={(e) => act(() => updateSignataireCodir(u.id, e.target.checked), e.target.checked ? 'Signataire CODIR ajouté.' : 'Signataire CODIR retiré.')} />
                      Signataire CODIR
                    </label>
                  ) : null}
                </td>
                <td style={{ padding: '4px 8px' }}>
                  <select value={u.agence || ''} onChange={(e) => act(() => updateUserAgence(u.id, e.target.value), 'Agence mise à jour.')}>
                    <option value="">—</option>
                    {AGENCES.map((a) => <option key={a.nom} value={a.nom}>{a.nom}</option>)}
                  </select>
                </td>
                <td style={{ padding: '4px 8px' }} data-testid={'agences-supp-' + u.email}>
                  {u.role === 'rex' ? (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                      {(u.agences_supp || []).map((n) => (
                        <span key={n} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', padding: '2px 6px', fontSize: 11, whiteSpace: 'nowrap' }}>
                          {n} <button type="button" title={'Retirer ' + n} style={{ padding: '0 4px', width: 'auto', fontSize: 11 }}
                            onClick={() => act(() => updateUserAgencesSupp(u.id, (u.agences_supp || []).filter((x) => x !== n)), 'Agence retirée.')}>×</button>
                        </span>
                      ))}
                      <select value="" data-testid={'ajout-agence-' + u.email} style={{ width: 'auto', fontSize: 11 }}
                        onChange={(e) => e.target.value && act(() => updateUserAgencesSupp(u.id, [...(u.agences_supp || []), e.target.value]), 'Agence ajoutée.')}>
                        <option value="">+ agence</option>
                        {agencesOps().filter((a) => a.nom !== u.agence && !(u.agences_supp || []).includes(a.nom)).map((a) => <option key={a.nom} value={a.nom}>{a.nom}</option>)}
                      </select>
                    </div>
                  ) : <span style={{ color: 'var(--ink65)' }}>—</span>}
                </td>
                <td style={{ padding: '4px 8px' }}>
                  <button className="warn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => act(() => resetPassword(u.email), 'Email de réinitialisation envoyé.')}>Reset MDP</button>
                  <button className="danger" style={{ fontSize: 11, padding: '4px 8px', marginLeft: 4 }}
                    onClick={() => { if (window.confirm('Supprimer le profil de ' + u.nom + ' ? Action irréversible.')) act(() => deleteProfile(u.id), 'Profil supprimé.'); }}>Supprimer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Budgets */}
      <h3 style={{ fontSize: 14, marginBottom: 10 }}>Budgets ({state.budgets.length})</h3>
      {state.budgets.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr>{['Agence', 'Statut actuel', 'CA Objectif', 'Forcer statut'].map((h) => <th key={h} style={{ textAlign: 'left', padding: '6px 8px' }}>{h}</th>)}</tr></thead>
            <tbody>
              {state.budgets.map((b) => (
                <tr key={b.id}>
                  <td style={{ padding: '4px 8px' }}><b>{b.agence}</b></td>
                  <td style={{ padding: '4px 8px' }}><StatutConsultable agence={b.agence} statut={b.statut} /></td>
                  <td className="num" style={{ padding: '4px 8px' }}>{euro(b.targetCA)}</td>
                  <td style={{ padding: '4px 8px' }}>
                    <select value={b.statut} onChange={(e) => act(() => forceStatut(b.id, e.target.value), 'Statut forcé : ' + statutLabel(e.target.value))} style={{ fontSize: 11 }}>
                      {Object.keys(STATUT_LABELS).map((s) => <option key={s} value={s}>{statutLabel(s)}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="hint">Aucun budget créé pour le moment.</p>}
      </fieldset>
    </div>
  );
}
