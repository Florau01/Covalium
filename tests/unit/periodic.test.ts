// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PERIODIC } from '../../src/core/periodic';

const independent = new URL('../fixtures/elements-fr.txt', import.meta.url);
it.skipIf(!existsSync(independent))('symboles, noms, groupes et périodes conformes à une liste indépendante', () => {
  const lines = readFileSync(independent, 'utf8').trim().split('\n');
  expect(PERIODIC).toHaveLength(118);
  lines.forEach((l, i) => {
    const [symbol, name, group, period] = l.split(' ');
    const c = PERIODIC[i];
    expect([c.z, c.symbol, c.name, String(c.period)]).toEqual([i + 1, symbol, name.toLowerCase(), period]);
    if (group !== '-') expect(String(c.group), l).toBe(group);
  });
});
it('chaque case de la grille ne contient qu’un élément', () => {
  expect(new Set(PERIODIC.map((c) => `${c.row}-${c.column}`)).size).toBe(118);
  const count = (b: string) => PERIODIC.filter((c) => c.block === b).length;
  expect([count('s'), count('p'), count('d'), count('f')]).toEqual([14, 36, 40, 28]);
});
