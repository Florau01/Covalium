// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { addAtom, addBond, type BondOrder, bondBetween, graphOf, type Molecule } from '../core/molecule';

export interface Point { readonly x: number; readonly y: number }

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const TAU = 2 * Math.PI;
const norm = (a: number) => ((a % TAU) + TAU) % TAU;

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export type Hit = { kind: 'atom'; id: number } | { kind: 'bond'; id: number } | null;

export function hitTest(mol: Molecule, p: Point, reach = 1): Hit {
  let best: Hit = null;
  let d = 0.34 * reach;
  for (const a of mol.atoms) {
    const k = dist(a, p);
    if (k < d) [d, best] = [k, { kind: 'atom', id: a.id }];
  }
  if (best) return best;
  const g = graphOf(mol);
  d = 0.22 * reach;
  mol.bonds.forEach((b, i) => {
    const [u, v] = g.ends[i];
    const k = distToSegment(p, mol.atoms[u], mol.atoms[v]);
    if (k < d) [d, best] = [k, { kind: 'bond', id: b.id }];
  });
  return best;
}

export function atomNear(mol: Molecule, p: Point, radius: number, except?: ReadonlySet<number>): number | null {
  let best: number | null = null;
  let d = radius;
  for (const a of mol.atoms) {
    if (except?.has(a.id)) continue;
    const k = dist(a, p);
    if (k < d) [d, best] = [k, a.id];
  }
  return best;
}

/** Encombrement autour d'un point : plus c'est petit, plus la place est libre. */
function crowding(mol: Molecule, p: Point, except: number): number {
  let s = 0;
  for (const a of mol.atoms) if (a.id !== except) s += Math.exp(-3 * dist(a, p));
  return s;
}

/** Meilleure direction (radians) pour une nouvelle liaison partant d'un atome. */
export function bestDirection(mol: Molecule, id: number, order: BondOrder = 1): number {
  const g = graphOf(mol);
  const i = g.atomIndex.get(id)!;
  const c = mol.atoms[i];
  const at = (a: number): Point => ({ x: c.x + Math.cos(a), y: c.y + Math.sin(a) });
  const used = g.neighbors[i].map((n) => norm(Math.atan2(mol.atoms[n.atom].y - c.y, mol.atoms[n.atom].x - c.x)));
  if (!used.length) return Math.PI / 6;
  const choose = (list: number[]) =>
    list.map((a) => [crowding(mol, at(a), id), a] as const).reduce((p, q) => (q[0] < p[0] - 1e-6 ? q : p))[1];
  if (used.length === 1) {
    const first = mol.bonds[g.neighbors[i][0].bond].order;
    if (order === 3 || first === 3 || (order === 2 && first === 2)) return norm(used[0] + Math.PI);
    return choose([used[0] + TAU / 3, used[0] - TAU / 3]);
  }
  const sorted = [...used].sort((a, b) => a - b);
  const gaps = sorted.map((a, k) => ({ from: a, size: norm(sorted[(k + 1) % sorted.length] - a) || TAU }));
  const widest = Math.max(...gaps.map((x) => x.size));
  const open = gaps.filter((x) => x.size > widest - 0.1);
  return norm(choose(open.map((x) => x.from + x.size / 2)));
}

/** Ajoute une liaison vers un nouvel atome, ou vers l'atome déjà présent à cet endroit. */
export function sprout(mol: Molecule, from: number, angle: number, el = 'C', order: BondOrder = 1): [Molecule, number] {
  const c = mol.atoms.find((a) => a.id === from)!;
  const p = { x: c.x + Math.cos(angle), y: c.y + Math.sin(angle) };
  const existing = atomNear(mol, p, 0.3, new Set([from]));
  if (existing !== null) return [bondBetween(mol, from, existing) ? mol : addBond(mol, from, existing, order), existing];
  const [m, id] = addAtom(mol, { el, ...p });
  return [addBond(m, from, id, order), id];
}

export const snapAngle = (a: number, step = Math.PI / 12) => Math.round(a / step) * step;

export function inPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
