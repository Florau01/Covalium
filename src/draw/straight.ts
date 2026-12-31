// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Graph, graphOf, type Molecule, moveAtoms } from '../core/molecule';
import { perceiveStereo } from '../core/stereo';
import { type FormulaMode, H_BOND, hydrogenAngles } from './scene';

/** Pourquoi une molécule ne peut pas être mise à angle droit. */
export type StraightObstacle = 'ring' | 'stereo' | 'crowded';

interface Spot { readonly id: number; readonly x: number; readonly y: number; readonly h: boolean }

export function straightObstacle(mol: Molecule): StraightObstacle | null {
  const g = graphOf(mol);
  if (g.ringBond.some(Boolean)) return 'ring';
  if (perceiveStereo(mol).units.length) return 'stereo';
  return mol.atoms.some((_, i) => g.neighbors[i].length > 4) ? 'crowded' : null;
}

/**
 * Dessin à angles droits, usuel pour les formules développées des molécules sans cycle.
 * La plus longue chaîne est horizontale ; une liaison s'allonge si les voisins se gênent.
 */
export function straighten(mol: Molecule, mode: FormulaMode): Molecule {
  if (straightObstacle(mol)) return mol;
  const g = graphOf(mol);
  const place = new Map<number, { x: number; y: number }>();
  const seen = new Set<number>();
  let offset = 0;
  mol.atoms.forEach((_, i) => {
    if (seen.has(i)) return;
    const root = chainEnd(g, i);
    const spots = cluster(g, root, -1, 0, mode);
    const x0 = Math.min(...spots.map((s) => s.x));
    for (const s of spots) {
      if (s.h) continue;
      seen.add(s.id);
      place.set(mol.atoms[s.id].id, { x: s.x - x0 + offset, y: s.y });
    }
    offset += Math.max(...spots.map((s) => s.x)) - x0 + 2;
  });
  const mean = (f: (a: { x: number; y: number }) => number, list: readonly { x: number; y: number }[]) => list.reduce((s, a) => s + f(a), 0) / list.length;
  const now = [...place.values()];
  const dx = mean((a) => a.x, mol.atoms) - mean((a) => a.x, now);
  const dy = mean((a) => a.y, mol.atoms) - mean((a) => a.y, now);
  return moveAtoms(mol, (a) => ({ x: place.get(a.id)!.x + dx, y: place.get(a.id)!.y + dy }));
}

/** Intérêt d'une chaîne : sa longueur, puis son nombre de carbones. */
function reach(g: Graph, i: number, from: number): number {
  const own = 1000 + (g.mol.atoms[i].el === 'C' ? 1 : 0);
  return own + Math.max(0, ...g.neighbors[i].filter((n) => n.atom !== from).map((n) => reach(g, n.atom, i)));
}

/** Bout de la chaîne principale, de préférence un CH₃ pour lire la formule de gauche à droite. */
function chainEnd(g: Graph, start: number): number {
  const fragment = [start];
  for (let q = 0; q < fragment.length; q++) for (const n of g.neighbors[fragment[q]]) if (!fragment.includes(n.atom)) fragment.push(n.atom);
  const score = (i: number) => reach(g, i, -1) * 10 + (g.mol.atoms[i].el === 'C' ? 1 + g.implicitH[i] : 0);
  return fragment.filter((i) => g.neighbors[i].length < 2).reduce((p, q) => (score(q) > score(p) ? q : p), start);
}

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

/** Deux étiquettes se gênent-elles ? Une étiquette semi-développée est plus large que haute. */
function clash(a: Spot, b: Spot, mode: FormulaMode): boolean {
  const x = Math.abs(a.x - b.x);
  const y = Math.abs(a.y - b.y);
  if (mode === 'semi') return x < 0.92 && y < 0.55;
  const near = a.h && b.h ? 0.42 : a.h || b.h ? 0.45 : 0.7;
  return x < near && y < near;
}

/** Place l'atome i à l'origine et tout ce qui suit, la chaîne continuant dans la direction `dir`. */
function cluster(g: Graph, i: number, from: number, dir: number, mode: FormulaMode): Spot[] {
  const next = g.neighbors[i].filter((n) => n.atom !== from).map((n) => ({ ...n, deep: reach(g, n.atom, i) }));
  next.sort((p, q) => q.deep - p.deep || g.mol.bonds[p.bond].order - g.mol.bonds[q.bond].order);
  // Tout droit, puis dessus, puis dessous ; le quatrième voisin n'existe qu'au départ.
  const turns = [0, 1, 3, 2].map((t) => (dir + t) % 4);
  const spots: Spot[] = [{ id: i, x: 0, y: 0, h: false }];
  if (mode === 'full') {
    const at = (d: number) => ({ x: DX[d], y: DY[d] });
    const local = new Map<number, { x: number; y: number }>([[i, { x: 0, y: 0 }], ...next.map((n, k) => [n.atom, at(turns[k])] as const)]);
    if (from >= 0) local.set(from, at((dir + 2) % 4));
    const atoms = g.mol.atoms.map((a, k) => ({ ...a, ...(local.get(k) ?? {}) }));
    for (const t of hydrogenAngles({ ...g, mol: { ...g.mol, atoms } }, i)) spots.push({ id: i, x: H_BOND * Math.cos(t), y: H_BOND * Math.sin(t), h: true });
  }
  // Les branches latérales d'abord : c'est la chaîne qui s'écarte pour leur laisser la place.
  next.map((n, k) => ({ n, turn: turns[k] })).reverse().forEach(({ n, turn }) => {
    const child = cluster(g, n.atom, i, turn, mode);
    let shifted: Spot[] = [];
    for (let d = 1; d <= 24; d += 0.25) {
      shifted = child.map((s) => ({ ...s, x: s.x + d * DX[turn], y: s.y + d * DY[turn] }));
      if (!shifted.some((s) => spots.some((o) => !(o.id === i && !o.h && s.id === n.atom && !s.h) && clash(s, o, mode)))) break;
    }
    spots.push(...shifted);
  });
  return spots;
}
