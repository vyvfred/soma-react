import { describe, it, expect } from 'vitest';
import { suiviValidations, etatCircuit, journalBudget, joursOuvres, messageRelance } from './suiviValidation.js';
import { appliquerDecision, newValidation } from './validationEngine.js';
import { donneesSoumission } from './versions.js';

const soumis = (date) => donneesSoumission({ versions: { v1: {} }, meta: { activeVersion: 'v1' } }, 'v2', 'REX Agen', date);

describe('Suivi des validations', () => {
  it('jours ouvrés', () => {
    expect(joursOuvres('2026-11-27T10:00:00Z', '2026-12-01T10:00:00Z')).toBe(2); // ven → mar : lun, mar
    expect(joursOuvres('2026-12-01T10:00:00Z', '2026-12-01T18:00:00Z')).toBe(0);
  });
  it('journal : soumission tracée avec la version, chaque décision, étape franchie', () => {
    const d = soumis('2026-11-24T09:00:00Z');
    expect(d.validation.historique[0]).toMatchObject({ type: 'soumission', version: 'v2', par: 'REX Agen' });
    const r = appliquerDecision(d.validation, 'dr', 'valide', 'OK pour moi', 'DR Sud');
    expect(r.validation.historique.map((h) => h.type)).toEqual(['soumission', 'decision', 'etage_validé']);
    const j = journalBudget({ statut: 'soumis', data: { validation: r.validation } });
    expect(j.map((e) => e.type)).toEqual(['soumission', 'decision', 'etage']);
  });
  it('état : attente CG/DF, qui manque, depuis l\'étape franchie ; refus et alerte', () => {
    const d = soumis('2026-11-24T09:00:00Z');
    let v = appliquerDecision(d.validation, 'dr', 'valide', 'OK', 'DR').validation;
    v = appliquerDecision(v, 'cg', 'valide', 'OK', 'CG').validation;
    const e = etatCircuit({ statut: 'soumis', data: { validation: v } }, new Date(Date.now() + 10 * 86400000).toISOString()) // décisions datées d'aujourd'hui;
    expect(e.colonne).toBe('e2'); expect(e.manquants).toEqual(['df']); expect(e.valides).toEqual(['cg']); expect(e.alerte).toBe(true);
    const v2 = appliquerDecision(v, 'df', 'refuse', 'Revoir les HS', 'DF').validation;
    const e2 = etatCircuit({ statut: 'brouillon', data: { validation: v2 } }, new Date(Date.now() + 11 * 86400000).toISOString());
    expect(e2.colonne).toBe('refuse'); expect(e2.nbRefus).toBe(1);
  });
  it('budgets antérieurs au journal : décisions reconstituées, soumission sans date, attente minimale', () => {
    const v = newValidation(); v.decisions.dr = { decision: 'valide', commentaire: 'ok', date: '2026-11-20T10:00:00Z', par: 'DR' }; v.etage = 2;
    const e = etatCircuit({ statut: 'soumis', data: { validation: v }, updated_at: '2026-11-20T10:00:00Z' }, '2026-11-25T10:00:00Z');
    expect(e.journal[0]).toMatchObject({ type: 'soumission', reconstitue: true, date: null });
    expect(e.journal.some((x) => x.type === 'decision' && x.reconstitue)).toBe(true);
    expect(e.approx).toBe(true); expect(e.colonne).toBe('e2');
  });
  it('vue réseau : compteurs, valideurs en attente, relance', () => {
    const d = soumis('2026-11-24T09:00:00Z');
    const rows = [{ agence: 'AGEN', statut: 'soumis_dr', data: d }, { agence: 'BRIVE', statut: 'brouillon', data: {} }];
    const s = suiviValidations(rows, ['AGEN', 'BRIVE', 'CAHORS'], { AGEN: 'Paul Martin' }, '2026-11-26T09:00:00Z');
    expect(s.compteurs.e1).toBe(1); expect(s.compteurs.brouillon).toBe(2); expect(s.compteurs.nonCommence).toBe(1);
    expect(s.valideurs[0]).toMatchObject({ nom: 'Paul Martin', role: 'dr' });
    expect(messageRelance(s.valideurs[0])).toMatch(/AGEN \(en attente depuis 2 jours ouvrés\)/);
  });
});
