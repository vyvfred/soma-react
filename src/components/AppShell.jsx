import BoutonTheme from './BoutonTheme.jsx';
import BoutonInstaller from './BoutonInstaller.jsx';
import ChoixProfil from './ChoixProfil.jsx';
import ChoixRegionConsult from './ChoixRegionConsult.jsx';
import { aDesSaisiesDR } from '../domain/saisiesDR.js';
import Cloche from './Cloche.jsx';
import BoutonBI from './BoutonBI.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PANELS_REX } from '../config/panels.js';
import { useAuth } from '../context/AuthContext.jsx';
import { BudgetProvider } from '../context/BudgetContext.jsx';
import { NavContext } from '../context/NavContext.jsx';
import { navForRole } from '../config/panels.js';
import { roleLabel, libellePersonne } from '../config/roles.js';
import { agencesOps } from '../config/agences.js';
import PlaceholderPanel from './PlaceholderPanel.jsx';
import { screenFor } from './screens/index.js';
import CgGuide from './CgGuide.jsx';
import StepNav from './StepNav.jsx';
import ChangePasswordModal from './ChangePasswordModal.jsx';
import { VisionOverlay, visionDejaVue } from './Vision.jsx';
import { ETAPES_VISITE_REX, etapesVisitePour, visiteDejaVue, marquerVisiteVue, lancerVisite } from '../domain/visiteGuidee.js';
import AideOnglet from './AideOnglet.jsx';
import CgAlertes from './CgAlertes.jsx';
import ToastHost from './Toast.jsx';
import { useBudget } from '../context/BudgetContext.jsx';
import { VERSION_LABELS, VERSION_COLORS } from '../domain/versions.js';
import { collecterAnomalies } from '../domain/anomalies.js';
import { STRUCTURES, LIB_STRUCTURES } from '../domain/calculations.js';
import { toast } from './Toast.jsx';
import { loadValidationsLegeres } from '../lib/budgetApi.js';
import { enAttenteDe, ensureValidation } from '../domain/validationEngine.js';

// Sauvegarde manuelle (port de « 💾 Sauvegarder maintenant »)
function SaveButton() {
  const { agency, agenceNom, saveNow, editable } = useBudget();
  if (!agency || !agenceNom || !editable) return null;
  return (
    <button className="soma-btn-ghost" data-testid="btn-sauver" title="Sauvegarder maintenant"
      onClick={async () => { try { await saveNow(); toast('Budget enregistré', 'success'); } catch (e) { toast('Échec de l\'enregistrement', 'error'); } }}>💾</button>
  );
}

// Annuler / rétablir (comme dans Excel) — aussi Ctrl+Z et Ctrl+Y
function BoutonsHistorique() {
  const { agency, agenceNom, editable, annuler, retablir, histInfo } = useBudget();
  if (!agency || !agenceNom || !editable) return null;
  const n = histInfo.annuler, r = histInfo.retablir;
  return (
    <>
      <button className="soma-btn-ghost" data-testid="btn-annuler" data-visite="historique" disabled={!n} title={n ? 'Annuler (Ctrl+Z), ' + n + ' possible' + (n > 1 ? 's' : '') : 'Rien à annuler'}
        onClick={() => { if (annuler()) toast('Modification annulée', 'info'); }} style={{ opacity: n ? 1 : 0.4 }}>↶</button>
      <button className="soma-btn-ghost" data-testid="btn-retablir" disabled={!r} title={r ? 'Rétablir (Ctrl+Y), ' + r + ' possible' + (r > 1 ? 's' : '') : 'Rien à rétablir'}
        onClick={() => { if (retablir()) toast('Modification rétablie', 'info'); }} style={{ opacity: r ? 1 : 0.4 }}>↷</button>
    </>
  );
}

// Centre d'attention (port de updateAttentionCenter / toggleAttentionPanel)
function AttentionCenter({ onNavigate }) {
  const { agency, agenceNom } = useBudget();
  const { profile } = useAuth();
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => { if (!e.target.closest('[data-attention]')) setOuvert(false); };
    document.addEventListener('click', f);
    return () => document.removeEventListener('click', f);
  }, [ouvert]);
  // Calcul différé (0,7 s après la dernière modification) : la frappe n'attend plus ce panneau
  const [l, setL] = useState([]);
  const dernier = useRef(null);
  useEffect(() => {
    if (!agency || !agenceNom) return undefined;
    const nouveau = dernier.current !== agenceNom + '|' + profile.role;
    const t = setTimeout(() => { dernier.current = agenceNom + '|' + profile.role; setL(collecterAnomalies(agency, profile.role)); }, nouveau ? 0 : 700);
    return () => clearTimeout(t);
  }, [agency, agenceNom, profile.role]);
  if (!agency || !agenceNom) return null;
  return (
    <span data-attention style={{ position: 'relative', marginLeft: 12 }}>
      <button data-testid="attention" className={'somAttention ' + (l.length ? 'alert' : 'calm')} onClick={() => setOuvert(!ouvert)}>
        <span className="somAttentionDot" />
        <span className="somAttentionText">{l.length ? l.length + ' point' + (l.length > 1 ? 's' : '') + ' à vérifier' : 'Aucun point à vérifier'}</span>
      </button>
      {ouvert ? (
        <div className="attentionPanel" data-testid="attention-panel" style={{ position: 'absolute', top: '100%', left: 0, marginTop: 8, zIndex: 1000 }}>
          <div className="attentionHeader">Centre d'attention</div>
          {!l.length ? (
            <div className="attentionEmpty">✓ Tout est en ordre.<br /><span>Aucun point ne demande votre attention.</span></div>
          ) : (
            <div className="attentionList">
              {l.map((an, i) => (
                <button key={i} className="attentionItem" onClick={() => { setOuvert(false); onNavigate(an.panel); }}>
                  <span className={'attentionItemIcon ' + (an.level === 'warn' ? 'warn' : 'todo')}>{an.level === 'warn' ? '⚠' : '○'}</span>
                  <span className="attentionItemText">{an.text}</span>
                  <span className="attentionItemArrow">→</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </span>
  );
}

// Version en cours d'édition, rappelée dans l'en-tête (port de updateCrumb / updateVersionIndicator)
function VersionChip() {
  const { agency, agenceNom, budgetId, activeVersion, saveStatus } = useBudget();
  if (!agency || !agenceNom) return null;
  const c = VERSION_COLORS[activeVersion] || VERSION_COLORS.v1;
  const etat = { saving: 'Enregistrement…', saved: 'Enregistré', error: 'Non enregistré' }[saveStatus] || '';
  return (
    <span className="soma-crumb" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
      <b>{agenceNom}</b>
      {budgetId ? <span data-testid="version-chip" style={{ padding: '2px 8px', borderRadius: 20, background: c.bg, color: c.fg, fontWeight: 700 }}>{VERSION_LABELS[activeVersion]}</span> : null}
      {etat ? <span style={{ color: saveStatus === 'error' ? 'var(--orange)' : 'var(--ink30)' }}>{etat}</span> : null}
      {aDesSaisiesDR(agency) ? <span className="legendeDR" data-testid="legende-dr" title="Valeurs saisies par le directeur régional, tant que le REX ne les a pas modifiées"><i /> saisie du DR</span> : null}
    </span>
  );
}
// Bordure d'ambiance de la version en cours d'édition
function VersionBorder({ children }) {
  const { agency, budgetId, activeVersion } = useBudget();
  const c = VERSION_COLORS[activeVersion] || VERSION_COLORS.v1;
  return <main className="soma-main" style={agency && budgetId ? { borderTop: '3px solid ' + c.solid } : undefined}>{children}</main>;
}

// Panneaux qui portent sur UNE agence (donc concernés par la sélection d'agence CG).
const PER_AGENCY_PANELS = new Set(['objectif', 'team', 'rh', 'charges', 'previsionnel', 'finance', 'rex', 'cg', 'refs', 'cal', 'periodes', 'controle', 'justif']);

// Visites guidées : à la première connexion (après la page « vision ») selon le profil — REX, DR, Directions —,
// relançables depuis l'écran Aide. La visite des écrans REX est aussi offerte au DR quand il saisit pour un REX.
// Rendu à l'intérieur du BudgetProvider pour attendre, côté REX, que le budget soit chargé.
function VisiteGuidee({ role, userId, vision, aller, ecransREX }) {
  const { agency } = useBudget();
  const pret = role === 'rex' ? !!agency : true;
  useEffect(() => {
    const etapes = etapesVisitePour(role);
    const lancer = (ev) => {
      if (ev && ev.detail === 'rex') {
        if (role === 'rex' || ecransREX) lancerVisite(ETAPES_VISITE_REX, aller, role === 'rex' ? () => marquerVisiteVue(userId, 'rex') : null);
        return;
      }
      if (etapes) lancerVisite(etapes, aller, () => marquerVisiteVue(userId, role));
    };
    window.addEventListener('soma:visite', lancer);
    let t = null;
    if (etapes && !vision && pret && !ecransREX && !visiteDejaVue(userId, role)) t = setTimeout(() => lancer(), 700);
    return () => { window.removeEventListener('soma:visite', lancer); if (t) clearTimeout(t); };
  }, [role, userId, vision, pret, aller, ecransREX]);
  return null;
}

export default function AppShell() {
  const { profile, logout, simRole, simuler, recuperation } = useAuth();
  const [mdpOuvert, setMdpOuvert] = useState(false);
  const [navReduite, setNavReduite] = useState(false);
  // Téléphone : menu escamotable (☰), refermé après chaque choix de rubrique
  const [menuMobile, setMenuMobile] = useState(false);
  // Vision SOMA : affichée au premier lancement de chaque utilisateur, puis sur demande
  const [vision, setVision] = useState(() => (visionDejaVue(profile.id) ? null : 'premiere'));
  // Le CG peut basculer en vue « REX exploitation » sur l'agence ouverte (port de setRole).
  const [vueRex, setVueRex] = useState(false);
  // CG : bascule vers les écrans du REX (modifiables) ; directeur financier : mêmes écrans en lecture seule
  const roleNav = ['cg', 'df'].includes(profile.role) && vueRex ? 'rex' : profile.role;
  // Mode consultation : un valideur parcourt tous les écrans du REX en lecture seule (port de consulterBudget)
  const [consult, setConsult] = useState(null);
  // Saisie du DR à la place du REX : agence ouverte en écriture, saisies marquées en orange
  const [saisiePour, setSaisiePour] = useState(null);
  // Écran d'où l'on a ouvert une consultation ou une saisie (retour au bon endroit)
  const [retour, setRetour] = useState(null);
  const navRole = useMemo(() => navForRole(roleNav), [roleNav]);
  const { panels, landing, group, sections } = consult
    ? { panels: PANELS_REX.filter((p) => p[0] !== 'aide'), landing: 'finance', group: 'Consultation : ' + consult }
    : saisiePour ? { panels: PANELS_REX, landing: 'objectif', group: 'Saisie pour le REX : ' + saisiePour } : navRole;
  const [active, setActive] = useState(landing);
  const allerVisite = useCallback((id) => { setMenuMobile(false); setActive(id); }, []);
  const basculerVue = (rex) => { setVueRex(rex); setActive(rex ? 'finance' : 'cgdash'); };
  // Changement de rôle simulé : revenir à l'écran d'atterrissage du rôle
  useEffect(() => { setActive(landing); setVueRex(false); }, [profile.role]); // eslint-disable-line react-hooks/exhaustive-deps

  // Agence courante : fixe pour le REX (son agence), sélectionnable pour le CG/DF.
  const [cgAgence, setCgAgence] = useState(null);
  // REX rattaché à plusieurs agences (agence principale + agences supplémentaires) : il choisit celle qu'il travaille
  const mesAgences = profile.role === 'rex' ? [...new Set([profile.agence, ...(profile.agences_supp || [])].filter(Boolean))] : [];
  const [rexAgence, setRexAgenceEtat] = useState(() => { try { return localStorage.getItem('soma.agenceREX'); } catch (e) { return null; } });
  const setRexAgence = (n) => { setRexAgenceEtat(n); try { localStorage.setItem('soma.agenceREX', n); } catch (e) { /* stockage indisponible */ } };
  const agenceREX = mesAgences.length > 1 ? (mesAgences.includes(rexAgence) ? rexAgence : mesAgences[0]) : profile.agence;
  const activeAgence = consult || saisiePour || agenceREX || cgAgence;
  const needsPicker = !profile.agence && ['cg', 'df', 'admin', 'rex', 'dg', 'pdg'].includes(profile.role);

  // Pastille du menu « Budgets à valider » : nombre de budgets qui attendent la décision de l'utilisateur
  const [nbAValider, setNbAValider] = useState(0);
  useEffect(() => {
    if (!['dr', 'cg', 'df', 'dg', 'pdg'].includes(profile.role)) { setNbAValider(0); return undefined; }
    let actif = true;
    // Requête légère (circuit de validation seulement), rafraîchie à l'ouverture et en quittant « Budgets à valider »,
    // et non plus à chaque changement d'écran (qui rechargeait tous les budgets du réseau)
    loadValidationsLegeres(profile).then((rows) => {
      if (!actif) return;
      setNbAValider(rows.filter((b) => b.validation && enAttenteDe(ensureValidation(b.validation), profile.role, !!profile.signataire_codir)).length);
    }).catch(() => {});
    return () => { actif = false; };
  }, [profile, active === 'validation']); // eslint-disable-line react-hooks/exhaustive-deps

  const activeLabel = (panels.find((p) => p[0] === active) || [active, active])[1];
  const Screen = screenFor(active);
  const showPicker = !consult && needsPicker && PER_AGENCY_PANELS.has(active);

  return (
    <NavContext.Provider value={(panel, agence) => {
      if (panel === '__consulter') { setRetour(active); setConsult(agence); setActive('finance'); return; }
      if (panel === '__saisir') { setRetour(active); setSaisiePour(agence); setActive('objectif'); return; }
      if (agence && needsPicker) setCgAgence(agence); setActive(panel);
    }}>
    <BudgetProvider agenceNom={activeAgence} lectureSeule={!!consult || !!profile.consultatif || ['dg', 'pdg'].includes(profile.role)} saisieDR={!!saisiePour}>
      <VisiteGuidee role={profile.role} userId={profile.id} vision={!!vision} aller={allerVisite} ecransREX={!!saisiePour} />
    <div className="soma-shell">
      {consult ? (
        <div className="consultBanner" data-testid="consult-banner" style={{ display: 'flex', position: 'static' }}>
          <span className="consultBannerDot" />
          <span>Budget de {consult} en lecture seule, toutes versions</span>
          <button data-testid="consult-retour" onClick={() => { setConsult(null); setActive(retour || 'validation'); }}>↩ Revenir {({ suivi: 'au suivi des REX', consolidation: 'à la consolidation', comparative: 'à la vue comparative', admin: 'à l\'administration', cgdash: 'au tableau de bord' })[retour] || 'à la validation'}</button>
        </div>
      ) : null}
      {profile.role === 'gardes' ? (
        <div data-testid="bandeau-gardes" style={{ padding: '8px 14px', textAlign: 'center', fontSize: 13, background: 'var(--bg2)', borderBottom: '1px solid var(--border)' }}>
          Votre compte donne accès à l'appli Gardes, pas aux budgets : <a href="https://soma-gardes.netlify.app">ouvrir l'appli Gardes</a>
        </div>
      ) : null}
      {profile.consultatif ? (
        <div data-testid="bandeau-consultatif" style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', flexWrap: 'wrap', padding: '6px 14px', background: 'var(--bg2)', borderBottom: '1px solid var(--border)', fontSize: 12.5, color: 'var(--ink65)' }}>
          <span>Vue {roleLabel(profile.role)} en consultation : vous voyez tout, sans rien modifier ni valider. Changez de vue avec le sélecteur Profil en haut.</span>
          <ChoixRegionConsult />
        </div>
      ) : null}
      {saisiePour ? (
        <div className="bandeauDR" data-testid="bandeau-dr">
          <span>✎ Vous saisissez le budget de {saisiePour} à la place du REX : vos saisies apparaissent en orange</span>
          <button onClick={() => { setSaisiePour(null); setActive(retour === 'suivi' ? 'suivi' : 'saisie'); }}>↩ Terminer la saisie</button>
        </div>
      ) : null}
      {simRole ? (
        <div data-testid="sim-banner" style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'center', padding: '6px 14px', background: 'var(--orange, #c45300)', color: '#fff', fontSize: 13, fontWeight: 600 }}>
          <span>● Vous testez la vue « {roleLabel(simRole)} »</span>
          <button onClick={() => simuler(null)} style={{ width: 'auto', margin: 0, padding: '4px 12px', fontSize: 12, background: '#fff', color: 'var(--orange, #c45300)', border: 'none', fontWeight: 700 }}>↩ Revenir à l'administration</button>
        </div>
      ) : null}
      {vision ? <VisionOverlay premiereFois={vision === 'premiere'} userId={profile.id} onClose={() => setVision(null)} /> : null}
      {mdpOuvert || recuperation ? <ChangePasswordModal onClose={() => setMdpOuvert(false)} /> : null}
      <header className="soma-topbar">
        <button className="soma-burger" data-testid="menu-mobile" aria-label="Ouvrir le menu" aria-expanded={menuMobile} onClick={() => setMenuMobile(!menuMobile)}>☰</button>
        <div className="soma-brand"><img src={import.meta.env.BASE_URL + 'soma-logo.png'} alt="SOMA" /></div>
        <VersionChip />
        {['rex', 'cg', 'df'].includes(roleNav) || ['cg', 'df'].includes(profile.role) ? <AttentionCenter onNavigate={setActive} /> : null}
        {['cg', 'df'].includes(profile.role) ? (
          <div className="roleSwitch" data-testid="role-switch" style={{ display: 'flex', gap: 0, marginLeft: 12 }}>
            {[[true, 'REX exploitation'], [false, profile.role === 'df' ? 'Direction financière' : 'Contrôleur de gestion']].map(([rex, l]) => (
              <button key={l} onClick={() => basculerVue(rex)} style={{ width: 'auto', margin: 0, padding: '5px 12px', fontSize: 12, border: '1px solid var(--border)',
                background: vueRex === rex ? 'var(--violet2)' : 'transparent', color: vueRex === rex ? '#fff' : 'var(--ink65)', fontWeight: vueRex === rex ? 700 : 400 }}>{l}</button>
            ))}
          </div>
        ) : null}
        <div className="soma-user">
          <ChoixProfil />
          <BoutonInstaller />
          <BoutonTheme />
          <span className="soma-user-nom">{profile.nom}</span>
          <span className="soma-role-pill">{profile.role === 'gardes' ? libellePersonne(profile) : roleLabel(profile.role)}</span>
          {mesAgences.length > 1 && !consult ? (
            <select data-testid="choix-agence-rex" title="Choisissez l'agence" value={agenceREX}
              onChange={(e) => setRexAgence(e.target.value)} style={{ width: 'auto', fontSize: 12, padding: '4px 8px' }}>
              {mesAgences.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          ) : null}
          <BoutonsHistorique />
          {['rex', 'cg', 'df', 'admin'].includes(profile.role) || saisiePour ? <SaveButton /> : null}
          {profile.role !== 'gardes' ? <Cloche onOuvrir={(n) => {
            // Notification ouverte : l'agence concernée, sur l'écran de validation quand il existe, sinon l'accueil du rôle
            setConsult(null); setSaisiePour(null); setMenuMobile(false);
            if (mesAgences.includes(n.agence)) setRexAgence(n.agence);
            const ids = ((navRole && navRole.panels) || []).map((x) => x[0]);
            setActive(ids.includes('validation') ? 'validation' : (navRole && navRole.landing) || landing);
          }} /> : null}
          <button className="soma-btn-ghost" data-testid="btn-mdp" onClick={() => setMdpOuvert(true)} title="Changer mon mot de passe">🔑</button>
          <button className="soma-btn-ghost" onClick={logout} title="Déconnexion" aria-label="Déconnexion"><span className="soma-txt-long">Déconnexion</span><span className="soma-txt-court">Quitter</span></button>
        </div>
      </header>

      <div className="soma-body">
        {menuMobile ? <div className="soma-nav-voile" onClick={() => setMenuMobile(false)} aria-hidden="true" /> : null}
        <nav data-visite="menu" className={'soma-nav' + (menuMobile ? ' ouvert' : '') + (navReduite ? ' reduite' : '')} aria-label="Navigation principale" style={navReduite ? { width: 44, minWidth: 44, padding: '8px 4px', overflow: 'hidden' } : undefined}>
          <button data-testid="nav-toggle" onClick={() => setNavReduite(!navReduite)} title={navReduite ? 'Agrandir le menu' : 'Réduire le menu'}
            style={{ width: 'auto', margin: '0 0 8px', padding: '4px 10px', fontSize: 12, background: 'transparent', border: '1px solid var(--border)', color: 'var(--ink65)', alignSelf: navReduite ? 'center' : 'flex-end' }}>{navReduite ? '»' : '«'}</button>
          {navReduite ? null : <>
          {group ? <div className="soma-nav-group">{group}</div> : null}
          {panels.map(([id, label]) => [
            sections && sections[id] ? <div key={'s-' + id} className="soma-nav-section" data-testid={'nav-section-' + id}>{sections[id]}</div> : null,
            <button
              key={id}
              data-visite={'nav-' + id}
              className={'soma-navbtn' + (id === active ? ' current' : '')}
              onClick={() => { setActive(id); setMenuMobile(false); }}
            >
              {label}
              {id === 'validation' && nbAValider > 0 ? <span className="navBadge" data-testid="badge-validation">{nbAValider}</span> : null}
            </button>
          ])}
          <button className="soma-navbtn" data-testid="lien-vision" onClick={() => { setVision('demande'); setMenuMobile(false); }} style={{ marginTop: 18, fontSize: 12, color: 'var(--ink65)', fontStyle: 'italic' }}>La vision de SOMA</button>
          {profile && ['dg', 'pdg', 'df', 'admin'].includes(profile.role) ? (
            <a className="soma-navbtn" data-testid="lien-presentation" href={import.meta.env.BASE_URL + 'docs/SOMA_presentation_budget_2027.pdf'} download="SOMA_presentation_budget_2027.pdf" target="_blank" rel="noopener"
              onClick={() => setMenuMobile(false)} style={{ display: 'block', textDecoration: 'none', fontSize: 12, color: 'var(--ink65)' }}>⬇ Présentation SOMA (PDF)</a>
          ) : null}
          {profile && profile.role === 'admin' ? <BoutonBI /> : null}
          </>}
        </nav>

        <VersionBorder>
          <AideOnglet panel={active} role={consult ? 'rex' : roleNav} onNavigate={setActive} />
          {['cg', 'df'].includes(profile.role) && !consult ? <CgAlertes /> : null}
          {showPicker ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, padding: '10px 14px', background: 'var(--bg2)', border: '1px solid var(--border)', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: 'var(--ink65)' }}>Agence ouverte :</span>
              <select value={activeAgence || ''} onChange={(e) => setCgAgence(e.target.value || null)} style={{ minWidth: 200 }}>
                <option value="">— Choisir une agence —</option>
                {agencesOps().map((ag) => <option key={ag.nom} value={ag.nom}>{ag.nom}</option>)}
                {['cg', 'admin', 'df'].includes(profile.role) ? (
                  <optgroup label="Structures">
                    {STRUCTURES.map((n) => <option key={n} value={n}>{LIB_STRUCTURES[n]} ({n})</option>)}
                  </optgroup>
                ) : null}
                {activeAgence && !agencesOps().some((ag) => ag.nom === activeAgence) && STRUCTURES.indexOf(activeAgence) < 0 ? <option value={activeAgence}>{activeAgence} (hors référentiel)</option> : null}
              </select>
              {['cg', 'df', 'admin'].includes(profile.role) ? (
                <button className="secondary" data-testid="hors-ref" style={{ width: 'auto', margin: 0, fontSize: 12, padding: '6px 12px' }}
                  onClick={() => { const n = window.prompt('Nom de l\'agence hors référentiel'); if (n && n.trim()) setCgAgence(n.trim().toUpperCase()); }}>Agence hors référentiel</button>
              ) : null}
            </div>
          ) : null}

          {!consult && (profile.role === 'cg' || profile.role === 'df') ? <CgGuide panel={active} cle={activeAgence} /> : null}

          {showPicker && !activeAgence && active !== 'cg'
            ? <div className="card"><p className="hint">Choisissez une agence pour ouvrir son budget.</p></div>
            : Screen ? <Screen /> : <PlaceholderPanel id={active} label={activeLabel} />}
          {(consult || ['rex', 'cg', 'df', 'admin'].includes(profile.role)) && !(showPicker && !activeAgence) ? <StepNav panel={active} onNavigate={setActive} /> : null}
        </VersionBorder>
      </div>
    <ToastHost />
    </div>
    </BudgetProvider>
    </NavContext.Provider>
  );
}
