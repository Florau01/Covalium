// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import {
  addAtom, addBond, type Bond, type BondOrder, type BondStereo, bondBetween, bounds, graphOf, type Molecule, moveAtoms,
  updateBond,
} from '../core/molecule';
import { atomNear, bestDirection, dist, type Point, sprout } from './geometry';

// ---------------------------------------------------------------- liaisons

/** Effet d'un clic avec l'outil liaison sur une liaison existante. */
export function applyBondTool(mol: Molecule, b: Bond, order: BondOrder, stereo: BondStereo): Molecule {
  if (order === 1 && (stereo === 'up' || stereo === 'down')) {
    // Un second clic retourne le relief : c'est l'extrémité étroite qui porte la configuration.
    if (b.order === 1 && b.stereo === stereo) return updateBond(mol, b.id, { a: b.b, b: b.a });
    const g = graphOf(mol);
    const degree = (id: number) => g.neighbors[g.atomIndex.get(id)!].length;
    const flip = degree(b.b) > degree(b.a);
    return updateBond(mol, b.id, { order: 1, stereo, ...(flip ? { a: b.b, b: b.a } : {}) });
  }
  if (order === 1 && stereo === 'either') {
    return updateBond(mol, b.id, { order: 1, stereo: b.stereo === 'either' ? 'none' : 'either' });
  }
  if (order === 1) {
    if (b.stereo !== 'none') return updateBond(mol, b.id, { stereo: 'none' });
    return updateBond(mol, b.id, { order: ((b.order % 3) + 1) as BondOrder });
  }
  return updateBond(mol, b.id, { order: b.order === order ? 1 : order, stereo: 'none' });
}

// ---------------------------------------------------------------- cycles

function ringPoints(n: number, center: Point, start: number): Point[] {
  const r = 0.5 / Math.sin(Math.PI / n);
  return Array.from({ length: n }, (_, k) => ({
    x: center.x + r * Math.cos(start + (2 * Math.PI * k) / n),
    y: center.y + r * Math.sin(start + (2 * Math.PI * k) / n),
  }));
}

function placeRing(mol: Molecule, pts: readonly Point[], aromatic: boolean): Molecule {
  let m = mol;
  const ids = pts.map((p) => {
    const near = atomNear(m, p, 0.3);
    if (near !== null) return near;
    const [next, id] = addAtom(m, { el: 'C', ...p });
    m = next;
    return id;
  });
  if (new Set(ids).size !== ids.length) return mol;
  const errors = (x: Molecule) => graphOf(x).valenceError.filter(Boolean).length;
  const close = (phase: number | null): Molecule => {
    let r = m;
    ids.forEach((id, k) => {
      const next = ids[(k + 1) % ids.length];
      const old = bondBetween(r, id, next);
      const want: BondOrder = phase !== null && k % 2 === phase ? 2 : 1;
      if (!old) r = addBond(r, id, next, want);
      else if (want === 2 && old.order === 1) {
        const trial = updateBond(r, old.id, { order: 2 });
        if (errors(trial) <= errors(r)) r = trial;
      }
    });
    return r;
  };
  if (!aromatic) return close(null);
  // Deux formes de Kekulé possibles : on garde celle qui respecte les valences.
  const score = (x: Molecule) => {
    const doubled = new Set<number>();
    let doubles = 0;
    for (const b of x.bonds) {
      if (b.order !== 2) continue;
      if (ids.includes(b.a)) doubled.add(b.a);
      if (ids.includes(b.b)) doubled.add(b.b);
      doubles++;
    }
    return errors(x) * 100 - doubled.size * 10 + doubles;
  };
  const [p, q] = [close(0), close(1)];
  return score(q) < score(p) ? q : p;
}

export type RingTarget = { kind: 'point'; at: Point } | { kind: 'atom'; id: number } | { kind: 'bond'; id: number };

export function addRing(mol: Molecule, target: RingTarget, n: number, aromatic: boolean): Molecule {
  const r = 0.5 / Math.sin(Math.PI / n);
  if (target.kind === 'point') {
    // Une arête en bas pour les cycles impairs, deux sommets verticaux pour l'hexagone.
    return placeRing(mol, ringPoints(n, target.at, Math.PI / 2 + (n % 4 === 0 ? Math.PI / n : 0)), aromatic);
  }
  const g = graphOf(mol);
  if (target.kind === 'atom') {
    const c = mol.atoms[g.atomIndex.get(target.id)!];
    const own = g.neighbors[g.atomIndex.get(c.id)!];
    // En bout de chaîne, le cycle prolonge la liaison : ses deux côtés font alors le même angle avec elle.
    const back = own.length === 1 ? mol.atoms[own[0].atom] : null;
    const dir = back ? Math.atan2(c.y - back.y, c.x - back.x) : bestDirection(mol, c.id);
    const center = { x: c.x + r * Math.cos(dir), y: c.y + r * Math.sin(dir) };
    return placeRing(mol, ringPoints(n, center, dir + Math.PI), aromatic);
  }
  const [i, j] = g.ends[g.bondIndex.get(target.id)!];
  const [a, b] = [mol.atoms[i], mol.atoms[j]];
  const len = dist(a, b) || 1;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const nrm = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  const apothem = 0.5 / Math.tan(Math.PI / n);
  const side = (s: number): Point => ({ x: mid.x + s * apothem * nrm.x, y: mid.y + s * apothem * nrm.y });
  const crowd = (p: Point) => mol.atoms.filter((x) => x.id !== a.id && x.id !== b.id && dist(x, p) < r + 0.25).length;
  const s = crowd(side(1)) <= crowd(side(-1)) ? 1 : -1;
  const center = side(s);
  return placeRing(mol, ringPoints(n, center, Math.atan2(a.y - center.y, a.x - center.x)), aromatic);
}

// ---------------------------------------------------------------- groupes

/** Arbre d'atomes : [élément, ordre de liaison au parent, charge, enfants]. */
type Tree = readonly [string, BondOrder, number, ...Tree[]];

/**
 * Attache un groupe décrit par son arbre (null pour un phényle) et renvoie son premier atome.
 * Contrairement au dessin à la main, deux atomes proches ne sont jamais confondus : la molécule obtenue est toujours la bonne,
 * même sur un cycle très chargé. Parmi plusieurs poses, on garde celle où les atomes se gênent le moins.
 */
export function attachTree(mol: Molecule, atom: number, tree: Tree | null): [Molecule, number] {
  const base = bestDirection(mol, atom);
  const origin = mol.atoms.find((a) => a.id === atom)!;
  const known = mol.atoms.length;
  let best: { mol: Molecule; id: number; cost: number } | null = null;
  for (const stretch of [1, 1.35, 1.8]) for (const turn of [0, 0.3, -0.3, 0.6, -0.6]) for (const side of [1, -1] as const) {
    const dir = base + turn;
    const at = { x: origin.x + stretch * Math.cos(dir), y: origin.y + stretch * Math.sin(dir) };
    let m = mol;
    let id: number;
    if (tree) [m, id] = plant(m, atom, tree, at, dir, side);
    else {
      const ids: number[] = [];
      for (const p of ringPoints(6, { x: at.x + Math.cos(dir), y: at.y + Math.sin(dir) }, dir + Math.PI)) { let i: number; [m, i] = addAtom(m, { el: 'C', ...p }); ids.push(i); }
      ids.forEach((i, k) => { m = addBond(m, i, ids[(k + 1) % 6], k % 2 ? 1 : 2); });
      id = ids[0];
      m = addBond(m, atom, id, 1);
    }
    const [old, fresh] = [m.atoms.slice(0, known), m.atoms.slice(known)];
    const crowd = fresh.reduce((t, p) => t + old.reduce((u, q) => u + (q.id === atom && p.id === id ? 0 : Math.max(0, 0.85 - dist(p, q))), 0), 0);
    const cost = crowd * 10 + (stretch - 1) + Math.abs(turn) * 0.5;
    if (!best || cost < best.cost - 1e-9) best = { mol: m, id, cost };
    if (best.cost === 0) return [best.mol, best.id];
  }
  return [best!.mol, best!.id];
}

/** Pose un arbre à partir d'un point ; les branches partent à 60° de part et d'autre, ou en croix s'il y en a trois. */
function plant(mol: Molecule, parent: number, [el, order, charge, ...children]: Tree, at: Point, dir: number, side: 1 | -1): [Molecule, number] {
  // « @phényle » et « @cyclohexyle » : un cycle entier, attaché par son premier atome.
  if (el.startsWith('@')) {
    let r = mol;
    const ids = ringPoints(6, { x: at.x + Math.cos(dir), y: at.y + Math.sin(dir) }, dir + Math.PI).map((p) => { let i: number; [r, i] = addAtom(r, { el: 'C', ...p }); return i; });
    ids.forEach((i, k) => { r = addBond(r, i, ids[(k + 1) % 6], el === '@phényle' && k % 2 === 0 ? 2 : 1); });
    return [addBond(r, parent, ids[0], 1), ids[0]];
  }
  let [m, id] = addAtom(mol, { el, charge, ...at });
  m = addBond(m, parent, id, order);
  // Une liaison triple, ou deux doubles qui se suivent, sont droites.
  const straight = order === 3 || children[0]?.[1] === 3 || (order === 2 && children[0]?.[1] === 2);
  const turns = children.length === 3 ? [Math.PI / 2, -Math.PI / 2, 0] : children.length === 2 ? [Math.PI / 3, -Math.PI / 3] : [straight ? 0 : (side * Math.PI) / 3];
  // La branche la plus longue part droit devant.
  [...children].sort((x, y) => x.length - y.length).forEach((c, k) => {
    const d = dir + turns[k];
    [m] = plant(m, id, c, { x: at.x + Math.cos(d), y: at.y + Math.sin(d) }, d, side === 1 ? -1 : 1);
  });
  return [m, id];
}

// ---------------------------------------------------------------- transformations

export function centerOf(mol: Molecule, ids?: ReadonlySet<number>): Point {
  const b = bounds(ids?.size ? { ...mol, atoms: mol.atoms.filter((a) => ids.has(a.id)) } : mol);
  return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: 0, y: 0 };
}

export function rotate(mol: Molecule, angle: number, center: Point, ids?: ReadonlySet<number>): Molecule {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return moveAtoms(mol, (a) => ({
    x: center.x + c * (a.x - center.x) - s * (a.y - center.y),
    y: center.y + s * (a.x - center.x) + c * (a.y - center.y),
  }), ids);
}

/** Image dans un miroir vertical : les reliefs sont conservés, la molécule devient son énantiomère. */
export function mirror(mol: Molecule, center: Point, ids?: ReadonlySet<number>): Molecule {
  const m = moveAtoms(mol, (a) => ({ x: 2 * center.x - a.x, y: a.y }), ids);
  return m.orbitals ? { ...m, orbitals: m.orbitals.map((o) => (!ids || o.atoms.every((x) => ids.has(x)) ? { ...o, turn: -o.turn } : o)) } : m;
}

/** Demi-tour dans l'espace autour d'un axe vertical : la molécule reste la même, les reliefs s'inversent. */
export function turnOver(mol: Molecule, center: Point, ids?: ReadonlySet<number>): Molecule {
  const m = mirror(mol, center, ids);
  return {
    ...m,
    bonds: m.bonds.map((b) => {
      if (ids?.size && !(ids.has(b.a) && ids.has(b.b))) return b;
      return b.stereo === 'up' ? { ...b, stereo: 'down' as const } : b.stereo === 'down' ? { ...b, stereo: 'up' as const } : b;
    }),
  };
}

/** Atomes du même fragment. */
export function fragmentOf(mol: Molecule, id: number): Set<number> {
  const g = graphOf(mol);
  const out = new Set([id]);
  const stack = [g.atomIndex.get(id)!];
  while (stack.length) {
    for (const n of g.neighbors[stack.pop()!]) {
      const k = mol.atoms[n.atom].id;
      if (!out.has(k)) { out.add(k); stack.push(n.atom); }
    }
  }
  return out;
}

/** Chaîne en zigzag depuis un point ou un atome vers le pointeur. */
export function addChain(mol: Molecule, start: number | Point, to: Point): { mol: Molecule; count: number } {
  const origin = typeof start === 'number' ? mol.atoms.find((a) => a.id === start)! : start;
  const dx = to.x - origin.x;
  const dy = to.y - origin.y;
  const step = Math.cos(Math.PI / 6);
  const count = Math.min(60, Math.max(1, Math.round(Math.hypot(dx, dy) / step)));
  const axis = Math.round(Math.atan2(dy, dx) / (Math.PI / 6)) * (Math.PI / 6);
  let m = mol;
  let id: number;
  if (typeof start === 'number') id = start;
  else [m, id] = addAtom(m, { el: 'C', ...start });
  // Le zigzag s'ouvre du côté où se trouve le pointeur.
  const cross = Math.cos(axis) * dy - Math.sin(axis) * dx;
  let up = cross >= -1e-9 ? 1 : -1;
  for (let k = 0; k < count; k++) {
    [m, id] = sprout(m, id, axis + (up * Math.PI) / 6);
    up = -up;
  }
  return { mol: m, count };
}
