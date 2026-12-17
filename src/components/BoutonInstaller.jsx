import { useEffect, useState } from 'react';
import { modeInstallation, lancerInstallation, surChangementInstallation } from '../lib/pwa.js';

// Bouton « Installer SOMA » dans la barre du haut (déc. 2026).
// Invisible quand SOMA est déjà installée ou que le navigateur ne sait pas l'installer.
export default function BoutonInstaller() {
  const [mode, setMode] = useState(() => modeInstallation());
  const [aide, setAide] = useState(false);
  useEffect(() => surChangementInstallation(() => setMode(modeInstallation())), []);
  if (!mode) return null;

  const clic = () => {
    if (mode === 'invite') lancerInstallation().then(() => setMode(modeInstallation()));
    else setAide(true);
  };

  return (
    <>
      <button type="button" data-testid="btn-installer" className="soma-btn-ghost" onClick={clic}
        title="Installer SOMA comme une application sur cet appareil" aria-label="Installer SOMA"
        style={{ width: 'auto', margin: 0, padding: '6px 10px', fontSize: 13, lineHeight: 1.1 }}>
        <span aria-hidden="true">⤓</span><span className="soma-txt-long"> Installer</span>
      </button>
      {aide && (
        <div data-testid="aide-installation" role="dialog" aria-modal="true" aria-label="Installer SOMA" onClick={() => setAide(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9600, background: 'rgba(11,17,25,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--bg2, #fff)', color: 'var(--ink, #151827)', borderRadius: 14, padding: '22px 22px 16px', maxWidth: 380, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,.35)', textAlign: 'center' }}>
            <img src={import.meta.env.BASE_URL + 'soma-192.png'} alt="" width="64" height="64" style={{ borderRadius: 14 }} />
            <h3 style={{ margin: '10px 0 6px', fontSize: 18 }}>Installer SOMA</h3>
            {mode === 'ios' ? (
              <ol style={{ textAlign: 'left', margin: '8px 0 14px', paddingLeft: 22, lineHeight: 1.6 }}>
                <li>Ouvrez SOMA dans <b>Safari</b>.</li>
                <li>Touchez le bouton <b>Partager</b> (carré avec une flèche vers le haut).</li>
                <li>Choisissez <b>« Sur l'écran d'accueil »</b>, puis <b>Ajouter</b>.</li>
              </ol>
            ) : (
              <ol style={{ textAlign: 'left', margin: '8px 0 14px', paddingLeft: 22, lineHeight: 1.6 }}>
                <li>Dans la barre de menus de Safari, ouvrez <b>Fichier</b>.</li>
                <li>Choisissez <b>« Ajouter au Dock »</b>, puis <b>Ajouter</b>.</li>
              </ol>
            )}
            <p style={{ fontSize: 12.5, opacity: 0.75, margin: '0 0 12px' }}>SOMA s'ouvrira ensuite depuis son icône, comme une application. Il faudra peut-être vous reconnecter une fois.</p>
            <button type="button" onClick={() => setAide(false)} style={{ width: 'auto', margin: 0, padding: '7px 18px' }}>Compris</button>
          </div>
        </div>
      )}
    </>
  );
}
