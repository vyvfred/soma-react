import { useState } from 'react';
import { SOCIETES, SOCIETE_DEFAUT } from '../config/agences.js';

const CLE = 'soma.societe';
// Société affichée dans les écrans de synthèse du réseau (mémorisée sur ce navigateur)
export function useSociete() {
  const [s, setS] = useState(() => { try { return localStorage.getItem(CLE) || SOCIETE_DEFAUT; } catch (e) { return SOCIETE_DEFAUT; } });
  const choisir = (v) => { setS(v); try { localStorage.setItem(CLE, v); } catch (e) { /* stockage indisponible */ } };
  return [s, choisir];
}

export default function SelecteurSociete({ valeur, onChange }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
      Société
      <select data-testid="selecteur-societe" value={valeur} onChange={(e) => onChange(e.target.value)} style={{ width: 'auto', margin: 0, padding: '4px 8px', fontSize: 12 }}>
        {SOCIETES.map((s) => <option key={s.cle} value={s.cle}>{s.lib}</option>)}
      </select>
    </label>
  );
}
