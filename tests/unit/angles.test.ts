// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { EMPTY, graphOf, type Molecule } from '../../src/core/molecule';
import { addChain, addRing } from '../../src/draw/edit';
import { attachGroup, dropGroup, GROUP_FAMILIES } from '../../src/draw/groups';

/** Angles entre liaisons voisines autour d'un atome, en degrés, du plus petit au plus grand. */
function angles(m: Molecule, i: number): number[] {
  const g = graphOf(m);
  const a = m.atoms[i];
  const d = g.neighbors[i].map((n) => (Math.atan2(m.atoms[n.atom].y - a.y, m.atoms[n.atom].x - a.x) * 180) / Math.PI).sort((p, q) => p - q);
  return d.map((x, k) => Math.round((d[(k + 1) % d.length] - x + 360) % 360)).sort((p, q) => p - q);
}
const chain = (n: number) => addChain(EMPTY, { x: 0, y: 0 }, { x: n * Math.cos(Math.PI / 6), y: 0 }).mol;

describe('angles des dessins', () => {
  it.each([3, 4, 5, 6, 7, 8])('un cycle à %i posé au bout d’une chaîne partage l’angle extérieur en deux', (n) => {
    const m0 = chain(2);
    const end = m0.atoms.at(-1)!.id;
    const m = addRing(m0, { kind: 'atom', id: end }, n, false);
    const inside = Math.round(180 - 360 / n);
    const got = angles(m, graphOf(m).atomIndex.get(end)!);
    const outside = (360 - inside) / 2;
    [inside, outside, outside].sort((a, b) => a - b).forEach((x, k) => expect(Math.abs(got[k] - x)).toBeLessThanOrEqual(1));
  });
  it('phényle greffé : 120° partout, sur chaque atome d’une chaîne', () => {
    const base = chain(5);
    for (const a of base.atoms) {
      const m = attachGroup(base, a.id, 'Ph');
      const g = graphOf(m);
      m.atoms.forEach((_, i) => { if (g.neighbors[i].length === 3) expect(angles(m, i)).toEqual([120, 120, 120]); });
    }
  });
  it('aucun groupe ne crée d’angle inférieur à 90° ni d’atomes superposés', () => {
    for (const key of GROUP_FAMILIES.flatMap((f) => f.list.map((x) => x.key))) {
      const bases = [chain(1), chain(4), addRing(EMPTY, { kind: 'point', at: { x: 0, y: 0 } }, 6, true), dropGroup(EMPTY, { x: 0, y: 0 }, 'iPr')];
      for (const base of bases) {
        for (const a of base.atoms) {
          const m = attachGroup(base, a.id, key);
          const g = graphOf(m);
          // Les petits cycles du groupe ont leurs propres angles : 60°, ou 72° entre deux bras hors d'un cycle à cinq.
          const small = (i: number) => (g.neighbors[i].some((x) => g.ringSize[x.bond] === 3) ? 59 : g.neighbors[i].length > 3 && g.neighbors[i].some((x) => g.ringBond[x.bond]) ? 50 : 89);
          m.atoms.forEach((p, i) => {
            // Une quatrième liaison sur un atome déjà à 120° ne peut que couper un angle en deux.
            const floor = p.id === a.id && graphOf(m).neighbors[i].length > 3 ? 59 : small(i);
            if (graphOf(m).neighbors[i].length > 1) expect(angles(m, i)[0], `${key} sur ${a.id}`).toBeGreaterThanOrEqual(floor);
            m.atoms.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y), `${key} sur ${a.id}`).toBeGreaterThan(0.45));
          });
        }
      }
    }
  });
});
