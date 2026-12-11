import { describe, it, expect } from 'vitest';
import {
  newValidation, ensureValidation, appliquerDecision, etageComplet,
  validateursEtage, enAttenteDe, decisionLabel, ajouterCommentaire
} from './validationEngine.js';

describe('moteur de validation — structure', () => {
  it('newValidation démarre à l’étage 1, en cours', () => {
    const v = newValidation();
    expect(v.etage).toBe(1);
    expect(v.statut).toBe('en_cours');
  });

  it('ensureValidation répare une structure incomplète', () => {
    const v = ensureValidation({});
    expect(v.etage).toBe(1);
    expect(v.decisions).toHaveProperty('dr');
    expect(v.historique).toEqual([]);
  });

  it('validateursEtage renvoie les rôles attendus par étage', () => {
    expect(validateursEtage(1)).toEqual(['dr']);
    expect(validateursEtage(2)).toEqual(['cg', 'df']);
    expect(validateursEtage(3)).toEqual(['dg', 'pdg']);
  });
});

describe('moteur de validation — transitions', () => {
  it('commentaire obligatoire', () => {
    const r = appliquerDecision(newValidation(), 'dr', 'valide', '  ', 'DR');
    expect(r.ok).toBe(false);
  });

  it('un rôle hors circuit est refusé', () => {
    expect(appliquerDecision(newValidation(), 'rex', 'valide', 'ok', 'X').ok).toBe(false);
  });
  it('circuit en parallèle : chacun donne son avis dans n’importe quel ordre, sans clore le budget', () => {
    let v = newValidation();
    let r = appliquerDecision(v, 'dg', 'valide', 'Avis DG', 'Jérôme');
    expect(r.ok).toBe(true); expect(r.definitif).toBeFalsy(); expect(r.validation.statut).toBe('en_cours');
    r = appliquerDecision(r.validation, 'cg', 'valide', 'Avis CG', 'Florent');
    expect(r.ok).toBe(true); expect(r.validation.statut).toBe('en_cours');
    expect(r.validation.decisions.dr).toBe(null); // le DR n'a pas encore donné son avis : rien ne bloque
  });
  it('un signataire valide définitivement en son nom, même sans les autres avis', () => {
    const r = appliquerDecision(newValidation(), 'df', 'valide', 'OK pour moi', 'Bruno', { signataire: true });
    expect(r.definitif).toBe(true); expect(r.validation.statut).toBe('valide');
    const d = r.validation.historique.find((h) => h.type === 'decision');
    expect(d.definitive).toBe(true); expect(d.codir).toBeFalsy();
  });
  it('validation au nom du CODIR : commentaire commun et/ou individuel', () => {
    expect(appliquerDecision(newValidation(), 'dg', 'valide', '', 'Michael', { signataire: true, codir: true, commentaireCodir: '' }).ok).toBe(false);
    const r = appliquerDecision(newValidation(), 'dg', 'valide', '', 'Michael', { signataire: true, codir: true, commentaireCodir: 'Validé en CODIR du 11/12' });
    expect(r.ok).toBe(true); expect(r.definitif).toBe(true);
    const d = r.validation.historique.find((h) => h.type === 'decision');
    expect(d.codir).toBe(true); expect(d.commentaireCodir).toBe('Validé en CODIR du 11/12');
    const r2 = appliquerDecision(newValidation(), 'dg', 'valide', 'Mon avis', 'Michael', { signataire: true, codir: true, commentaireCodir: 'Position CODIR' });
    const d2 = r2.validation.historique.find((h) => h.type === 'decision');
    expect([d2.commentaire, d2.commentaireCodir]).toEqual(['Mon avis', 'Position CODIR']);
  });
  it('« au nom du CODIR » sans être signataire : simple avis', () => {
    const r = appliquerDecision(newValidation(), 'pdg', 'valide', 'ok', 'JC', { codir: true, commentaireCodir: 'x' });
    expect(r.definitif).toBeFalsy(); expect(r.validation.statut).toBe('en_cours');
  });
  it('plus aucune décision une fois validé définitivement ; commentaire libre possible', () => {
    const v = appliquerDecision(newValidation(), 'df', 'valide', 'ok', 'Bruno', { signataire: true }).validation;
    expect(appliquerDecision(v, 'dr', 'refuse', 'non', 'DR').ok).toBe(false);
    const c = ajouterCommentaire(v, 'pdg', 'Bien noté', 'JC');
    expect(c.ok).toBe(true); expect(c.validation.historique.pop()).toMatchObject({ type: 'commentaire', role: 'pdg', commentaire: 'Bien noté' });
    expect(ajouterCommentaire(v, 'dg', '  ', 'X').ok).toBe(false);
  });
  it('un refus renvoie au REX et réinitialise les décisions', () => {
    let v = appliquerDecision(newValidation(), 'dr', 'valide', 'ok', 'DR').validation;
    v = appliquerDecision(v, 'cg', 'valide', 'ok', 'CG').validation;
    const r = appliquerDecision(v, 'df', 'refuse', 'CA irréaliste', 'DF');
    expect(r.refus).toBe(true);
    expect(r.validation.statut).toBe('refuse');
    expect(r.validation.etage).toBe(1);
    expect(r.validation.decisions.dr).toBeNull();
    expect(r.validation.historique.some((h) => h.type === 'refus')).toBe(true);
  });
});

describe('enAttenteDe', () => {
  it('vrai pour chaque valideur tant qu’il n’a pas donné son avis', () => {
    expect(['dr', 'cg', 'df', 'dg', 'pdg'].every((r) => enAttenteDe(newValidation(), r))).toBe(true);
  });
  it('faux après son avis, toujours vrai pour un signataire tant que le budget n’est pas validé', () => {
    const v = appliquerDecision(newValidation(), 'dg', 'valide', 'ok', 'Jérôme').validation;
    expect(enAttenteDe(v, 'dg')).toBe(false);
    expect(enAttenteDe(v, 'dg', true)).toBe(true);
    const f = appliquerDecision(v, 'df', 'valide', 'ok', 'Bruno', { signataire: true }).validation;
    expect(enAttenteDe(f, 'df', true)).toBe(false);
  });
});

describe('decisionLabel', () => {
  it('libellés lisibles', () => {
    expect(decisionLabel('valide')).toBe('Validé');
    expect(decisionLabel('refuse')).toBe('Refusé');
    expect(decisionLabel('complement')).toBe('Complément demandé');
  });
});
