// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Shape3D } from './shapes';
import { cross, dot, length, minus, scale, unit, type V3, v3 } from './space';
import { apply, findSymmetry, type Irrep, type M3, matrixOf, type Orbital, partners, irrepOf, type PointGroup, rotationsIn, trace } from './symmetry';

export interface Part { readonly irrep: Irrep; readonly n: number }
/** Combien de fois chaque représentation irréductible est contenue dans Γ ; null si le résultat n'est pas entier ou est négatif. */
export function reduce(g: PointGroup, chi: readonly number[]): { readonly raw: readonly number[]; readonly parts: readonly Part[] | null } {
  const raw = g.irreps.map((r) => g.classes.reduce((s, c, k) => s + c.count * chi[k] * r.chi[k], 0) / g.order / (r.pair ? 2 : 1));
  const ok = raw.every((x) => Math.abs(x - Math.round(x)) < 1e-4 && x > -1e-4);
  return { raw, parts: ok ? g.irreps.map((irrep, i) => ({ irrep, n: Math.round(raw[i]) })).filter((p) => p.n) : null };
}
export const productOf = (rows: readonly Irrep[]): number[] => rows[0].chi.map((_, k) => rows.reduce((s, r) => s * r.chi[k], 1));
/** La représentation où tous les caractères valent 1. */
export const totallySymmetric = (g: PointGroup): Irrep => g.irreps.find((r) => r.chi.every((x) => Math.abs(x - 1) < 1e-9))!;

/** Ce que chaque représentation contient : x, y, z (infrarouge) et produits (Raman). */
export function activity(g: PointGroup): { readonly ir: ReadonlySet<Irrep>; readonly raman: ReadonlySet<Irrep> } {
  const of = (list: readonly Orbital[]) => new Set(list.flatMap((o) => irrepOf(g, partners(g, o)) ?? []));
  return { ir: of(['px', 'py', 'pz']), raman: of(['s', 'dz2', 'dx2-y2', 'dxy', 'dxz', 'dyz']) };
}

type Atoms = Shape3D['atoms'];
/** Atome sur lequel une opération envoie chaque atome, ou null si la molécule n'est pas laissée inchangée. */
export function permutation(atoms: Atoms, m: M3, tolerance: number): number[] | null {
  const out = atoms.map((a) => {
    const q = apply(m, a);
    let best = -1; let low = tolerance;
    atoms.forEach((b, i) => { if (b.el !== a.el) return; const d = length(minus(b, q)); if (d < low) [low, best] = [d, i]; });
    return best;
  });
  return out.includes(-1) || new Set(out).size !== out.length ? null : out;
}
/** Repère d'un groupe, vu depuis la molécule : x, y, z de la table de caractères, et le centre. */
export interface Frame { readonly x: V3; readonly y: V3; readonly z: V3; readonly center: V3 }
/**
 * Repère où toutes les opérations de la table laissent la molécule inchangée ; `null` si aucun ne convient.
 * z suit l'axe principal ; parmi les choix possibles, le plan yz contient le plus d'atomes (le plan xz pour les axes d'ordre 4 et 6).
 */
export function frameFor(atoms: Atoms, g: PointGroup, tolerance: number): Frame | null {
  const found = findSymmetry(atoms, tolerance);
  const centred = atoms.map((a) => ({ el: a.el, ...minus(a, found.center) }));
  const ops = g.classes.map((c) => matrixOf(c.ops[0]));
  const fits = (list: Atoms) => ops.every((m) => permutation(list, m, tolerance * 1.5));
  const even = /^[CD][46]/.test(g.name);
  const inPlane = (list: Atoms) => list.filter((a) => Math.abs(even ? a.y : a.x) < 0.1).length;
  const axes: V3[] = [v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0), ...found.elements.filter((e) => e.kind !== 'i').map((e) => e.axis)];
  if (found.principal) axes.unshift(found.principal.axis);
  // Une molécule déjà posée comme il faut (les exemples) ne bouge pas.
  let best: { readonly frame: Frame; readonly flat: number } | null = fits(centred) ? { frame: { x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1), center: found.center }, flat: inPlane(centred) } : null;
  for (const z of axes) for (const other of axes) {
    const x0 = minus(other, scale(z, dot(other, z)));
    if (length(x0) < 0.2) continue;
    const x = unit(x0); const y = cross(z, x);
    for (const [a, b] of [[x, y], [y, scale(x, -1)]] as const) {
      const turned = centred.map((p) => ({ el: p.el, x: dot(p, a), y: dot(p, b), z: dot(p, z) }));
      if (fits(turned) && (!best || inPlane(turned) > best.flat)) best = { frame: { x: a, y: b, z, center: found.center }, flat: inPlane(turned) };
    }
  }
  return best?.frame ?? null;
}
/** La molécule posée dans le repère de son groupe. */
export function align(atoms: Atoms, g: PointGroup, tolerance: number): Atoms | null {
  const f = frameFor(atoms, g, tolerance);
  return f && atoms.map((a) => { const p = minus(a, f.center); return { el: a.el, x: dot(p, f.x), y: dot(p, f.y), z: dot(p, f.z) }; });
}

/** Colonne d'un tableau de caractères : ce que chaque classe laisse en place, et ce que chaque objet resté en place apporte. */
export interface Characters { readonly fixed: readonly number[]; readonly each: readonly number[]; readonly chi: readonly number[] }
const table = (fixed: number[], each: number[]): Characters => ({ fixed, each, chi: fixed.map((n, k) => n * each[k]) });
const EPS = 0.3;
/** Les 3N déplacements des atomes. */
export function displacements(g: PointGroup, atoms: Atoms, tolerance = EPS): Characters {
  const ops = g.classes.map((c) => matrixOf(c.ops[0]));
  return table(ops.map((m) => permutation(atoms, m, tolerance)!.filter((j, i) => i === j).length), ops.map(trace));
}
export interface Vibrations { readonly all: readonly Part[]; readonly moves: readonly Part[]; readonly turns: readonly Part[]; readonly modes: readonly Part[] }
const minusParts = (a: readonly Part[], b: readonly Part[]) => a.map((p) => ({ irrep: p.irrep, n: p.n - (b.find((q) => q.irrep === p.irrep)?.n ?? 0) })).filter((p) => p.n);
const tally = (list: readonly Irrep[]): Part[] => [...new Set(list)].map((irrep) => ({ irrep, n: list.filter((x) => x === irrep).length }));
/** Γ3N, puis les vibrations une fois retirées translations et rotations. */
export function vibrations(g: PointGroup, atoms: Atoms, tolerance = EPS): Vibrations {
  const named = (n: string) => g.irreps.find((r) => r.name === n)!;
  const moves = tally([...new Set((['px', 'py', 'pz'] as const).map((o) => partners(g, o).join()))].map((k) => irrepOf(g, k.split(',') as Orbital[])!));
  if (g.linear) {
    // Groupe infini : on compte directement les paires d'atomes échangées et l'atome central.
    const pairs = g.name === 'D∞h' ? Math.floor(atoms.length / 2) : 0;
    const mid = atoms.length - 2 * pairs;
    const all = g.name === 'D∞h'
      ? [['Σg⁺', pairs], ['Πg', pairs], ['Σu⁺', pairs + mid], ['Πu', pairs + mid]] as const : [['Σ⁺', atoms.length], ['Π', atoms.length]] as const;
    const list = all.map(([n, k]) => ({ irrep: named(n), n: k })).filter((p) => p.n);
    const turns = [{ irrep: named(g.name === 'D∞h' ? 'Πg' : 'Π'), n: 1 }];
    return { all: list, moves, turns, modes: minusParts(minusParts(list, moves), turns) };
  }
  const all = reduce(g, displacements(g, atoms, tolerance).chi).parts!;
  const turns = tally(rotationsIn(g).map((r) => r.irrep!));
  return { all, moves, turns, modes: minusParts(minusParts(all, moves), turns) };
}

/** Une famille d'orbitales équivalentes : σ (une par atome) ou p perpendiculaire au plan de la molécule. */
export type Basis = 'sigma' | 'pi';
/** Normale d'une molécule plane, ou null. */
export function planeNormal(atoms: Atoms): V3 | null {
  for (const k of ['x', 'y', 'z'] as const) if (atoms.every((a) => Math.abs(a[k]) < 0.12)) return v3(k === 'x' ? 1 : 0, k === 'y' ? 1 : 0, k === 'z' ? 1 : 0);
  return null;
}
/** Ensembles d'atomes équivalents : échangés entre eux par les opérations du groupe. */
export function orbits(g: PointGroup, atoms: Atoms, tolerance = EPS): number[][] {
  const maps = g.classes.flatMap((c) => c.ops.map((op) => permutation(atoms, matrixOf(op), tolerance)));
  const out: number[][] = [];
  atoms.forEach((_, i) => { if (!out.some((o) => o.includes(i))) out.push([...new Set(maps.flatMap((m) => (m ? [m[i]] : [i])))].sort((a, b) => a - b)); });
  return out;
}
/** Caractères de la famille : un atome en place compte +1, ou −1 si son orbitale p est retournée. */
export function orbitalCharacters(g: PointGroup, atoms: Atoms, set: readonly number[], kind: Basis, tolerance = EPS): Characters {
  const n = kind === 'pi' ? planeNormal(atoms) : null;
  const ops = g.classes.map((c) => matrixOf(c.ops[0]));
  return table(ops.map((m) => { const p = permutation(atoms, m, tolerance)!; return set.filter((i) => p[i] === i).length; }), ops.map((m) => (n ? Math.round(dot(n, apply(m, n))) : 1)));
}
export interface Salc { readonly irrep: Irrep; readonly functions: readonly (readonly number[])[] }
/**
 * Combinaisons adaptées à la symétrie, par les projecteurs Σ χ(R) R appliqués à chaque orbitale de la famille.
 * Les fonctions d'une même représentation sont rendues orthogonales, puis ramenées à de petits coefficients.
 */
export function salcs(g: PointGroup, atoms: Atoms, set: readonly number[], kind: Basis, tolerance = EPS): Salc[] {
  const n = kind === 'pi' ? planeNormal(atoms) : null;
  const all = g.classes.flatMap((c, k) => c.ops.map((op) => { const m = matrixOf(op); return { k, map: permutation(atoms, m, tolerance)!, sign: n ? Math.round(dot(n, apply(m, n))) : 1 }; }));
  return (reduce(g, orbitalCharacters(g, atoms, set, kind, tolerance).chi).parts ?? []).map(({ irrep, n: times }) => {
    const want = times * irrep.chi[0];
    const functions: number[][] = [];
    for (let s = 0; s < set.length && functions.length < want; s++) {
      const f = set.map(() => 0);
      for (const { k, map, sign } of all) f[set.indexOf(map[set[s]])] += irrep.chi[k] * sign;
      for (const u of functions) { const c = f.reduce((t, x, i) => t + x * u[i], 0) / u.reduce((t, x) => t + x * x, 0); u.forEach((x, i) => { f[i] -= c * x; }); }
      const top = Math.max(...f.map(Math.abs));
      if (top < 1e-6) continue;
      functions.push(f.map((x) => (Math.abs(x) < 1e-6 * top ? 0 : x / top)));
    }
    return { irrep, functions: functions.map(tidy) };
  });
}
/** Petits entiers quand c'est possible : 1, −1/2, −1/2 devient 2, −1, −1. */
function tidy(f: readonly number[]): number[] {
  const first = Math.sign(f.find((x) => x) ?? 1);
  for (let k = 1; k <= 6; k++) if (f.every((x) => Math.abs(x * k - Math.round(x * k)) < 1e-6)) return f.map((x) => Math.round(x * k) * first || 0);
  return f.map((x) => x * first || 0);
}

/** Élongations d'une famille de liaisons : une liaison en place compte 1. */
export function stretches(g: PointGroup, atoms: Atoms, bonds: readonly (readonly [number, number])[], tolerance = EPS): Characters {
  const ops = g.classes.map((c) => matrixOf(c.ops[0]));
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  return table(ops.map((m) => { const p = permutation(atoms, m, tolerance)!; return bonds.filter(([a, b]) => key(p[a], p[b]) === key(a, b)).length; }), ops.map(() => 1));
}

// ---------------------------------------------------------------- carbonyles métalliques

const X = v3(1, 0, 0); const Y = v3(0, 1, 0); const Z = v3(0, 0, 1); const neg = (v: V3) => scale(v, -1);
const T = 1 / Math.sqrt(3); const H = Math.sqrt(3) / 2;
const TD = [v3(T, T, T), v3(-T, -T, T), v3(-T, T, -T), v3(T, -T, -T)]; const TRI = [X, v3(-0.5, H, 0), v3(-0.5, -H, 0)];
const FAC = [v3(Math.sqrt(2 / 3), 0, T), v3(-Math.sqrt(1 / 6), Math.SQRT1_2, T), v3(-Math.sqrt(1 / 6), -Math.SQRT1_2, T)];
const cone = [0, 120, 240].map((d) => v3(0.9428 * Math.cos((d * Math.PI) / 180), 0.9428 * Math.sin((d * Math.PI) / 180), -1 / 3));
function carbonyl(name: string, group: string, metal: string, co: readonly V3[], other: readonly V3[] = []): Shape3D {
  const atoms = [{ el: metal, x: 0, y: 0, z: 0 }, ...co.flatMap((u) => [{ el: 'C', ...scale(u, 1.88) }, { el: 'O', ...scale(u, 3.02) }]), ...other.map((u) => ({ el: 'P', ...scale(u, 2.35) }))];
  return { group, name, formula: name, atoms, bonds: [...co.flatMap((_, i) => [{ a: 0, b: 1 + 2 * i, order: 1 as const }, { a: 1 + 2 * i, b: 2 + 2 * i, order: 3 as const }]), ...other.map((_, i) => ({ a: 0, b: 1 + 2 * co.length + i, order: 1 as const }))] };
}
/** L est dessiné comme un seul atome de phosphore : seule la place des CO compte. */
export const CARBONYL_SHAPES: readonly Shape3D[] = [
  carbonyl('M(CO)6', 'Oh', 'Cr', [X, neg(X), Y, neg(Y), Z, neg(Z)]),
  carbonyl('LM(CO)5', 'C4v', 'Cr', [X, neg(X), Y, neg(Y), Z], [neg(Z)]),
  carbonyl('trans-L2M(CO)4', 'D4h', 'Cr', [X, neg(X), Y, neg(Y)], [Z, neg(Z)]),
  carbonyl('cis-L2M(CO)4', 'C2v', 'Cr', [X, neg(X), v3(0, Math.SQRT1_2, Math.SQRT1_2), v3(0, -Math.SQRT1_2, Math.SQRT1_2)], [v3(0, Math.SQRT1_2, -Math.SQRT1_2), v3(0, -Math.SQRT1_2, -Math.SQRT1_2)]),
  carbonyl('fac-L3M(CO)3', 'C3v', 'Cr', FAC, FAC.map(neg)),
  carbonyl('mer-L3M(CO)3', 'C2v', 'Cr', [Y, neg(Y), Z], [X, neg(X), neg(Z)]),
  carbonyl('M(CO)5', 'D3h', 'Fe', [...TRI, Z, neg(Z)]),
  carbonyl('ax-LM(CO)4', 'C3v', 'Fe', [...TRI, Z], [neg(Z)]),
  carbonyl('éq-LM(CO)4', 'C2v', 'Fe', [X, neg(X), v3(0, H, 0.5), v3(0, -H, 0.5)], [neg(Z)]),
  carbonyl('trans-L2M(CO)3', 'D3h', 'Fe', TRI, [Z, neg(Z)]),
  carbonyl('M(CO)4', 'Td', 'Ni', TD),
  carbonyl('LM(CO)3', 'C3v', 'Ni', cone, [Z]),
  carbonyl('L2M(CO)2', 'C2v', 'Ni', [v3(0, 0.8165, T), v3(0, -0.8165, T)], [v3(0.8165, 0, -T), v3(-0.8165, 0, -T)]),
];
