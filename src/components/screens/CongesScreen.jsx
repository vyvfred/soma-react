import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { loadValidationsLegeres } from '../../lib/budgetApi.js';
import { chargerOrgaConges, enregistrerOrgaConges, chargerBudgetValide } from '../../lib/congesApi.js';
import { PERIODES_CONGES, qualifications, libQualif, semainesPeriode, proposition, estSaisi, decimales, arrondi, fmt, htmlNote, texteNote, classeurConges, dateReponse, libDate, CHAMPS_NOTE, exempleNote, noteRemplie } from '../../domain/organisationConges.js';

// Organisation des départs en congés (déc. 2026) : après validation du budget, le REX (ou son DR) fixe, pour chacune des
// trois périodes, le nombre de salariés autorisés en congé chaque semaine et par qualification, puis l'exporte pour la note de service.
const VALIDE = 'valide_pdg';
const lireNombre = (t) => { const s = String(t === null || t === undefined ? '' : t).replace(/\s/g, '').replace(',', '.'); return s === '' ? '' : s; };

export default function CongesScreen() {
  const { profile } = useAuth();
  const [liste, setListe] = useState(null);
  const [agence, setAgence] = useState(null);
  const [budget, setBudget] = useState(null);
  const [orga, setOrga] = useState(null);
  const [periodeId, setPeriodeId] = useState('ete');
  const [etat, setEtat] = useState('');
  const [copie, setCopie] = useState('');
  const [voirNote, setVoirNote] = useState(true);
  const minuterie = useRef(null);

  const mesAgences = useMemo(() => [profile.agence].concat(profile.agences_supp || []).filter(Boolean), [profile]);
  useEffect(() => {
    loadValidationsLegeres(profile).then((rows) => {
      let l = rows.map((r) => ({ agence: r.agence, statut: r.statut }));
      if (profile.role === 'rex') l = l.filter((r) => mesAgences.includes(r.agence));
      l.sort((x, y) => (x.statut === VALIDE ? 0 : 1) - (y.statut === VALIDE ? 0 : 1) || x.agence.localeCompare(y.agence, 'fr'));
      setListe(l);
      setAgence((cur) => cur || (l.find((r) => r.statut === VALIDE) || l[0] || {}).agence || null);
    }).catch((e) => setListe({ erreur: e.message }));
  }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!agence) return undefined;
    let on = true; setBudget(null); setOrga(null); setEtat('');
    Promise.all([chargerBudgetValide(agence), chargerOrgaConges(agence)])
      .then(([b, o]) => { if (on) { setBudget(b); setOrga(o || {}); } })
      .catch((e) => on && setBudget({ erreur: e.message }));
    return () => { on = false; };
  }, [agence]);

  const modifier = (f) => {
    setOrga((o) => {
      const n = f(JSON.parse(JSON.stringify(o || {})));
      setEtat('…');
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => {
        enregistrerOrgaConges(agence, n).then(() => setEtat('Enregistré')).catch((e) => setEtat('Erreur : ' + e.message));
      }, 700);
      return n;
    });
  };
  useEffect(() => () => clearTimeout(minuterie.current), []);

  if (!liste) return <div className="card"><h2>Départs en congés</h2><p className="hint">Chargement…</p></div>;
  if (liste.erreur) return <div className="card"><h2>Départs en congés</h2><p className="hint">Erreur : {liste.erreur}</p></div>;
  const statutAgence = (liste.find((r) => r.agence === agence) || {}).statut;
  const choixAgence = liste.length > 1 ? (
    <select data-testid="conges-agence" value={agence || ''} onChange={(e) => setAgence(e.target.value)} style={{ width: 'auto', margin: 0, fontSize: 14 }}>
      {liste.map((r) => <option key={r.agence} value={r.agence}>{r.agence}{r.statut === VALIDE ? '' : ' (budget non validé)'}</option>)}
    </select>
  ) : null;
  const entete = (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
      <h2 style={{ margin: 0 }}>Départs en congés{agence && !choixAgence ? ' · ' + agence : ''}</h2>{choixAgence}
    </div>
  );
  if (!agence) return <div className="card">{entete}<p className="hint">Aucune agence.</p></div>;
  if (statutAgence !== VALIDE) return <div className="card" data-testid="conges-non-valide">{entete}<p className="hint">Cet écran s'ouvre quand le budget 2027 de {agence} est <b>validé définitivement</b> : le tableau des départs en congés repart des congés posés dans le budget validé.</p></div>;
  if (!budget || !orga) return <div className="card">{entete}<p className="hint">Chargement du budget validé…</p></div>;
  if (budget.erreur || !budget.agency) return <div className="card">{entete}<p className="hint">Erreur : {budget.erreur || 'budget introuvable'}</p></div>;

  const a = budget.agency;
  const periode = PERIODES_CONGES.find((p) => p.id === periodeId);
  const quals = qualifications(a);
  const dec = decimales(orga);
  const sems = semainesPeriode(a, periode);
  const nbSaisies = sems.reduce((s, w) => s + quals.filter((q) => estSaisi(orga, w.week, q)).length, 0);
  const lecture = ['dg', 'pdg'].includes(profile.role) || profile.consultatif;
  const note = orga.notes && orga.notes[periode.id];

  const copier = async () => {
    const html = htmlNote(a, orga, periode, agence), txt = texteNote(a, orga, periode, agence);
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new window.ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([txt], { type: 'text/plain' }) })]);
      } else await navigator.clipboard.writeText(txt);
      setCopie(noteRemplie(note) ? 'Note de service copiée : collez-la dans Word (Ctrl+V).' : 'Tableau copié : collez-le dans Word (Ctrl+V).');
    } catch (e) { setCopie('Copie impossible dans ce navigateur : utilisez l\'export Excel.'); }
    setTimeout(() => setCopie(''), 5000);
  };
  const excel = async () => {
    const lib = await import('../../lib/exportExcel.js');
    await lib.telechargerClasseurDetaille(classeurConges(a, orga, agence), 'Departs_conges_2027_' + agence.replace(/[^A-Za-z0-9]+/g, '_') + '.xlsx');
  };

  const td = { padding: '5px 8px', borderBottom: '1px solid var(--border)', fontSize: 14 };
  const bouton = { width: 'auto', margin: 0, padding: '7px 14px', fontSize: 13 };
  return (
    <div className="card" data-testid="conges">
      {entete}
      <p className="hint" style={{ margin: '0 0 12px', fontSize: 13 }}>
        Nombre maximal de salariés autorisés en congé chaque semaine, par qualification. Les chiffres proposés viennent du budget validé
        (jours de congé posés ÷ jours ouvrables de la semaine, soit 6 moins les jours fériés, répartis selon les ETP roulants de chaque qualification) : corrigez les cases si besoin,
        c'est enregistré automatiquement. Puis copiez le tableau dans votre note de service ou exportez-le en Excel.
      </p>

      {/* Réglages, bien visibles */}
      <div data-testid="conges-reglages" style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-end', padding: '12px 14px', background: 'var(--lavender, #f1eefc)', borderRadius: 10, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Période</div>
          <div style={{ display: 'flex', gap: 4 }}>
            {PERIODES_CONGES.map((p) => <button key={p.id} type="button" data-testid={'conges-periode-' + p.id} className={p.id === periodeId ? '' : 'secondary'} onClick={() => setPeriodeId(p.id)} style={bouton}>{p.nom}</button>)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Décimales affichées</div>
          <div style={{ display: 'flex', gap: 4 }}>
            {[0, 1].map((d) => <button key={d} type="button" data-testid={'conges-dec-' + d} disabled={lecture} className={dec === d ? '' : 'secondary'} onClick={() => modifier((o) => { o.decimales = d; return o; })} style={bouton}>{d === 0 ? 'Aucune (2)' : 'Une (2,5)'}</button>)}
          </div>
        </div>
        <label style={{ margin: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Date limite de réponse · {periode.nom.toLowerCase()}</div>
          <input type="date" data-testid="conges-date" disabled={lecture} value={dateReponse(orga, periode)} onChange={(e) => { const v = e.target.value; modifier((o) => { o.dates = { ...(o.dates || {}), [periode.id]: v }; return o; }); }} style={{ width: 'auto', margin: 0 }} />
        </label>
        <span style={{ flex: 1 }} />
        <span className="hint" data-testid="conges-etat" style={{ fontSize: 12 }}>{etat}</span>
      </div>

      <div data-testid="conges-note" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
        <button type="button" onClick={() => setVoirNote((x) => !x)} style={{ all: 'unset', cursor: 'pointer', fontWeight: 700, fontSize: 15 }}>{voirNote ? '▾' : '▸'} 📝 Note de service · {periode.nom.toLowerCase()} {noteRemplie(note) ? '' : <span className="hint" style={{ fontWeight: 400, fontSize: 13 }}>(facultatif : sans note, seul le tableau est copié)</span>}</button>
        {voirNote ? <>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '10px 0' }}>
          {!lecture ? <button type="button" data-testid="conges-exemple" onClick={() => { if (!noteRemplie(note) || window.confirm('Remplacer la note de la période ' + periode.nom.toLowerCase() + ' par l\'exemple ?')) modifier((o) => { o.notes = { ...(o.notes || {}), [periode.id]: exempleNote(periode, profile.nom) }; return o; }); }} style={bouton}>✨ Insérer l'exemple</button> : null}
          {!lecture && noteRemplie(note) ? <button type="button" className="secondary" onClick={() => { if (window.confirm('Effacer la note de la période ' + periode.nom.toLowerCase() + ' ?')) modifier((o) => { if (o.notes) delete o.notes[periode.id]; return o; }); }} style={bouton}>Effacer la note</button> : null}
          <span className="hint" style={{ fontSize: 12 }}>Écrivez <b>[agence]</b>, <b>[période]</b>, <b>[mois]</b>, <b>[date limite]</b> ou <b>[date du jour]</b> : ils sont remplacés automatiquement. Le tableau se place entre l'introduction et les consignes.</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '8px 16px' }}>
          {CHAMPS_NOTE.map((c) => (
            <label key={c.cle} style={{ margin: 0, gridColumn: c.long ? '1 / -1' : undefined, textTransform: 'none', letterSpacing: 0 }}>
              <span style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 3 }}>{c.lib}</span>
              {c.long ? (
                <textarea data-testid={'conges-note-' + c.cle} disabled={lecture} rows={c.cle === 'consignes' ? 5 : 3} value={(note && note[c.cle]) || ''}
                  onChange={(e) => { const v = e.target.value; modifier((o) => { o.notes = { ...(o.notes || {}) }; o.notes[periode.id] = { ...(o.notes[periode.id] || {}), [c.cle]: v }; return o; }); }}
                  style={{ width: '100%', margin: 0, fontSize: 14, fontFamily: 'inherit', resize: 'vertical' }} />
              ) : (
                <input data-testid={'conges-note-' + c.cle} disabled={lecture} value={(note && note[c.cle]) || ''}
                  onChange={(e) => { const v = e.target.value; modifier((o) => { o.notes = { ...(o.notes || {}) }; o.notes[periode.id] = { ...(o.notes[periode.id] || {}), [c.cle]: v }; return o; }); }}
                  style={{ width: '100%', margin: 0, fontSize: 14 }} />
              )}
            </label>
          ))}
        </div>
        </> : null}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <b style={{ fontSize: 15 }}>{periode.titre} · {periode.libMois}</b>
        <span style={{ flex: 1 }} />
        <button type="button" data-testid="conges-copier" onClick={copier} style={bouton}>📋 Copier {noteRemplie(note) ? 'la note' : 'le tableau'} pour Word</button>
        <button type="button" data-testid="conges-excel" className="secondary" onClick={excel} style={bouton}>⬇ Excel (3 périodes)</button>
        {nbSaisies && !lecture ? <button type="button" className="secondary" data-testid="conges-reinit" onClick={() => { if (window.confirm('Revenir aux chiffres du budget pour la période ' + periode.nom.toLowerCase() + ' ? Vos ' + nbSaisies + ' correction(s) seront effacées.')) modifier((o) => { sems.forEach((w) => { if (o.valeurs) delete o.valeurs[w.week]; }); return o; }); }} style={bouton}>↺ Chiffres du budget</button> : null}
      </div>
      {copie ? <p data-testid="conges-copie" style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--green, #2e7d6f)' }}>{copie}</p> : null}

      {!quals.length ? <p className="hint">Aucun salarié roulant dans l'équipe du budget.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table data-testid="conges-tableau" style={{ borderCollapse: 'collapse', width: '100%', maxWidth: 140 + 180 + quals.length * 130 + 90 }}>
            <thead><tr style={{ fontSize: 12, color: 'var(--ink65)' }}>
              <th style={{ ...td, textAlign: 'left' }}>Semaine</th><th style={{ ...td, textAlign: 'left' }}>Dates</th>
              {quals.map((q) => <th key={q} style={{ ...td, textAlign: 'center' }}>{libQualif(q)}</th>)}
              <th style={{ ...td, textAlign: 'center' }}>Total</th>
            </tr></thead>
            <tbody>
              {sems.map((w) => {
                const vals = quals.map((q) => arrondi(estSaisi(orga, w.week, q) ? +orga.valeurs[w.week][q] : proposition(a, w.week, q), dec));
                const total = arrondi(vals.reduce((s, x) => s + x, 0), dec);
                return (
                  <tr key={w.week} data-testid={'conges-s' + w.week}>
                    <td style={{ ...td, fontWeight: 700 }}>S{w.week}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{w.libelle}</td>
                    {quals.map((q, i) => {
                      const saisi = estSaisi(orga, w.week, q);
                      return (
                        <td key={q} style={{ ...td, textAlign: 'center', padding: '3px 6px' }}>
                          {lecture ? fmt(vals[i], dec) : (
                            <input data-testid={'conges-' + w.week + '-' + q} inputMode="decimal" value={saisi ? String(orga.valeurs[w.week][q]).replace('.', ',') : fmt(vals[i], dec)}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => { const v = lireNombre(e.target.value); modifier((o) => { o.valeurs = o.valeurs || {}; o.valeurs[w.week] = { ...(o.valeurs[w.week] || {}) }; if (v === '') delete o.valeurs[w.week][q]; else o.valeurs[w.week][q] = v; return o; }); }}
                              title={saisi ? 'Corrigé (budget : ' + fmt(proposition(a, w.week, q), 1) + ')' : 'Proposé d\'après le budget'}
                              style={{ width: 70, margin: 0, padding: '5px 6px', textAlign: 'center', fontSize: 14, fontFamily: 'DM Mono, monospace', fontWeight: saisi ? 700 : 400, background: saisi ? 'var(--lavender, #f1eefc)' : undefined }} />
                          )}
                        </td>
                      );
                    })}
                    <td style={{ ...td, textAlign: 'center', fontWeight: 700, fontFamily: 'DM Mono, monospace' }}>{fmt(total, dec)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint" style={{ fontSize: 12, marginTop: 8 }}>
        Cases en gras : corrigées par vous. Effacer une case la ramène au chiffre du budget.
        {periode.id === 'hiver' ? ' La période d\'hiver regroupe janvier 2027 et novembre-décembre 2027 (le budget couvre l\'année civile).' : ''}
      </p>

      <details style={{ marginTop: 14 }} data-testid="conges-apercu">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Aperçu de ce qui sera collé dans Word</summary>
        {/* Aperçu isolé des styles de SOMA : exactement le rendu collé dans Word */}
        <iframe title="Aperçu de la note" data-testid="conges-apercu-cadre" srcDoc={'<!doctype html><html><body style="margin:16px;background:#fff">' + htmlNote(a, orga, periode, agence) + '</body></html>'}
          style={{ width: '100%', height: Math.min(1100, (noteRemplie(note) ? 420 : 140) + sems.length * 26), border: '1px solid var(--border)', borderRadius: 8, marginTop: 8, background: '#fff' }} />
        {dateReponse(orga, periode) ? null : <p className="hint" style={{ fontSize: 12 }}>Ajoutez la date limite de réponse dans les réglages : elle apparaîtra dans la note ({libDate('2027-03-15')}, par exemple).</p>}
      </details>
    </div>
  );
}
