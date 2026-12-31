// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Graph, graphOf, type Molecule } from './molecule';

/**
 * Unité stéréogénique lue sur le dessin.
 * TH : `carriers` contient 4 indices d'atomes, `focus` y tenant la place de l'hydrogène
 *      implicite ou du doublet. config 1 : vus depuis carriers[0], les trois autres
 *      tournent dans le sens antihoraire ; config 2 : sens horaire.
 * CT : `carriers` contient un voisin de chaque extrémité. config 1 : opposés ; 2 : du même côté.
 * AX : axe chiral (allène ou biaryle). `carriers` contient les deux voisins de foci[0] puis ceux de
 *      foci[1], une extrémité tenant la place de son hydrogène implicite. Même convention que TH.
 * `path` relie les deux extrémités, elles comprises ; `bond` est la liaison du milieu.
 */
export type StereoUnit =
  | { readonly kind: 'TH'; readonly focus: number; readonly carriers: readonly number[]; readonly config: 1 | 2 }
  | {
      readonly kind: 'CT'; readonly bond: number; readonly foci: readonly [number, number]; readonly path: readonly number[];
      readonly carriers: readonly [number, number]; readonly config: 1 | 2;
    }
  | {
      readonly kind: 'AX'; readonly type: 'allene' | 'biaryl'; readonly bond: number; readonly foci: readonly [number, number]; readonly path: readonly number[];
      readonly carriers: readonly number[]; readonly config: 1 | 2;
    };

/** Position qui pourrait être stéréogénique mais dont la configuration n'est pas dessinée. */
export type OpenSite =
  | { readonly kind: 'TH'; readonly focus: number }
  | { readonly kind: 'CT' | 'AX'; readonly type?: 'allene' | 'biaryl'; readonly bond: number; readonly foci: readonly [number, number]; readonly path: readonly number[] };

type Vec = readonly [number, number, number];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const det = (a: Vec, b: Vec, c: Vec) =>
  a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);

/** Volume signé : > 0 si, vus depuis p[0], p[1..3] tournent dans le sens horaire. */
export function signedVolume(p: readonly Vec[]): number {
  return det(sub(p[1], p[0]), sub(p[2], p[0]), sub(p[3], p[0]));
}

/** L'atome peut-il être un centre tétraédrique ? (La nature des substituants n'est pas examinée ici.) */
export function isTetrahedral(g: Graph, i: number): boolean {
  const atom = g.mol.atoms[i];
  const nb = g.neighbors[i];
  const h = g.implicitH[i];
  if (nb.length < 3 || nb.length > 4 || h > 1) return false;
  const coordination = nb.length + h;
  const multiple = nb.filter((n) => g.mol.bonds[n.bond].order > 1).length;
  switch (atom.el) {
    case 'C': case 'Si': case 'Ge': case 'Sn': case 'B':
      return coordination === 4 && multiple === 0;
    case 'N':
      if (coordination === 4) return multiple === 0 || atom.charge === 0;
      // Une amine s'inverse trop vite, sauf si un petit cycle ou un pontage la bloque.
      if (coordination !== 3 || h || multiple || atom.charge !== 0) return false;
      return nb.every((n) => g.ringBond[n.bond]) || nb.some((n) => g.ringSize[n.bond] === 3);
    case 'P': case 'As': case 'Sb':
      return coordination === 4 || (coordination === 3 && multiple === 0 && atom.charge === 0);
    case 'S': case 'Se': case 'Te':
      return coordination === 4 || (coordination === 3 && (multiple === 1 || atom.charge === 1));
    default:
      return false;
  }
}

export function tetrahedralConfig(g: Graph, i: number): 1 | 2 | 0 {
  const { mol } = g;
  const nb = g.neighbors[i];
  const c = mol.atoms[i];
  let lift = 0;
  let marked = 0;
  const p: Vec[] = nb.map((n) => {
    const b = mol.bonds[n.bond];
    const o = mol.atoms[n.atom];
    const d = Math.hypot(o.x - c.x, o.y - c.y) || 1;
    let z = 0;
    if (b.a === c.id && (b.stereo === 'up' || b.stereo === 'down')) {
      z = b.stereo === 'up' ? 1 : -1;
      marked++;
    } else if (b.a === c.id && b.stereo === 'either') {
      marked = NaN;
    }
    lift += z;
    return [(o.x - c.x) / d, (o.y - c.y) / d, z];
  });
  if (!(marked > 0)) return 0;
  if (p.length === 4) {
    const v = signedVolume(p);
    return Math.abs(v) < 0.05 ? 0 : v > 0 ? 2 : 1;
  }
  // Trois voisins : le quatrième (H ou doublet) est à l'opposé des autres.
  const angles = p.map((v) => Math.atan2(v[1], v[0]));
  const order = [0, 1, 2].sort((a, b) => angles[a] - angles[b]);
  const gaps = order.map((k, j) => {
    const next = order[(j + 1) % 3];
    return (angles[next] - angles[k] + 2 * Math.PI) % (2 * Math.PI);
  });
  if (Math.abs(Math.max(...gaps) - Math.PI) < 0.09) {
    // Dessin en T : le volume est nul dans le plan, seul le relief compte.
    if (lift === 0) return 0;
    // Vus de face, order[] est antihoraire. Un trait plein place H derrière.
    const even = (order[0] + 1) % 3 === order[1];
    const ccw = even === lift > 0;
    // Vu depuis carriers[0], les autres étant (1, 2, H) : permutation impaire de « vu depuis H ».
    return ccw ? 1 : 2;
  }
  const v = det(p[0], p[1], p[2]);
  if (Math.abs(v) < 0.05) return 0;
  // Volume avec H en -(somme) : du même signe que -det.
  const h: Vec = [-(p[0][0] + p[1][0] + p[2][0]), -(p[0][1] + p[1][1] + p[2][1]), -(p[0][2] + p[1][2] + p[2][2])];
  return signedVolume([...p, h]) > 0 ? 2 : 1;
}

/** La double liaison peut-elle présenter une isomérie Z/E ? */
export function isStereoDouble(g: Graph, bond: number): boolean {
  const b = g.mol.bonds[bond];
  if (b.order !== 2 || (g.ringSize[bond] > 0 && g.ringSize[bond] < 8)) return false;
  return g.ends[bond].every((i) => {
    const el = g.mol.atoms[i].el;
    if (el !== 'C' && el !== 'N' && el !== 'Si' && el !== 'Ge') return false;
    const others = g.neighbors[i].filter((n) => n.bond !== bond);
    if (!others.length || others.length > 2 || g.implicitH[i] > 1) return false;
    return others.every((n) => g.mol.bonds[n.bond].order === 1);
  });
}

export function doubleBondConfig(g: Graph, bond: number, foci: readonly [number, number] = g.ends[bond]): { carriers: [number, number]; config: 1 | 2 } | null {
  const { mol } = g;
  if (mol.bonds[bond].stereo === 'either') return null;
  const [i, j] = foci;
  const [p, q] = [mol.atoms[i], mol.atoms[j]];
  const axis = [q.x - p.x, q.y - p.y];
  const len = Math.hypot(axis[0], axis[1]) || 1;
  const pick = (end: number): { atom: number; side: number } | null => {
    const o = mol.atoms[end];
    let best: { atom: number; side: number } | null = null;
    for (const n of g.neighbors[end]) {
      if (mol.bonds[n.bond].order > 1) continue;
      if (mol.bonds[n.bond].stereo === 'either') return null;
      const s = mol.atoms[n.atom];
      const d = Math.hypot(s.x - o.x, s.y - o.y) || 1;
      const side = (axis[0] * (s.y - o.y) - axis[1] * (s.x - o.x)) / (len * d);
      if (!best || Math.abs(side) > Math.abs(best.side)) best = { atom: n.atom, side };
    }
    return best && Math.abs(best.side) > 0.08 ? best : null;
  };
  const a = pick(i);
  const b = pick(j);
  if (!a || !b) return null;
  return { carriers: [a.atom, b.atom], config: a.side * b.side > 0 ? 2 : 1 };
}

/** Suite de doubles liaisons cumulées, comme C=C=C. `path` va d'une extrémité à l'autre. */
export interface Cumulene { readonly path: readonly number[]; readonly bond: number }
export function cumulenes(g: Graph): Cumulene[] {
  const { mol } = g;
  const doubles = (i: number) => g.neighbors[i].filter((n) => mol.bonds[n.bond].order === 2);
  const inner = (i: number) => g.neighbors[i].length === 2 && doubles(i).length === 2 && !g.implicitH[i];
  const out: Cumulene[] = [];
  mol.atoms.forEach((_, start) => {
    if (inner(start) || doubles(start).length !== 1) return;
    const path = [start];
    const bonds: number[] = [];
    let next = doubles(start)[0];
    for (;;) {
      path.push(next.atom);
      bonds.push(next.bond);
      if (!inner(next.atom)) break;
      next = doubles(next.atom).find((n) => n.bond !== bonds.at(-1))!;
    }
    if (path.length > 2 && start < path[path.length - 1]) out.push({ path, bond: bonds[bonds.length >> 1] });
  });
  return out;
}

/** Substituants d'une extrémité d'axe, l'atome lui-même tenant la place d'un hydrogène implicite ; null si elle ne convient pas. */
function axisCarriers(g: Graph, end: number, toward: number): [number, number] | null {
  const others = g.neighbors[end].filter((n) => n.atom !== toward).map((n) => n.atom);
  if (others.length === 2 && !g.implicitH[end]) return [others[0], others[1]];
  return others.length === 1 && (g.implicitH[end] === 1 || g.mol.atoms[end].el === 'N') ? [others[0], end] : null;
}

/** Liaison simple entre deux cycles plans dont chaque extrémité est entourée de deux atomes de cycle. */
export function isBiarylAxis(g: Graph, bond: number): boolean {
  const { mol } = g;
  if (mol.bonds[bond].order !== 1 || g.ringSize[bond] === 5 || g.ringSize[bond] === 6 || (g.ringSize[bond] > 0 && g.ringSize[bond] < 5)) return false;
  return g.ends[bond].every((i) => {
    const el = mol.atoms[i].el;
    const others = g.neighbors[i].filter((n) => n.bond !== bond);
    if ((el !== 'C' && el !== 'N') || others.length !== 2 || g.implicitH[i]) return false;
    if (el === 'C' && !others.some((n) => mol.bonds[n.bond].order === 2)) return false;
    return others.every((n) => g.ringBond[n.bond] && mol.atoms[n.atom].el !== 'H');
  });
}

/** Nombre de positions ortho encombrées autour d'un axe biaryle (0 à 4). */
export function orthoCount(g: Graph, bond: number): number {
  return g.ends[bond].reduce((s, i) => s + g.neighbors[i].filter((n) => n.bond !== bond && g.neighbors[n.atom].some((m) => m.atom !== i && !(g.ringBond[m.bond] && g.ringSize[m.bond] <= 6 && sameRing(g, i, n.atom, m.atom)) && g.mol.atoms[m.atom].el !== 'H')).length, 0);
}
/** `c` prolonge-t-il, depuis `b`, un petit cycle qui passe par a–b ? */
function sameRing(g: Graph, a: number, b: number, c: number): boolean {
  let front = [c];
  const seen = new Set([b, c]);
  for (let d = 0; d < 4; d++) {
    const next: number[] = [];
    for (const u of front) for (const n of g.neighbors[u]) {
      if (n.atom === a) return true;
      if (!seen.has(n.atom)) { seen.add(n.atom); next.push(n.atom); }
    }
    front = next;
  }
  return false;
}

/** Configuration d'un axe : le relief dessiné à une extrémité, l'autre restant dans le plan. */
export function axisConfig(g: Graph, foci: readonly [number, number], carriers: readonly number[]): 1 | 2 | 0 {
  const { mol } = g;
  const [X, Y] = foci.map((i) => mol.atoms[i]);
  const len = Math.hypot(Y.x - X.x, Y.y - X.y) || 1;
  const n = [-(Y.y - X.y) / len, (Y.x - X.x) / len];
  let marked = false;
  const points = foci.flatMap((f, k) => {
    const o = mol.atoms[f];
    const pair = [carriers[2 * k], carriers[2 * k + 1]].map((c) => {
      if (c === f) return null;
      const b = mol.bonds[g.neighbors[f].find((x) => x.atom === c)!.bond];
      const q = mol.atoms[c];
      const d = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      const z = b.a === o.id ? (b.stereo === 'up' ? 1 : b.stereo === 'down' ? -1 : 0) : 0;
      if (z) marked = true;
      return { side: ((q.x - o.x) * n[0] + (q.y - o.y) * n[1]) / d, z };
    });
    // Un voisin sans relief, ou l'hydrogène implicite, est à l'opposé de l'autre.
    const full = pair.map((p, i) => p ?? { side: -pair[1 - i]!.side, z: -pair[1 - i]!.z });
    if (full[0].z && !full[1].z) full[1] = { ...full[1], z: -full[0].z };
    else if (full[1].z && !full[0].z) full[0] = { ...full[0], z: -full[1].z };
    return full.map((p): Vec => [k * 2 + (k ? 0.5 : -0.5), p.side, p.z]);
  });
  if (!marked) return 0;
  // Repère (axe, normale dans le plan, hauteur) : direct, comme (x, y, z).
  const v = signedVolume(points);
  return Math.abs(v) < 0.05 ? 0 : v > 0 ? 2 : 1;
}

export function perceiveStereo(mol: Molecule): { units: StereoUnit[]; open: OpenSite[] } {
  const g = graphOf(mol);
  const units: StereoUnit[] = [];
  const open: OpenSite[] = [];
  mol.atoms.forEach((_, i) => {
    if (!isTetrahedral(g, i)) return;
    const config = tetrahedralConfig(g, i);
    if (!config) {
      // L'azote d'une cage est en général fixé par les centres voisins : on ne réclame pas son relief.
      if (mol.atoms[i].el !== 'N' || mol.atoms[i].charge) open.push({ kind: 'TH', focus: i });
      return;
    }
    const carriers = g.neighbors[i].map((n) => n.atom);
    if (carriers.length === 3) carriers.push(i);
    units.push({ kind: 'TH', focus: i, carriers, config });
  });
  mol.bonds.forEach((_, k) => {
    if (isBiarylAxis(g, k)) {
      // Un biaryle tourne en général librement : sans relief dessiné, on ne réclame rien.
      const foci = g.ends[k];
      const carriers = [...axisCarriers(g, foci[0], foci[1])!, ...axisCarriers(g, foci[1], foci[0])!];
      const config = axisConfig(g, foci, carriers);
      if (config) units.push({ kind: 'AX', type: 'biaryl', bond: k, foci, path: foci, carriers, config });
      return;
    }
    if (!isStereoDouble(g, k)) return;
    const c = doubleBondConfig(g, k);
    if (c) units.push({ kind: 'CT', bond: k, foci: g.ends[k], path: g.ends[k], ...c });
    else open.push({ kind: 'CT', bond: k, foci: g.ends[k], path: g.ends[k] });
  });
  for (const { path, bond } of cumulenes(g)) {
    const foci: [number, number] = [path[0], path[path.length - 1]];
    if (g.ringSize[bond] > 0 && g.ringSize[bond] < 8) continue;
    const near = axisCarriers(g, foci[0], path[1]);
    const far = axisCarriers(g, foci[1], path[path.length - 2]);
    if (!near || !far) continue;
    if (path.length % 2 === 0) {
      // Nombre impair de doubles liaisons : les substituants restent dans un même plan, comme pour Z/E.
      const c = doubleBondConfig(g, bond, foci);
      if (c) units.push({ kind: 'CT', bond, foci, path, ...c });
      else open.push({ kind: 'CT', bond, foci, path });
      continue;
    }
    const carriers = [...near, ...far];
    const config = axisConfig(g, foci, carriers);
    if (config) units.push({ kind: 'AX', type: 'allene', bond, foci, path, carriers, config });
    else open.push({ kind: 'AX', type: 'allene', bond, foci, path });
  }
  return { units, open };
}
