// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import raw from '../../src/data/bibliotheque.json';
import { assignCip } from '../../src/core/cip';
import { type RawCard, readLibrary } from '../../src/core/library';
import { type Bond, graphOf, type Molecule } from '../../src/core/molecule';
import { conformation, cram, fischerOf, invertCentre, rotorBonds, rotorOf, spoke, wrap } from '../../src/core/projection';
import { torsion, v3 } from '../../src/core/space';
import { chem, MOLECULES } from './helpers';

const cards = readLibrary(raw as unknown as RawCard[]);
const rs = (m: Molecule) => new Map(assignCip(m).labels.flatMap((l) => (l.unit.kind === 'TH' ? [[m.atoms[l.unit.focus].id, l.descriptor] as const] : [])));
const pool: [string, Molecule][] = [...Object.entries(MOLECULES).map(([k, s]) => [k, chem.fromSmiles(s)] as [string, Molecule]), ...cards.map((c) => [c.name, c.molecule] as [string, Molecule])];
type Place = { from: number; atom: number | null; x: number; y: number; stereo: Bond['stereo'] };
/** Redessine les centres `centres` à plat aux places données, hydrogènes implicites compris, et renvoie les R/S relus. */
function redraw(m: Molecule, spots: ReadonlyMap<number, { x: number; y: number }>, places: readonly Place[]): Map<number, string> {
  const g = graphOf(m);
  const at = new Map(spots);
  const mark = new Map<string, Bond['stereo']>();
  const centres = new Set(places.map((p) => p.from));
  for (const p of places) if (p.atom !== null) { if (!at.has(p.atom)) at.set(p.atom, p); mark.set(`${p.from}-${p.atom}`, p.stereo); }
  let next = m.nextId;
  const extra = places.filter((p) => p.atom === null).map((p) => ({ ...p, id: next++, bond: next++ }));
  const flat: Molecule = {
    atoms: [...m.atoms.map((a, i) => ({ ...a, ...(at.has(i) ? { x: at.get(i)!.x, y: at.get(i)!.y } : { x: a.x + 100, y: a.y + 100 }), hydrogens: centres.has(i) ? 0 : a.hydrogens })), ...extra.map((e) => ({ id: e.id, el: 'H', x: e.x, y: e.y, charge: 0, isotope: 0, hydrogens: null }))],
    bonds: [
      ...m.bonds.map((b): Bond => {
        const [p, q] = [g.atomIndex.get(b.a)!, g.atomIndex.get(b.b)!];
        for (const [c, s] of [[p, q], [q, p]]) if (mark.has(`${c}-${s}`)) return { ...b, a: m.atoms[c].id, b: m.atoms[s].id, stereo: mark.get(`${c}-${s}`)! };
        return centres.has(p) || centres.has(q) ? { ...b, stereo: 'none' } : b;
      }),
      ...extra.map((e): Bond => ({ id: e.bond, a: m.atoms[e.from].id, b: e.id, order: 1, stereo: e.stereo })),
    ],
    nextId: next,
  };
  return rs(flat);
}
const text = (s: string) => { const f = fischerOf(chem.fromSmiles(s))!; return [f.top.label, ...f.rungs.map((r) => (r.kind === 'carbonyl' ? '=O' : `${r.left.label}|${r.right.label}`)), f.bottom.label]; };

describe('Fischer', () => {
  it.each([
    ['L-alanine', 'C[C@H](N)C(=O)O', ['COOH', 'NH2|H', 'CH3']],
    ['D-glycéraldéhyde', 'OC[C@@H](O)C=O', ['CHO', 'H|OH', 'CH2OH']],
    ['D-glucose', 'OC[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)C=O', ['CHO', 'H|OH', 'OH|H', 'H|OH', 'H|OH', 'CH2OH']],
    ['D-fructose', 'OC[C@@H](O)[C@@H](O)[C@H](O)C(=O)CO', ['CH2OH', '=O', 'OH|H', 'H|OH', 'H|OH', 'CH2OH']],
    ['L-thréonine', 'C[C@@H](O)[C@H](N)C(=O)O', ['COOH', 'NH2|H', 'H|OH', 'CH3']],
    ['acide (2R,3R)-tartrique', 'O[C@H](C(=O)O)[C@@H](O)C(=O)O', null],
  ])('%s', (_, s, want) => {
    if (want) expect(text(s)).toEqual(want);
    else {
      // L-(+) : les deux OH sont de part et d'autre ; méso : du même côté.
      const [a, b] = text('OC(=O)[C@H](O)[C@@H](O)C(=O)O').slice(1, 3);
      const [c, d] = text('OC(=O)[C@H](O)[C@H](O)C(=O)O').slice(1, 3);
      const kinds = [a === b, c === d].sort();
      expect(kinds).toEqual([false, true]);
      const same = a === b ? 'OC(=O)[C@H](O)[C@@H](O)C(=O)O' : 'OC(=O)[C@H](O)[C@H](O)C(=O)O';
      expect([...rs(chem.fromSmiles(same)).values()].sort()).toEqual(['R', 'S']);
    }
  });
  // Contrôle indépendant : on redessine la projection à plat, horizontales vers l'avant, et on relit R/S sur ce dessin.
  it('redonne la même configuration que le dessin, sur toute la bibliothèque', () => {
    let n = 0;
    for (const [name, m] of pool) {
      const f = fischerOf(m);
      if (!f) continue;
      const spots = new Map<number, { x: number; y: number }>();
      f.chain.forEach((i, k) => spots.set(i, { x: 0, y: -k }));
      const got = redraw(m, spots, f.rungs.flatMap((r, k) => (r.kind === 'cross' && !r.open ? ([[r.left, -1], [r.right, 1]] as const).map(([s, x]) => ({ from: r.atom, atom: s.atom, x, y: -k - 1, stereo: 'up' as const })) : [])));
      const want = rs(m);
      for (const r of f.rungs) {
        const id = m.atoms[r.atom].id;
        if (!want.has(id)) continue;
        expect(got.get(id), `${name}, atome ${id}`).toBe(want.get(id));
        n++;
      }
    }
    expect(n).toBeGreaterThan(60);
  });
});

describe('Newman et Cram', () => {
  it('les angles sont comptés dans le sens horaire pour l’observateur', () => {
    const [p, q] = [spoke('front', 0), spoke('back', 60)];
    expect(torsion(p, v3(0, 0, 0), v3(1, 0, 0), v3(1 + q.x, q.y, q.z))).toBeCloseTo(60);
  });
  // Même contrôle indépendant : coins pleins et hachurés de Cram relus par le moteur du dessin, à plusieurs rotations.
  it('Cram garde la configuration à toutes les rotations, sur toute la bibliothèque', () => {
    let n = 0;
    for (const [name, m] of pool) for (const bond of rotorBonds(m).slice(0, 6)) {
      const g = graphOf(m);
      const want = rs(m);
      if (!g.ends[bond].some((i) => want.has(m.atoms[i].id))) continue;
      for (const front of g.ends[bond]) for (const phi of [0, 60, 120, 180, 300]) {
        const r = rotorOf(m, bond, front)!;
        const spots = new Map([[r.front, { x: 0, y: 0 }], [r.back, { x: 1.4, y: 0 }]]);
        const got = redraw(m, spots, cram(r, 0, phi).map((b) => ({ from: b.from === 'front' ? r.front : r.back, atom: b.sub.atom, x: (b.from === 'back' ? 1.4 : 0) + b.x, y: b.y, stereo: b.depth === 'plane' ? 'none' as const : b.depth })));
        for (const i of [r.front, r.back]) {
          const id = m.atoms[i].id;
          // r et s dépendent des centres voisins, que ce dessin partiel ne garde pas.
          if (!/[RS]/.test(want.get(id) ?? '')) continue;
          expect(got.get(id), `${name}, liaison ${bond}, ${phi}°`).toBe(want.get(id));
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(500);
  });
  it('le groupe principal prolonge la chaîne ; les conformations du butane ont leur nom', () => {
    const m = chem.fromSmiles('CCCC');
    const r = rotorOf(m, 1, 1)!;
    expect([r.a[0].label, r.b[0].label]).toEqual(['CH3', 'CH3']);
    expect([0, 60, 120, 180, -60, 90, 178].map(conformation)).toEqual(['eclipsed-main', 'gauche', 'eclipsed', 'anti', 'gauche', 'between', 'anti']);
    expect([wrap(190), wrap(-190), wrap(540)]).toEqual([-170, 170, 180]);
  });
  it('aucune rotation proposée dans un cycle, sur une double liaison ou vers un hydrogène', () => {
    expect(rotorBonds(chem.fromSmiles('C1CCCCC1'))).toEqual([]);
    expect(rotorBonds(chem.fromSmiles('CC=CC'))).toEqual([]);
    expect(rotorBonds(chem.fromSmiles('CC(=O)C'))).toEqual([]);
    expect(rotorBonds(chem.fromSmiles('CCO'))).toEqual([0]);
  });
  it('inverser un centre change R en S et rien d’autre', () => {
    for (const s of ['C[C@@H](O)[C@H](N)C(=O)O', 'OC[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)C=O']) {
      const m = chem.fromSmiles(s);
      for (const [id, d] of rs(m)) {
        const after = rs(invertCentre(m, graphOf(m).atomIndex.get(id)!));
        expect(after.get(id)).toBe(d === 'R' ? 'S' : 'R');
      }
    }
  });
});

describe('énergie de rotation', () => {
  it('butane : anti minimum, gauche un peu plus haut, syn le plus haut, courbe symétrique', async () => {
    const m = chem.fromSmiles('CCCC');
    const r = await chem.scan({ mol: m, a: m.atoms[1].id, b: m.atoms[2].id, front: m.atoms[0].id, back: m.atoms[3].id, step: 10 });
    const e = (deg: number) => r.find((p) => p.angle === deg)!.energy;
    expect(e(180)).toBeCloseTo(0, 5);
    expect(e(60)).toBeGreaterThan(2); expect(e(60)).toBeLessThan(6);
    expect(e(120)).toBeGreaterThan(12); expect(e(120)).toBeLessThan(20);
    expect(e(0)).toBeGreaterThan(17); expect(e(0)).toBeLessThan(28);
    for (const d of [10, 60, 90, 120, 150]) expect(Math.abs(e(d) - e(360 - d))).toBeLessThan(1);
  });
  it('les deux sens calculés séparément redonnent la même courbe', async () => {
    const m = chem.fromSmiles('CC[C@H](O)CC');
    const input = { mol: m, a: m.atoms[1].id, b: m.atoms[2].id, front: m.atoms[0].id, back: m.atoms[3].id, step: 10 };
    const whole = await chem.scan(input);
    const [p, q] = [await chem.scan({ ...input, way: 1 }), await chem.scan({ ...input, way: -1 })];
    const best = p.map((x, i) => Math.min(x.energy, q[i].energy));
    whole.forEach((x, i) => expect(best[i] - Math.min(...best)).toBeCloseTo(x.energy, 6));
  });
  it('éthane : trois minimums égaux, barrière proche de 12 kJ/mol', async () => {
    const m = chem.fromSmiles('CC');
    const r = await chem.scan({ mol: m, a: m.atoms[0].id, b: m.atoms[1].id, front: null, back: null, step: 10 });
    for (const d of [60, 180, 300]) expect(r.find((p) => p.angle === d)!.energy).toBeLessThan(0.2);
    for (const d of [0, 120, 240]) { const e = r.find((p) => p.angle === d)!.energy; expect(e).toBeGreaterThan(10); expect(e).toBeLessThan(15); }
  });
});
