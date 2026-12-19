import { useState } from 'react';

// Bouton « Export BI » des administrateurs (déc. 2026) : Excel de tous les budgets détaillés au format long
// (unité et source Supabase de chaque valeur) + réécriture de la table bi_budget_valeurs.
export default function BoutonBI({ style }) {
  const [etat, setEtat] = useState('');
  const [bilan, setBilan] = useState(null);
  const lancer = async () => {
    if (etat && etat !== 'fini' && etat !== 'erreur') return;
    setBilan(null); setEtat('Préparation…');
    try {
      const [{ exporterToutBI }, { classeurBI }, lib] = await Promise.all([import('../lib/biApi.js'), import('../domain/exportBI.js'), import('../lib/exportExcel.js')]);
      const r = await exporterToutBI(setEtat);
      setEtat('Écriture du fichier Excel…');
      const d = new Date(), j = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
      await lib.telechargerClasseurDetaille(classeurBI(r.lignes, { erreurs: r.erreurs }), 'SOMA_BI_budgets_2027_' + j + '.xlsx');
      setBilan(r); setEtat('fini');
    } catch (e) { setBilan({ message: e.message || String(e) }); setEtat('erreur'); }
  };
  const enCours = etat && etat !== 'fini' && etat !== 'erreur';
  return (
    <div style={style}>
      <button type="button" className="soma-navbtn" data-testid="bouton-bi" onClick={lancer} disabled={enCours}
        title="Excel de tous les budgets détaillés (une ligne par valeur, unité et source Supabase) ; met aussi à jour la table bi_budget_valeurs"
        style={{ fontSize: 12, color: 'var(--ink65)', textAlign: 'left' }}>📊 {enCours ? etat : 'Export BI (Excel + table)'}</button>
      {bilan && etat === 'fini' ? <div data-testid="bi-bilan" style={{ fontSize: 11, color: 'var(--ink65)', padding: '0 12px 6px' }}>
        ✓ {bilan.lignes.length.toLocaleString('fr-FR')} valeurs exportées{bilan.erreurs.length ? ' · non lus : ' + bilan.erreurs.join(', ') : ''}
        {bilan.echecsTable.length ? <div style={{ color: 'var(--orange, #c45300)' }}>Table BI non mise à jour : {bilan.echecsTable.slice(0, 3).join(' ; ')}{bilan.echecsTable.length > 3 ? '…' : ''}</div> : ' · table bi_budget_valeurs à jour'}
      </div> : null}
      {etat === 'erreur' ? <div style={{ fontSize: 11, color: 'var(--orange, #c45300)', padding: '0 12px 6px' }}>Échec : {bilan && bilan.message}</div> : null}
    </div>
  );
}
