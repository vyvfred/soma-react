import { describe, it, expect } from 'vitest';
import { agenceReference } from './__fixtures__/agenceReference.js';
import { ann, amount, payrollMonth, payrollAvantLignes, buildPeriodesPaie, monthCA, M, etpPresentsMois } from './calculations.js';
import { detailMSMois } from './detailMS.js';
import { lignesBudgetBI } from './exportBI.js';
import { classeurBudgetAgence } from './exportAgenceDetail.js';
import { etatCircuit } from './suiviValidation.js';
import { agenceDeVersion } from './versions.js';
import { appliquerDecision, enAttenteDe, newValidation } from './validationEngine.js';
import { fusionnerVersion } from './fusion.js';
import { appliquerLigneBudget, poserLigne, retourEnAttente, aResoumettre, resoumettre, lignesDuReseau, chiffres } from './lignesMSReseau.js';

const L = (x) => ({ id: 'l1', nom: 'Prime', mode: 'fixe', montant: 1000, debut: 0, fin: 11, ...x });
const avec = (l, paie = true) => { const a = agenceReference(); if (paie) a.periodesPaie = buildPeriodesPaie(); a.lignesMSPlus = [l]; return a; };
const J = (x) => JSON.parse(JSON.stringify(x));
const budget = (statut) => {
  const v = newValidation(); v.historique.push({ type: 'soumission', date: '2026-12-01T10:00:00Z', version: 'v2' });
  if (statut === 'valide_pdg') appliquerDecision(v, 'df', 'valide', 'ok', 'Bruno', { signataire: true });
  return { id: 1, agence: 'LAVAL', statut, data: J({ versions: { v1: agenceReference(), v2: agenceReference(), v3: {} }, meta: { activeVersion: 'v1', submittedVersion: 'v2', descriptions: {} }, ...(statut === 'brouillon' ? {} : { validation: v }) }) };
};

describe('moteur', () => {
  for (const paie of [true, false]) {
    it('modes de calcul, ' + (paie ? 'périodes de paie' : 'mois civil'), () => {
      const base = avec(null, paie), p0 = M.map((_, m) => payrollMonth(base, m));
      const delta = (l) => { const a = avec(l, paie); return M.map((_, m) => payrollMonth(a, m) - p0[m]); };
      const proche = (d, att) => d.forEach((x, m) => expect(x).toBeCloseTo(att[m], 5));
      proche(delta(L()), Array(12).fill(1000));
      proche(delta(L({ debut: 3, fin: 5 })), M.map((_, m) => (m >= 3 && m <= 5 ? 1000 : 0)));
      proche(delta(L({ mode: 'annuel', montant: 1200, debut: 6 })), M.map((_, m) => (m >= 6 ? 200 : 0)));
      proche(delta(L({ mode: 'mois', valeurs: M.map((_, m) => m * 10) })), M.map((_, m) => m * 10));
      proche(delta(L({ mode: 'pctCA', montant: 2 })), M.map((_, m) => monthCA(base, m) * 0.02));
      proche(delta(L({ mode: 'pctMS', montant: 3 })), p0.map((x) => x * 0.03));
      proche(delta(L({ mode: 'etp', montant: 50 })), M.map((_, m) => etpPresentsMois(base, m) * 50));
      expect(etpPresentsMois(base, 0)).toBeCloseTo(3 + 24 / 35, 6);
    });
  }
  it('compte de résultat : EBE, REX et résultat net baissent du même montant', () => {
    const a0 = avec(null), a1 = avec(L());
    expect(ann(a1, 'Charges de personnel') - ann(a0, 'Charges de personnel')).toBeCloseTo(12000, 4);
    ["EXCEDENT BRUT D'EXPLOITATION", "RESULTAT D'EXPLOITATION", 'RESULTAT NET'].forEach((l) => expect(ann(a1, l) - ann(a0, l)).toBeCloseTo(-12000, 4));
  });
  it('deux lignes en % de la MS ne se cumulent pas entre elles', () => {
    const a = avec(L({ mode: 'pctMS', montant: 10 })); a.lignesMSPlus.push(L({ id: 'l2', nom: 'B', mode: 'pctMS', montant: 10 }));
    expect(payrollMonth(a, 2)).toBeCloseTo(payrollAvantLignes(a, 2) * 1.2, 5);
  });
  it('détail de la masse salariale : la ligne est nommée et le total reste égal au moteur', () => {
    const a = avec(L({ mode: 'pctMS', montant: 5 }));
    M.forEach((_, m) => { const d = detailMSMois(a, m); expect(d.total).toBeCloseTo(d.calcule, 4); expect(d.lignes.at(-1).lib).toBe('Prime'); });
  });
  it('une structure ignore ces lignes', () => { const a = avec(L()); a.name = 'SIEGE'; expect(amount(a, 'Charges de personnel', 0)).toBe(0); });
  it('exports : ligne dans la BI (sans gonfler la MS roulante) et dans l\'Excel détaillé', () => {
    const b0 = budget('brouillon'), b1 = { ...b0, data: poserLigne(b0.data, 'l1', L()).data };
    const val = (b, ind) => lignesBudgetBI(b).filter((x) => x.indicateur === ind).reduce((s, x) => s + x.valeur, 0);
    expect(val(b1, 'Ligne de masse salariale ajoutée · Prime')).toBe(12000);
    expect(val(b1, 'Masse salariale totale') - val(b0, 'Masse salariale totale')).toBeCloseTo(12000, 1);
    expect(val(b1, 'Masse salariale roulante')).toBeCloseTo(val(b0, 'Masse salariale roulante'), 1);
    expect(JSON.stringify(classeurBudgetAgence(avec(L()), {}, 'cg'))).toMatch(/Prime/);
  });
});

describe('réseau', () => {
  it('budget validé : toutes les versions remplies, retour en brouillon, historique conservé', () => {
    const b = budget('valide_pdg'), avantTexte = JSON.stringify(b), n = b.data.validation.historique.length;
    const r = appliquerLigneBudget(b, 'l1', L(), { par: 'Florent', role: 'cg', motif: 'Accord' });
    expect(JSON.stringify(b)).toBe(avantTexte);
    expect(r.statut).toBe('brouillon');
    expect(r.data.versions.v1.lignesMSPlus).toHaveLength(1); expect(r.data.versions.v2.lignesMSPlus).toHaveLength(1); expect(r.data.versions.v3).toEqual({});
    expect(r.data.validation.historique).toHaveLength(n + 1);
    const ev = retourEnAttente(r.data.validation);
    expect(ev).toMatchObject({ statutAvant: 'valide_pdg', par: 'Florent', version: 'v2', lignes: ['Prime'] });
    expect(ev.apres.ms - ev.avant.ms).toBeCloseTo(12000, 0);
    ['dr', 'cg', 'df', 'dg'].forEach((x) => expect(enAttenteDe(r.data.validation, x, true)).toBe(false));
    const e = etatCircuit({ ...b, ...r }); expect(e.colonne).toBe('brouillon'); expect(e.journal.at(-1).lib).toMatch(/Repassé en brouillon.*Prime/);
    expect(agenceDeVersion('LAVAL', r.data, 'v3').lignesMSPlus).toHaveLength(1);
  });
  it('budget soumis : aussi ; brouillon : reste brouillon sans trace de retour ; ligne identique : rien', () => {
    expect(appliquerLigneBudget(budget('soumis_dr'), 'l1', L()).retour).toBe(true);
    const r = appliquerLigneBudget(budget('brouillon'), 'l1', L());
    expect(r.retour).toBe(false); expect(r.data.validation).toBeUndefined();
    expect(appliquerLigneBudget({ agence: 'LAVAL', statut: 'valide_pdg', data: r.data }, 'l1', L())).toBe(null);
    expect(appliquerLigneBudget(budget('valide_pdg'), 'l1', null)).toBe(null);
  });
  it('nouvelle soumission groupée, puis validation définitive possible', () => {
    const b = budget('valide_pdg'), r = appliquerLigneBudget(b, 'l1', L());
    const b2 = { ...b, ...r };
    expect(aResoumettre([b2])[0]).toMatchObject({ agence: 'LAVAL', modifie: false });
    const s = resoumettre(b2, 'Florent');
    expect(s.statut).toBe('soumis_dr'); expect(s.data.meta.submittedVersion).toBe('v2');
    const b3 = { ...b2, ...s };
    expect(aResoumettre([b3])).toEqual([]); expect(resoumettre(b3, 'x')).toBe(null);
    expect(appliquerDecision(b3.data.validation, 'df', 'valide', 'ok', 'Bruno', { signataire: true }).definitif).toBe(true);
  });
  it('seconde ligne : un seul retour ; changement du REX entre-temps signalé', () => {
    const b = budget('valide_pdg'); let c = { ...b, ...appliquerLigneBudget(b, 'l1', L()) };
    c = { ...c, ...appliquerLigneBudget(c, 'l2', L({ id: 'l2', nom: 'Autre' })) };
    expect(c.data.validation.historique.filter((h) => h.type === 'retour_brouillon')).toHaveLength(1);
    expect(aResoumettre([c])[0]).toMatchObject({ modifie: false, lignes: ['Prime', 'Autre'] });
    c.data.versions.v2.rex.Assurance = { mode: 'annual', annual: 5000, allocationKey: 'monthly12', values: Array(12).fill(null) };
    expect(aResoumettre([c])[0].modifie).toBe(true);
    c = { ...c, ...appliquerLigneBudget(c, 'l3', L({ id: 'l3', nom: 'Troisième' })) };
    expect(aResoumettre([c])[0].modifie).toBe(true);
  });
  it('suppression : retour aux chiffres d\'origine ; regroupement par ligne', () => {
    const b = budget('brouillon'), r = appliquerLigneBudget(b, 'l1', L());
    expect(lignesDuReseau([{ ...b, ...r }])[0]).toMatchObject({ id: 'l1', nom: 'Prime' });
    const x = appliquerLigneBudget({ ...b, ...r }, 'l1', null, { nom: 'Prime' });
    expect(chiffres('LAVAL', x.data)).toEqual(chiffres('LAVAL', b.data));
  });
  it('un REX qui avait le budget ouvert n\'efface pas la ligne en enregistrant', () => {
    const base = budget('brouillon').data.versions.v1, distant = poserLigne(budget('brouillon').data, 'l1', L()).data.versions.v1;
    expect(fusionnerVersion(base, { ...J(base), targetCA: 5 }, distant).fusion).toMatchObject({ targetCA: 5, lignesMSPlus: [{ id: 'l1' }] });
  });
});
