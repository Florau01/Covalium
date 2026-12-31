// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { assignCip, rankAround, type Ranking } from './cip';
import { compareMolecules } from './compare';
import { condensedGroup } from './condensed';
import { addAtom, addBond, type Graph, graphOf, type Molecule, updateAtom, updateBond } from './molecule';
import { tetrahedralConfig } from './stereo';

/** Relation entre les deux faces d'un atome plan, ou entre deux groupes identiques d'un même carbone. */
export type Topicity = 'homotopic' | 'enantiotopic' | 'diastereotopic';
export interface FaceSite {
  readonly kind: 'face';
  /** Identifiant de l'atome plan. */
  readonly atom: number;
  readonly topicity: Topicity | null;
  /** Face tournée vers le lecteur ; null si deux voisins sont équivalents. */
  readonly toward: 'Re' | 'Si' | null;
  readonly ranking: Ranking | null;
}
export interface PairSite {
  readonly kind: 'pair';
  readonly atom: number;
  readonly topicity: Topicity | null;
  /** « H », « CH3 »… */
  readonly group: string;
  /** Le dessin avec les deux groupes en relief, et celui qui est pro-R (ou pro-r). */
  readonly drawing: Molecule;
  readonly near: number;
  readonly far: number;
  readonly labels: readonly [string, string] | null;
}
export type Prochiral = FaceSite | PairSite;

const angle = (m: Molecule, from: number, to: number): number => Math.atan2(m.atoms[to].y - m.atoms[from].y, m.atoms[to].x - m.atoms[from].x);

/** Atome plan à trois voisins : C=O, C=C, C=N, carbocation. Les noyaux aromatiques et les dérivés d'acide n'ont pas d'intérêt ici. */
function isPlanar(g: Graph, i: number, loose: readonly boolean[]): boolean {
  const { mol } = g;
  const a = mol.atoms[i];
  if (a.el !== 'C' || g.neighbors[i].length < 2 || g.neighbors[i].length + g.implicitH[i] !== 3) return false;
  const double = g.neighbors[i].filter((n) => mol.bonds[n.bond].order === 2);
  if (!double.length) return a.charge === 1;
  if (double.length !== 1 || loose[double[0].bond]) return false;
  // Acides, esters, amides : une addition y est suivie d'un départ, la face ne compte pas.
  const hetero = (k: number) => ['O', 'N', 'S', 'F', 'Cl', 'Br', 'I'].includes(mol.atoms[k].el);
  return !(hetero(double[0].atom) && g.neighbors[i].some((n) => n !== double[0] && hetero(n.atom)));
}
/** Doubles liaisons d'un cycle à six de type Kekulé : leur place n'est qu'une convention. */
export function aromaticBonds(g: Graph): boolean[] {
  const { mol } = g;
  const out = mol.bonds.map(() => false);
  for (const ring of sixRings(g)) if (isKekule(g, ring)) ring.forEach((a, k) => { const n = g.neighbors[a].find((x) => x.atom === ring[(k + 1) % 6])!; out[n.bond] = true; });
  return out;
}
export function isKekule(g: Graph, ring: readonly number[]): boolean {
  const orders = ring.map((a, k) => g.mol.bonds[g.neighbors[a].find((x) => x.atom === ring[(k + 1) % 6])!.bond].order);
  return orders.every((o, k) => o === (orders[0] === 2 ? (k % 2 ? 1 : 2) : k % 2 ? 2 : 1));
}
/** Cycles à six atomes, chacun une fois. */
export function sixRings(g: Graph): number[][] {
  const found = new Map<string, number[]>();
  g.mol.atoms.forEach((_, start) => {
    const go = (path: number[]): void => {
      if (found.size > 60) return;
      const last = path[path.length - 1];
      for (const n of g.neighbors[last]) {
        if (!g.ringBond[n.bond] || n.atom < start) continue;
        if (path.length === 6) { if (n.atom === start && path[1] < path[5]) found.set([...path].sort((a, b) => a - b).join(), [...path]); continue; }
        if (n.atom !== start && !path.includes(n.atom)) go([...path, n.atom]);
      }
    };
    go([start]);
  });
  return [...found.values()];
}

/** Donne le même relief arbitraire aux centres que la marque vient de créer ailleurs : seule la différence entre les deux compte. */
function settled(m: Molecule): Molecule {
  let out = m;
  for (const s of assignCip(m).undefinedSites) {
    if (s.kind !== 'TH') continue;
    const g = graphOf(out);
    const n = g.neighbors[s.focus].find((x) => !g.ringBond[x.bond] && out.bonds[x.bond].stereo === 'none') ?? g.neighbors[s.focus][0];
    out = updateBond(out, out.bonds[n.bond].id, { a: out.atoms[s.focus].id, b: out.atoms[n.atom].id, stereo: 'up' });
  }
  return out;
}
const relation = (a: Molecule, b: Molecule): Topicity | null => {
  let r = compareMolecules(a, b).relation;
  if (r === 'undetermined') r = compareMolecules(settled(a), settled(b)).relation;
  return r === 'identical' ? 'homotopic' : r === 'enantiomers' ? 'enantiotopic' : r === 'diastereomers' ? 'diastereotopic' : null;
};

/** Ajoute un atome témoin sur l'atome plan, devant ou derrière la feuille. */
function added(mol: Molecule, i: number, side: 'up' | 'down'): Molecule {
  const g = graphOf(mol);
  const a = mol.atoms[i];
  let m = mol;
  const double = g.neighbors[i].find((n) => mol.bonds[n.bond].order === 2);
  if (double) {
    const other = mol.atoms[double.atom];
    m = updateBond(m, mol.bonds[double.bond].id, { order: 1 });
    m = updateAtom(m, other.id, { charge: other.charge - 1, hydrogens: g.implicitH[double.atom] });
  } else m = updateAtom(m, a.id, { charge: 0 });
  m = updateAtom(m, a.id, { hydrogens: g.implicitH[i] });
  // Dans le plus grand espace libre autour de l'atome.
  const dirs = g.neighbors[i].map((n) => angle(mol, i, n.atom)).sort((p, q) => p - q);
  let [gap, at] = [0, 0];
  dirs.forEach((d, k) => { const w = (k + 1 < dirs.length ? dirs[k + 1] : dirs[0] + 2 * Math.PI) - d; if (w > gap) [gap, at] = [w, d + w / 2]; });
  let id: number;
  [m, id] = addAtom(m, { el: 'At', x: a.x + Math.cos(at), y: a.y + Math.sin(at) });
  return addBond(m, a.id, id, 1, side);
}

export function faceAt(mol: Molecule, i: number): FaceSite {
  const g = graphOf(mol);
  const ranking = rankAround(mol, i);
  let toward: FaceSite['toward'] = null;
  if (ranking && ranking.order.length === 3) {
    const near = g.neighbors[i].map((n) => angle(mol, i, n.atom));
    // Un hydrogène implicite est à l'opposé des deux autres voisins.
    const free = Math.atan2(-near.reduce((s, d) => s + Math.sin(d), 0), -near.reduce((s, d) => s + Math.cos(d), 0));
    const [a, b, c] = ranking.order.map((r) => (r.atom === null ? free : angle(mol, i, g.atomIndex.get(r.atom)!)));
    toward = Math.sin(b - a) + Math.sin(c - b) + Math.sin(a - c) < 0 ? 'Re' : 'Si';
  }
  return { kind: 'face', atom: mol.atoms[i].id, topicity: relation(added(mol, i, 'up'), added(mol, i, 'down')), toward, ranking };
}

/** Deux groupes identiques sur un carbone tétraédrique : on marque l'un d'eux d'un isotope plus lourd, et on lit le descripteur obtenu. */
export function pairAt(mol: Molecule, i: number): PairSite | null {
  const g = graphOf(mol);
  const c = mol.atoms[i];
  const near = g.neighbors[i];
  if (c.el !== 'C' || c.charge || near.length + g.implicitH[i] !== 4 || near.some((n) => mol.bonds[n.bond].order !== 1)) return null;
  let m = mol;
  let pair: [number, number] | null = null;
  let group = 'H';
  if (g.implicitH[i] === 2) {
    const [p, q] = near.map((n) => angle(mol, i, n.atom));
    const out = Math.atan2(-(Math.sin(p) + Math.sin(q)), -(Math.cos(p) + Math.cos(q)));
    // Voisins alignés : la bissectrice n'est pas définie, on prend une perpendiculaire.
    const axis = Math.abs(Math.cos((p - q) / 2)) < 0.12 ? p + Math.PI / 2 : out;
    const ids = [0.48, -0.48].map((t) => { let id: number; [m, id] = addAtom(m, { el: 'H', x: c.x + 0.85 * Math.cos(axis + t), y: c.y + 0.85 * Math.sin(axis + t) }); m = addBond(m, c.id, id, 1); return id; });
    m = updateAtom(m, c.id, { hydrogens: 0 });
    pair = [ids[0], ids[1]];
  } else {
    // Deux voisins de même formule ; la comparaison des dessins dira s'ils sont vraiment identiques.
    for (let x = 0; x < near.length && !pair; x++) for (let y = x + 1; y < near.length && !pair; y++) {
      const [p, q] = [near[x], near[y]];
      if (g.ringBond[p.bond] || g.ringBond[q.bond]) continue;
      const [s, t] = [p, q].map((n) => condensedGroup(g, n.atom, i));
      if (s === t && twins(mol, i, p.atom, q.atom)) { pair = [mol.atoms[p.atom].id, mol.atoms[q.atom].id]; group = s; }
    }
  }
  if (!pair) return null;
  const [near1, far1] = pair;
  for (const b of m.bonds) if (b.a === c.id || b.b === c.id) m = updateBond(m, b.id, { a: c.id, b: b.a === c.id ? b.b : b.a, stereo: 'none' });
  const link = (id: number) => m.bonds.find((b) => b.a === c.id && b.b === id)!.id;
  m = updateBond(m, link(near1), { stereo: 'up' });
  // Deux coins opposés s'annulent parfois : un seul suffit alors à fixer le relief.
  const both = updateBond(m, link(far1), { stereo: 'down' });
  const bg = graphOf(both);
  if (tetrahedralConfig(bg, bg.atomIndex.get(c.id)!)) m = both;
  const heavy = (id: number): Molecule => { const el = m.atoms.find((a) => a.id === id)!.el; return updateAtom(m, id, { isotope: HEAVY[el] ?? 250 }); };
  const [u, v] = [heavy(near1), heavy(far1)];
  const read = (x: Molecule) => { const k = graphOf(x).atomIndex.get(c.id)!; return assignCip(x).labels.find((l) => l.unit.kind === 'TH' && l.unit.focus === k)?.descriptor; };
  const [a, b] = [read(u), read(v)];
  return { kind: 'pair', atom: c.id, topicity: relation(u, v), group, drawing: m, near: near1, far: far1, labels: a && b && a !== b ? [`pro-${a}`, `pro-${b}`] : null };
}
const HEAVY: Readonly<Record<string, number>> = { H: 2, C: 13, N: 15, O: 18, F: 19, S: 34, P: 32, Cl: 37, Br: 81, I: 131, Si: 30 };

/** Les deux voisins portent-ils le même groupe, stéréochimie comprise ? */
function twins(mol: Molecule, i: number, p: number, q: number): boolean {
  const g = graphOf(mol);
  const only = (start: number): Molecule => {
    const keep = new Set([start]);
    for (const x of keep) for (const n of g.neighbors[x]) if (n.atom !== i) keep.add(n.atom);
    const ids = new Set([...keep].map((k) => mol.atoms[k].id));
    return { ...mol, atoms: mol.atoms.filter((a) => ids.has(a.id)), bonds: mol.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  };
  return compareMolecules(only(p), only(q)).relation === 'identical';
}

const MAX_SITES = 40;
/** Tous les endroits de la molécule où deux faces ou deux groupes se ressemblent. */
export function prochiralSites(mol: Molecule): Prochiral[] {
  const g = graphOf(mol);
  if (g.valenceError.some(Boolean)) return [];
  const loose = aromaticBonds(g);
  const out: Prochiral[] = [];
  mol.atoms.forEach((_, i) => {
    if (out.length >= MAX_SITES) return;
    if (isPlanar(g, i, loose)) out.push(faceAt(mol, i));
    else { const p = pairAt(mol, i); if (p) out.push(p); }
  });
  return out;
}
