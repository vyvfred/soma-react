import { describe, it, expect } from 'vitest';
import { FAQ, FAQ_CG_SECTIONS, AIDE_ONGLET_Q, faqKeyForRole } from './faq.js';

describe('FAQ — mapping des rôles', () => {
  it('associe chaque rôle à la bonne clé FAQ', () => {
    expect(faqKeyForRole('rex')).toBe('rex');
    expect(faqKeyForRole('cg')).toBe('cg');
    expect(faqKeyForRole('admin')).toBe('admin');
    ['dr', 'df', 'dg', 'pdg'].forEach((r) => expect(faqKeyForRole(r)).toBe('valideur'));
    expect(faqKeyForRole('inconnu')).toBe('rex'); // repli
  });
});

describe('FAQ — intégrité des données', () => {
  it('chaque entrée est une paire [question, réponse] non vide', () => {
    for (const key of ['rex', 'cg', 'valideur', 'admin']) {
      expect(Array.isArray(FAQ[key])).toBe(true);
      expect(FAQ[key].length).toBeGreaterThan(0);
      for (const qa of FAQ[key]) {
        expect(typeof qa[0]).toBe('string');
        expect(qa[0].length).toBeGreaterThan(0);
        expect(typeof qa[1]).toBe('string');
        expect(qa[1].length).toBeGreaterThan(0);
      }
    }
  });

  it('effectifs de questions attendus par profil', () => {
    expect(FAQ.rex).toHaveLength(46); // + besoin et ressources jour par jour ; + jours fériés ; + HS des semaines à cheval ; + TXR modulé par mois ; + perspectives obligatoires ; + activité funéraire ; + deux agences ; + annuler / rétablir, seuil masse salariale, graphique CA mensuel ; + ordre de l'écran Présence, compteur des congés, + valeurs en orange (saisie du DR), parcours des profils (nov. 2026) : + versions, autres absences, calendrier, résultat d'exploitation, charges, masse salariale
    expect(FAQ.cg).toHaveLength(39); // + charge modifiée pour tout le réseau, budget soumis corrigé (déc. 2026)
    // // + détail du calcul de la masse salariale ; + % du CA par mois, + quotes-parts siège/régulation, + réimport du registre, calendrier scolaire, structures, IS et participation
    expect(FAQ.valideur).toHaveLength(24); // + revue CODIR (déc. 2026)
    // // + suivi des validations ; + saisir à la place d'un REX, + consolidation, agences non rattachées, résultat net, écrans du DF
    expect(FAQ.admin).toHaveLength(15); // administration repensée (déc. 2026)
    expect(FAQ.df).toHaveLength(8); // + présentation PDF (déc. 2026)
    // // directeur financier : consultation REX, détail MS, calcul MS, congés, MS non roulante, lecture seule
    expect(FAQ.commun).toHaveLength(7); // + installer SOMA, première connexion, nouvelle version, hors connexion (déc. 2026)
    // // mot de passe, statuts, contacts
  });

  it('chaque pastille « ? » mène à une question existante', () => {
    for (const [cle, map] of Object.entries(AIDE_ONGLET_Q)) {
      const extra = cle === 'valideur' ? FAQ_CG_SECTIONS.find((s) => s.t.includes('Suivre le réseau')).items : cle === 'admin' ? FAQ_CG_SECTIONS.find((s) => s.t.includes('Charges par agence')).items.slice(0, 1) : [];
      const questions = FAQ[cle].concat(extra).map((qa) => qa[0]);
      for (const [onglet, texte] of Object.entries(map)) {
        expect(questions.some((q) => q.includes(texte)), cle + ' / ' + onglet + ' → ' + texte).toBe(true);
      }
    }
  });
});
