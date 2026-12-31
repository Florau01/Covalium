// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import raw from '../data/groupes.json';
import { addAtom, addBond, type Atom, type BondOrder, graphOf, type Molecule, remove, updateBond } from '../core/molecule';
import { bestDirection, dist, type Point } from './geometry';

/** Groupe, solvant ou réactif du menu ; les noms sont « français|anglais ». */
export interface Fragment {
  readonly key: string; readonly label: string; readonly name: string;
  readonly atoms: readonly (Pick<Atom, 'el' | 'x' | 'y' | 'charge' | 'hydrogens'>)[];
  readonly bonds: readonly (readonly [number, number, BondOrder])[];
}
export interface Family { readonly kind: string; readonly list: readonly Fragment[] }
type RawFamily = { kind: string; list: { k: string; l: string; n: string; a: (string | number)[][]; b: number[][] }[] };
const read = (list: RawFamily[]): Family[] => list.map((f) => ({
  kind: f.kind,
  list: f.list.map((x) => ({
    key: x.k, label: x.l, name: x.n, bonds: x.b as unknown as Fragment['bonds'],
    atoms: x.a.map(([el, px, py, charge = 0, h]) => ({ el: el as string, x: px as number, y: py as number, charge: charge as number, hydrogens: h === undefined ? null : (h as number) })),
  })),
}));
/** Un groupe a son premier atome à l'origine ; la liaison qui le porte arrive de la gauche. */
export const GROUP_FAMILIES = read(raw.groups);
export const SOLVENT_FAMILIES = read(raw.solvents);
export const REAGENT_FAMILIES = read(raw.reagents);
export const groupOf = (key: string): Fragment => {
  const f = GROUP_FAMILIES.flatMap((x) => x.list).find((x) => x.key === key);
  if (!f) throw new Error(`Groupe inconnu : ${key}`);
  return f;
};
export const speciesOf = (key: string): Fragment | undefined => [...SOLVENT_FAMILIES, ...REAGENT_FAMILIES].flatMap((x) => x.list).find((x) => x.key === key);

function put(mol: Molecule, f: Fragment, place: (p: Point) => Point): [Molecule, number[]] {
  let m = mol;
  const ids = f.atoms.map((a) => { let id: number; [m, id] = addAtom(m, { ...a, ...place(a) }); return id; });
  for (const [a, b, order] of f.bonds) m = addBond(m, ids[a], ids[b], order);
  return [m, ids];
}
const lay = (at: Point, dir: number, side: 1 | -1) => (p: Point): Point => {
  const [c, s, y] = [Math.cos(dir), Math.sin(dir), p.y * side];
  return { x: at.x + c * p.x - s * y, y: at.y + s * p.x + c * y };
};
/** Pose un groupe au bout d'une nouvelle liaison, du côté et sous l'angle où il gêne le moins. */
function hang(mol: Molecule, atom: number, f: Fragment, base: number, free: boolean): [Molecule, number] {
  const origin = mol.atoms.find((a) => a.id === atom)!;
  // Entre trois liaisons déjà posées, il n'y a pas de place pour biaiser.
  const turns = free && graphOf(mol).neighbors[graphOf(mol).atomIndex.get(atom)!].length < 3 ? [0, 0.3, -0.3, 0.6, -0.6] : [0];
  let best: { mol: Molecule; id: number; cost: number } | null = null;
  for (const stretch of free ? [1, 1.35, 1.8, 2.4, 3] : [1]) for (const turn of turns) for (const side of [1, -1] as const) {
    const dir = base + turn;
    const [m, ids] = put(mol, f, lay({ x: origin.x + stretch * Math.cos(dir), y: origin.y + stretch * Math.sin(dir) }, dir, side));
    let cost = (stretch - 1) + Math.abs(turn) * 0.5;
    for (const p of m.atoms.slice(mol.atoms.length)) for (const q of mol.atoms) {
      if (q.id === atom && p.id === ids[0]) continue;
      const d = dist(p, q);
      // Un contact coûte cher ; à égalité, le côté le plus dégagé l'emporte.
      cost += Math.max(0, 0.85 - d) * 10 + 0.02 / (d * d + 0.1);
    }
    if (!best || cost < best.cost - 1e-9) best = { mol: addBond(m, atom, ids[0], 1), id: ids[0], cost };
  }
  return [best!.mol, best!.id];
}

/** Greffe un groupe sur un atome, par une nouvelle liaison. */
export const attachGroup = (mol: Molecule, atom: number, key: string): Molecule => hang(mol, atom, groupOf(key), bestDirection(mol, atom), true)[0];

/**
 * Pose un groupe là où l'on touche un atome. Au bout d'une liaison simple, il prend la place du carbone :
 * tracer une liaison puis toucher son bout avec iPr donne bien un isopropyle, pas un isobutyle.
 */
export function graftGroup(mol: Molecule, atom: number, key: string): Molecule {
  const g = graphOf(mol);
  const i = g.atomIndex.get(atom)!;
  const a = mol.atoms[i];
  const [only, more] = g.neighbors[i];
  if (!only || more || a.el !== 'C' || a.charge || a.isotope || a.hydrogens !== null || mol.bonds[only.bond].order !== 1) return attachGroup(mol, atom, key);
  const p = mol.atoms[only.atom];
  const old = mol.bonds[only.bond];
  const rest = remove(mol, new Set([a.id]));
  const [m, id] = hang(rest, p.id, groupOf(key), Math.atan2(a.y - p.y, a.x - p.x), false);
  // Un coin qui part de l'atome gardé garde son relief.
  return old.stereo !== 'none' && old.a === p.id ? updateBond(m, m.bonds.find((x) => x.a === p.id && x.b === id)!.id, { stereo: old.stereo }) : m;
}

/** Sur la feuille vide, un groupe arrive au bout de sa liaison : on voit par où il s'attache. */
export function dropGroup(mol: Molecule, at: Point, key: string): Molecule {
  const [m, id] = addAtom(mol, { el: 'C', ...at });
  return hang(m, id, groupOf(key), Math.PI / 6, false)[0];
}

/** Pose une molécule entière, centrée sur un point. */
export function dropSpecies(mol: Molecule, at: Point, key: string): Molecule {
  const f = speciesOf(key);
  if (!f) return mol;
  const [xs, ys] = [f.atoms.map((a) => a.x), f.atoms.map((a) => a.y)];
  const c = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  return put(mol, f, (p) => ({ x: at.x + p.x - c.x, y: at.y + p.y - c.y }))[0];
}
