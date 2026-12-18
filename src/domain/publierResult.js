// Publication du budget dans RESULT (déc. 2026) — l'outil de suivi mensuel du contrôle de gestion.
// SOMA reste le seul moteur : on envoie, pour chaque entité et chaque mois, les lignes du compte de résultat
// telles que SOMA les calcule (CA et charges de personnel issus du moteur, quotes-parts siège et régulation
// comprises dans le personnel, comme dans le compte de résultat de SOMA). RESULT recalcule les sous-totaux
// et un contrôle vérifie qu'il retombe sur le résultat net de SOMA.
import { sig, manual, amount, avecCacheMoteur, STRUCTURES, partRoulant, estRoulantPart } from './calculations.js';
import { teamInsight } from './teamInsight.js';
import { entite } from './consolideSIG.js';

// Libellé SOMA -> code de ligne RESULT (lignes saisies uniquement ; les sous-totaux sont recalculés par RESULT)
export const LIGNES_RESULT = [
  ["Achats Matières premières et sous traitance", 'ACHATS'],
  ['Variations stock marchandises et autres approvisionnements', 'VAR_STOCK'],
  ['Electricité - eau - chauffage', 'ENERGIE'], ['Matériels ambulances', 'MAT_AMB'], ['Carburant', 'CARBURANT'],
  ['Entretiens petits équipements', 'PETIT_EQ'], ['Fourniture bureau - vêtements', 'FOURNITURES'], ['Sous traitance', 'SOUS_TRAIT'],
  ['Crédit bail et location véhicules', 'CREDIT_BAIL'], ['Location téléphonie - informatique - mobilité', 'LOC_INFO'],
  ['Location immobilières et charges locatives', 'LOC_IMMO'], ['Entretiens véhicules - batîment', 'ENTRETIEN'],
  ['Maintenance informatique', 'MAINT_INFO'], ['Assurance', 'ASSURANCE'], ['Formation - documentation', 'FORMATION'],
  ['Honoraires et prestations de services', 'HONORAIRES'], ['Publicité - cadeaux', 'PUB'],
  ['Frais de déplacement - missions réceptions', 'DEPLACEMENTS'], ['Péages', 'PEAGES'], ['Affranchissement', 'AFFRANCH'],
  ['Téléphonie - internet', 'TELEPHONIE'], ['Frais bancaires et cotisations', 'FRAIS_BANC'],
  ["Subventions d'exploitation", 'SUBV'], ['Impôts, taxes et versements assimilés', 'IMPOTS'],
  ['Reprises s/ charges et transferts', 'REPRISES'], ['Autres produits', 'AUTRES_PROD'],
  ['Dotations amortissements et provisions', 'DOTATIONS'], ['Autres charges', 'AUTRES_CH'],
  ['Produits financiers', 'PROD_FIN'], ['Charges financières', 'CH_FIN'],
  ['Produits exceptionnels', 'PROD_EXC'], ['Charges exceptionnelles', 'CH_EXC'],
  ['Participation aux bénéfices', 'PARTICIPATION']
];

// Résultat net recalculé à la façon de RESULT (même formule que result/src/domain/lignes.js)
export function resultatNetResult(v) {
  const g = (c) => v[c] || 0;
  const ace = ['ENERGIE', 'MAT_AMB', 'CARBURANT', 'PETIT_EQ', 'FOURNITURES', 'SOUS_TRAIT', 'CREDIT_BAIL', 'LOC_INFO', 'LOC_IMMO',
    'ENTRETIEN', 'MAINT_INFO', 'ASSURANCE', 'FORMATION', 'HONORAIRES', 'PUB', 'DEPLACEMENTS', 'PEAGES', 'AFFRANCH', 'TELEPHONIE', 'FRAIS_BANC']
    .reduce((s, c) => s + g(c), 0);
  const ebe = g('CA') - g('ACHATS') - g('VAR_STOCK') - ace + g('SUBV') - g('IMPOTS') - g('PERSONNEL');
  const rex = ebe + g('REPRISES') + g('AUTRES_PROD') - g('DOTATIONS') - g('AUTRES_CH');
  return rex + g('PROD_FIN') - g('CH_FIN') + g('PROD_EXC') - g('CH_EXC') - g('IS') - g('PARTICIPATION');
}

// Lignes de compte de résultat d'une entité, mois par mois : [{ mois: 1..12, valeurs: { CODE: montant }, rnSoma }]
export function moisEntite(a) {
  const res = [];
  for (let m = 0; m < 12; m++) {
    const sg = sig(a, m);
    const valeurs = { CA: sg["Chiffre d'affaires"] || 0, PERSONNEL: sg['Charges de personnel'] || 0 };
    LIGNES_RESULT.forEach(([lib, code]) => { valeurs[code] = manual(a, lib, m) || 0; });
    // Impôt : montant saisi, ou taux automatique (Taxi Plus) — comme le compte de résultat de SOMA
    valeurs.IS = amount(a, 'Impôt sur les sociétés', m) || 0;
    res.push({ mois: m + 1, valeurs, rnSoma: sg['RESULTAT NET'] || 0 });
  }
  return res;
}

// Taille de l'agence en ETP : roulants moyens sur l'année (écran Équipe) + non-roulants
// (nombre saisi par le CG dans Données agences, sinon les non-roulants de l'équipe)
export function etpEntite(a) {
  const roulants = teamInsight(a).etpTotal;
  const saisi = a.etpNR === null || a.etpNR === undefined || a.etpNR === '' ? null : Math.max(0, +a.etpNR || 0);
  const equipe = (a.employees || []).filter((e) => (1 - partRoulant(e)) > 0 && !estRoulantPart(e))
    .reduce((s, e) => s + ((+e.hours || 0) / 35) * (1 - partRoulant(e)), 0);
  return { roulants: Math.round(roulants * 10) / 10, nonRoulants: Math.round((saisi !== null ? saisi : equipe) * 10) / 10 };
}

// map : { NOM_SOMA: { statut, data } } (loadNetworkBudgets) ; codes : { NOM_SOMA: code RESULT }
// Renvoie les montants à envoyer et les contrôles.
export function preparerPublication(map, codes, annee) {
  return avecCacheMoteur(() => {
    const valeurs = [], ecarts = [], entites = [], absentes = [], erreurs = [], tailles = [];
    Object.keys(map).sort().forEach((nom) => {
      const code = codes[nom];
      if (!code) { absentes.push(nom); return; }
      let a = null;
      try { a = entite(nom, map[nom].data); } catch (e) { erreurs.push(nom); return; }
      if (!a) return;
      let rnAn = 0, rnSomaAn = 0;
      moisEntite(a).forEach(({ mois, valeurs: v, rnSoma }) => {
        Object.entries(v).forEach(([l, montant]) => valeurs.push({ e: code, a: annee, m: mois, n: 'budget', l, v: Math.round(montant * 100) / 100 }));
        rnAn += resultatNetResult(v); rnSomaAn += rnSoma;
      });
      if (Math.abs(rnAn - rnSomaAn) > 2) ecarts.push({ nom, rnSoma: rnSomaAn, rnResult: rnAn });
      entites.push({ nom, code, statut: map[nom].statut, structure: STRUCTURES.includes(nom) });
      if (!STRUCTURES.includes(nom)) { const t = etpEntite(a); tailles.push({ entite: code, annee, etp_roulants: t.roulants, etp_non_roulants: t.nonRoulants }); }
    });
    return { valeurs, ecarts, entites, absentes, erreurs, tailles };
  });
}
