// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { expect, it } from 'vitest';
import { assignCip } from '../../src/core/cip';
import { readMolfile } from '../../src/core/molfile';
import { buildScene, LIGHT } from '../../src/draw/scene';
import { chem, entries, hasSuite, MOLECULES } from './helpers';

it('analyse chaque molécule courante en moins de 150 ms', () => {
  const t = Object.entries(MOLECULES).map(([n, s]) => {
    const m = chem.fromSmiles(s);
    const t0 = performance.now();
    assignCip(m);
    return [n, performance.now() - t0] as const;
  }).sort((a, b) => b[1] - a[1]);
  console.log('courantes', t.slice(0, 5).map(([n, x]) => `${n} ${x.toFixed(1)} ms`).join(', '));
  expect(t[0][1]).toBeLessThan(150);
});
it.skipIf(!hasSuite)('mesure les cas extrêmes de la suite', () => {
  const t = entries.map((e) => {
    const m = readMolfile(e.mol);
    const t0 = performance.now();
    assignCip(m);
    return [e.id, performance.now() - t0] as const;
  }).sort((a, b) => b[1] - a[1]);
  console.log('suite', t.slice(0, 8).map(([n, x]) => `${n} ${x.toFixed(0)} ms`).join(', '));
  expect(t[0][1]).toBeLessThan(10_000);
}, 60_000);
it('dessine 400 atomes en moins de 50 ms', () => {
  const m = chem.fromSmiles('C'.repeat(400));
  const t0 = performance.now();
  buildScene(m, { color: LIGHT, terminal: false, mode: 'skeletal' as const });
  expect(performance.now() - t0).toBeLessThan(50);
});
