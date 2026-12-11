import { describe, it, expect } from 'vitest';
import { suiviValidations, etatCircuit, journalBudget, joursOuvres, messageRelance } from './suiviValidation.js';
import { appliquerDecision, newValidation, ajouterCommentaire } from './validationEngine.js';
import { donneesSoumission } from './versions.js';

const soumis = (date) => donneesSoumission({ versions: { v1: {} }, meta: { activeVersion: 'v1' } }, 'v2', 'REX Agen', date);

describe('Suivi des validations', () => {
  it('jours ouvrés', () => {
    expect(joursOuvres('2026-11-27T10:00:00Z', '2026-12-01T10:00:00Z')).toBe(2); // ven → mar : lun, mar
    expect(joursOuvres('2026-12-01T10:00:00Z', '2026-12-01T18:00:00Z')).toBe(0);
  });
  it('journal : soumission, avis, commentaire, validation au nom du CODIR', () => {
    const d = soumis('2026-11-24T09:00:00Z');
    expect(d.validation.historique[0]).toMatchObject({ type: 'soumission', version: 'v2', par: 'REX Agen' });
    let v = appliquerDecision(d.validation, 'dr', 'valide', 'OK pour moi', 'DR Sud').validation;
    v = ajouterCommentaire(v, 'pdg', 'Attention aux HS', 'JC').validation;
    v = appliquerDecision(v, 'dg', 'valide', '', 'Michael', { signataire: true, codir: true, commentaireCodir: 'Validé en CODIR' }).validation;
    const j = journalBudget({ statut: 'valide_pdg', data: { validation: v } });
    expect(j.map((e) => e.type)).toEqual(['soumission', 'decision', 'commentaire', 'decision', 'etage']);
    expect(j[1].lib).toMatch(/Avis favorable/); expect(j[3].lib).toBe('Validé au nom du CODIR'); expect(j[3].commentaire).toMatch(/CODIR : Validé en CODIR/);
    expect(etatCircuit({ statut: 'valide_pdg', data: { validation: v } }).colonne).toBe('valide');
  });
  it('état : avis en cours, attente de la validation définitive ; refus et alerte', () => {
    const d = soumis('2026-11-24T09:00:00Z');
    const e0 = etatCircuit({ statut: 'soumis_dr', data: d }, '2026-11-25T09:00:00Z');
    expect(e0.colonne).toBe('e1'); expect(e0.manquants).toEqual(['final']);
    let v = appliquerDecision(d.validation, 'cg', 'valide', 'OK', 'CG').validation;
    const e = etatCircuit({ statut: 'soumis', data: { validation: v } }, new Date(Date.now() + 10 * 86400000).toISOString());
    expect(e.colonne).toBe('e2'); expect(e.valides).toEqual(['cg']); expect(e.alerte).toBe(true);
    const v2 = appliquerDecision(v, 'dr', 'refuse', 'Revoir les HS', 'DR').validation;
    const e2 = etatCircuit({ statut: 'brouillon', data: { validation: v2 } }, new Date(Date.now() + 11 * 86400000).toISOString());
    expect(e2.colonne).toBe('refuse'); expect(e2.nbRefus).toBe(1);
  });
  it('budgets antérieurs au journal : décisions reconstituées, soumission sans date, attente minimale', () => {
    const v = newValidation(); v.decisions.dr = { decision: 'valide', commentaire: 'ok', date: '2026-11-20T10:00:00Z', par: 'DR' }; v.etage = 2;
    const e = etatCircuit({ statut: 'soumis', data: { validation: v }, updated_at: '2026-11-20T10:00:00Z' }, '2026-11-25T10:00:00Z');
    expect(e.journal[0]).toMatchObject({ type: 'soumission', reconstitue: true, date: null });
    expect(e.journal.some((x) => x.type === 'decision' && x.reconstitue)).toBe(true);
    expect(e.approx).toBe(true); expect(e.colonne).toBe('e2'); // un avis déjà donné
  });
  it('vue réseau : compteurs, valideurs en attente, relance', () => {
    const d = soumis('2026-11-24T09:00:00Z');
    const rows = [{ agence: 'AGEN', statut: 'soumis_dr', data: d }, { agence: 'BRIVE', statut: 'brouillon', data: {} }];
    const s = suiviValidations(rows, ['AGEN', 'BRIVE', 'CAHORS'], { AGEN: 'Paul Martin' }, '2026-11-26T09:00:00Z');
    expect(s.compteurs.e1).toBe(1); expect(s.compteurs.brouillon).toBe(2); expect(s.compteurs.nonCommence).toBe(1);
    expect(s.valideurs[0]).toMatchObject({ role: 'final' });
    expect(messageRelance(s.valideurs[0])).toMatch(/AGEN \(en attente depuis 2 jours ouvrés\)/);
  });
});
