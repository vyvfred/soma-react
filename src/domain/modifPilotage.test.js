import { describe, it, expect } from 'vitest';
import { cheminsModifies, reporterToutesVersions, tracerModifPilotage, derniereModifPilotage } from './modifPilotage.js';
import { buildBudgetData } from './budgetMapper.js';
import { journalBudget } from './suiviValidation.js';

const v = (x) => JSON.parse(JSON.stringify(x));
const base = { targetTXR: 60, employees: [{ name: 'A', h: 35 }, { name: 'B', h: 35 }], rex: { 'Loyers': { annual: 1000 }, 'Assurances': { annual: 500 } } };

describe('modification d\'un budget soumis par le CG / la DF', () => {
  it('repère les changements au plus fin', () => {
    const apres = v(base); apres.employees[1].h = 30; apres.rex.Loyers.annual = 1200;
    expect(cheminsModifies(base, apres)).toEqual([['employees', 1, 'h'], ['rex', 'Loyers', 'annual']]);
  });
  it('reporte chaque changement dans toutes les versions, même différentes', () => {
    const versions = { v1: v(base), v2: { ...v(base), targetTXR: 58 }, v3: {} };
    versions.v2.rex.Loyers.annual = 900; // scénario différent du REX : écrasé (choix « toutes les versions »)
    const apres = v(base); apres.rex.Loyers.annual = 1200; apres.employees.push({ name: 'C', h: 20 });
    versions.v1 = apres;
    const rub = reporterToutesVersions(versions, 'v1', base, apres);
    expect(rub.sort()).toEqual(['employees', 'rex']);
    expect(versions.v2.rex.Loyers.annual).toBe(1200);
    expect(versions.v2.employees.length).toBe(3);
    expect(versions.v2.targetTXR).toBe(58); // non touché par le CG : conservé
    expect(versions.v3).toEqual({}); // version vide : laissée vide
  });
  it('trace une seule ligne par personne et par jour', () => {
    let val = { historique: [{ type: 'soumission', date: '2026-12-01T08:00:00Z', version: 'v1' }] };
    val = tracerModifPilotage(val, { par: 'Florent', role: 'cg', version: 'v1', rubriques: ['rex'], date: '2026-12-11T09:00:00Z' });
    val = tracerModifPilotage(val, { par: 'Florent', role: 'cg', version: 'v1', rubriques: ['employees'], date: '2026-12-11T10:00:00Z' });
    expect(val.historique.length).toBe(2);
    expect(val.historique[1].rubriques).toEqual(['charges', 'équipe']);
    expect(derniereModifPilotage(val).par).toBe('Florent');
    expect(journalBudget({ statut: 'soumis', data: { validation: val } }).some((e) => e.type === 'modif' && /contrôle de gestion/.test(e.lib))).toBe(true);
    val.historique.push({ type: 'resoumission', date: '2026-12-12T08:00:00Z', version: 'v1' });
    expect(derniereModifPilotage(val)).toBe(null);
  });
  it('enregistrement : versions mises à jour, journal complété, statut non touché', () => {
    const existant = { versions: { v1: v(base), v2: v(base) }, meta: { activeVersion: 'v1', submittedVersion: 'v1' }, validation: { etape: 2, historique: [{ type: 'soumission', date: '2026-12-01', version: 'v1' }] } };
    const apres = v(base); apres.rex.Assurances.annual = 650;
    const out = buildBudgetData(v(existant), 'v1', existant.meta, apres, v(base), null, true, { par: 'Florent', role: 'cg' });
    expect(out.versions.v2.rex.Assurances.annual).toBe(650);
    expect(out.validation.etape).toBe(2);
    expect(out.validation.historique.pop().type).toBe('modif_cg');
    expect('statut' in out).toBe(false);
    const sans = buildBudgetData(v(existant), 'v1', existant.meta, apres, v(base), null, false, null);
    expect(sans.versions.v2.rex.Assurances.annual).toBe(500);
  });
});
