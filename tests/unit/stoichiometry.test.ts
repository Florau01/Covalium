// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { molarMass, parseFormula, usualFormulas } from '../../src/core/formula';
import { balance, checkBalance, newReagent, parseReagents, quantities, type Reagent, report, type Role } from '../../src/core/stoichiometry';

const obj = (s: string) => { const c = parseFormula(s); return c && { ...Object.fromEntries(c.atoms), q: c.charge }; };

describe('lecture des formules', () => {
  it.each([
    ['H2O', { H: 2, O: 1, q: 0 }], ['C7H6O3', { C: 7, H: 6, O: 3, q: 0 }], ['Ca(OH)2', { Ca: 1, O: 2, H: 2, q: 0 }], ['CuSO4·5H2O', { Cu: 1, S: 1, O: 9, H: 10, q: 0 }],
    ['K4[Fe(CN)6]', { K: 4, Fe: 1, C: 6, N: 6, q: 0 }], ['SO4^2-', { S: 1, O: 4, q: -2 }], ['Na+', { Na: 1, q: 1 }], ['CO', { C: 1, O: 1, q: 0 }], ['Co', { Co: 1, q: 0 }], ['C₂H₆O', { C: 2, H: 6, O: 1, q: 0 }], ['MnO4-', { Mn: 1, O: 4, q: -1 }], ['Fe^3+', { Fe: 1, q: 3 }],
  ])('%s', (s, want) => expect(obj(s)).toEqual(want));
  it.each(['', 'h2o', 'Xx2', 'C(', 'C)', '()', '2', 'C0', 'H2O)', '<b>', '(((((((C)))))))'])('refuse « %s »', (s) => expect(parseFormula(s)).toBeNull());
  it('l’écriture d’usage garde la composition', () => {
    for (const [hill, usual] of usualFormulas) expect(obj(usual), usual).toEqual(obj(hill));
  });
  it('masses molaires', () => {
    for (const [s, m] of [['C9H8O4', 180.16], ['CuSO4·5H2O', 249.68], ['NaOH', 40.0], ['KMnO4', 158.03]] as const) expect(molarMass(parseFormula(s)!)).toBeCloseTo(m, 1);
  });
});

// Synthèse de l'aspirine, telle qu'en TP : 5,00 g d'acide salicylique et 7,0 mL d'anhydride acétique.
const aspirin = (): Reagent[] => [
  newReagent(1, { name: 'acide salicylique', formula: 'C7H6O3', given: 'mass', value: 5 }),
  newReagent(2, { name: 'anhydride acétique', formula: 'C4H6O3', given: 'volume', value: 7, density: 1.081 }),
  newReagent(3, { name: 'aspirine', role: 'product', formula: 'C9H8O4', given: 'mass', value: 5.2 }),
  newReagent(4, { name: 'acide acétique', role: 'product', formula: 'C2H4O2' }),
];

describe('quantités de matière', () => {
  it('synthèse de l’aspirine', () => {
    const r = report(aspirin());
    expect(r.lines[0].amount).toBeCloseTo(36.2, 1);
    expect(r.lines[1].mass).toBeCloseTo(7.567, 3);
    expect(r.lines[1].amount).toBeCloseTo(74.12, 1);
    expect(r.lines.map((l) => l.limiting)).toEqual([true, false, false, false]);
    expect(r.lines[1].equivalents).toBeCloseTo(2.05, 2);
    expect(r.lines[2].expected!.mass).toBeCloseTo(6.522, 2);
    expect(r.lines[2].yield).toBeCloseTo(79.7, 1);
    expect(r.balance).toBe('balanced');
  });
  it('solution : n = C·V, dans les deux sens', () => {
    const s = newReagent(1, { formula: 'NaOH', concentration: 0.1, given: 'volume', value: 25 });
    expect(quantities(s).amount).toBeCloseTo(2.5);
    expect(quantities(s).mass).toBeCloseTo(0.1, 3);
    expect(quantities({ ...s, given: 'amount', value: 5 }).volume).toBeCloseTo(50);
  });
  it('pureté : on pèse plus pour la même quantité', () => {
    const s = newReagent(1, { formula: 'H2SO4', density: 1.84, purity: 96, given: 'volume', value: 10 });
    expect(quantities(s).amount).toBeCloseTo((10 * 1.84 * 0.96 * 1000) / 98.07, 0);
    const back = quantities({ ...s, given: 'amount', value: quantities(s).amount });
    expect(back.volume).toBeCloseTo(10, 6);
    expect(back.mass).toBeCloseTo(18.4, 6);
  });
  it('saisir n’importe laquelle des trois grandeurs redonne les deux autres', () => {
    const base = newReagent(1, { formula: 'C2H6O', density: 0.79, purity: 95, given: 'mass', value: 12 });
    const q = quantities(base);
    for (const g of ['mass', 'volume', 'amount'] as const) {
      const r = quantities({ ...base, given: g, value: q[g] });
      for (const k of ['mass', 'volume', 'amount'] as const) expect(r[k]).toBeCloseTo(q[k]!, 9);
    }
  });
  it('n’invente pas d’avancement s’il manque une quantité', () => {
    const l = aspirin();
    const r = report([l[0], { ...l[1], value: null }, l[2]]);
    expect(r.extent).toBeNull();
    expect(r.missing).toBe(1);
    expect(r.lines[2].yield).toBeNull();
  });
  it('valeurs absurdes : aucune division par zéro', () => {
    for (const v of [0, -1, NaN, Infinity]) {
      const r = report([newReagent(1, { formula: 'H2O', value: v, density: v, purity: v, coefficient: v }), newReagent(2, { role: 'product', formula: 'H2O', value: v })]);
      for (const l of r.lines) for (const x of [l.mass, l.volume, l.amount, l.yield]) if (x !== null) expect(Number.isFinite(x)).toBe(true);
    }
  });
});

describe('équilibrage', () => {
  const eq = (text: string): Reagent[] => {
    const [a, b] = text.split('=');
    const side = (t: string, role: Role, k: number) => t.split(' + ').map((f, i) => newReagent(k + i, { formula: f.trim(), role }));
    return [...side(a, 'reactant', 1), ...side(b, 'product', 50)];
  };
  it.each([
    ['H2 + O2 = H2O', [2, 1, 2]], ['CH4 + O2 = CO2 + H2O', [1, 2, 1, 2]], ['C6H12O6 + O2 = CO2 + H2O', [1, 6, 6, 6]], ['Fe + O2 = Fe2O3', [4, 3, 2]],
    ['MnO4^- + Fe^2+ + H^+ = Mn^2+ + Fe^3+ + H2O', [1, 5, 8, 1, 5, 4]], ['K2Cr2O7 + HCl = KCl + CrCl3 + Cl2 + H2O', [1, 14, 2, 2, 3, 7]], ['C2H6O + CrO3 + H2SO4 = C2H4O2 + Cr2S3O12 + H2O', [3, 4, 6, 3, 2, 9]],
  ])('%s', (t, want) => {
    const list = eq(t);
    const s = balance(list)!;
    expect(list.map((r) => s.get(r.id))).toEqual(want);
    expect(checkBalance(list.map((r) => ({ ...r, coefficient: s.get(r.id)! })))).toBe('balanced');
  });
  it('refuse l’impossible et l’indéterminé', () => {
    expect(balance(eq('H2 = O2'))).toBeNull();
    expect(balance(eq('C + O2 + H2 = CO + CO2 + H2O'))).toBeNull();
    expect(checkBalance(eq('H2 + O2 = H2O'))).toBe('unbalanced');
    expect(checkBalance(eq('H2 + O2 = zzz'))).toBe('unknown');
  });
});

describe('fichiers', () => {
  it('relit ce qu’il écrit, refuse le reste', () => {
    const l = aspirin();
    expect(parseReagents(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(parseReagents(undefined)).toEqual([]);
    for (const b of [3, [null], [{}], [{ ...l[0], role: 'x' }], [{ ...l[0], value: '5' }], [{ ...l[0], value: -1 }], [l[0], l[0]], Array(99).fill(l[0]), [{ ...l[0], name: 4 }]]) expect(() => parseReagents(b)).toThrow('abîmé');
  });
});
