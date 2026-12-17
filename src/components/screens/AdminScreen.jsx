import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  loadAdminData, createAccount, idParEmail, updateProfil, forceStatut, resetPassword, deleteProfile
} from '../../lib/adminApi.js';
import { AGENCES, agencesOps } from '../../config/agences.js';
import { STATUT_LABELS, statutLabel } from '../../config/statut.js';
import { roleLabel } from '../../config/roles.js';
import { euro } from '../../domain/format.js';
import { FAMILLES, familleDe, ROLES_GUIDE, ETAPES, etapeBudget, budgetBloque, agencesDe, alertesAdmin, depuis } from '../../domain/adminInsight.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNav } from '../../context/NavContext.jsx';
import '../../styles/admin.css';

// Administration (refonte déc. 2026) : « À régler » en tête, puis trois onglets Personnes · Budgets · Outils.
// Rien n'est enregistré sans un clic sur « Enregistrer » ; les actions sensibles demandent confirmation.

const ROLES = ['rex', 'dr', 'cg', 'df', 'dg', 'pdg', 'admin', 'gardes'];
const ROLES_SIMULABLES = { rex: 'REX Exploitation', cg: 'Contrôleur de gestion', dr: 'Directeur Régional', df: 'Directeur Financier', dg: 'Direction' };
const SIGNATAIRES = ['df', 'dg', 'pdg'];

function initiales(nom) {
  return String(nom || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase() || '?';
}
function Avatar({ u, connexions }) {
  const f = familleDe(u.role);
  const vu = connexions ? !!connexions[u.id] : null;
  return (
    <span className="adm-avatar" style={{ background: f.couleur }} aria-hidden="true">
      {initiales(u.nom)}
      {vu === null ? null : <span className={'pt ' + (vu ? 'adm-pt-on' : 'adm-pt-off')} />}
    </span>
  );
}
function couleurEtape(statut, etape) {
  if (budgetBloque(statut)) return 'var(--orange)';
  return ['#A3A8BA', '#8A8FA3', 'var(--blue)', '#0E7490', 'var(--violet)', 'var(--green)'][etape];
}
function Progression({ etape }) {
  return <span className="adm-prog" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= etape ? 'on' : ''} />)}</span>;
}

export default function AdminScreen() {
  const [state, setState] = useState({ loading: true, error: null, users: [], budgets: [], connexions: null, agMap: {} });
  const [msg, setMsg] = useState(null);
  const [onglet, setOnglet] = useState('personnes');
  const [filtreP, setFiltreP] = useState('tous');
  const [filtreB, setFiltreB] = useState('tous');
  const [fiche, setFiche] = useState(null); // { user } ou { nouveau: true }
  const [ficheBudget, setFicheBudget] = useState(null);
  const { profile, vraiProfil } = useAuth();
  const navigate = useNav();
  const lectureConsult = !!(profile || {}).consultatif;
  const moi = (vraiProfil || profile || {}).id;

  const load = useCallback(() => {
    return loadAdminData()
      .then((d) => setState({ loading: false, error: null, ...d }))
      .catch((err) => setState((p) => ({ ...p, loading: false, error: err.message || 'Erreur de chargement' })));
  }, []);
  useEffect(() => { load(); }, [load]);

  function flash(text, ok = true) { setMsg({ ok, text }); setTimeout(() => setMsg(null), 6000); }

  const alertes = useMemo(() => alertesAdmin(state), [state]);

  if (state.loading) return <div className="card"><h2>Administration</h2><p className="hint">Chargement…</p></div>;
  if (state.error) return <div className="card"><h2>Administration</h2><p className="hint">Erreur : {state.error}</p></div>;

  function aller(a) {
    if (a.ecran) { navigate(a.ecran); return; }
    setOnglet(a.onglet);
    if (a.onglet === 'personnes') setFiltreP(a.filtre || 'tous'); else setFiltreB(a.filtre || 'tous');
  }

  return (
    <div className="card adm" data-testid="admin">
      <div className="adm-head">
        <h2>Administration</h2>
        {!lectureConsult ? <button type="button" className="adm-btn-principal" data-testid="nouvelle-personne" onClick={() => setFiche({ nouveau: true })}>+ Nouvelle personne</button> : null}
      </div>
      {lectureConsult ? <p className="hint" data-testid="admin-consultation" style={{ fontSize: 12, margin: 0 }}>Administration en consultation : vous voyez les comptes et les budgets, sans pouvoir agir.</p> : null}
      {msg ? <div className={'adm-msg ' + (msg.ok ? 'ok' : 'ko')} role="status">{msg.ok ? '✓ ' : '⚠ '}{msg.text}</div> : null}

      <div className="adm-alertes" data-testid="a-regler">
        <h3>À régler</h3>
        {alertes.length ? (
          <div className="liste">
            {alertes.map((a) => (
              <button key={a.cle} type="button" className="adm-alerte" data-testid={'alerte-' + a.cle} onClick={() => aller(a.aller)}
                title={a.liste.length ? a.liste.slice(0, 12).join(', ') + (a.liste.length > 12 ? '…' : '') : a.titre}>{a.titre} ›</button>
            ))}
          </div>
        ) : <div className="adm-ok">✓ Tout est en ordre</div>}
      </div>

      <div className="adm-tabs" role="tablist">
        {[['personnes', 'Personnes', state.users.length], ['budgets', 'Budgets', state.budgets.length], ['outils', 'Outils', null]].map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={onglet === k} data-testid={'onglet-' + k} className={onglet === k ? 'on' : ''} onClick={() => setOnglet(k)}>
            {l}{n != null ? <span className="n">{n}</span> : null}
          </button>
        ))}
      </div>

      {onglet === 'personnes' ? <OngletPersonnes users={state.users} connexions={state.connexions} filtre={filtreP} setFiltre={setFiltreP} ouvrir={(u) => setFiche({ user: u })} /> : null}
      {onglet === 'budgets' ? <OngletBudgets users={state.users} budgets={state.budgets} filtre={filtreB} setFiltre={setFiltreB} ouvrir={setFicheBudget} /> : null}
      {onglet === 'outils' ? <OngletOutils navigate={navigate} /> : null}

      {fiche ? (
        <FichePersonne key={fiche.user ? fiche.user.id : 'nouveau'} user={fiche.user} connexions={state.connexions} lecture={lectureConsult} moi={moi}
          fermer={() => setFiche(null)}
          fait={(texte, ok = true, garder = false) => { flash(texte, ok); if (ok) { load(); if (!garder) setFiche(null); } }} />
      ) : null}
      {ficheBudget ? (
        <FicheBudget item={ficheBudget} lecture={lectureConsult} fermer={() => setFicheBudget(null)} navigate={navigate}
          ouvrirPersonne={(u) => { setFicheBudget(null); setFiche({ user: u }); }}
          fait={(texte, ok = true) => { flash(texte, ok); if (ok) { load(); setFicheBudget(null); } }} />
      ) : null}
    </div>
  );
}

/* ───────────── Personnes ───────────── */
function OngletPersonnes({ users, connexions, filtre, setFiltre, ouvrir }) {
  const [q, setQ] = useState('');
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const recherche = norm(q.trim());
  const trouves = users.filter((u) => !recherche || norm([u.nom, u.email, u.fonction, u.agence, ...(u.agences_supp || []), roleLabel(u.role)].join(' ')).includes(recherche));
  const jamais = connexions ? trouves.filter((u) => !connexions[u.id]) : [];
  const chips = [['tous', 'Tous', trouves.length], ...FAMILLES.map((f) => [f.cle, f.lib, trouves.filter((u) => familleDe(u.role).cle === f.cle).length]).filter((c) => c[2] > 0 || c[0] === filtre)];
  if (connexions) chips.push(['jamais', 'Jamais connectés', jamais.length]);
  const visibles = filtre === 'jamais' ? jamais : filtre === 'tous' ? trouves : trouves.filter((u) => familleDe(u.role).cle === filtre);
  const groupes = FAMILLES.map((f) => ({ f, liste: visibles.filter((u) => familleDe(u.role).cle === f.cle) })).filter((g) => g.liste.length);

  return (
    <>
      <div className="adm-outils">
        <input type="search" className="adm-recherche" data-testid="recherche-personne" placeholder="Rechercher un nom, une agence, un email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="adm-chips" data-testid="filtres-personnes">
        {chips.map(([k, l, n]) => <button key={k} type="button" className={'adm-chip' + (filtre === k ? ' on' : '')} data-testid={'filtre-' + k} onClick={() => setFiltre(k)}>{l}<span className="n">{n}</span></button>)}
      </div>
      {!groupes.length ? <div className="adm-personnes"><div className="adm-vide">Personne ne correspond.</div></div> : groupes.map(({ f, liste }) => (
        <div className="adm-groupe" key={f.cle}>
          <h4><span className="barre" style={{ background: f.couleur }} />{f.lib} · {liste.length}</h4>
          <div className="adm-personnes">
            {liste.map((u) => {
              const consult = Array.isArray(u.roles_consultatifs) && u.roles_consultatifs.includes(u.role);
              const ags = agencesDe(u);
              return (
                <button key={u.id} type="button" className="adm-personne" data-testid={'personne-' + u.email} onClick={() => ouvrir(u)}>
                  <Avatar u={u} connexions={connexions} />
                  <span style={{ minWidth: 0 }}>
                    <span className="adm-nom" style={{ display: 'block' }}>{u.nom}</span>
                    <span className="adm-sous" style={{ display: 'block' }}>
                      {f.cle === 'direction' ? <span className="adm-mob">{roleLabel(u.role).replace(/\s*\(.*\)/, '')} · </span> : null}{[u.fonction, ags.length ? ags.join(', ') : null, connexions ? depuis(connexions[u.id]) : null].filter(Boolean).join(' · ') || u.email}
                    </span>
                  </span>
                  <span className="adm-droite">
                    <span className="adm-tag role" style={{ background: f.couleur }}>{roleLabel(u.role).replace(/\s*\(.*\)/, '')}</span>
                    {(u.roles_supp || []).length && !consult ? <span className="adm-tag" title={'Rôles en plus : ' + u.roles_supp.map(roleLabel).join(', ')}>+{u.roles_supp.length}<span className="adm-desk"> rôle{u.roles_supp.length > 1 ? 's' : ''}</span></span> : null}
                    {consult ? <span className="adm-tag" data-testid={'badge-consultation-' + u.id} title="Consultation seule">👁<span className="adm-desk"> consultation</span></span> : null}
                    {u.signataire_codir ? <span className="adm-tag sign" title="Signataire CODIR"><span className="adm-desk">Signataire </span>CODIR</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function versBrouillon(u) {
  const consults = Array.isArray(u.roles_consultatifs) ? u.roles_consultatifs : [];
  const extras = {};
  (u.roles_supp || []).forEach((r) => { if (r !== u.role) extras[r] = consults.includes(r) ? 'consult' : 'complet'; });
  return {
    nom: u.nom || '', email: u.email || '', fonction: u.fonction || '', role: u.role || 'rex', agence: u.agence || '',
    agences_supp: [...(u.agences_supp || [])], extras, principalConsult: consults.includes(u.role), signataire: !!u.signataire_codir
  };
}
function versPatch(b) {
  const extras = Object.entries(b.extras).filter(([r, m]) => r !== b.role && m !== 'off');
  return {
    nom: b.nom.trim(), fonction: b.fonction.trim() || null, role: b.role, agence: b.agence || null,
    agences_supp: b.role === 'rex' ? [...new Set(b.agences_supp.filter((a) => a && a !== b.agence))] : b.agences_supp,
    roles_supp: extras.map(([r]) => r),
    roles_consultatifs: [...(b.principalConsult ? [b.role] : []), ...extras.filter(([, m]) => m === 'consult').map(([r]) => r)],
    signataire_codir: SIGNATAIRES.includes(b.role) ? !!b.signataire : false
  };
}

function FichePersonne({ user, connexions, lecture, moi, fermer, fait }) {
  const nouveau = !user;
  const depart = useMemo(() => versBrouillon(user || { role: 'rex' }), [user]);
  const [b, setB] = useState(depart);
  const [lien, setLien] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'mdp' | 'suppr'
  const [saisieSuppr, setSaisieSuppr] = useState('');
  const [changerRole, setChangerRole] = useState(nouveau);
  const { simuler } = useAuth();
  const estMoi = !nouveau && user.id === moi;
  const set = (patch) => setB((x) => ({ ...x, ...patch }));
  const modifie = JSON.stringify(versPatch(b)) !== JSON.stringify(versPatch(depart)) || (nouveau && b.email.trim() !== '');
  const f = familleDe(b.role);

  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') fermer(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [fermer]);

  function erreurValidation() {
    if (!b.nom.trim()) return 'Le nom est obligatoire.';
    if (nouveau && !/^\S+@\S+\.\S+$/.test(b.email.trim())) return 'L\'email n\'est pas valide.';
    if (b.role === 'rex' && !b.agence) return 'Choisissez l\'agence de ce REX.';
    return null;
  }

  async function enregistrer() {
    const err = erreurValidation(); if (err) { fait(err, false, true); return; }
    setBusy(true);
    try {
      const patch = versPatch(b);
      if (nouveau) {
        const email = b.email.trim().toLowerCase();
        const res = await createAccount({ nom: patch.nom, email, role: patch.role, agence: patch.agence, consultation: false });
        if (!res.ok) { fait(res.message, false, true); return; }
        const id = await idParEmail(email);
        if (id) await updateProfil(id, patch);
        let texte = 'Compte créé pour ' + patch.nom + '.';
        if (lien) { try { await resetPassword(email); texte += ' Le lien pour choisir son mot de passe lui a été envoyé.'; } catch (e) { texte += ' Le lien de mot de passe n\'a pas pu partir : ' + (e.message || 'erreur') + '.'; } }
        fait(texte);
      } else {
        await updateProfil(user.id, patch);
        fait('Fiche de ' + patch.nom + ' enregistrée.');
      }
    } catch (e) { fait(e.message || 'Erreur', false, true); }
    finally { setBusy(false); }
  }

  async function envoyerLien() {
    setBusy(true);
    try { await resetPassword(user.email); setConfirm(null); fait('Lien de mot de passe envoyé à ' + user.email + '.', true, true); }
    catch (e) { fait(e.message || 'Erreur', false, true); }
    finally { setBusy(false); }
  }
  async function supprimer() {
    setBusy(true);
    try { await deleteProfile(user.id); fait('Compte de ' + user.nom + ' supprimé.'); }
    catch (e) { fait(e.message || 'Erreur', false, true); }
    finally { setBusy(false); }
  }

  const autresRoles = ROLES.filter((r) => r !== b.role && r !== 'gardes');
  return (
    <div className="adm-voile" onClick={fermer}>
      <aside className="adm-fiche" role="dialog" aria-modal="true" aria-label={nouveau ? 'Nouvelle personne' : 'Fiche de ' + user.nom} data-testid="fiche-personne" onClick={(e) => e.stopPropagation()}>
        <div className="adm-fiche-tete">
          {nouveau ? <span className="adm-avatar" style={{ background: f.couleur }}>+</span> : <Avatar u={user} connexions={connexions} />}
          <div style={{ minWidth: 0 }}>
            <h3>{nouveau ? 'Nouvelle personne' : user.nom}</h3>
            <div className="adm-sous">{nouveau ? 'Commencez par choisir son rôle' : user.email + (connexions ? ' · ' + depuis(connexions[user.id]) : '')}</div>
          </div>
          <button type="button" className="adm-fermer" aria-label="Fermer" onClick={fermer}>×</button>
        </div>

        <fieldset disabled={lecture || busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'contents' }}>
        <div className="adm-fiche-corps">
          <section className="adm-bloc">
            <h5>Rôle</h5>
            {estMoi ? <p className="adm-note" style={{ marginBottom: 8 }}>C'est votre propre compte : son rôle ne peut pas être changé ici, pour ne pas perdre l'accès à l'administration.</p> : null}
            {!changerRole ? (
              <div className="adm-extra" style={{ borderTop: 0 }}>
                <span><span className="adm-tag role" style={{ background: f.couleur }}>{(ROLES_GUIDE.find((g) => g.role === b.role) || { lib: roleLabel(b.role) }).lib}</span>
                  <span className="adm-note" style={{ display: 'block', marginTop: 4 }}>{(ROLES_GUIDE.find((g) => g.role === b.role) || {}).voit}</span></span>
                {estMoi ? null : <button type="button" className="secondary" data-testid="changer-role" style={{ margin: 0, width: 'auto' }} onClick={() => setChangerRole(true)}>Changer</button>}
              </div>
            ) : (
            <div className="adm-roles" data-testid="choix-role">
              {ROLES_GUIDE.map((g) => (
                <button key={g.role} type="button" disabled={estMoi} className={'adm-role' + (b.role === g.role ? ' on' : '')} aria-pressed={b.role === g.role} data-testid={'role-' + g.role}
                  onClick={() => set({ role: g.role, extras: Object.fromEntries(Object.entries(b.extras).filter(([r]) => r !== g.role)) })}>
                  <b>{g.lib}</b><span>{g.voit}</span>
                </button>
              ))}
            </div>
            )}
          </section>

          <section className="adm-bloc">
            <h5>Identité</h5>
            <label className="adm-champ">Nom<input type="text" data-testid="champ-nom" value={b.nom} onChange={(e) => set({ nom: e.target.value })} placeholder="NOM Prénom" /></label>
            {nouveau ? <label className="adm-champ">Email<input type="email" data-testid="champ-email" value={b.email} onChange={(e) => set({ email: e.target.value })} placeholder="prenom.nom@vyv-ambulance.com" /></label> : null}
            <label className="adm-champ">Fonction affichée (facultatif)<input type="text" data-testid="champ-fonction" value={b.fonction} onChange={(e) => set({ fonction: e.target.value })} placeholder="ex. Responsable administratif Rhône-Alpes" /></label>
          </section>

          {b.role !== 'gardes' ? (
            <section className="adm-bloc">
              <h5>Agences</h5>
              <label className="adm-champ">{b.role === 'rex' ? 'Agence principale' : 'Agence de rattachement (facultatif)'}
                <select data-testid="champ-agence" value={b.agence} onChange={(e) => set({ agence: e.target.value })}>
                  <option value="">{b.role === 'rex' ? '— Choisir —' : '— Aucune —'}</option>
                  {(b.role === 'rex' ? agencesOps() : AGENCES).map((a) => <option key={a.nom} value={a.nom}>{a.nom}</option>)}
                </select>
              </label>
              {b.role === 'rex' ? (
                <div className="adm-champ" data-testid={'agences-supp-' + (b.email || 'nouveau')}>Autres agences préparées par ce REX
                  <div className="adm-puces">
                    {b.agences_supp.map((n) => (
                      <span key={n} className="adm-puce">{n}<button type="button" title={'Retirer ' + n} aria-label={'Retirer ' + n} onClick={() => set({ agences_supp: b.agences_supp.filter((x) => x !== n) })}>×</button></span>
                    ))}
                    <select value="" data-testid={'ajout-agence-' + (b.email || 'nouveau')} style={{ width: 'auto', margin: 0, padding: '5px 8px', fontSize: 12, borderRadius: 999 }}
                      onChange={(e) => e.target.value && set({ agences_supp: [...b.agences_supp, e.target.value] })}>
                      <option value="">+ ajouter une agence</option>
                      {agencesOps().filter((a) => a.nom !== b.agence && !b.agences_supp.includes(a.nom)).map((a) => <option key={a.nom} value={a.nom}>{a.nom}</option>)}
                    </select>
                  </div>
                </div>
              ) : null}
              {b.role === 'dr' ? <p className="adm-note">Les agences suivies par un DR se règlent dans l'écran « Affectation DR ».</p> : null}
            </section>
          ) : null}

          {b.role !== 'gardes' ? (
            <section className="adm-bloc">
              <h5>Droits</h5>
              <label className="adm-check" data-testid="creer-consultation">
                <input type="checkbox" checked={b.principalConsult} onChange={(e) => set({ principalConsult: e.target.checked })} />
                <span>Consultation seule pour son rôle principal<small>voit les écrans, ne saisit ni ne valide</small></span>
              </label>
              {SIGNATAIRES.includes(b.role) ? (
                <label className="adm-check">
                  <input type="checkbox" data-testid={'signataire-' + (user ? user.id : 'nouveau')} checked={b.signataire} onChange={(e) => set({ signataire: e.target.checked })} />
                  <span>Signataire CODIR<small>valide définitivement les budgets, en son nom ou au nom du CODIR</small></span>
                </label>
              ) : null}
              <div style={{ marginTop: 6 }}>
                <p className="adm-note" style={{ marginBottom: 6 }}>Rôles en plus : la personne peut basculer vers ces rôles depuis la barre du haut.</p>
                {autresRoles.map((r) => {
                  const m = b.extras[r] || 'off';
                  return (
                    <div key={r} className="adm-extra">
                      <span>{roleLabel(r)}</span>
                      <span className="adm-seg" role="group" aria-label={'Rôle en plus : ' + roleLabel(r)}>
                        {[['off', 'Non'], ['consult', 'Consultation'], ['complet', 'Complet']].map(([v, l]) => (
                          <button key={v} type="button" data-testid={'extra-' + r + '-' + v} className={m === v ? 'on' : ''} aria-pressed={m === v} onClick={() => set({ extras: { ...b.extras, [r]: v } })}>{l}</button>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {nouveau ? (
            <section className="adm-bloc">
              <h5>Accès</h5>
              <label className="adm-check">
                <input type="checkbox" data-testid="envoyer-lien" checked={lien} onChange={(e) => setLien(e.target.checked)} />
                <span>Lui envoyer le lien pour choisir son mot de passe<small>sinon, le compte part avec le mot de passe habituel</small></span>
              </label>
            </section>
          ) : (
            <section className="adm-bloc">
              <h5>Actions</h5>
              <div className="adm-actions">
                {ROLES_SIMULABLES[user.role] ? (
                  <button type="button" className="adm-action" data-testid="voir-comme" onClick={() => { fermer(); simuler(user.role); }}>👁 Voir SOMA comme un {ROLES_SIMULABLES[user.role]}</button>
                ) : null}
                {confirm === 'mdp' ? (
                  <div className="adm-confirm">
                    <span>Envoyer à <b>{user.email}</b> un lien pour choisir un nouveau mot de passe ?</span>
                    <span className="rang"><button type="button" data-testid="confirmer-mdp" onClick={envoyerLien}>Envoyer le lien</button><button type="button" className="secondary" onClick={() => setConfirm(null)}>Annuler</button></span>
                  </div>
                ) : <button type="button" className="adm-action" data-testid="action-mdp" onClick={() => setConfirm('mdp')}>✉ Envoyer un lien de mot de passe</button>}
                {estMoi ? null : confirm === 'suppr' ? (
                  <div className="adm-confirm">
                    <span>La suppression est <b>définitive</b>. Pour confirmer, tapez le nom : <b>{user.nom}</b></span>
                    <input type="text" data-testid="saisie-suppr" value={saisieSuppr} onChange={(e) => setSaisieSuppr(e.target.value)} style={{ margin: 0 }} />
                    <span className="rang">
                      <button type="button" className="danger" data-testid="confirmer-suppr" disabled={saisieSuppr.trim().toLowerCase() !== String(user.nom).trim().toLowerCase()} onClick={supprimer}>Supprimer le compte</button>
                      <button type="button" className="secondary" onClick={() => { setConfirm(null); setSaisieSuppr(''); }}>Annuler</button>
                    </span>
                  </div>
                ) : <button type="button" className="adm-action danger" data-testid="action-suppr" onClick={() => setConfirm('suppr')}>🗑 Supprimer le compte</button>}
              </div>
            </section>
          )}
        </div>
        </fieldset>

        <div className="adm-fiche-pied">
          <span className="info">{lecture ? 'Consultation seule' : modifie ? 'Modifications non enregistrées' : nouveau ? '' : 'Aucune modification'}</span>
          <button type="button" className="secondary" onClick={fermer}>{modifie && !lecture ? 'Annuler' : 'Fermer'}</button>
          {!lecture ? <button type="button" className="adm-btn-principal" data-testid="enregistrer-fiche" disabled={busy || !modifie} onClick={enregistrer}>{busy ? '⏳…' : nouveau ? 'Créer le compte' : 'Enregistrer'}</button> : null}
        </div>
      </aside>
    </div>
  );
}

/* ───────────── Budgets ───────────── */
function OngletBudgets({ users, budgets, filtre, setFiltre, ouvrir }) {
  const parAgence = Object.fromEntries(budgets.map((b) => [b.agence, b]));
  const rexDe = (nom) => users.filter((u) => (u.role === 'rex' || (u.roles_supp || []).includes('rex')) && agencesDe(u).includes(nom));
  const items = AGENCES.map((a) => {
    const b = parAgence[a.nom] || null;
    const etape = etapeBudget(b && b.statut);
    return { agence: a.nom, structure: a.type === 'hors-agence', budget: b, etape, rex: rexDe(a.nom), couleur: couleurEtape(b && b.statut, etape) };
  }).filter((it) => !it.structure || it.budget);
  const filtres = [
    ['tous', 'Toutes', () => true],
    ['pas-commence', 'Pas commencé', (it) => it.etape === 0],
    ['brouillon', 'Brouillon', (it) => it.etape === 1],
    ['validation', 'En validation', (it) => it.etape >= 2 && it.etape <= 4 && !budgetBloque(it.budget && it.budget.statut)],
    ['valides', 'Validés', (it) => it.etape === 5],
    ['bloques', 'Refusés / à compléter', (it) => budgetBloque(it.budget && it.budget.statut)],
    ['sans-rex', 'Sans REX', (it) => !it.structure && !it.rex.length]
  ];
  const visibles = items.filter((filtres.find((f) => f[0] === filtre) || filtres[0])[2]);
  const ops = visibles.filter((it) => !it.structure);
  const structures = visibles.filter((it) => it.structure);

  const Tuile = ({ it }) => (
    <button type="button" className="adm-tuile" data-testid={'tuile-' + it.agence} style={{ '--c': it.couleur }} onClick={() => ouvrir(it)}>
      <span className="ag">{it.agence}</span>
      <Progression etape={it.etape} />
      <span className="st">{it.budget ? statutLabel(it.budget.statut) : 'Pas commencé'}</span>
      <span className="qui">{it.structure ? 'Structure' : it.rex.length ? it.rex.map((u) => u.nom).join(', ') : '⚠ Aucun REX'}</span>
    </button>
  );
  return (
    <>
      <div className="adm-chips">
        {filtres.map(([k, l, fn]) => { const n = items.filter(fn).length; return (n || k === 'tous' || k === filtre) ? <button key={k} type="button" className={'adm-chip' + (filtre === k ? ' on' : '')} data-testid={'filtreb-' + k} onClick={() => setFiltre(k)}>{l}<span className="n">{n}</span></button> : null; })}
      </div>
      <div className="adm-legende" aria-hidden="true">
        {ETAPES.slice(1).map((e, i) => <span key={e} className="adm-tag" style={{ borderColor: couleurEtape('', i + 1), color: couleurEtape('', i + 1) }}>{i + 1}. {e}</span>)}
      </div>
      {!visibles.length ? <div className="adm-personnes"><div className="adm-vide">Aucun budget dans cette catégorie.</div></div> : null}
      {ops.length ? <div className="adm-tuiles">{ops.map((it) => <Tuile key={it.agence} it={it} />)}</div> : null}
      {structures.length ? (<div className="adm-groupe"><h4>Structures</h4><div className="adm-tuiles">{structures.map((it) => <Tuile key={it.agence} it={it} />)}</div></div>) : null}
    </>
  );
}

function FicheBudget({ item, lecture, fermer, navigate, ouvrirPersonne, fait }) {
  const b = item.budget;
  const [statut, setStatut] = useState(b ? b.statut : '');
  const [confirme, setConfirme] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') fermer(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [fermer]);
  async function forcer() {
    setBusy(true);
    try { await forceStatut(b.id, statut); fait(item.agence + ' : statut passé à « ' + statutLabel(statut) + ' ».'); }
    catch (e) { fait(e.message || 'Erreur', false); }
    finally { setBusy(false); }
  }
  return (
    <div className="adm-voile" onClick={fermer}>
      <aside className="adm-fiche" role="dialog" aria-modal="true" aria-label={'Budget ' + item.agence} data-testid="fiche-budget" onClick={(e) => e.stopPropagation()}>
        <div className="adm-fiche-tete">
          <span className="adm-avatar" style={{ background: item.couleur, borderRadius: 12 }}>{item.etape}/5</span>
          <div style={{ minWidth: 0 }}><h3>{item.agence}</h3><div className="adm-sous">Budget 2027 · {b ? statutLabel(b.statut) : 'pas commencé'}</div></div>
          <button type="button" className="adm-fermer" aria-label="Fermer" onClick={fermer}>×</button>
        </div>
        <div className="adm-fiche-corps">
          <section className="adm-bloc">
            <h5>Avancement</h5>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {ETAPES.slice(1).map((e, i) => (
                <div key={e} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: i + 1 <= item.etape ? 'var(--ink)' : 'var(--ink30)', fontWeight: i + 1 === item.etape ? 700 : 400 }}>
                  <span style={{ width: 20, height: 20, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#fff', background: i + 1 <= item.etape ? item.couleur : 'var(--bg3)' }}>{i + 1 <= item.etape ? '✓' : i + 1}</span>{e}
                </div>
              ))}
            </div>
            {b && budgetBloque(b.statut) ? <p className="adm-note" style={{ color: 'var(--orange)', marginTop: 8 }}>{statutLabel(b.statut)} : le budget attend une action du REX.</p> : null}
          </section>
          {b ? (
            <section className="adm-bloc">
              <h5>Chiffres</h5>
              <p className="adm-note">Objectif de CA : <b style={{ color: 'var(--ink)' }}>{euro(b.targetCA)}</b>{b.maj ? <> · modifié le {new Date(b.maj).toLocaleDateString('fr-FR')}</> : null}</p>
            </section>
          ) : null}
          {!item.structure ? (
            <section className="adm-bloc">
              <h5>REX</h5>
              {item.rex.length ? <div className="adm-puces">{item.rex.map((u) => <button key={u.id} type="button" className="adm-lien" onClick={() => ouvrirPersonne(u)}>{u.nom}</button>)}</div>
                : <p className="adm-note" style={{ color: 'var(--orange)' }}>Aucun REX n'est rattaché à cette agence. Ouvrez la fiche d'un REX (onglet Personnes) pour la lui ajouter, ou créez un compte.</p>}
            </section>
          ) : null}
          <section className="adm-bloc">
            <h5>Actions</h5>
            <div className="adm-actions">
              {b ? <button type="button" className="adm-action" data-testid="consulter-budget" onClick={() => { fermer(); navigate('__consulter', item.agence); }}>👁 Consulter le budget (lecture seule)</button> : <p className="adm-note">Le budget sera créé quand le REX commencera sa saisie.</p>}
              {b && !lecture ? (
                <div className="adm-confirm">
                  <label className="adm-champ" style={{ margin: 0 }}>Forcer le statut (à utiliser en cas de blocage)
                    <select data-testid="forcer-statut" value={statut} onChange={(e) => { setStatut(e.target.value); setConfirme(false); }}>
                      {Object.keys(STATUT_LABELS).map((s) => <option key={s} value={s}>{statutLabel(s)}</option>)}
                    </select>
                  </label>
                  {statut !== b.statut ? (
                    <>
                      <label className="adm-check" style={{ padding: 0 }}><input type="checkbox" checked={confirme} onChange={(e) => setConfirme(e.target.checked)} /><span>Je confirme passer {item.agence} de « {statutLabel(b.statut)} » à « {statutLabel(statut)} »</span></label>
                      <span className="rang"><button type="button" data-testid="confirmer-statut" disabled={!confirme || busy} onClick={forcer}>{busy ? '⏳…' : 'Appliquer'}</button></span>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}

/* ───────────── Outils ───────────── */
function OngletOutils({ navigate }) {
  const { simuler } = useAuth();
  return (
    <>
      <div className="adm-alertes" data-testid="voir-en-tant-que">
        <h3>Voir en tant que…</h3>
        <p className="adm-note" style={{ marginBottom: 10 }}>Voir SOMA comme un utilisateur, sans vous déconnecter.</p>
        <div className="adm-chips">
          {Object.entries(ROLES_SIMULABLES).map(([r, l]) => (
            <button key={r} type="button" className="adm-chip" onClick={() => simuler(r)} style={{ borderColor: familleDe(r).couleur, color: familleDe(r).couleur }}>{l}</button>
          ))}
        </div>
      </div>
      <div className="adm-alertes">
        <h3>Autres écrans d'administration</h3>
        <div className="adm-actions">
          <button type="button" className="adm-action" onClick={() => navigate('affectation')}>🗺 Affectation des DR aux agences</button>
          <button type="button" className="adm-action" onClick={() => navigate('journal')}>🕑 Journal des connexions</button>
          <button type="button" className="adm-action" onClick={() => navigate('cg')}>📊 Charges du réseau</button>
        </div>
      </div>
    </>
  );
}
