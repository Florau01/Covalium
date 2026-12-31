// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { cross, dot, length, minus, plus, scale, unit, type V3, v3 } from './space';

/** Matrice 3 × 3, rangée par lignes. */
export type M3 = readonly [V3, V3, V3];
export const apply = (m: M3, p: V3): V3 => v3(dot(m[0], p), dot(m[1], p), dot(m[2], p));
const column = (m: M3, k: 'x' | 'y' | 'z'): V3 => v3(m[0][k], m[1][k], m[2][k]);
export const times = (a: M3, b: M3): M3 => {
  const c = [column(b, 'x'), column(b, 'y'), column(b, 'z')];
  return a.map((r) => v3(dot(r, c[0]), dot(r, c[1]), dot(r, c[2]))) as unknown as M3;
};
export const trace = (m: M3): number => m[0].x + m[1].y + m[2].z;
export const sameMatrix = (a: M3, b: M3, eps = 1e-6): boolean => a.every((r, i) => length(minus(r, b[i])) < eps);
export const IDENTITY: M3 = [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)];

/** Opération de symétrie, sous une forme que l'on peut animer. */
export type Op =
  | { readonly kind: 'E' }
  | { readonly kind: 'C'; readonly axis: V3; readonly deg: number }
  | { readonly kind: 'S'; readonly axis: V3; readonly deg: number }
  | { readonly kind: 'σ'; readonly axis: V3 }
  | { readonly kind: 'i' };

export function rotation(axis: V3, deg: number): M3 {
  const k = unit(axis);
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const t = 1 - c;
  return [v3(t * k.x * k.x + c, t * k.x * k.y - s * k.z, t * k.x * k.z + s * k.y), v3(t * k.x * k.y + s * k.z, t * k.y * k.y + c, t * k.y * k.z - s * k.x), v3(t * k.x * k.z - s * k.y, t * k.y * k.z + s * k.x, t * k.z * k.z + c)];
}
/** Aplatissement progressif sur un plan : 1 = identité, 0 = tout dans le plan, −1 = réflexion. */
const squash = (normal: V3, f: number): M3 => {
  const n = unit(normal);
  const e = 1 - f;
  return [v3(1 - e * n.x * n.x, -e * n.x * n.y, -e * n.x * n.z), v3(-e * n.x * n.y, 1 - e * n.y * n.y, -e * n.y * n.z), v3(-e * n.x * n.z, -e * n.y * n.z, 1 - e * n.z * n.z)];
};
/** Opération à mi-chemin : `t` va de 0 (rien) à 1 (opération complète). S est une rotation puis une réflexion. */
export function progress(op: Op, t: number): M3 {
  switch (op.kind) {
    case 'E': return IDENTITY;
    case 'C': return rotation(op.axis, op.deg * t);
    case 'σ': return squash(op.axis, 1 - 2 * t);
    case 'i': { const f = 1 - 2 * t; return [v3(f, 0, 0), v3(0, f, 0), v3(0, 0, f)]; }
    case 'S': return t < 0.55 ? rotation(op.axis, op.deg * (t / 0.55)) : times(squash(op.axis, 1 - 2 * ((t - 0.55) / 0.45)), rotation(op.axis, op.deg));
  }
}
export const matrixOf = (op: Op): M3 => progress(op, 1);
/** Retrouve l'opération décrite par une matrice orthogonale. */
export function opOf(m: M3): Op {
  const det = dot(m[0], cross(m[1], m[2]));
  const proper = det > 0;
  const r: M3 = proper ? m : (m.map((x) => scale(x, -1)) as unknown as M3);
  const cos = Math.max(-1, Math.min(1, (trace(r) - 1) / 2));
  const deg = (Math.acos(cos) * 180) / Math.PI;
  if (deg < 0.01) return proper ? { kind: 'E' } : { kind: 'i' };
  // Axe : partie antisymétrique, ou colonne la plus longue de R + 1 pour un demi-tour.
  let axis = v3(r[2].y - r[1].z, r[0].z - r[2].x, r[1].x - r[0].y);
  if (length(axis) < 1e-4) axis = (['x', 'y', 'z'] as const).map((k) => plus(column(r, k), k === 'x' ? v3(1, 0, 0) : k === 'y' ? v3(0, 1, 0) : v3(0, 0, 1))).sort((a, b) => length(b) - length(a))[0];
  axis = unit(axis);
  if (proper) return { kind: 'C', axis, deg };
  if (Math.abs(deg - 180) < 0.01) return { kind: 'σ', axis };
  // Rotation de θ suivie d'une inversion = rotation de θ + 180° suivie d'une réflexion.
  const s = ((deg + 180) % 360 + 360) % 360;
  return s > 180 ? { kind: 'S', axis: scale(axis, -1), deg: 360 - s } : { kind: 'S', axis, deg: s };
}

// ---------------------------------------------------------------- groupes ponctuels usuels

export interface ClassInfo { readonly label: string; readonly count: number; readonly ops: readonly Op[] }
export interface Irrep { readonly name: string; readonly chi: readonly number[]; /** Deux représentations complexes conjuguées réunies. */ readonly pair?: true }
export interface PointGroup {
  readonly name: string;
  readonly order: number;
  readonly classes: readonly ClassInfo[];
  readonly irreps: readonly Irrep[];
  /** Groupe d'ordre infini (molécules linéaires) : l'angle φ des colonnes est un exemple. */
  readonly linear?: true;
}

const [X, Y, Z] = [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)];
const D = v3(1, 1, 0);
const C = (axis: V3, deg: number): Op => ({ kind: 'C', axis, deg });
const S = (axis: V3, deg: number): Op => ({ kind: 'S', axis, deg });
const M = (axis: V3): Op => ({ kind: 'σ', axis });
const E: Op = { kind: 'E' };
const I: Op = { kind: 'i' };

/** Ferme un ensemble d'opérations par multiplication. */
export function close(gens: readonly M3[]): M3[] {
  const out: M3[] = [IDENTITY];
  for (let i = 0; i < out.length && out.length <= 200; i++) for (const g of gens) { const p = times(g, out[i]); if (!out.some((m) => sameMatrix(m, p))) out.push(p); }
  return out;
}
const inverse = (m: M3): M3 => [column(m, 'x'), column(m, 'y'), column(m, 'z')];

type Row = readonly [string, ...number[]];
/** Une colonne par classe : son étiquette et une opération qui la représente ; le reste est engendré et compté. */
function group(name: string, columns: ReadonlyArray<readonly [string, Op]>, rows: readonly Row[], pairs: readonly string[] = []): PointGroup {
  const all = close(columns.map((c) => matrixOf(c[1])));
  const classes = columns.map(([label, op]): ClassInfo => {
    const rep = matrixOf(op);
    const members: M3[] = [];
    for (const g of all) { const c = times(times(g, rep), inverse(g)); if (!members.some((m) => sameMatrix(m, c))) members.push(c); }
    // L'opération choisie passe la première : c'est elle que l'on anime.
    return { label, count: members.length, ops: [op, ...members.filter((m) => !sameMatrix(m, rep)).map(opOf)] };
  });
  return { name, order: all.length, classes, irreps: rows.map(([n, ...chi]) => ({ name: n, chi, ...(pairs.includes(n) ? { pair: true as const } : {}) })) };
}
/** Produit direct avec {E, i} (indices g, u) ou {E, σh} (′, ″). */
function double(base: PointGroup, name: string, by: 'i' | 'h', labels: readonly string[]): PointGroup {
  const extra = matrixOf(by === 'i' ? I : M(Z));
  const tag = (n: string, second: boolean) => (by === 'i' ? n + (second ? 'u' : 'g') : n + (second ? '″' : '′'));
  const columns: [string, Op][] = [...base.classes.map((c): [string, Op] => [c.label, c.ops[0]]), ...base.classes.map((c, k): [string, Op] => [labels[k], opOf(times(extra, matrixOf(c.ops[0])))])];
  const rows = [false, true].flatMap((second) => base.irreps.map((r): Row => [tag(r.name, second), ...r.chi, ...r.chi.map((x) => (second ? -x || 0 : x))]));
  return group(name, columns, rows, base.irreps.filter((r) => r.pair).flatMap((r) => [tag(r.name, false), tag(r.name, true)]));
}

const [c1, c2] = [2 * Math.cos((2 * Math.PI) / 5), 2 * Math.cos((4 * Math.PI) / 5)];
const DIAG = v3(1, 1, 1);
const base = {
  C2: group('C2', [['E', E], ['C2', C(Z, 180)]], [['A', 1, 1], ['B', 1, -1]]),
  C3: group('C3', [['E', E], ['C3', C(Z, 120)], ['C3²', C(Z, 240)]], [['A', 1, 1, 1], ['E', 2, -1, -1]], ['E']),
  D2: group('D2', [['E', E], ['C2(z)', C(Z, 180)], ['C2(y)', C(Y, 180)], ['C2(x)', C(X, 180)]], [['A', 1, 1, 1, 1], ['B1', 1, 1, -1, -1], ['B2', 1, -1, 1, -1], ['B3', 1, -1, -1, 1]]),
  D3: group('D3', [['E', E], ['2 C3', C(Z, 120)], ['3 C2', C(X, 180)]], [['A1', 1, 1, 1], ['A2', 1, 1, -1], ['E', 2, -1, 0]]),
  D4: group('D4', [['E', E], ['2 C4', C(Z, 90)], ['C2', C(Z, 180)], ['2 C2′', C(X, 180)], ['2 C2″', C(D, 180)]], [['A1', 1, 1, 1, 1, 1], ['A2', 1, 1, 1, -1, -1], ['B1', 1, -1, 1, 1, -1], ['B2', 1, -1, 1, -1, 1], ['E', 2, 0, -2, 0, 0]]),
  D5: group('D5', [['E', E], ['2 C5', C(Z, 72)], ['2 C5²', C(Z, 144)], ['5 C2', C(X, 180)]], [['A1', 1, 1, 1, 1], ['A2', 1, 1, 1, -1], ['E1', 2, c1, c2, 0], ['E2', 2, c2, c1, 0]]),
  D6: group('D6', [['E', E], ['2 C6', C(Z, 60)], ['2 C3', C(Z, 120)], ['C2', C(Z, 180)], ['3 C2′', C(X, 180)], ['3 C2″', C(Y, 180)]],
    [['A1', 1, 1, 1, 1, 1, 1], ['A2', 1, 1, 1, 1, -1, -1], ['B1', 1, -1, 1, -1, 1, -1], ['B2', 1, -1, 1, -1, -1, 1], ['E1', 2, 1, -1, -2, 0, 0], ['E2', 2, -1, -1, 2, 0, 0]]),
  O: group('O', [['E', E], ['8 C3', C(DIAG, 120)], ['6 C2', C(D, 180)], ['6 C4', C(Z, 90)], ['3 C2', C(Z, 180)]], [['A1', 1, 1, 1, 1, 1], ['A2', 1, 1, -1, -1, 1], ['E', 2, -1, 0, 0, 2], ['T1', 3, 0, -1, 1, -1], ['T2', 3, 0, 1, -1, -1]]),
};
const [Q2, Q3] = [Math.SQRT2, Math.sqrt(3)];
const turned = (deg: number): V3 => v3(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0);
const axial = {
  C4: group('C4', [['E', E], ['C4', C(Z, 90)], ['C2', C(Z, 180)], ['C4³', C(Z, 270)]], [['A', 1, 1, 1, 1], ['B', 1, -1, 1, -1], ['E', 2, 0, -2, 0]], ['E']),
  C5: group('C5', [['E', E], ['C5', C(Z, 72)], ['C5²', C(Z, 144)], ['C5³', C(Z, 216)], ['C5⁴', C(Z, 288)]], [['A', 1, 1, 1, 1, 1], ['E1', 2, c1, c2, c2, c1], ['E2', 2, c2, c1, c1, c2]], ['E1', 'E2']),
  C6: group('C6', [['E', E], ['C6', C(Z, 60)], ['C3', C(Z, 120)], ['C2', C(Z, 180)], ['C3²', C(Z, 240)], ['C6⁵', C(Z, 300)]], [['A', 1, 1, 1, 1, 1, 1], ['B', 1, -1, 1, -1, 1, -1], ['E1', 2, 1, -1, -2, -1, 1], ['E2', 2, -1, -1, 2, -1, -1]], ['E1', 'E2']),
  T: group('T', [['E', E], ['4 C3', C(DIAG, 120)], ['4 C3²', C(DIAG, 240)], ['3 C2', C(Z, 180)]], [['A', 1, 1, 1, 1], ['E', 2, -1, -1, 2], ['T', 3, 0, 0, -1]], ['E']),
  I: group('I', [['E', E], ['12 C5', C(v3(0, 1, -c2), 72)], ['12 C5²', C(v3(0, 1, -c2), 144)], ['20 C3', C(DIAG, 120)], ['15 C2', C(Z, 180)]], [['A', 1, 1, 1, 1, 1], ['T1', 3, -c2, -c1, 0, -1], ['T2', 3, -c1, -c2, 0, -1], ['G', 4, -1, -1, 1, 0], ['H', 5, 0, 0, -1, 1]]),
};
/** Angle montré pour les groupes des molécules linéaires. */
export const PHI = 50;
const phi = (k: number) => 2 * Math.cos((k * PHI * Math.PI) / 180);

/** Tables vérifiées dans les tests : orthogonalité, tailles des classes, traces des matrices de x, y, z et des orbitales d. */
export const GROUPS: readonly PointGroup[] = [
  group('C1', [['E', E]], [['A', 1]]),
  group('Cs', [['E', E], ['σh', M(Z)]], [['A′', 1, 1], ['A″', 1, -1]]),
  group('Ci', [['E', E], ['i', I]], [['Ag', 1, 1], ['Au', 1, -1]]),
  base.C2,
  base.C3,
  group('C2v', [['E', E], ['C2', C(Z, 180)], ['σv(xz)', M(Y)], ['σv′(yz)', M(X)]], [['A1', 1, 1, 1, 1], ['A2', 1, 1, -1, -1], ['B1', 1, -1, 1, -1], ['B2', 1, -1, -1, 1]]),
  group('C3v', [['E', E], ['2 C3', C(Z, 120)], ['3 σv', M(Y)]], [['A1', 1, 1, 1], ['A2', 1, 1, -1], ['E', 2, -1, 0]]),
  group('C4v', [['E', E], ['2 C4', C(Z, 90)], ['C2', C(Z, 180)], ['2 σv', M(Y)], ['2 σd', M(D)]], [['A1', 1, 1, 1, 1, 1], ['A2', 1, 1, 1, -1, -1], ['B1', 1, -1, 1, 1, -1], ['B2', 1, -1, 1, -1, 1], ['E', 2, 0, -2, 0, 0]]),
  double(base.C2, 'C2h', 'i', ['i', 'σh']),
  double(base.C3, 'C3h', 'h', ['σh', 'S3', 'S3⁵']),
  base.D2,
  base.D3,
  double(base.D2, 'D2h', 'i', ['i', 'σ(xy)', 'σ(xz)', 'σ(yz)']),
  double(base.D3, 'D3h', 'h', ['σh', '2 S3', '3 σv']),
  double(base.D4, 'D4h', 'i', ['i', '2 S4', 'σh', '2 σv', '2 σd']),
  double(base.D5, 'D5h', 'h', ['σh', '2 S5', '2 S5³', '5 σv']),
  double(base.D6, 'D6h', 'i', ['i', '2 S3', '2 S6', 'σh', '3 σd', '3 σv']),
  group('D2d', [['E', E], ['2 S4', S(Z, 90)], ['C2', C(Z, 180)], ['2 C2′', C(X, 180)], ['2 σd', M(D)]], [['A1', 1, 1, 1, 1, 1], ['A2', 1, 1, 1, -1, -1], ['B1', 1, -1, 1, 1, -1], ['B2', 1, -1, 1, -1, 1], ['E', 2, 0, -2, 0, 0]]),
  double(base.D3, 'D3d', 'i', ['i', '2 S6', '3 σd']),
  double(base.D5, 'D5d', 'i', ['i', '2 S10³', '2 S10', '5 σd']),
  group('Td', [['E', E], ['8 C3', C(DIAG, 120)], ['3 C2', C(Z, 180)], ['6 S4', S(Z, 90)], ['6 σd', M(D)]], [['A1', 1, 1, 1, 1, 1], ['A2', 1, 1, 1, -1, -1], ['E', 2, -1, 2, 0, 0], ['T1', 3, 0, -1, 1, -1], ['T2', 3, 0, -1, -1, 1]]),
  double(base.O, 'Oh', 'i', ['i', '8 S6', '6 σd', '6 S4', '3 σh']),
  {
    name: 'C∞v', order: Infinity, linear: true, classes: [{ label: 'E', count: 1, ops: [E] }, { label: '2 C∞(φ)', count: 2, ops: [C(Z, PHI), C(Z, -PHI)] }, { label: '∞ σv', count: Infinity, ops: [M(Y)] }],
    irreps: [{ name: 'Σ⁺', chi: [1, 1, 1] }, { name: 'Σ⁻', chi: [1, 1, -1] }, { name: 'Π', chi: [2, phi(1), 0] }, { name: 'Δ', chi: [2, phi(2), 0] }],
  },
  {
    name: 'D∞h', order: Infinity, linear: true,
    classes: [{ label: 'E', count: 1, ops: [E] }, { label: '2 C∞(φ)', count: 2, ops: [C(Z, PHI), C(Z, -PHI)] }, { label: '∞ σv', count: Infinity, ops: [M(Y)] }, { label: 'i', count: 1, ops: [I] }, { label: '2 S∞(φ)', count: 2, ops: [S(Z, PHI), S(Z, -PHI)] }, { label: '∞ C2', count: Infinity, ops: [C(X, 180)] }],
    irreps: [
      { name: 'Σg⁺', chi: [1, 1, 1, 1, 1, 1] }, { name: 'Σg⁻', chi: [1, 1, -1, 1, 1, -1] }, { name: 'Πg', chi: [2, phi(1), 0, 2, -phi(1), 0] }, { name: 'Δg', chi: [2, phi(2), 0, 2, phi(2), 0] },
      { name: 'Σu⁺', chi: [1, 1, 1, -1, -1, -1] }, { name: 'Σu⁻', chi: [1, 1, -1, -1, -1, 1] }, { name: 'Πu', chi: [2, phi(1), 0, -2, phi(1), 0] }, { name: 'Δu', chi: [2, phi(2), 0, -2, -phi(2), 0] },
    ],
  },
];
/** Groupes plus rares : les tables du cours au complet, jusqu'à l'ordre 6. */
export const RARE_GROUPS: readonly PointGroup[] = [
  axial.C4, axial.C5, axial.C6,
  group('S4', [['E', E], ['S4', S(Z, 90)], ['C2', C(Z, 180)], ['S4³', S(Z, 270)]], [['A', 1, 1, 1, 1], ['B', 1, -1, 1, -1], ['E', 2, 0, -2, 0]], ['E']),
  double(base.C3, 'S6', 'i', ['i', 'S6⁵', 'S6']),
  group('C5v', [['E', E], ['2 C5', C(Z, 72)], ['2 C5²', C(Z, 144)], ['5 σv', M(Y)]], [['A1', 1, 1, 1, 1], ['A2', 1, 1, 1, -1], ['E1', 2, c1, c2, 0], ['E2', 2, c2, c1, 0]]),
  group('C6v', [['E', E], ['2 C6', C(Z, 60)], ['2 C3', C(Z, 120)], ['C2', C(Z, 180)], ['3 σv', M(Y)], ['3 σd', M(X)]],
    [['A1', 1, 1, 1, 1, 1, 1], ['A2', 1, 1, 1, 1, -1, -1], ['B1', 1, -1, 1, -1, 1, -1], ['B2', 1, -1, 1, -1, -1, 1], ['E1', 2, 1, -1, -2, 0, 0], ['E2', 2, -1, -1, 2, 0, 0]]),
  double(axial.C4, 'C4h', 'i', ['i', 'S4³', 'σh', 'S4']), double(axial.C5, 'C5h', 'h', ['σh', 'S5', 'S5⁷', 'S5³', 'S5⁹']), double(axial.C6, 'C6h', 'i', ['i', 'S3⁵', 'S6⁵', 'σh', 'S6', 'S3']),
  base.D4, base.D5, base.D6,
  group('D4d', [['E', E], ['2 S8', S(Z, 45)], ['2 C4', C(Z, 90)], ['2 S8³', S(Z, 135)], ['C2', C(Z, 180)], ['4 C2′', C(X, 180)], ['4 σd', M(turned(112.5))]],
    [['A1', 1, 1, 1, 1, 1, 1, 1], ['A2', 1, 1, 1, 1, 1, -1, -1], ['B1', 1, -1, 1, -1, 1, 1, -1], ['B2', 1, -1, 1, -1, 1, -1, 1], ['E1', 2, Q2, 0, -Q2, -2, 0, 0], ['E2', 2, 0, -2, 0, 2, 0, 0], ['E3', 2, -Q2, 0, Q2, -2, 0, 0]]),
  group('D6d', [['E', E], ['2 S12', S(Z, 30)], ['2 C6', C(Z, 60)], ['2 S4', S(Z, 90)], ['2 C3', C(Z, 120)], ['2 S12⁵', S(Z, 150)], ['C2', C(Z, 180)], ['6 C2′', C(X, 180)], ['6 σd', M(turned(105))]],
    [['A1', 1, 1, 1, 1, 1, 1, 1, 1, 1], ['A2', 1, 1, 1, 1, 1, 1, 1, -1, -1], ['B1', 1, -1, 1, -1, 1, -1, 1, 1, -1], ['B2', 1, -1, 1, -1, 1, -1, 1, -1, 1], ['E1', 2, Q3, 1, 0, -1, -Q3, -2, 0, 0], ['E2', 2, 1, -1, -2, -1, 1, 2, 0, 0], ['E3', 2, 0, -2, 0, 2, 0, -2, 0, 0], ['E4', 2, -1, -1, 2, -1, -1, 2, 0, 0], ['E5', 2, -Q3, 1, 0, -1, Q3, -2, 0, 0]]),
  axial.T, double(axial.T, 'Th', 'i', ['i', '4 S6⁵', '4 S6', '3 σh']), base.O, axial.I, double(axial.I, 'Ih', 'i', ['i', '12 S10³', '12 S10', '20 S6', '15 σ']),
];
export const groupNamed = (name: string): PointGroup | undefined => GROUPS.find((g) => g.name === name) ?? RARE_GROUPS.find((g) => g.name === name);
/** Caractère écrit pour un groupe linéaire, où il dépend de φ. */
export function formalChi(g: PointGroup, row: number, col: number): string | null {
  if (!g.linear || !/φ/.test(g.classes[col].label)) return null;
  const r = g.irreps[row];
  if (r.chi[0] === 1) return null;
  const k = r.name.startsWith('Π') ? 1 : 2;
  const sign = Math.sign(r.chi[col]) === Math.sign(phi(k)) ? '' : '−';
  return `${sign}2 cos ${k === 2 ? '2' : ''}φ`;
}

// ---------------------------------------------------------------- orbitales

export const ORBITALS = ['s', 'px', 'py', 'pz', 'dz2', 'dx2-y2', 'dxy', 'dxz', 'dyz'] as const;
export type Orbital = (typeof ORBITALS)[number];
const R3 = Math.sqrt(3);
/** Parties angulaires normées entre elles dans chaque sous-couche, pour un vecteur unitaire. */
const FN: Readonly<Record<Orbital, (v: V3) => number>> = {
  s: () => 1, px: (v) => v.x, py: (v) => v.y, pz: (v) => v.z,
  dz2: (v) => (3 * v.z * v.z - 1) / 2, 'dx2-y2': (v) => (R3 / 2) * (v.x * v.x - v.y * v.y), dxy: (v) => R3 * v.x * v.y, dxz: (v) => R3 * v.x * v.z, dyz: (v) => R3 * v.y * v.z,
};
export const orbitalValue = (o: Orbital, dir: V3): number => FN[o](dir);
export const shellOf = (o: Orbital): readonly Orbital[] => (o === 's' ? ['s'] : o.startsWith('p') ? ['px', 'py', 'pz'] : ['dz2', 'dx2-y2', 'dxy', 'dxz', 'dyz']);

/** Directions bien réparties : une quadrature exacte pour les produits de fonctions d (dodécaèdre et icosaèdre). */
const DIRECTIONS: readonly V3[] = (() => {
  const g = (1 + Math.sqrt(5)) / 2;
  const pts: V3[] = [];
  for (const a of [1, -1]) for (const b of [1, -1]) {
    for (const c of [1, -1]) pts.push(v3(a, b, c));
    pts.push(v3(0, a / g, b * g), v3(a / g, b * g, 0), v3(b * g, 0, a / g));
  }
  return pts.map(unit);
})();
/**
 * Matrice de l'opération dans une base d'orbitales : la colonne j donne l'image de la j-ième.
 * L'orbitale transformée vaut f(R⁻¹ r) : on la projette sur la base par intégration sur la sphère.
 */
export function represent(op: Op, set: readonly Orbital[]): number[][] {
  const inv = inverse(matrixOf(op));
  const norm = set.map((o) => DIRECTIONS.reduce((s, d) => s + FN[o](d) ** 2, 0));
  return set.map((row, i) => set.map((col) => { const x = DIRECTIONS.reduce((s, d) => s + FN[row](d) * FN[col](apply(inv, d)), 0) / norm[i]; return Math.abs(x) < 1e-9 ? 0 : x; }));
}
/** Orbitales de la sous-couche que les opérations du groupe mélangent avec `o`. */
export function partners(g: PointGroup, o: Orbital): Orbital[] {
  const shell = shellOf(o);
  const linked = new Set([o]);
  for (let grown = true; grown;) {
    grown = false;
    for (const c of g.classes) for (const op of c.ops) {
      const m = represent(op, shell);
      for (const a of [...linked]) { const j = shell.indexOf(a); shell.forEach((b, i) => { if (Math.abs(m[i][j]) > 1e-6 && !linked.has(b)) { linked.add(b); grown = true; } }); }
    }
  }
  return shell.filter((x) => linked.has(x));
}
/** Représentation irréductible portée par une orbitale et ses partenaires, reconnue à ses caractères. */
export function irrepOf(g: PointGroup, set: readonly Orbital[]): Irrep | undefined {
  const chi = g.classes.map((c) => represent(c.ops[0], set).reduce((s, r, i) => s + r[i], 0));
  return g.irreps.find((r) => r.chi.every((x, i) => Math.abs(x - chi[i]) < 1e-6));
}
/** Rotations autour de x, y, z : elles se transforment comme un vecteur axial. */
export function rotationsIn(g: PointGroup): { set: string[]; irrep: Irrep | undefined }[] {
  const names = ['Rx', 'Ry', 'Rz'];
  const mats = g.classes.map((c) => c.ops.map((op) => { const m = matrixOf(op); const det = dot(m[0], cross(m[1], m[2])); return m.map((r) => [r.x * det, r.y * det, r.z * det]); }));
  const seen = new Set<number>();
  const out: { set: string[]; irrep: Irrep | undefined }[] = [];
  for (let s = 0; s < 3; s++) {
    if (seen.has(s)) continue;
    const linked = new Set([s]);
    for (let grown = true; grown;) { grown = false; for (const cl of mats) for (const m of cl) for (const j of [...linked]) for (let i = 0; i < 3; i++) if (Math.abs(m[i][j]) > 1e-6 && !linked.has(i)) { linked.add(i); grown = true; } }
    linked.forEach((i) => seen.add(i));
    const idx = [...linked].sort();
    const chi = mats.map((cl) => idx.reduce((t, i) => t + cl[0][i][i], 0));
    out.push({ set: idx.map((i) => names[i]), irrep: g.irreps.find((r) => r.chi.every((x, i) => Math.abs(x - chi[i]) < 1e-6)) });
  }
  return out;
}

// ---------------------------------------------------------------- recherche des éléments d'une molécule

export interface SymAtom extends V3 { readonly el: string }
export interface Element3D {
  readonly kind: 'C' | 'S' | 'σ' | 'i';
  /** Ordre de l'axe ; 1 pour un plan ou un centre, 0 pour un axe infini. */
  readonly n: number;
  readonly axis: V3;
  readonly label: string;
  readonly op: Op;
}
export interface Found { readonly group: string; readonly elements: readonly Element3D[]; readonly linear: boolean; /** Ordre et direction de l'axe principal. */ readonly principal: { n: number; axis: V3 } | null; readonly center: V3 }

export function findSymmetry(atoms: readonly SymAtom[], tolerance = 0.1): Found {
  const center = atoms.length ? scale(atoms.reduce((s, a) => plus(s, a), v3(0, 0, 0)), 1 / atoms.length) : v3(0, 0, 0);
  const p = atoms.map((a) => ({ el: a.el, ...minus(a, center) }));
  /** Plus grand écart entre un atome transformé et son sosie, ou l'infini si l'un n'en a pas. */
  const error = (m: M3): number => {
    let worst = 0;
    for (const a of p) {
      const q = apply(m, a);
      let best = Infinity;
      for (const b of p) if (b.el === a.el) best = Math.min(best, length(minus(b, q)));
      if (best >= tolerance) return Infinity;
      worst = Math.max(worst, best);
    }
    return worst;
  };
  const holds = (m: M3) => error(m) < tolerance;
  if (p.length === 1) return { group: 'Kh', elements: [], linear: false, principal: null, center };
  const far = p.reduce((a, b) => (length(b) > length(a) ? b : a));
  const main = unit(far);
  const elements: Element3D[] = [];
  const centre = holds(matrixOf(I));
  const add = (kind: Element3D['kind'], n: number, axis: V3, op: Op, label = '') => elements.push({ kind, n, axis, op, label: label || (kind === 'i' ? 'i' : kind === 'σ' ? 'σ' : `${kind}${n}`) });
  if (p.every((a) => length(cross(a, main)) < tolerance)) {
    const side = unit(Math.abs(main.z) < 0.9 ? cross(main, Z) : cross(main, X));
    add('C', 0, main, C(main, PHI), 'C∞');
    add('σ', 1, side, M(side), '∞ σv');
    if (centre) { add('i', 1, main, I); add('C', 2, side, C(side, 180), '∞ C2'); add('σ', 1, main, M(main), 'σh'); add('S', 0, main, S(main, PHI), 'S∞'); }
    return { group: centre ? 'D∞h' : 'C∞v', elements, linear: true, principal: { n: 0, axis: main }, center };
  }

  // Directions candidates : atomes, milieux, différences et normales tirés d'atomes équivalents.
  const dirs: V3[] = [];
  const offer = (v: V3) => { if (length(v) < 0.15) return; const u = unit(v); if (!dirs.some((d) => Math.abs(dot(d, u)) > 0.9995)) dirs.push(u); };
  const kinds = new Map<string, typeof p>();
  for (const a of p) { const near = [...kinds.keys()].find((k) => { const [el, r] = k.split('|'); return el === a.el && Math.abs(Number(r) - length(a)) < tolerance; }); const k = near ?? `${a.el}|${length(a)}`; (kinds.get(k) ?? kinds.set(k, []).get(k)!).push(a); }
  const sets = [...kinds.values()].sort((a, b) => a.length - b.length);
  for (const v of inertia(p)) offer(v);
  p.forEach(offer);
  for (const set of sets) set.forEach((a, i) => set.slice(i + 1).forEach((b) => { offer(plus(a, b)); offer(minus(a, b)); }));
  const seed = sets.filter((s) => s.length > 2)[0]?.slice(0, 12) ?? [];
  seed.forEach((a, i) => seed.slice(i + 1).forEach((b, j) => { offer(cross(a, b)); seed.slice(i + j + 2).forEach((c) => { offer(plus(plus(a, b), c)); offer(cross(minus(b, a), minus(c, a))); }); }));
  if (dirs.length > 6000) dirs.length = 6000;

  for (const d of dirs) {
    if (holds(matrixOf(M(d)))) add('σ', 1, d, M(d));
    let best = 0;
    for (let n = 8; n > 1 && !best; n--) if (holds(rotation(d, 360 / n))) best = n;
    if (best) add('C', best, d, C(d, 360 / best));
    for (const n of [12, 10, 8, 6, 5, 4, 3]) if (holds(matrixOf(S(d, 360 / n)))) { add('S', n, d, S(d, 360 / n)); break; }
  }
  if (centre) add('i', 1, Z, I);
  // Une géométrie approchée accepte plusieurs directions voisines pour un même élément : on garde la meilleure.
  const kept: { e: Element3D; err: number }[] = [];
  for (const e of elements.map((x) => ({ e: x, err: error(matrixOf(x.op)) })).sort((a, b) => b.e.n - a.e.n || a.err - b.err)) {
    if (e.e.kind === 'i' || !kept.some((k) => k.e.kind === e.e.kind && Math.abs(dot(k.e.axis, e.e.axis)) > Math.cos((10 * Math.PI) / 180))) kept.push(e);
  }
  return classify(kept.map((k) => k.e), p, center);
}

/** Axes principaux d'inertie, par la méthode de Jacobi. */
function inertia(p: readonly V3[]): V3[] {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const a of p) { const v = [a.x, a.y, a.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += v[i] * v[j]; }
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(m[a][b]) < 1e-10) continue;
    const t = 0.5 * Math.atan2(2 * m[a][b], m[b][b] - m[a][a]);
    const [c, s] = [Math.cos(t), Math.sin(t)];
    for (let k = 0; k < 3; k++) [m[k][a], m[k][b]] = [c * m[k][a] - s * m[k][b], s * m[k][a] + c * m[k][b]];
    for (let k = 0; k < 3; k++) [m[a][k], m[b][k]] = [c * m[a][k] - s * m[b][k], s * m[a][k] + c * m[b][k]];
    for (let k = 0; k < 3; k++) [v[k][a], v[k][b]] = [c * v[k][a] - s * v[k][b], s * v[k][a] + c * v[k][b]];
  }
  return [0, 1, 2].map((k) => v3(v[0][k], v[1][k], v[2][k]));
}

function classify(raw: Element3D[], p: readonly SymAtom[], center: V3): Found {
  const axes = raw.filter((e) => e.kind === 'C').sort((a, b) => b.n - a.n);
  const planes = raw.filter((e) => e.kind === 'σ');
  const centre = raw.some((e) => e.kind === 'i');
  const high = axes.filter((e) => e.n > 2);
  const n = axes[0]?.n ?? 1;
  const parallel = (a: V3, b: V3) => Math.abs(dot(a, b)) > 0.999;
  const normal = (a: V3, b: V3) => Math.abs(dot(a, b)) < 0.03;
  const onPlane = (e: Element3D) => p.filter((a) => Math.abs(dot(a, e.axis)) < 0.1).length;
  let group: string;
  let main: V3 | null = axes[0]?.axis ?? null;
  const rename = (e: Element3D, label: string): Element3D => ({ ...e, label });
  let elements = raw;
  if (high.length > 1) {
    const c4 = high.filter((e) => e.n === 4).length; const c5 = high.filter((e) => e.n === 5).length;
    group = c5 > 1 ? (centre ? 'Ih' : 'I') : c4 > 1 ? (centre ? 'Oh' : 'O') : centre ? 'Th' : planes.length ? 'Td' : 'T';
    elements = raw.map((e) => (e.kind !== 'σ' ? e : rename(e, group === 'Td' || (group === 'Oh' && !axes.some((a) => a.n === 4 && parallel(a.axis, e.axis))) ? 'σd' : group === 'Oh' ? 'σh' : 'σ')));
  } else if (!axes.length) {
    group = planes.length ? 'Cs' : centre ? 'Ci' : 'C1';
    main = planes[0]?.axis ?? null;
    elements = raw.map((e) => (e.kind === 'σ' ? rename(e, 'σh') : e));
  } else {
    // En D2h ou D2, les trois axes se valent : on garde celui qui porte le plus d'atomes.
    if (n === 2 && axes.length > 1) {
      const s4 = raw.find((e) => e.kind === 'S' && e.n === 4);
      main = s4?.axis ?? [...axes].sort((a, b) => p.filter((x) => length(cross(x, b.axis)) < 0.1).length - p.filter((x) => length(cross(x, a.axis)) < 0.1).length)[0].axis;
    }
    const m = main!;
    const c2 = axes.filter((e) => e.n === 2 && normal(e.axis, m));
    const h = planes.some((e) => parallel(e.axis, m));
    const v = planes.filter((e) => normal(e.axis, m));
    const s = raw.find((e) => e.kind === 'S' && e.n === 2 * n && parallel(e.axis, m));
    if (c2.length >= n) group = h ? `D${n}h` : v.length >= n ? `D${n}d` : `D${n}`;
    else group = h ? `C${n}h` : v.length >= n ? `C${n}v` : s ? `S${2 * n}` : `C${n}`;
    // σd bissecte les axes C2 perpendiculaires ; quand il y a deux familles, σv contient le plus d'atomes.
    const most = Math.max(0, ...v.map(onPlane));
    const two = v.length === n && n % 2 === 0 && n > 2 && new Set(v.map(onPlane)).size > 1;
    elements = raw.map((e) => {
      if (e.kind === 'σ') return rename(e, parallel(e.axis, m) ? 'σh' : group.endsWith('d') ? 'σd' : two && onPlane(e) < most ? 'σd' : 'σv');
      if (e.kind === 'C' && e.n === 2 && normal(e.axis, m) && !/^D[23](h|d)?$/.test(group)) return rename(e, n % 2 === 0 && p.filter((x) => length(cross(x, e.axis)) < 0.1).length === 0 ? 'C2″' : n % 2 === 0 ? 'C2′' : 'C2');
      return e;
    });
  }
  const rank = { C: 0, 'σ': 1, i: 2, S: 3 } as const;
  elements = [...elements].sort((a, b) => rank[a.kind] - rank[b.kind] || b.n - a.n || (a.label < b.label ? -1 : 1));
  return { group, elements, linear: false, principal: main && axes.length ? { n, axis: main } : null, center };
}
