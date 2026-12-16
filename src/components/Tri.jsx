import { useState } from 'react';

// Tri des tableaux de comparaison (déc. 2026) : un toucher sur l'en-tête trie du plus élevé au plus faible
// (de A à Z pour un texte), un second toucher inverse. Les valeurs vides restent toujours en bas.
export function useTri(defaut = null) {
  const [tri, setTri] = useState(defaut); // { cle, sens: -1 décroissant | 1 croissant }
  const basculer = (cle, texte = false) => setTri((t) => (t && t.cle === cle ? { cle, sens: -t.sens } : { cle, sens: texte ? 1 : -1 }));
  const trier = (rows, valeur) => {
    if (!tri) return rows;
    const vide = (x) => x === null || x === undefined || x === '' || (typeof x === 'number' && !isFinite(x));
    return [...rows].sort((a, b) => {
      const x = valeur(a, tri.cle), y = valeur(b, tri.cle);
      if (vide(x) && vide(y)) return 0;
      if (vide(x)) return 1;
      if (vide(y)) return -1;
      const c = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y), 'fr') : x - y;
      return c * tri.sens;
    });
  };
  return { tri, basculer, trier };
}

// En-tête cliquable : ▼ décroissant, ▲ croissant, ⇅ pas encore trié
export function ThTri({ cle, t, texte = false, children, style, title, colSpan, rowSpan }) {
  const actif = t.tri && t.tri.cle === cle;
  return (
    <th colSpan={colSpan} rowSpan={rowSpan} title={title || 'Trier'} onClick={() => t.basculer(cle, texte)} data-testid={'tri-' + cle}
      aria-sort={actif ? (t.tri.sens < 0 ? 'descending' : 'ascending') : 'none'}
      style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap', ...style }}>
      {children}<span style={{ marginLeft: 3, fontSize: 10, opacity: actif ? 1 : 0.35 }}>{actif ? (t.tri.sens < 0 ? '▼' : '▲') : '⇅'}</span>
    </th>
  );
}
