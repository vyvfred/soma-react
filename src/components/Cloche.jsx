import { useCallback, useEffect, useRef, useState } from 'react';
import { chargerNotifications, marquerLues } from '../lib/notificationsApi.js';

// Cloche des notifications (déc. 2026) : compteur des non lues, liste des derniers changements de statut
// des budgets qui concernent la personne. Rafraîchie chaque minute et au retour sur l'onglet.
const ICONES = { soumis: '📨', avis: '💬', pret: '✍️', valide: '✅', refus: '↩️', modif: '✏️', statut: '🔄' };
export function depuis(iso, maintenant = Date.now()) {
  const s = Math.max(0, Math.round((maintenant - new Date(iso).getTime()) / 1000));
  if (s < 60) return "à l'instant";
  if (s < 3600) return 'il y a ' + Math.floor(s / 60) + ' min';
  if (s < 86400) return 'il y a ' + Math.floor(s / 3600) + ' h';
  const j = Math.floor(s / 86400);
  return j === 1 ? 'hier' : j < 7 ? 'il y a ' + j + ' jours' : new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export default function Cloche({ onOuvrir }) {
  const [liste, setListe] = useState([]);
  const [ouvert, setOuvert] = useState(false);
  const zone = useRef(null);
  const charger = useCallback(() => { chargerNotifications().then(setListe).catch(() => {}); }, []);
  useEffect(() => {
    charger();
    const t = setInterval(charger, 60000);
    const vis = () => { if (document.visibilityState === 'visible') charger(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [charger]);
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => { if (zone.current && !zone.current.contains(e.target)) setOuvert(false); };
    const k = (e) => { if (e.key === 'Escape') setOuvert(false); };
    document.addEventListener('mousedown', f); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', k); };
  }, [ouvert]);
  const nonLues = liste.filter((n) => !n.lue_at);
  const lire = (ids) => {
    const maint = new Date().toISOString();
    setListe((l) => l.map((n) => (ids.includes(n.id) && !n.lue_at ? { ...n, lue_at: maint } : n)));
    marquerLues(ids).catch(() => {});
  };
  return (
    <div ref={zone} style={{ position: 'relative' }}>
      <button type="button" className="soma-btn-ghost" data-testid="cloche" onClick={() => { setOuvert((o) => !o); if (!ouvert) charger(); }}
        title={nonLues.length ? nonLues.length + ' notification' + (nonLues.length > 1 ? 's' : '') + ' non lue' + (nonLues.length > 1 ? 's' : '') : 'Notifications'}
        aria-label="Notifications" style={{ position: 'relative' }}>
        🔔{nonLues.length ? <span data-testid="cloche-compteur" style={{ position: 'absolute', top: -5, right: -5, background: '#c0392b', color: '#fff', borderRadius: 10, fontSize: 10, fontWeight: 700, minWidth: 17, height: 17, lineHeight: '17px', padding: '0 4px', textAlign: 'center' }}>{nonLues.length > 99 ? '99+' : nonLues.length}</span> : null}
      </button>
      {ouvert ? (
        <div data-testid="cloche-liste" role="dialog" aria-label="Notifications" style={{ ...(window.innerWidth < 640 ? { position: 'fixed', left: 12, right: 12, top: 104 } : { position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 400 }), maxHeight: '70vh', overflowY: 'auto',
          background: 'var(--bg2, #fff)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 10px 30px rgba(0,0,0,.18)', zIndex: 8000, textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, background: 'var(--bg2, #fff)' }}>
            <b style={{ fontSize: 14 }}>Notifications</b>
            {nonLues.length ? <button type="button" data-testid="cloche-tout-lu" onClick={() => lire(nonLues.map((n) => n.id))} style={{ all: 'unset', cursor: 'pointer', fontSize: 12, color: 'var(--accent, #472683)', fontWeight: 600 }}>Tout marquer comme lu</button> : null}
          </div>
          {!liste.length ? <p className="hint" style={{ padding: '14px', margin: 0, fontSize: 13 }}>Aucune notification pour l'instant. Vous serez prévenu ici (et par e-mail) à chaque changement de statut d'un budget qui vous concerne.</p> : null}
          {liste.map((n) => (
            <button type="button" key={n.id} data-testid={'notif-' + n.id} onClick={() => { lire([n.id]); setOuvert(false); if (onOuvrir) onOuvrir(n); }}
              style={{ all: 'unset', boxSizing: 'border-box', display: 'flex', gap: 10, width: '100%', padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)', background: n.lue_at ? 'transparent' : 'var(--lavender, #f1eefc)' }}>
              <span style={{ fontSize: 18, lineHeight: '20px' }}>{ICONES[n.type] || '🔔'}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: n.lue_at ? 500 : 700, color: 'var(--ink)' }}>{n.titre}</span>
                {n.message ? <span style={{ display: 'block', fontSize: 12, color: 'var(--ink65)', marginTop: 2, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{n.message}</span> : null}
                <span style={{ display: 'block', fontSize: 11, color: 'var(--ink65)', marginTop: 3 }}>{depuis(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
