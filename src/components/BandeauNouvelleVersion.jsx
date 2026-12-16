import { useEffect, useState } from 'react';
import { surNouvelleVersion } from '../lib/nouvelleVersion.js';

// Bandeau fixe en bas de l'écran quand une nouvelle version de SOMA est en ligne (déc. 2026)
export default function BandeauNouvelleVersion() {
  const [visible, setVisible] = useState(false);
  useEffect(() => surNouvelleVersion(() => setVisible(true)), []);
  if (!visible) return null;
  return (
    <div data-testid="nouvelle-version" role="status" style={{ position: 'fixed', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 9500,
      background: 'var(--ink, #0b2a4a)', color: '#fff', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'center',
      boxShadow: '0 6px 24px rgba(0,0,0,.25)', fontSize: 14, maxWidth: 'calc(100vw - 24px)', flexWrap: 'wrap' }}>
      <span><b>Une nouvelle version de SOMA est en ligne.</b> Rechargez la page pour en profiter (vos saisies enregistrées sont conservées).</span>
      <button type="button" data-testid="nouvelle-version-recharger" onClick={() => window.location.reload()} style={{ width: 'auto', margin: 0, padding: '6px 14px', fontSize: 13 }}>↻ Recharger</button>
      <button type="button" aria-label="Plus tard" onClick={() => setVisible(false)} style={{ all: 'unset', cursor: 'pointer', opacity: 0.7, fontSize: 13 }}>Plus tard</button>
    </div>
  );
}
