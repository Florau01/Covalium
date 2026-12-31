// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { graphOf } from '../../src/core/molecule';
import { rotorBonds, rotorOf } from '../../src/core/projection';
import { length, minus, unit, dot } from '../../src/core/space';
import { Uff } from '../../src/worker/uff';
import { chem } from './helpers';
import references from './uff.json';

describe('champ de force UFF', () => {
  // Énergies de RDKit 2026.09.3 sur les mêmes coordonnées, en kcal/mol.
  it.each(references.map((r) => [r.s, r] as const))('%s : même énergie que RDKit', (_, r) => {
    const u = new Uff(r.atoms.map((el, i) => ({ el, x: r.at[i][0], y: r.at[i][1], z: r.at[i][2] })), r.bonds.map(([a, b, order]) => ({ a, b, order })));
    expect(u.energy()).toBeCloseTo(r.energy, 1);
    u.minimise(4000, 0.01);
    expect(Math.abs(u.energy() - r.relaxed)).toBeLessThan(0.15);
  });
  it.each(['CC(c1ccccc1)[Mg]Br', 'CC(c1ccccc1)B(O)O', 'CC([SeH])c1ccccc1', 'CCCC[Li]', 'CC[Sn](C)(C)C', 'CC(C)[Zn]CC', 'CCC[Ge](C)(C)C', 'CC[Al](CC)CC'])('%s : la courbe d’énergie se calcule', async (s) => {
    const m = chem.fromSmiles(s);
    const g = graphOf(m);
    const i = rotorBonds(m)[0];
    const r = rotorOf(m, i, g.ends[i][0])!;
    const id = (x: { atom: number | null }) => (x.atom === null ? null : m.atoms[x.atom].id);
    const points = await chem.scan({ mol: m, a: m.atoms[r.front].id, b: m.atoms[r.back].id, front: id(r.a[0]), back: id(r.b[0]), step: 30 });
    expect(points).toHaveLength(12);
    const e = points.map((p) => p.energy);
    expect(Math.min(...e)).toBe(0);
    expect(Math.max(...e)).toBeGreaterThan(3);
    expect(Math.max(...e)).toBeLessThan(120);
  });
  it('un organomagnésien a une liaison C–Mg d’environ 2,1 Å et un magnésium linéaire', async () => {
    const m = chem.fromSmiles('CC[Mg]Br');
    const a = (await chem.model3d(m)).atoms;
    const mg = a.findIndex((x) => x.el === 'Mg');
    const br = a.findIndex((x) => x.el === 'Br');
    const c = a.filter((x) => x.el === 'C').sort((p, q) => length(minus(p, a[mg])) - length(minus(q, a[mg])))[0];
    expect(length(minus(c, a[mg]))).toBeGreaterThan(1.95);
    expect(length(minus(c, a[mg]))).toBeLessThan(2.25);
    expect(dot(unit(minus(c, a[mg])), unit(minus(a[br], a[mg])))).toBeLessThan(-0.95);
  });
});
