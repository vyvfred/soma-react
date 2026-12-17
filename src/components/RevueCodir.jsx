import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BudgetProvider } from '../context/BudgetContext.jsx';
import SyntheseScreen from './screens/SyntheseScreen.jsx';
import RevueAccueil from './RevueAccueil.jsx';

// Revue CODIR (déc. 2026) : les budgets passés en revue agence par agence, sur grand écran.
// Plein écran sans menu : la Synthèse de l'agence (lecture seule), puis les avis et la décision.
// Agence précédente / suivante par les boutons ou les flèches du clavier ; taille du texte réglable ; Échap pour quitter.
const TAILLES = [1, 1.15, 1.3, 1.45];
const CLE_TAILLE = 'soma.revueCodir.taille';

export default function RevueCodir({ agences: agencesInit, depart, onFermer, renduDecision }) {
  // Sans agence de départ : on commence par la vue d'ensemble (déc. 2026) ; son tri fixe l'ordre de passage
  const [agences, setAgences] = useState(agencesInit);
  const [accueil, setAccueil] = useState(!depart);
  const [idx, setIdx] = useState(() => Math.max(0, agencesInit.indexOf(depart)));
  const [taille, setTaille] = useState(() => { try { const t = +localStorage.getItem(CLE_TAILLE); return TAILLES.includes(t) ? t : 1.15; } catch (e) { return 1.15; } });
  const nom = agences[idx];
  const aller = (i) => { if (i >= 0 && i < agences.length) { setIdx(i); setAccueil(false); const z = document.getElementById('revue-codir'); if (z) z.scrollTop = 0; } };
  const changerTaille = (sens) => setTaille((t) => {
    const n = TAILLES[Math.min(TAILLES.length - 1, Math.max(0, TAILLES.indexOf(t) + sens))];
    try { localStorage.setItem(CLE_TAILLE, String(n)); } catch (e) { /* stockage indisponible */ }
    return n;
  });

  useEffect(() => {
    const f = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (accueil) { if (e.key === 'Escape') onFermer(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); aller(idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); aller(idx - 1); }
      else if (e.key === 'Escape') onFermer();
    };
    document.addEventListener('keydown', f);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', f); document.body.style.overflow = o; };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const bouton = { width: 'auto', margin: 0, padding: '8px 14px', fontSize: 14 };
  // Rendue à la racine de la page : la zone principale de SOMA a son propre plan d'affichage, sous l'en-tête
  return createPortal(
    <div id="revue-codir" data-testid="revue-codir" style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'var(--bg)', overflowY: 'auto' }}>
      <div style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 24px', background: 'var(--bg2)', borderBottom: '1px solid var(--border)', boxShadow: '0 2px 8px rgba(0,0,0,.06)' }}>
        <b style={{ fontSize: 15, letterSpacing: '.02em' }}>Revue CODIR</b>
        <button type="button" data-testid="revue-vue-ensemble" className={accueil ? '' : 'secondary'} onClick={() => { setAccueil(true); const z = document.getElementById('revue-codir'); if (z) z.scrollTop = 0; }} style={bouton} title="Toutes les agences d'un coup d'œil">☰ Vue d'ensemble</button>
        {accueil ? <button type="button" data-testid="revue-commencer" onClick={() => aller(0)} style={bouton}>Commencer : {agences[0]} →</button> : <>
        <button type="button" data-testid="revue-prec" disabled={idx === 0} onClick={() => aller(idx - 1)} style={bouton} title="Agence précédente (flèche gauche)">← Précédente</button>
        <select data-testid="revue-choix" value={nom} onChange={(e) => aller(agences.indexOf(e.target.value))} style={{ width: 'auto', margin: 0, fontSize: 16, fontWeight: 700, padding: '7px 10px' }}>
          {agences.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span data-testid="revue-position" style={{ color: 'var(--ink65)', fontSize: 14 }}>{idx + 1} / {agences.length}</span>
        <button type="button" data-testid="revue-suiv" disabled={idx === agences.length - 1} onClick={() => aller(idx + 1)} style={bouton} title="Agence suivante (flèche droite)">Suivante →</button>
        </>}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: 'var(--ink65)' }}>Texte</span>
        <button type="button" data-testid="revue-moins" onClick={() => changerTaille(-1)} disabled={taille === TAILLES[0]} style={{ ...bouton, padding: '6px 12px' }} title="Réduire le texte">A−</button>
        <button type="button" data-testid="revue-plus" onClick={() => changerTaille(1)} disabled={taille === TAILLES[TAILLES.length - 1]} style={{ ...bouton, padding: '6px 12px', fontWeight: 700 }} title="Agrandir le texte">A+</button>
        <button type="button" className="secondary" data-testid="revue-quitter" onClick={onFermer} style={bouton} title="Quitter (Échap)">✕ Quitter</button>
      </div>
      <div style={{ zoom: taille, maxWidth: 1500, margin: '0 auto', padding: '18px 24px 40px' }}>
        {accueil ? <RevueAccueil agences={agences} onOrdre={(o) => { if (o.join('|') !== agences.join('|')) setAgences(o); }} onOuvrir={(n) => aller(agences.indexOf(n))} /> : <>
        <BudgetProvider key={nom} agenceNom={nom} lectureSeule>
          <SyntheseScreen />
        </BudgetProvider>
        <div className="card" data-testid="revue-decision" style={{ marginTop: 18 }}>
          <h3 style={{ marginTop: 0 }}>Avis et décision · {nom}</h3>
          {renduDecision(nom)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18 }}>
          <button type="button" disabled={idx === 0} onClick={() => aller(idx - 1)} style={bouton}>← {idx > 0 ? agences[idx - 1] : ''}</button>
          <button type="button" disabled={idx === agences.length - 1} onClick={() => aller(idx + 1)} style={bouton}>{idx < agences.length - 1 ? agences[idx + 1] : ''} →</button>
        </div>
        </>}
      </div>
    </div>,
    document.body
  );
}
