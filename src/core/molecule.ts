// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { allowedValences, atomicMass, atomicNumber, isElement } from './elements';
import { genericOf, isGeneric, written } from './generic';

export type BondOrder = 1 | 2 | 3;
/** Relief d'une liaison simple, l'extrémité étroite étant toujours l'atome `a`. */
export type BondStereo = 'none' | 'up' | 'down' | 'either';

export interface Atom {
  readonly id: number;
  readonly el: string;
  /** Position dans le plan, en longueurs de liaison ; y vers le haut. */
  readonly x: number;
  readonly y: number;
  readonly charge: number;
  /** Nombre de masse, 0 = abondance naturelle. */
  readonly isotope: number;
  /** Hydrogènes imposés, ou null pour les déduire de la valence. */
  readonly hydrogens: number | null;
}

export interface Bond {
  readonly id: number;
  readonly a: number;
  readonly b: number;
  readonly order: BondOrder;
  readonly stereo: BondStereo;
}

/** Orbitales d'un atome, puis d'une liaison. */
export const ATOM_ORBITALS = ['s', 'p', 'sp', 'sp2', 'sp3', 'd', 'dz2'] as const;
export const BOND_ORBITALS = ['sigma', 'sigma*', 'pi', 'pi*'] as const;
export type OrbitalKind = (typeof ATOM_ORBITALS)[number] | (typeof BOND_ORBITALS)[number];
/** Orbitale dessinée sur un atome ou une liaison. Elle ne change rien à la molécule. */
export interface Orbital {
  readonly id: number;
  readonly atoms: readonly [number] | readonly [number, number];
  readonly kind: OrbitalKind;
  /** Angle par rapport à la première liaison de l'atome, en radians : l'orbitale tourne avec la molécule. */
  readonly turn: number;
  readonly phase: 1 | -1;
  readonly size: number;
  readonly electrons: 0 | 1 | 2;
}
export const MAX_ORBITALS = 60;

/** Molécule immuable : chaque modification renvoie un nouvel objet. */
export interface Molecule {
  readonly atoms: readonly Atom[];
  readonly bonds: readonly Bond[];
  readonly nextId: number;
  readonly orbitals?: readonly Orbital[];
}

export const EMPTY: Molecule = Object.freeze({ atoms: [], bonds: [], nextId: 1 });

export interface Neighbor {
  /** Indice de l'atome voisin. */
  readonly atom: number;
  /** Indice de la liaison. */
  readonly bond: number;
}

/** Vue indexée d'une molécule, calculée une seule fois par version. */
export interface Graph {
  readonly mol: Molecule;
  readonly atomIndex: ReadonlyMap<number, number>;
  readonly bondIndex: ReadonlyMap<number, number>;
  readonly neighbors: readonly (readonly Neighbor[])[];
  /** Extrémités des liaisons, en indices d'atomes. */
  readonly ends: readonly (readonly [number, number])[];
  readonly implicitH: readonly number[];
  readonly valenceError: readonly boolean[];
  readonly ringBond: readonly boolean[];
  /** Taille du plus petit cycle contenant chaque liaison (0 hors cycle). */
  readonly ringSize: readonly number[];
}

const cache = new WeakMap<Molecule, Graph>();

export function graphOf(mol: Molecule): Graph {
  let g = cache.get(mol);
  if (!g) {
    g = buildGraph(mol);
    cache.set(mol, g);
  }
  return g;
}

function buildGraph(mol: Molecule): Graph {
  const atomIndex = new Map(mol.atoms.map((a, i) => [a.id, i]));
  const bondIndex = new Map(mol.bonds.map((b, i) => [b.id, i]));
  const neighbors: Neighbor[][] = mol.atoms.map(() => []);
  const ends = mol.bonds.map((b, i) => {
    const a = atomIndex.get(b.a);
    const c = atomIndex.get(b.b);
    if (a === undefined || c === undefined) throw new Error('Liaison vers un atome inexistant');
    neighbors[a].push({ atom: c, bond: i });
    neighbors[c].push({ atom: a, bond: i });
    return [a, c] as const;
  });
  const implicitH: number[] = [];
  const valenceError: boolean[] = [];
  mol.atoms.forEach((atom, i) => {
    const used = neighbors[i].reduce((s, n) => s + mol.bonds[n.bond].order, 0);
    const generic = genericOf(atom.el);
    if (generic) {
      // Un symbole générique ne reçoit jamais d'hydrogène. Nu et X gagnent une liaison avec une charge +.
      implicitH.push(0);
      valenceError.push(used > generic.most + (generic.room > 2 && atom.charge > 0 ? atom.charge : 0));
      return;
    }
    const allowed = allowedValences(atom.el, atom.charge);
    if (atom.hydrogens !== null) {
      implicitH.push(atom.hydrogens);
      // Un nombre d'H imposé peut décrire un radical : seule la valence maximale compte.
      const max = allowed ? Math.max(0, ...allowed) : Infinity;
      valenceError.push(used + atom.hydrogens > max);
    } else if (!allowed) {
      implicitH.push(0);
      valenceError.push(false);
    } else {
      const v = allowed.find((x) => x >= used);
      implicitH.push(v === undefined ? 0 : v - used);
      valenceError.push(v === undefined);
    }
  });
  const ringSize = ringSizes(neighbors, ends);
  return {
    mol, atomIndex, bondIndex, neighbors, ends, implicitH, valenceError,
    ringSize, ringBond: ringSize.map((s) => s > 0),
  };
}

function ringSizes(neighbors: Neighbor[][], ends: readonly (readonly [number, number])[]): number[] {
  const n = neighbors.length;
  return ends.map(([start, goal], bond) => {
    // Plus court chemin entre les deux extrémités sans emprunter la liaison elle-même.
    const dist = new Int32Array(n).fill(-1);
    dist[start] = 0;
    const queue = [start];
    for (let q = 0; q < queue.length; q++) {
      const u = queue[q];
      for (const { atom, bond: b } of neighbors[u]) {
        if (b === bond || dist[atom] >= 0) continue;
        dist[atom] = dist[u] + 1;
        if (atom === goal) return dist[atom] + 1;
        queue.push(atom);
      }
    }
    return 0;
  });
}

// ---------------------------------------------------------------- modifications

export type AtomInit = Pick<Atom, 'el' | 'x' | 'y'> & Partial<Omit<Atom, 'id' | 'el' | 'x' | 'y'>>;

export function addAtom(mol: Molecule, init: AtomInit): [Molecule, number] {
  const id = mol.nextId;
  const atom: Atom = { charge: 0, isotope: 0, hydrogens: null, ...init, id };
  return [{ ...mol, atoms: [...mol.atoms, atom], nextId: id + 1 }, id];
}

export function addBond(
  mol: Molecule, a: number, b: number, order: BondOrder = 1, stereo: BondStereo = 'none',
): Molecule {
  if (a === b) return mol;
  const existing = bondBetween(mol, a, b);
  if (existing) return updateBond(mol, existing.id, { a, b, order, stereo });
  const id = mol.nextId;
  return { ...mol, bonds: [...mol.bonds, { id, a, b, order, stereo }], nextId: id + 1 };
}

export function bondBetween(mol: Molecule, a: number, b: number): Bond | undefined {
  return mol.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}

export function updateAtom(mol: Molecule, id: number, patch: Partial<Omit<Atom, 'id'>>): Molecule {
  return { ...mol, atoms: mol.atoms.map((a) => (a.id === id ? { ...a, ...patch } : a)) };
}

export function updateBond(mol: Molecule, id: number, patch: Partial<Omit<Bond, 'id'>>): Molecule {
  return {
    ...mol,
    bonds: mol.bonds.map((b) => {
      if (b.id !== id) return b;
      const next = { ...b, ...patch };
      return next.order === 1 ? next : { ...next, stereo: 'none' as const };
    }),
  };
}

export function moveAtoms(mol: Molecule, move: (a: Atom) => { x: number; y: number }, ids?: ReadonlySet<number>): Molecule {
  return { ...mol, atoms: mol.atoms.map((a) => (!ids || ids.has(a.id) ? { ...a, ...move(a) } : a)) };
}

/** Retire les orbitales dont l'atome ou la liaison n'existe plus. */
export function pruneOrbitals(mol: Molecule): Molecule {
  if (!mol.orbitals) return mol;
  const ids = new Set(mol.atoms.map((a) => a.id));
  const orbitals = mol.orbitals.filter((o) => o.atoms.every((id) => ids.has(id)) && (o.atoms.length === 1 || bondBetween(mol, o.atoms[0], o.atoms[1])));
  return orbitals.length === mol.orbitals.length ? mol : withOrbitals(mol, orbitals);
}
export function withOrbitals(mol: Molecule, orbitals: readonly Orbital[]): Molecule {
  const { orbitals: _, ...rest } = mol;
  return orbitals.length ? { ...rest, orbitals } : rest;
}

export function remove(mol: Molecule, atomIds: ReadonlySet<number>, bondIds: ReadonlySet<number> = new Set()): Molecule {
  return pruneOrbitals({
    ...mol,
    atoms: mol.atoms.filter((a) => !atomIds.has(a.id)),
    bonds: mol.bonds.filter((b) => !bondIds.has(b.id) && !atomIds.has(b.a) && !atomIds.has(b.b)),
  });
}

/** Ajoute `other` à `mol` en renumérotant ; renvoie aussi les nouveaux identifiants d'atomes. */
export function merge(mol: Molecule, other: Molecule, dx = 0, dy = 0): [Molecule, number[]] {
  let next = mol.nextId;
  const map = new Map<number, number>();
  const atoms = other.atoms.map((a) => {
    map.set(a.id, next);
    return { ...a, id: next++, x: a.x + dx, y: a.y + dy };
  });
  const bonds = other.bonds.map((b) => ({ ...b, id: next++, a: map.get(b.a)!, b: map.get(b.b)! }));
  const orbitals = (other.orbitals ?? []).map((o): Orbital => ({ ...o, id: next++, atoms: o.atoms.map((x) => map.get(x)!) as unknown as Orbital['atoms'] }));
  const all: Molecule = { ...mol, atoms: [...mol.atoms, ...atoms], bonds: [...mol.bonds, ...bonds], nextId: next };
  return [orbitals.length ? { ...all, orbitals: [...(mol.orbitals ?? []), ...orbitals] } : all, atoms.map((a) => a.id)];
}

export function subset(mol: Molecule, ids: ReadonlySet<number>): Molecule {
  return pruneOrbitals({
    ...mol,
    atoms: mol.atoms.filter((a) => ids.has(a.id)),
    bonds: mol.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)),
  });
}

export function bounds(mol: Molecule): { x: number; y: number; w: number; h: number } | null {
  if (!mol.atoms.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of mol.atoms) {
    x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x);
    y0 = Math.min(y0, a.y); y1 = Math.max(y1, a.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Longueur médiane des liaisons, 1 par défaut. */
export function medianBondLength(mol: Molecule): number {
  const g = graphOf(mol);
  const l = g.ends
    .map(([a, b]) => Math.hypot(mol.atoms[a].x - mol.atoms[b].x, mol.atoms[a].y - mol.atoms[b].y))
    .filter((d) => d > 1e-3)
    .sort((p, q) => p - q);
  return l.length ? l[l.length >> 1] : 1;
}

// ---------------------------------------------------------------- formule brute

export interface Formula {
  /** Ordre de Hill : C, H puis alphabétique. */
  readonly parts: ReadonlyArray<{ el: string; isotope: number; count: number }>;
  readonly charge: number;
  readonly mass: number;
}

export function formulaOf(mol: Molecule): Formula {
  const g = graphOf(mol);
  const counts = new Map<string, { el: string; isotope: number; count: number }>();
  let charge = 0;
  let mass = 0;
  const add = (el: string, isotope: number, count: number) => {
    if (!count) return;
    const key = `${el}|${isotope}`;
    const e = counts.get(key) ?? { el, isotope, count: 0 };
    e.count += count;
    counts.set(key, e);
    mass += atomicMass(el, isotope) * count;
  };
  mol.atoms.forEach((a, i) => {
    add(a.el, a.isotope, 1);
    add('H', 0, g.implicitH[i]);
    charge += a.charge;
  });
  const hasC = [...counts.values()].some((p) => p.el === 'C');
  const rank = (el: string) => (isGeneric(el) ? 3 : hasC && el === 'C' ? 0 : hasC && el === 'H' ? 1 : 2);
  const parts = [...counts.values()].sort(
    (p, q) => rank(p.el) - rank(q.el) || (p.el < q.el ? -1 : p.el > q.el ? 1 : p.isotope - q.isotope),
  );
  return { parts, charge, mass };
}

export function formulaText(f: Formula): string {
  const body = f.parts.map((p) => `${p.isotope ? `[${p.isotope}${p.el}]` : written(p.el)}${p.count > 1 ? p.count : ''}`).join('');
  if (!f.charge) return body;
  const n = Math.abs(f.charge);
  return `${body} ${n > 1 ? n : ''}${f.charge > 0 ? '+' : '−'}`;
}

// ---------------------------------------------------------------- lecture de données externes

export const MAX_ATOMS = 1000;

/** Valide une molécule venue d'un fichier. Lève une erreur au moindre champ inattendu. */
export function parseMolecule(value: unknown): Molecule {
  const fail = (why: string): never => { throw new Error(`Fichier invalide : ${why}`); };
  if (typeof value !== 'object' || value === null) return fail('molécule absente');
  const { atoms, bonds, orbitals = [] } = value as Record<string, unknown>;
  if (!Array.isArray(atoms) || !Array.isArray(bonds)) return fail('atomes ou liaisons absents');
  if (atoms.length > MAX_ATOMS || bonds.length > 4 * MAX_ATOMS) return fail(`plus de ${MAX_ATOMS} atomes`);
  const int = (v: unknown, lo: number, hi: number): number =>
    Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : fail('nombre hors limites');
  const coord = (v: unknown): number =>
    typeof v === 'number' && Math.abs(v) < 1e5 ? v : fail('coordonnée invalide');
  const ids = new Set<number>();
  const cleanAtoms = atoms.map((raw): Atom => {
    const a = (raw ?? {}) as Record<string, unknown>;
    const id = int(a.id, 1, 1e9);
    if (ids.has(id)) fail('identifiant en double');
    ids.add(id);
    if (typeof a.el !== 'string' || !(isElement(a.el) || isGeneric(a.el))) fail('élément inconnu');
    return {
      id, el: a.el as string, x: coord(a.x), y: coord(a.y),
      charge: int(a.charge ?? 0, -8, 8), isotope: int(a.isotope ?? 0, 0, 400),
      hydrogens: a.hydrogens === null || a.hydrogens === undefined ? null : int(a.hydrogens, 0, 8),
    };
  });
  const seen = new Set<number>(ids);
  const pairs = new Set<string>();
  const cleanBonds = bonds.map((raw): Bond => {
    const b = (raw ?? {}) as Record<string, unknown>;
    const id = int(b.id, 1, 1e9);
    if (seen.has(id)) fail('identifiant en double');
    seen.add(id);
    const p = int(b.a, 1, 1e9);
    const q = int(b.b, 1, 1e9);
    if (p === q || !ids.has(p) || !ids.has(q)) fail('liaison vers un atome inexistant');
    const key = p < q ? `${p}-${q}` : `${q}-${p}`;
    if (pairs.has(key)) fail('liaison en double');
    pairs.add(key);
    const order = int(b.order, 1, 3) as BondOrder;
    const stereo = b.stereo ?? 'none';
    if (stereo !== 'none' && stereo !== 'up' && stereo !== 'down' && stereo !== 'either') return fail('relief inconnu');
    return { id, a: p, b: q, order, stereo: order === 1 || stereo === 'either' ? stereo : 'none' };
  });
  if (!Array.isArray(orbitals) || orbitals.length > MAX_ORBITALS) return fail('orbitales illisibles');
  const number = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && v >= lo && v <= hi ? v : fail('nombre hors limites'));
  const cleanOrbitals = orbitals.map((raw): Orbital => {
    const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const id = int(o.id, 1, 1e9);
    if (seen.has(id)) fail('identifiant en double');
    seen.add(id);
    const alone = ATOM_ORBITALS.includes(o.kind as 'p');
    if (!alone && !BOND_ORBITALS.includes(o.kind as 'pi')) fail('orbitale inconnue');
    if (!Array.isArray(o.atoms) || o.atoms.length !== (alone ? 1 : 2) || !o.atoms.every((x) => ids.has(x as number))) fail('orbitale sans atome');
    return {
      id, atoms: [...(o.atoms as number[])] as unknown as Orbital['atoms'], kind: o.kind as OrbitalKind, turn: number(o.turn, -100, 100), phase: o.phase === -1 ? -1 : 1,
      size: number(o.size, 0.3, 3), electrons: int(o.electrons, 0, 2) as 0 | 1 | 2,
    };
  });
  return pruneOrbitals(withOrbitals({ atoms: cleanAtoms, bonds: cleanBonds, nextId: Math.max(0, ...seen) + 1 }, cleanOrbitals));
}

export { atomicNumber };
