// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { condensedGroup } from './condensed';
import { type Graph, graphOf, type Molecule, updateBond } from './molecule';
import { cross, dot, minus, type V3, v3 } from './space';
import { perceiveStereo, signedVolume, type StereoUnit } from './stereo';

/** Substituant d'un carbone : `atom` est un indice, ou null pour un hydrogène implicite. */
export interface Sub { readonly atom: number | null; readonly label: string }

export type Vec = readonly [number, number, number];
type Centre = StereoUnit & { kind: 'TH' };

/** Quatre substituants, hydrogènes implicites compris, ou null si l'atome n'est pas tétraédrique. */
export function substituents(g: Graph, i: number): Sub[] | null {
  const n = g.neighbors[i];
  if (n.length + g.implicitH[i] !== 4 || n.some((x) => g.mol.bonds[x.bond].order !== 1)) return null;
  return [...n.map((x) => ({ atom: x.atom, label: condensedGroup(g, x.atom, i) })), ...Array.from({ length: g.implicitH[i] }, () => ({ atom: null, label: 'H' }))];
}

export const centreOf = (mol: Molecule, i: number): Centre | undefined => perceiveStereo(mol).units.find((u): u is Centre => u.kind === 'TH' && u.focus === i);

/** Les substituants placés ainsi dans l'espace ont-ils la configuration dessinée ? Vrai aussi si le centre n'en a pas. */
export function faithful(unit: Centre | undefined, subs: readonly Sub[], at: readonly Vec[]): boolean {
  if (!unit) return true;
  const order = subs.map((s) => unit.carriers.indexOf(s.atom ?? unit.focus));
  if (order.includes(-1)) return true;
  let odd = false;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (order[i] > order[j]) odd = !odd;
  return (signedVolume(at) > 0 ? 2 : 1) === (odd ? 3 - unit.config : unit.config);
}

// ---------------------------------------------------------------- rotation autour d'une liaison

/** Liaison vue dans son axe : l'observateur est du côté de `front`. */
export interface Rotor {
  readonly bond: number;
  readonly front: number;
  readonly back: number;
  /** Trois substituants de chaque carbone, dans le sens horaire vu de l'observateur ; le premier est le groupe principal. */
  readonly a: readonly Sub[];
  readonly b: readonly Sub[];
  /** Centres dont le relief n'est pas dessiné alors qu'il compte. */
  readonly open: readonly number[];
}

/** Liaisons simples, hors cycle, entre deux atomes tétraédriques. */
export function rotorBonds(mol: Molecule): number[] {
  const g = graphOf(mol);
  return mol.bonds.flatMap((b, i) => (b.order === 1 && !g.ringBond[i] && g.ends[i].every((k) => mol.atoms[k].el !== 'H' && substituents(g, k)) ? [i] : []));
}

/** Taille d'un substituant, pour choisir le groupe principal : le plus d'atomes lourds, puis l'atome le plus lourd. */
function weight(g: Graph, s: Sub, from: number): number {
  if (s.atom === null || g.mol.atoms[s.atom].el === 'H') return 0;
  const seen = new Set([from, s.atom]);
  const todo = [s.atom];
  while (todo.length) for (const n of g.neighbors[todo.pop()!]) if (!seen.has(n.atom) && g.mol.atoms[n.atom].el !== 'H') { seen.add(n.atom); todo.push(n.atom); }
  // Un groupe carboné prime sur OH ou un halogène de même taille : c'est lui qui prolonge la chaîne.
  return (seen.size - 1) * 10 + (g.mol.atoms[s.atom].el === 'C' ? 5 : 1);
}

const RAD = Math.PI / 180;
/** Direction d'un substituant, l'axe étant x (de l'avant vers l'arrière), y le haut et z la droite de l'observateur. */
export const spoke = (end: 'front' | 'back', deg: number): V3 =>
  v3(end === 'front' ? -1 / 3 : 1 / 3, (2 * Math.SQRT2 * Math.cos(deg * RAD)) / 3, (2 * Math.SQRT2 * Math.sin(deg * RAD)) / 3);

export function rotorOf(mol: Molecule, bond: number, front: number): Rotor | null {
  const g = graphOf(mol);
  if (!g.ends[bond]?.includes(front) || !rotorBonds(mol).includes(bond)) return null;
  const back = g.ends[bond].find((k) => k !== front)!;
  const side = (end: 'front' | 'back', focus: number, other: number): Sub[] => {
    const all = substituents(g, focus)!;
    const partner = all.find((s) => s.atom === other)!;
    const own = all.filter((s) => s !== partner).sort((p, q) => weight(g, q, focus) - weight(g, p, focus));
    const v = (d: V3): Vec => [d.x, d.y, d.z];
    const at = [0, 120, 240].map((d) => v(spoke(end, d)));
    const toward: Vec = [end === 'front' ? 1 : -1, 0, 0];
    return faithful(centreOf(mol, focus), [...own, partner], [...at, toward]) ? own : [own[0], own[2], own[1]];
  };
  const open = perceiveStereo(mol).open.flatMap((o) => (o.kind === 'TH' ? [o.focus] : []));
  const distinct = (subs: readonly Sub[]) => new Set(subs.map((s) => s.label)).size === 3;
  const [a, b] = [side('front', front, back), side('back', back, front)];
  return { bond, front, back, a, b, open: [...(open.includes(front) && distinct(a) ? [front] : []), ...(open.includes(back) && distinct(b) ? [back] : [])] };
}

export const wrap = (deg: number): number => { const d = ((deg % 360) + 360) % 360; return d > 180 ? d - 360 : d; };

/** Nom de la conformation d'après l'angle entre les deux groupes principaux. */
export type Conformation = 'eclipsed' | 'eclipsed-main' | 'gauche' | 'anti' | 'between';
export function conformation(torsion: number): Conformation {
  const d = Math.abs(wrap(torsion));
  if (d < 8) return 'eclipsed-main';
  if (Math.abs(d - 120) < 8) return 'eclipsed';
  if (Math.abs(d - 60) < 12) return 'gauche';
  return d > 168 ? 'anti' : 'between';
}

// ---------------------------------------------------------------- projection de Fischer

export interface Rung {
  readonly atom: number;
  /** `carbonyl` : C=O dans la chaîne ; sinon, une croix. */
  readonly kind: 'cross' | 'carbonyl';
  readonly left: Sub;
  readonly right: Sub;
  /** Centre stéréogénique dont le relief n'est pas dessiné. */
  readonly open: boolean;
}
export interface Fischer { readonly top: Sub; readonly bottom: Sub; readonly rungs: readonly Rung[]; readonly chain: readonly number[] }

/** Degré d'oxydation d'un bout de chaîne : ses liaisons vers des atomes plus électronégatifs. */
const oxidation = (g: Graph, i: number): number =>
  g.neighbors[i].reduce((s, n) => s + (['O', 'N', 'F', 'Cl', 'Br', 'I', 'S'].includes(g.mol.atoms[n.atom].el) ? g.mol.bonds[n.bond].order : 0), 0);

/** Chaîne carbonée verticale : celle qui traverse le plus de centres, puis la plus longue. Carbone le plus oxydé en haut. */
export function fischerChain(mol: Molecule): number[] | null {
  const g = graphOf(mol);
  const { units, open } = perceiveStereo(mol);
  const centres = new Set([...units, ...open].flatMap((u) => (u.kind === 'TH' ? [u.focus] : [])));
  const inner = (i: number) => {
    if (mol.atoms[i].el !== 'C' || g.neighbors[i].some((n) => g.ringBond[n.bond])) return false;
    const doubles = g.neighbors[i].filter((n) => mol.bonds[n.bond].order > 1);
    return !doubles.length || (doubles.length === 1 && mol.bonds[doubles[0].bond].order === 2 && mol.atoms[doubles[0].atom].el === 'O');
  };
  let best: number[] | null = null;
  let score = 0;
  /** Le bout le plus oxydé d'abord ; à égalité, le premier carbone de la chaîne qui fait la différence. */
  const better = (p: readonly number[], q: readonly number[]) => {
    for (let k = 0; k < p.length; k++) {
      const d = oxidation(g, p[k]) - oxidation(g, q[k]);
      if (d) return d > 0;
    }
    return p[0] < q[0];
  };
  const visit = (path: number[]) => {
    const last = path[path.length - 1];
    if (path.length > 2) {
      const n = path.slice(1, -1).filter((i) => centres.has(i)).length;
      const s = n ? n * 1000 + path.length : 0;
      if (s > score || (s && s === score && better(path, best!))) { score = s; best = [...path]; }
    }
    if (path.length > 1 && !inner(last)) return;
    for (const n of g.neighbors[last]) if (mol.atoms[n.atom].el === 'C' && !path.includes(n.atom) && mol.bonds[n.bond].order === 1 && !g.ringBond[n.bond]) visit([...path, n.atom]);
  };
  if (mol.atoms.length <= 120) mol.atoms.forEach((a, i) => { if (a.el === 'C') visit([i]); });
  return best;
}

const FISCHER: readonly Vec[] = [[0, 1, -1], [1, 0, 1], [0, -1, -1], [-1, 0, 1]];

export function fischerOf(mol: Molecule, chain: readonly number[] | null = fischerChain(mol)): Fischer | null {
  if (!chain || chain.length < 3) return null;
  const g = graphOf(mol);
  const { open, units } = perceiveStereo(mol);
  const rungs = chain.slice(1, -1).map((atom, k): Rung | null => {
    const [up, down] = [chain[k], chain[k + 2]];
    const others = g.neighbors[atom].filter((n) => n.atom !== up && n.atom !== down);
    const oxo = others.find((n) => mol.bonds[n.bond].order === 2);
    if (oxo) return { atom, kind: 'carbonyl', left: { atom: null, label: '' }, right: { atom: oxo.atom, label: 'O' }, open: false };
    const all = substituents(g, atom);
    if (!all) return null;
    const [p, q] = all.filter((s) => s.atom === null || (s.atom !== up && s.atom !== down));
    const [top, bottom] = [up, down].map((i) => all.find((s) => s.atom === i)!);
    const unit = units.find((u): u is Centre => u.kind === 'TH' && u.focus === atom);
    // Sans configuration à respecter, le groupe le plus lourd est écrit à droite.
    const ok = unit ? faithful(unit, [top, p, bottom, q], FISCHER) : weight(g, p, atom) >= weight(g, q, atom);
    return { atom, kind: 'cross', right: ok ? p : q, left: ok ? q : p, open: open.some((o) => o.kind === 'TH' && o.focus === atom) && p.label !== q.label };
  });
  if (rungs.some((r) => !r)) return null;
  const end = (i: number, from: number): Sub => ({ atom: i, label: condensedGroup(g, i, from) });
  return { top: end(chain[0], chain[1]), bottom: end(chain[chain.length - 1], chain[chain.length - 2]), rungs: rungs as Rung[], chain };
}

/** Inverse la configuration d'un centre en échangeant coins pleins et hachurés qui en partent. */
export function invertCentre(mol: Molecule, atom: number): Molecule {
  const { id } = mol.atoms[atom];
  return mol.bonds.filter((b) => b.a === id && (b.stereo === 'up' || b.stereo === 'down'))
    .reduce((m, b) => updateBond(m, b.id, { stereo: b.stereo === 'up' ? 'down' : 'up' }), mol);
}

// ---------------------------------------------------------------- écriture de Cram

export interface CramBond { readonly from: 'front' | 'back'; readonly sub: Sub; readonly x: number; readonly y: number; readonly depth: 'plane' | 'up' | 'down' }

/**
 * Représentation de Cram : la liaison étudiée est dans le plan, vue de côté.
 * `front` et `back` sont les angles (degrés) du groupe principal de chaque carbone autour de l'axe.
 * Une légère rotation sépare le coin plein du coin hachuré, qui seraient sinon superposés.
 */
export function cram(r: Rotor, front: number, back: number): CramBond[] {
  const tilt = 22 * RAD;
  return (['front', 'back'] as const).flatMap((end) => (end === 'front' ? r.a : r.b).map((sub, i): CramBond => {
    const d = spoke(end, (end === 'front' ? front : back) + 120 * i);
    // On regarde depuis la droite de l'observateur de Newman : z vient vers le lecteur.
    return { from: end, sub, x: d.x * Math.cos(tilt) + d.z * Math.sin(tilt) * (end === 'front' ? -1 : 1), y: d.y, depth: d.z > 0.3 ? 'up' : d.z < -0.3 ? 'down' : 'plane' };
  }));
}

/** Vérifie, sur le dessin de Cram lui-même, la configuration d'un carbone. Sert aux tests. */
export function cramVolume(bonds: readonly CramBond[], end: 'front' | 'back'): number {
  const z = { plane: 0, up: 1, down: -1 } as const;
  const [p, q, s] = bonds.filter((b) => b.from === end).map((b) => v3(b.x, b.y, z[b.depth]));
  const o = v3(end === 'front' ? 1 : -1, 0, 0);
  return dot(minus(p, o), cross(minus(q, o), minus(s, o)));
}
