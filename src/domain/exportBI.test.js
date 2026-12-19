import { describe, it, expect } from 'vitest';
import { agenceReference } from './__fixtures__/agenceReference.js';
import { buildPeriodesPaie, amount } from './calculations.js';
import { lignesBudgetBI, classeurBI, dictionnaireBI, COLONNES_BI } from './exportBI.js';

const budget = () => {
  const a = agenceReference(); a.name = 'LAVAL'; a.periodesPaie = buildPeriodesPaie(); a.costHour = 18;
  a.employees = [{ name: 'Jean Dupont', qual: 'DEA', hours: 35 }, { name: 'Marie Durand', qual: 'AA', hours: 28 }];
  a.rex = { ...(a.rex || {}), Carburant: { mode: 'month', values: [1000, 1100, 1200, null, null, null, null, null, null, null, null, null] } };
  return { agence: 'LAVAL', statut: 'valide_pdg', data: { meta: { submittedVersion: 'v2' }, versions: { v2: a } } };
};

describe('Export BI', () => {
  const l = lignesBudgetBI(budget(), { region: 'Ouest' });
  it('toutes les colonnes, une unité et une source sur chaque ligne', () => {
    expect(l.length).toBeGreaterThan(600);
    l.forEach((x) => { COLONNES_BI.forEach(([k]) => expect(k in x).toBe(true)); expect(x.unite).toBeTruthy(); expect(x.source_table).toBeTruthy(); });
    expect(l[0]).toMatchObject({ agence: 'LAVAL', region: 'Ouest', statut: expect.any(String), version: 'V2', annee: 2027 });
  });
  it('le compte de résultat reprend le moteur SOMA mois par mois', () => {
    const a = budget().data.versions.v2;
    const ca = l.filter((x) => x.categorie === 'Compte de résultat' && x.indicateur === "Chiffre d'affaires");
    expect(ca).toHaveLength(12);
    expect(ca[2]).toMatchObject({ mois: 3, periode: '2027-03-01', unite: '€', nature: 'Calcul SOMA', source_table: 'bi_budget_valeurs' });
    expect(ca[2].valeur).toBeCloseTo(amount(a, "Chiffre d'affaires", 2), 2);
  });
  it('saisie brute : chemin exact dans la table budgets', () => {
    const c = l.find((x) => x.categorie === 'Saisies brutes' && x.indicateur === 'Carburant' && x.mois === 3);
    expect(c).toMatchObject({ valeur: 1200, unite: '€', nature: 'Saisie', source_table: 'budgets', source_champ: 'data → versions → v2 → rex → "Carburant" → values[2]' });
  });
  it('effectifs agrégés par qualification, aucun nom de salarié', () => {
    expect(l.find((x) => x.indicateur === 'ETP contrat · Auxiliaires (AA)').valeur).toBeCloseTo(0.8, 6);
    expect(JSON.stringify(l)).not.toMatch(/Dupont|Durand/);
  });
  it('classeur : Lisez-moi, Valeurs, Dictionnaire', () => {
    const c = classeurBI(l);
    expect(c.feuilles.map((f) => f.nom)).toEqual(['Lisez-moi', 'Valeurs', 'Dictionnaire']);
    expect(c.feuilles[1].lignes.length).toBe(l.length + 1);
    expect(dictionnaireBI(l).find((d) => d.indicateur === 'Carburant' && d.categorie === 'Saisies brutes').source_champ).toBe('data → versions → {version} → rex → "Carburant" → values[mois − 1]');
  });
});
