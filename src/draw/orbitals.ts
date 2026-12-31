// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { ATOM_ORBITALS, bondBetween, graphOf, MAX_ORBITALS, type Molecule, type Orbital, type OrbitalKind, withOrbitals } from '../core/molecule';
import { written } from '../core/generic';
import { bestDirection, type Point } from './geometry';

/** Longueur d'une liaison à l'écran ; la même que dans scene.ts, qui dépend de ce fichier. */
const B = 44;
const TAU = 2 * Math.PI;
const screen = (p: Point): Point => ({ x: p.x * B, y: -p.y * B });
export const onAtom = (kind: OrbitalKind): boolean => ATOM_ORBITALS.includes(kind as 'p');
/** Ce qui s'écrit : σ*, sp³, d. */
export const ORBITAL_SIGN: Readonly<Record<OrbitalKind, string>> = { s: 's', p: 'p', sp: 'sp', sp2: 'sp²', sp3: 'sp³', d: 'd', dz2: 'dz²', sigma: 'σ', 'sigma*': 'σ*', pi: 'π', 'pi*': 'π*' };

// ---------------------------------------------------------------- pose

/** Direction de la première liaison d'un atome, dans le repère du dessin (y vers le haut). */
function reference(mol: Molecule, id: number): number {
  const g = graphOf(mol);
  const i = g.atomIndex.get(id)!;
  const n = g.neighbors[i][0];
  if (!n) return 0;
  const [a, b] = [mol.atoms[i], mol.atoms[n.atom]];
  return Math.atan2(b.y - a.y, b.x - a.x);
}
export const angleOf = (mol: Molecule, o: Orbital): number => {
  if (o.atoms.length === 1) return reference(mol, o.atoms[0]) + o.turn;
  const [a, b] = o.atoms.map((id) => mol.atoms.find((x) => x.id === id)!);
  return Math.atan2(b.y - a.y, b.x - a.x);
};
/** Direction qui gêne le moins : p et d à l'écart des liaisons, une hybride dans la place libre. */
function defaultAngle(mol: Molecule, id: number, kind: OrbitalKind): number {
  if (kind === 's') return 0;
  const g = graphOf(mol);
  const i = g.atomIndex.get(id)!;
  if (kind.startsWith('sp')) return bestDirection(mol, id);
  const lines = g.neighbors[i].map((n) => Math.atan2(mol.atoms[n.atom].y - mol.atoms[i].y, mol.atoms[n.atom].x - mol.atoms[i].x));
  if (kind === 'd') return (lines[0] ?? 0) + Math.PI / 4;
  // À égalité, une orbitale p se dessine debout.
  let best = Math.PI / 2; let score = -Infinity;
  for (let k = 0; k < 12; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 12;
    const free = Math.min(1.05, ...lines.map((b) => Math.abs(Math.asin(Math.sin(a - b)))));
    const s = free - 0.12 * Math.abs(Math.cos(a));
    if (s > score + 1e-6) { score = s; best = a; }
  }
  return best;
}
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

/** Pose une orbitale ; renvoie aussi son identifiant, ou celui de la même déjà en place. Null si la cible ne convient pas. */
export function addOrbital(mol: Molecule, target: readonly number[], kind: OrbitalKind, more: Partial<Pick<Orbital, 'phase' | 'electrons' | 'size'>> & { angle?: number } = {}): [Molecule, number] | null {
  const list = mol.orbitals ?? [];
  let atoms = target;
  if (onAtom(kind)) { if (atoms.length !== 1) return null; } else {
    // Un atome qui n'a qu'une liaison la désigne sans ambiguïté.
    if (atoms.length === 1) { const g = graphOf(mol); const near = g.neighbors[g.atomIndex.get(atoms[0])!]; if (near.length !== 1) return null; atoms = [atoms[0], mol.atoms[near[0].atom].id]; }
    if (!bondBetween(mol, atoms[0], atoms[1])) return null;
    // De gauche à droite : le premier lobe d'une orbitale π est alors en haut.
    const [p, q] = atoms.map((id) => mol.atoms.find((a) => a.id === id)!);
    if (kind.startsWith('pi') && (q.x < p.x - 1e-6 || (Math.abs(q.x - p.x) < 1e-6 && q.y < p.y))) atoms = [atoms[1], atoms[0]];
  }
  const { angle, ...rest } = more;
  const same = angle === undefined && list.find((o) => o.kind === kind && o.atoms.length === atoms.length && o.atoms.every((x) => atoms.includes(x)));
  if (same) return [mol, same.id];
  if (list.length >= MAX_ORBITALS) return null;
  const turn = onAtom(kind) ? wrap((angle ?? defaultAngle(mol, atoms[0], kind)) - reference(mol, atoms[0])) : 0;
  const o: Orbital = { id: mol.nextId, atoms: atoms as Orbital['atoms'], kind, turn, phase: 1, size: 1, electrons: kind === 'sigma' || kind === 'pi' ? 2 : 0, ...rest };
  return [{ ...mol, nextId: mol.nextId + 1, orbitals: [...list, o] }, o.id];
}
export const changeOrbital = (mol: Molecule, id: number, patch: Partial<Orbital>): Molecule =>
  ({ ...mol, orbitals: (mol.orbitals ?? []).map((o) => (o.id === id ? { ...o, ...patch, turn: wrap(patch.turn ?? o.turn) } : o)) });
export const aimOrbital = (mol: Molecule, id: number, angle: number): Molecule => {
  const o = mol.orbitals?.find((x) => x.id === id);
  return !o || o.atoms.length > 1 ? mol : changeOrbital(mol, id, { turn: angle - reference(mol, o.atoms[0]) });
};
export const dropOrbital = (mol: Molecule, id: number): Molecule => withOrbitals(mol, (mol.orbitals ?? []).filter((o) => o.id !== id));

// ---------------------------------------------------------------- formes

interface Disc { readonly x: number; readonly y: number; readonly r: number }
/** Un lobe à l'écran : son contour, sa phase et quelques disques qui le remplissent. */
export interface Lobe { readonly d: string; readonly sign: 1 | -1; readonly orbital: number; readonly discs: readonly Disc[] }
const f = (x: number) => x.toFixed(1);
/** Goutte qui part d'un point : longueur et largeur en longueurs de liaison. */
function drop(o: Point, a: number, l: number, w: number): { d: string; discs: Disc[] } {
  const [c, s, L, H] = [Math.cos(a), Math.sin(a), l * B, (w * B) / 2];
  const at = (x: number, y: number) => `${f(o.x + c * x * L - s * y * H)} ${f(o.y + s * x * L + c * y * H)}`;
  const d = `M${at(0, 0)}C${at(0.16, -0.75)} ${at(0.4, -1)} ${at(0.63, -1)}C${at(0.87, -1)} ${at(1, -0.55)} ${at(1, 0)}C${at(1, 0.55)} ${at(0.87, 1)} ${at(0.63, 1)}C${at(0.4, 1)} ${at(0.16, 0.75)} ${at(0, 0)}Z`;
  const disc = (x: number, r: number): Disc => ({ x: o.x + c * x * L, y: o.y + s * x * L, r: r * H });
  return { d, discs: [disc(0.32, 0.7), disc(0.62, 1), disc(0.85, 0.6)] };
}
function oval(o: Point, a: number, rx: number, ry: number): { d: string; discs: Disc[] } {
  const [c, s, X, Y] = [Math.cos(a), Math.sin(a), rx * B, ry * B];
  const p = (k: number) => `${f(o.x + k * c * X)} ${f(o.y + k * s * X)}`;
  const arc = `A${f(X)} ${f(Y)} ${f((a * 180) / Math.PI)} 1 1 `;
  const gap = Math.max(0, X - Y);
  return { d: `M${p(-1)}${arc}${p(1)}${arc}${p(-1)}Z`, discs: [-1, 0, 1].map((k) => ({ x: o.x + k * c * gap, y: o.y + k * s * gap, r: Y })) };
}
/** Nuage π d'un côté de la liaison, posé sur ses deux atomes. */
function cloud(p: Point, q: Point, h: number): { d: string; discs: Disc[] } {
  const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const [e, n] = [{ x: (q.x - p.x) / l, y: (q.y - p.y) / l }, { x: -(q.y - p.y) / l, y: (q.x - p.x) / l }];
  const at = (x: number, y: number): Point => ({ x: p.x + e.x * x + n.x * y * h * B, y: p.y + e.y * x + n.y * y * h * B });
  const t = (x: number, y: number) => { const z = at(x, y); return `${f(z.x)} ${f(z.y)}`; };
  const k = 0.42 * B;
  return {
    d: `M${t(0, 0)}C${t(-0.5 * k, 0.35)} ${t(-0.9 * k, 1)} ${t(l * 0.5, 1)}C${t(l + 0.9 * k, 1)} ${t(l + 0.5 * k, 0.35)} ${t(l, 0)}C${t(l * 0.86, 0.42)} ${t(l * 0.14, 0.42)} ${t(0, 0)}Z`,
    discs: [0, 0.5, 1].map((x) => ({ ...at(x * l, x === 0.5 ? 0.68 : 0.55), r: 0.3 * Math.abs(h) * B })),
  };
}

/** Lobes d'une orbitale, à l'écran. */
export function lobesOf(mol: Molecule, o: Orbital): Lobe[] {
  const g = graphOf(mol);
  if (o.atoms.some((id) => !g.atomIndex.has(id))) return [];
  const [p, q] = o.atoms.map((id) => screen(mol.atoms[g.atomIndex.get(id)!]));
  const a = -angleOf(mol, o);
  const k = o.size;
  const mk = (x: { d: string; discs: Disc[] }, sign: 1 | -1): Lobe => ({ ...x, sign: (sign * o.phase) as 1 | -1, orbital: o.id });
  if (!q) {
    const hybrid = (l: number, w: number, back: number) => [mk(drop(p, a, l * k, w * k), 1), mk(drop(p, a + Math.PI, back * k, back * 0.82 * k), -1)];
    switch (o.kind) {
      case 's': return [mk(oval(p, 0, 0.44 * k, 0.44 * k), 1)];
      case 'sp': return hybrid(0.92, 0.52, 0.46);
      case 'sp2': return hybrid(0.95, 0.54, 0.4);
      case 'sp3': return hybrid(0.98, 0.56, 0.34);
      case 'd': return [0, 1, 2, 3].map((i) => mk(drop(p, a + (i * Math.PI) / 2, 0.76 * k, 0.42 * k), i % 2 ? -1 : 1));
      case 'dz2': return [mk(drop(p, a, 0.88 * k, 0.46 * k), 1), mk(drop(p, a + Math.PI, 0.88 * k, 0.46 * k), 1), mk(oval(p, a + Math.PI / 2, 0.46 * k, 0.14 * k), -1)];
      default: return [mk(drop(p, a, 0.88 * k, 0.5 * k), 1), mk(drop(p, a + Math.PI, 0.88 * k, 0.5 * k), -1)];
    }
  }
  const l = Math.hypot(q.x - p.x, q.y - p.y) / B;
  const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  switch (o.kind) {
    case 'sigma': return [mk(oval(mid, a, l / 2 + 0.16, 0.25 * k), 1)];
    case 'sigma*': {
      const inner = Math.max(0.1, l / 2 - 0.05);
      return [mk(drop(p, a, inner, 0.36 * k), 1), mk(drop(q, a + Math.PI, inner, 0.36 * k), -1), mk(drop(p, a + Math.PI, 0.82 * k, 0.5 * k), -1), mk(drop(q, a, 0.82 * k, 0.5 * k), 1)];
    }
    case 'pi': return [mk(cloud(p, q, -0.86 * k), 1), mk(cloud(p, q, 0.86 * k), -1)];
    default: {
      // Les lobes de π* s'écartent l'un de l'autre, comme le veut le plan nodal.
      const tilt = 0.26;
      const up = a - Math.PI / 2;
      return [mk(drop(p, up - tilt, 0.88 * k, 0.46 * k), 1), mk(drop(p, up + Math.PI + tilt, 0.88 * k, 0.46 * k), -1), mk(drop(q, up + tilt, 0.88 * k, 0.46 * k), -1), mk(drop(q, up + Math.PI - tilt, 0.88 * k, 0.46 * k), 1)];
    }
  }
}
/** Où s'écrivent les électrons d'une orbitale d'atome : dans son plus grand lobe. */
export function electronSpot(mol: Molecule, o: Orbital): Point | null {
  if (o.atoms.length > 1 || !o.electrons) return null;
  const first = lobesOf(mol, o)[0];
  if (!first) return null;
  // L'orbitale s est centrée sur la lettre : les électrons se mettent à côté.
  return o.kind === 's' ? { x: first.discs[1].x, y: first.discs[1].y - 0.32 * B * o.size } : first.discs[1];
}

// ---------------------------------------------------------------- recouvrement

export interface Overlap {
  readonly a: number; readonly b: number;
  /** Somme des recouvrements : même phase, phases opposées, ou les deux qui s'annulent. */
  readonly kind: 'bonding' | 'antibonding' | 'none';
  readonly links: readonly { readonly p: Disc; readonly q: Disc; readonly sign: 1 | -1 | 0 }[];
}
/** Recouvrements entre orbitales voisines. Deux orbitales d'un même atome sont orthogonales : on les ignore. */
export function overlapsOf(mol: Molecule): Overlap[] {
  const list = (mol.orbitals ?? []).map((o) => ({ o, lobes: lobesOf(mol, o) }));
  const out: Overlap[] = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [x, y] = [list[i], list[j]];
    if (x.o.atoms.some((id) => y.o.atoms.includes(id as never))) continue;
    let sum = 0; let total = 0;
    const links: { p: Disc; q: Disc; sign: 1 | -1 | 0; w: number }[] = [];
    for (const u of x.lobes) for (const v of y.lobes) {
      let gap = Infinity; let pair: readonly [Disc, Disc] | null = null;
      for (const p of u.discs) for (const q of v.discs) { const d = Math.hypot(p.x - q.x, p.y - q.y) - p.r - q.r; if (d < gap - 1e-6) { gap = d; pair = [p, q]; } }
      if (!pair || gap > 0.85 * B) continue;
      const w = Math.exp(-Math.max(gap, -0.4 * B) / (0.2 * B));
      sum += w * u.sign * v.sign; total += w;
      links.push({ p: pair[0], q: pair[1], sign: u.sign === v.sign ? u.sign : 0, w });
    }
    if (!links.length) continue;
    const top = Math.max(...links.map((l) => l.w));
    out.push({ a: x.o.id, b: y.o.id, kind: sum > 0.22 * total ? 'bonding' : sum < -0.22 * total ? 'antibonding' : 'none', links: links.filter((l) => l.w > 0.2 * top).map(({ p, q, sign }) => ({ p, q, sign })) });
  }
  return out;
}
/** Bande qui relie deux lobes en phase, et ses deux bords. */
export function bridge({ p, q }: Overlap['links'][number]): { readonly band: string; readonly edges: string } {
  const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const n = { x: -(q.y - p.y) / l, y: (q.x - p.x) / l };
  const at = (c: Disc, s: number) => `${f(c.x + n.x * c.r * s * 0.8)} ${f(c.y + n.y * c.r * s * 0.8)}`;
  return { band: `M${at(p, 1)}L${at(q, 1)}L${at(q, -1)}L${at(p, -1)}Z`, edges: `M${at(p, 1)}L${at(q, 1)}M${at(p, -1)}L${at(q, -1)}` };
}
/** Trait nodal entre deux lobes de phases opposées. */
export function node({ p, q }: Overlap['links'][number]): string {
  const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const n = { x: -(q.y - p.y) / l, y: (q.x - p.x) / l };
  const t = (p.r + (l - p.r - q.r) / 2) / l;
  const m = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  return `M${f(m.x + n.x * 11)} ${f(m.y + n.y * 11)}L${f(m.x - n.x * 11)} ${f(m.y - n.y * 11)}`;
}
/** Pour la mise en page : ce que couvre un disque. */
export const cover = (list: readonly Disc[]): Point[] => list.flatMap((c) => [{ x: c.x - c.r, y: c.y - c.r }, { x: c.x + c.r, y: c.y + c.r }]);
/** Nom d'une orbitale dans la molécule : σ(C–H), p(C). */
export function orbitalName(mol: Molecule, o: Orbital): string {
  const el = o.atoms.map((id) => written(mol.atoms.find((a) => a.id === id)?.el ?? '?'));
  // Le carbone d'abord, comme on l'écrit.
  if (el.length === 2 && el[1] === 'C' && el[0] !== 'C') el.reverse();
  return `${ORBITAL_SIGN[o.kind]}(${el.join(o.kind.startsWith('pi') ? '=' : '–')})`;
}
/** Ordre d'énergie usuel, du plus stable au moins stable. */
const RANK: Readonly<Record<OrbitalKind, number>> = { sigma: 0, s: 1, sp: 2, sp2: 3, sp3: 4, pi: 5, p: 6, d: 7, dz2: 7, 'pi*': 8, 'sigma*': 9 };
export const energyRank = (o: Orbital): number => RANK[o.kind];
