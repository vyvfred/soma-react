// Organisation des départs en congés (déc. 2026) : une fois le budget validé, le REX (ou son DR) publie pour chaque
// période de congés le nombre de salariés autorisés en congé chaque semaine, par qualification — tableau d'une note de service.
// Proposition : les congés posés au budget (jours ouvrables de la semaine) ÷ jours ouvrables de la semaine = salariés absents,
// répartis entre qualifications au prorata de leurs ETP roulants ; le REX corrige case par case.
import { weeks, mainMonth, partRoulant, joursSemaine } from './calculations.js';

// Les trois périodes de la répartition automatique des congés (60 % / 20 % / 20 %)
export const PERIODES_CONGES = [
  { id: 'ete', nom: 'Été', titre: 'Congés d\'été', mois: [5, 6, 7, 8, 9], libMois: 'juin à octobre 2027' },
  { id: 'hiver', nom: 'Hiver', titre: 'Congés d\'hiver', mois: [10, 11, 0], libMois: 'janvier, novembre et décembre 2027' },
  { id: 'printemps', nom: 'Printemps', titre: 'Congés de printemps', mois: [1, 2, 3, 4], libMois: 'février à mai 2027' },
];
const LIB_QUALIF = { DEA: 'DEA', AA: 'Auxiliaires (AA)', TAXI: 'Taxi', TPMR: 'TPMR' };
export const libQualif = (q) => LIB_QUALIF[q] || (q ? q.charAt(0) + q.slice(1).toLowerCase().replace(/^egulateur/, 'égulateur') : q);
const ORDRE = ['DEA', 'AA', 'TAXI', 'TPMR'];

// ETP roulants par qualification (contrat ÷ 35 h × part roulante)
export function etpParQualif(a) {
  const r = {};
  ((a && a.employees) || []).forEach((e) => {
    const p = partRoulant(e); if (!(p > 0)) return;
    const q = String(e.qual || 'Autre').toUpperCase();
    r[q] = (r[q] || 0) + ((+e.hours || 35) / 35) * p;
  });
  return r;
}
export function qualifications(a) {
  const e = etpParQualif(a);
  return Object.keys(e).filter((q) => e[q] > 0).sort((x, y) => { const i = ORDRE.indexOf(x), j = ORDRE.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || x.localeCompare(y); });
}

const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const libJour = (d) => d.day + (d.day === 1 ? 'er' : '') + ' ' + MOIS_C[d.month];

// Semaines de l'année budgétaire : numéro, premier et dernier jour 2027, mois principal
export function semaines(a) {
  return weeks(a).map((w) => {
    const jours = w.days.slice().sort((x, y) => x.month - y.month || x.day - y.day);
    const d = jours[0], f = jours[jours.length - 1];
    return { week: w.week, debut: d, fin: f, mois: mainMonth(a, w.week), libelle: 'du ' + libJour(d) + ' au ' + libJour(f), ordre: d.month * 100 + d.day };
  }).sort((x, y) => x.ordre - y.ordre);
}
export function semainesPeriode(a, periode) {
  return semaines(a).filter((s) => periode.mois.includes(s.mois));
}

// Salariés en congé cette semaine d'après le budget validé
export function salariesEnConge(a, week) {
  const cp = +(((a && a.presence) || {})[week] || {}).cp || 0;
  if (!cp) return 0;
  return cp / joursOuvrables(a, week);
}
// Jours ouvrables de la semaine : 6 (lundi-samedi) moins les jours fériés ; semaine à cheval sur l'année : ses seuls jours 2027
export function joursOuvrables(a, week) {
  let jours = null;
  try { jours = joursSemaine(a, week); } catch (e) { jours = null; }
  if (!jours || !jours.length) return 6;
  const n = jours.filter((d) => new Date(2027, d.month, d.day).getDay() !== 0 && d.type !== 'ferie').length;
  return Math.max(1, Math.min(6, n));
}
export function proposition(a, week, qual) {
  const e = etpParQualif(a); const tot = Object.values(e).reduce((s, x) => s + x, 0);
  return tot > 0 ? salariesEnConge(a, week) * (e[qual] || 0) / tot : 0;
}
// Valeur retenue : la saisie du REX, sinon la proposition du budget
export function valeur(orga, a, week, qual) {
  const s = orga && orga.valeurs && orga.valeurs[week] && orga.valeurs[week][qual];
  return s !== undefined && s !== null && s !== '' && !isNaN(+s) ? +s : proposition(a, week, qual);
}
export const estSaisi = (orga, week, qual) => { const s = orga && orga.valeurs && orga.valeurs[week] && orga.valeurs[week][qual]; return s !== undefined && s !== null && s !== ''; };
export function decimales(orga) { return orga && +orga.decimales === 1 ? 1 : 0; }
export function arrondi(x, dec) { const f = dec ? 10 : 1; return Math.round((+x || 0) * f + 1e-9) / f; }
export function fmt(x, dec) { return arrondi(x, dec).toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }

// Lignes d'une période, prêtes à afficher ou exporter (valeurs arrondies au réglage ; total = somme des valeurs affichées)
export function tableauPeriode(a, orga, periode) {
  const dec = decimales(orga), quals = qualifications(a);
  const lignes = semainesPeriode(a, periode).map((s) => {
    const v = quals.map((q) => arrondi(valeur(orga, a, s.week, q), dec));
    return { ...s, valeurs: v, total: arrondi(v.reduce((x, y) => x + y, 0), dec) };
  });
  return { quals, dec, lignes };
}
export function dateReponse(orga, periode) { return (orga && orga.dates && orga.dates[periode.id]) || ''; }
export function libDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// Note de service (déc. 2026) : champs par période ; [agence], [période], [mois], [date limite] et [date du jour]
// sont remplacés automatiquement à l'export.
export const CHAMPS_NOTE = [
  { cle: 'objet', lib: 'Objet' },
  { cle: 'destinataires', lib: 'Destinataires' },
  { cle: 'intro', lib: 'Texte d\'introduction (avant le tableau)', long: true },
  { cle: 'consignes', lib: 'Consignes (après le tableau)', long: true },
  { cle: 'lieuDate', lib: 'Lieu et date' },
  { cle: 'signataire', lib: 'Signataire' },
  { cle: 'fonction', lib: 'Fonction du signataire' },
];
export function exempleNote(periode, signataire) {
  return {
    objet: 'Organisation des départs en ' + periode.titre.replace(/^Congés/, 'congés') + ' 2027',
    destinataires: 'À l\'ensemble du personnel roulant de l\'agence [agence]',
    intro: 'Afin d\'organiser les départs en congés [période] ([mois]) tout en assurant la continuité du service auprès de nos patients, '
      + 'le nombre de salariés pouvant être absents en même temps est fixé chaque semaine, par qualification, selon le tableau ci-dessous.',
    consignes: 'Les demandes de congés sont à remettre à votre responsable au plus tard le [date limite].\n'
      + 'Lorsque les demandes dépassent le nombre de places d\'une semaine, l\'ordre des départs tient compte de la situation de famille (notamment les enfants scolarisés), '
      + 'de l\'ancienneté dans l\'entreprise et des congés obtenus l\'année précédente sur la même période.\n'
      + 'Les réponses vous seront communiquées au plus tard deux mois avant le début de la période. Une demande déposée après la date limite sera étudiée selon les places restantes.',
    lieuDate: 'Fait à [agence], le [date du jour]',
    signataire: signataire || '',
    fonction: 'Responsable d\'exploitation',
  };
}
export const noteRemplie = (n) => !!n && CHAMPS_NOTE.some((c) => String(n[c.cle] || '').trim());
export function remplacer(texte, a, orga, periode, agence, aujourdhui = new Date()) {
  const dl = dateReponse(orga, periode);
  return String(texte || '')
    .replace(/\[agence\]/gi, agence || '')
    .replace(/\[p[ée]riode\]/gi, periode.titre.replace(/^Congés /, ''))
    .replace(/\[mois\]/gi, periode.libMois)
    .replace(/\[date limite\]/gi, dl ? libDate(dl) : '…')
    .replace(/\[date du jour\]/gi, aujourdhui.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));
}

// Tableau HTML autonome (styles en ligne) pour coller dans une note de service Word
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const paragraphes = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean).map((x) => `<p style="margin:0 0 6pt;text-align:justify">${esc(x)}</p>`).join('');
function htmlTableau(t) {
  const bord = 'border:1px solid #8a8a8a;padding:4px 8px;';
  const th = (x, al) => `<th style="${bord}background:#e8e4f3;font-weight:bold;text-align:${al || 'center'}">${esc(x)}</th>`;
  const td = (x, al, gras) => `<td style="${bord}text-align:${al || 'center'};${gras ? 'font-weight:bold;' : ''}">${esc(x)}</td>`;
  return `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;margin:6pt 0 10pt">`
    + `<tr>${th('Semaine')}${th('Dates', 'left')}${t.quals.map((q) => th(libQualif(q))).join('')}${th('Total')}</tr>`
    + t.lignes.map((l) => `<tr>${td(l.week)}${td(l.libelle, 'left')}${l.valeurs.map((v) => td(fmt(v, t.dec))).join('')}${td(fmt(l.total, t.dec), 'center', true)}</tr>`).join('')
    + `</table>`;
}
export function htmlNote(a, orga, periode, agence, aujourdhui) {
  const t = tableauPeriode(a, orga, periode);
  const n = orga && orga.notes && orga.notes[periode.id];
  const r = (x) => remplacer(x, a, orga, periode, agence, aujourdhui);
  if (!noteRemplie(n)) {
    const dr = dateReponse(orga, periode);
    return `<div style="font-family:Arial,sans-serif;font-size:10pt">`
      + `<p style="font-size:12pt;font-weight:bold;margin:0 0 4pt">${esc(periode.titre)} 2027 · ${esc(agence)}</p>`
      + `<p style="margin:0 0 6pt">Nombre maximal de salariés en congé chaque semaine, par qualification (${esc(periode.libMois)}).`
      + (dr ? ` <b>Demandes à remettre au plus tard le ${esc(libDate(dr))}.</b>` : '') + `</p>`
      + htmlTableau(t) + `</div>`;
  }
  return `<div style="font-family:Arial,sans-serif;font-size:10.5pt;line-height:1.4">`
    + `<p style="font-size:15pt;font-weight:bold;text-align:center;letter-spacing:1px;margin:0 0 12pt">NOTE DE SERVICE</p>`
    + (n.objet ? `<p style="margin:0 0 4pt"><b>Objet :</b> ${esc(r(n.objet))}</p>` : '')
    + (n.destinataires ? `<p style="margin:0 0 12pt"><b>Destinataires :</b> ${esc(r(n.destinataires))}</p>` : '')
    + paragraphes(r(n.intro))
    + htmlTableau(t)
    + paragraphes(r(n.consignes))
    + (n.lieuDate ? `<p style="margin:14pt 0 0">${esc(r(n.lieuDate))}</p>` : '')
    + (n.signataire || n.fonction ? `<p style="margin:14pt 0 0;text-align:right">${n.signataire ? '<b>' + esc(r(n.signataire)) + '</b>' : ''}${n.signataire && n.fonction ? '<br>' : ''}${esc(r(n.fonction || ''))}</p>` : '')
    + `</div>`;
}
export function texteNote(a, orga, periode, agence, aujourdhui) {
  const t = tableauPeriode(a, orga, periode);
  const n = orga && orga.notes && orga.notes[periode.id];
  const r = (x) => remplacer(x, a, orga, periode, agence, aujourdhui);
  const tableau = [['Semaine', 'Dates'].concat(t.quals.map(libQualif), ['Total']).join('\t')]
    .concat(t.lignes.map((l) => [l.week, l.libelle].concat(l.valeurs.map((v) => fmt(v, t.dec)), [fmt(l.total, t.dec)]).join('\t')));
  if (!noteRemplie(n)) return [periode.titre + ' 2027 · ' + agence].concat(tableau).join('\n');
  return ['NOTE DE SERVICE', '', n.objet ? 'Objet : ' + r(n.objet) : '', n.destinataires ? 'Destinataires : ' + r(n.destinataires) : '', '', r(n.intro), '']
    .concat(tableau, ['', r(n.consignes), '', r(n.lieuDate), '', r(n.signataire), r(n.fonction)]).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Classeur Excel : une feuille par période
export function classeurConges(a, orga, agence) {
  const feuilles = PERIODES_CONGES.map((p) => {
    const t = tableauPeriode(a, orga, p), dr = dateReponse(orga, p);
    const fmtN = t.dec ? 'h' : 'int';
    const lignes = [
      [{ v: p.titre + ' 2027 · ' + agence, k: 'titre' }],
      [{ v: 'Nombre maximal de salariés en congé chaque semaine, par qualification (' + p.libMois + ').' + (dr ? ' Demandes à remettre au plus tard le ' + libDate(dr) + '.' : ''), k: 'note' }],
      ['Semaine', 'Dates'].concat(t.quals.map(libQualif), ['Total']).map((x) => ({ v: x, k: 'entete' })),
    ].concat(t.lignes.map((l) => [l.week, l.libelle].concat(l.valeurs.map((v) => ({ v, fmt: fmtN })), [{ v: l.total, fmt: fmtN, k: 'total' }])));
    return { nom: p.titre, largeurs: [10, 24].concat(t.quals.map(() => 14), [10]), gel: { x: 2, y: 3 }, lignes };
  });
  return { feuilles };
}
