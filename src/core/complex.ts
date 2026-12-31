// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { CipContext, Digraph } from './cip/digraph';
import { constitutional } from './cip/rules';
import { addAtom, addBond, EMPTY, graphOf, type Molecule } from './molecule';
import { bondOf, metalEntry } from './metals';
import { across, type Ligand, ligandOf } from './ligands';
import { relax, type Springs } from './relax';
import { cross, dot, length, minus, plus, scale, unit, type V3, v3 } from './space';

export type Polyhedron = 'OC-6' | 'TBPY-5' | 'SPY-5' | 'SP-4' | 'T-4' | 'TP-3' | 'L-2';
const [LOW, OUT] = [Math.sin(Math.PI / 12), Math.cos(Math.PI / 12)];
const W = Math.sqrt(3) / 2;
const T = 1 / Math.sqrt(3);
export const SITES: Readonly<Record<Polyhedron, readonly V3[]>> = {
  'OC-6': [v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0), v3(-1, 0, 0), v3(0, -1, 0), v3(0, 0, -1)],
  'TBPY-5': [v3(0, 0, 1), v3(0, 0, -1), v3(1, 0, 0), v3(-0.5, W, 0), v3(-0.5, -W, 0)],
  'SPY-5': [v3(0, 0, 1), v3(OUT, 0, -LOW), v3(0, OUT, -LOW), v3(-OUT, 0, -LOW), v3(0, -OUT, -LOW)],
  'SP-4': [v3(1, 0, 0), v3(0, 1, 0), v3(-1, 0, 0), v3(0, -1, 0)],
  'T-4': [v3(T, T, T), v3(T, -T, -T), v3(-T, T, -T), v3(-T, -T, T)],
  'TP-3': [v3(1, 0, 0), v3(-0.5, W, 0), v3(-0.5, -W, 0)],
  'L-2': [v3(0, 0, 1), v3(0, 0, -1)],
};
export interface Metal { readonly key: string; readonly el: string; readonly charge: number; /** Longueur M–N typique, en Å. */ readonly bond: number }
/** « Co3 », « Fe-2 » : élément et degré d'oxydation, parmi ceux qui existent. */
export const metalOf = (key: string): Metal => {
  const [, el = '', charge = ''] = /^([A-Z][a-z]?)(-?\d)$/.exec(key) ?? [];
  const e = metalEntry(el);
  if (![...e.common, ...e.rare].includes(Number(charge))) throw new Error(`Métal inconnu : ${key}`);
  return { key, el, charge: Number(charge), bond: bondOf(el, Number(charge)) };
};

/** Occupant d'un sommet : ligand (rang dans la composition) et rang du donneur. */
export interface Seat { readonly ligand: number; readonly donor: number }
export type Arrangement = readonly Seat[];

// ---------------------------------------------------------------- dénombrement

/** Permutations des sommets obtenues par rotation, puis par réflexion. */
function moves(p: Polyhedron): { turns: number[][]; mirror: number[] } {
  const sites = SITES[p];
  /** Placements de `from` sur le polyèdre par une rotation : un repère porté par deux sommets en fixe un autre. */
  const fits = (from: readonly V3[]): number[][] => {
    const a = 0;
    const b = from.findIndex((v) => length(cross(v, from[a])) > 0.1);
    const axes = (u: V3, v: V3) => { const e = unit(u); const n = unit(cross(u, v)); return [e, n, cross(n, e)] as const; };
    if (b < 0) return [[...from.keys()], [...from.keys()].reverse()];
    const base = axes(from[a], from[b]);
    const out = new Map<string, number[]>();
    for (const u of sites) for (const v of sites) {
      if (length(cross(u, v)) < 0.1) continue;
      const to = axes(u, v);
      const map = from.map((x) => { const q = to.reduce((s, e, k) => plus(s, scale(e, dot(x, base[k]))), v3(0, 0, 0)); return sites.findIndex((s) => length(minus(s, q)) < 1e-6); });
      if (!map.includes(-1)) out.set(map.join(), map);
    }
    return [...out.values()];
  };
  return { turns: fits(sites), mirror: fits(sites.map((v) => v3(v.x, v.y, -v.z)))[0] };
}
const MOVES = Object.fromEntries((Object.keys(SITES) as Polyhedron[]).map((p) => [p, moves(p)])) as Record<Polyhedron, ReturnType<typeof moves>>;

const permute = (a: Arrangement, map: readonly number[]): Seat[] => { const out: Seat[] = []; a.forEach((s, i) => (out[map[i]] = s)); return out; };

/** Écriture indépendante du nom des exemplaires et des donneurs équivalents d'un ligand. */
function normal(a: Arrangement, kinds: readonly string[]): string {
  const rank = new Map<number, string>();
  const seen = new Map<string, number>();
  for (const { ligand: i } of a) {
    if (rank.has(i)) continue;
    const n = seen.get(kinds[i]) ?? 0;
    seen.set(kinds[i], n + 1);
    const l = ligandOf(kinds[i]);
    const seats = a.filter((s) => s.ligand === i).map((s) => s.donor);
    const best = [l.donors.map((_, k) => k), ...l.swaps].map((p) => seats.map((d) => p[d]).join('')).sort()[0];
    rank.set(i, `${kinds[i]}#${n}:${best}`);
  }
  const used = new Map<number, number>();
  return a.map(({ ligand: i }) => { const [head, order] = rank.get(i)!.split(':'); const k = used.get(i) ?? 0; used.set(i, k + 1); return head + order[k]; }).join(' ');
}
export const signature = (a: Arrangement, kinds: readonly string[], p: Polyhedron): string => MOVES[p].turns.map((t) => normal(permute(a, t), kinds)).sort()[0];
export const mirrorOf = (a: Arrangement, p: Polyhedron): Seat[] => permute(a, MOVES[p].mirror);
const opposite = (p: Polyhedron, i: number, j: number) => dot(SITES[p][i], SITES[p][j]) < -0.8;
export const transSite = (p: Polyhedron, i: number): number => SITES[p].findIndex((_, j) => opposite(p, i, j));

export interface Isomer { readonly seats: Arrangement; readonly chiral: boolean; /** Rang de l'image dans un miroir (elle-même si achiral). */ readonly mirror: number }

/** Tous les stéréoisomères d'une composition, énantiomères compris. */
export function isomers(kinds: readonly string[], p: Polyhedron): Isomer[] {
  const n = SITES[p].length;
  const ligands = kinds.map(ligandOf);
  if (ligands.reduce((s, l) => s + l.donors.length, 0) !== n) return [];
  const found = new Map<string, Seat[]>();
  const seats: (Seat | null)[] = Array(n).fill(null);
  const near = (i: number, j: number) => (p === 'TP-3' ? true : p === 'L-2' ? false : dot(SITES[p][i], SITES[p][j]) > -0.45);
  const fits = (l: Ligand, at: readonly number[]) => l.rings.every(([a, b]) => at[a] === undefined || at[b] === undefined || near(at[a], at[b])) && (l.facing ?? []).every(([a, b]) => at[a] === undefined || at[b] === undefined || opposite(p, at[a], at[b]));
  const place = (i: number, at: number[]) => {
    if (i === ligands.length) { const a = seats.map((s) => s!); found.set(signature(a, kinds, p), found.get(signature(a, kinds, p)) ?? a); return; }
    const l = ligands[i];
    if (at.length === l.donors.length) return place(i + 1, []);
    // Deux exemplaires identiques : on impose l'ordre de leur premier donneur.
    const floor = at.length === 0 && i > 0 && kinds[i - 1] === kinds[i] ? seats.findIndex((s) => s?.ligand === i - 1 && s.donor === 0) + 1 : 0;
    for (let k = floor; k < n; k++) {
      if (seats[k]) continue;
      seats[k] = { ligand: i, donor: at.length };
      if (fits(l, [...at, k])) place(i, [...at, k]);
      seats[k] = null;
    }
  };
  place(0, []);
  const keys = [...found.keys()].sort();
  return keys.map((key, i) => { const a = found.get(key)!; const m = keys.indexOf(signature(mirrorOf(a, p), kinds, p)); return { seats: a, chiral: m !== i, mirror: m }; });
}

// ---------------------------------------------------------------- priorités et descripteurs

/** Molécule du complexe, avec le métal en premier ; `donors[sommet]` donne l'atome donneur. */
function graphFor(m: Metal, kinds: readonly string[], seats: Arrangement): { mol: Molecule; first: number[]; ids: number[] } {
  let mol: Molecule = EMPTY;
  const ids: number[] = [];
  const put = (el: string, h: number) => { const [next, id] = addAtom(mol, { el, x: 0, y: 0, hydrogens: h }); mol = next; ids.push(id); };
  put(m.el, 0);
  const first: number[] = [];
  kinds.forEach((k, i) => {
    const l = ligandOf(k);
    const base = ids.length;
    first.push(base);
    for (const [el, h] of l.atoms) put(el, h);
    for (const [a, b, o] of l.bonds) mol = addBond(mol, ids[base + a], ids[base + b], o ?? 1);
    for (const s of seats) if (s.ligand === i) mol = addBond(mol, ids[0], ids[base + l.donors[s.donor]], 1);
  });
  return { mol, first, ids };
}

/** Numéro de priorité CIP du donneur placé à chaque sommet ; les donneurs identiques partagent le même. */
export function priorities(m: Metal, kinds: readonly string[], seats: Arrangement): number[] {
  const { mol, first } = graphFor(m, kinds, seats);
  const graph = new Digraph(new CipContext(graphOf(mol)), 0);
  const root = graph.originalRoot;
  const edges = root.edges();
  const sorter = constitutional();
  sorter.sort(root, edges);
  const rank = new Map<number, number>();
  sorter.groups(root, edges).forEach((g, k) => g.forEach((e) => rank.set(e.end.atom, k + 1)));
  // Les donneurs échangeables d'un même ligand partagent leur rang, quelle que soit la formule de Kekulé dessinée.
  const raw = seats.map((s) => { const l = ligandOf(kinds[s.ligand]); return Math.min(...[s.donor, ...l.swaps.map((q) => q[s.donor])].map((d) => rank.get(first[s.ligand] + l.donors[d])!)); });
  const order = [...new Set(raw)].sort((a, b) => a - b);
  return raw.map((x) => order.indexOf(x) + 1);
}

/** +1 si b s'enroule à droite autour de a, −1 à gauche, 0 si les droites sont parallèles, sécantes ou orthogonales. */
export function skew(a: readonly [V3, V3], b: readonly [V3, V3]): -1 | 0 | 1 {
  const [d, e] = [unit(minus(a[1], a[0])), unit(minus(b[1], b[0]))];
  const s = dot(minus(scale(plus(b[0], b[1]), 0.5), scale(plus(a[0], a[1]), 0.5)), cross(d, e)) * dot(d, e);
  return Math.abs(s) < 0.02 ? 0 : s < 0 ? 1 : -1;
}

export interface Helicity { readonly name: 'Δ' | 'Λ'; /** Sens trouvé pour chaque couple de cycles. */ readonly pairs: readonly ('Δ' | 'Λ')[] }
/** Δ ou Λ : couples d'arêtes chélatées qui ne partagent aucun donneur. */
export function helicity(kinds: readonly string[], seats: Arrangement, p: Polyhedron): Helicity | null {
  const at = (ligand: number, donor: number) => SITES[p][seats.findIndex((s) => s.ligand === ligand && s.donor === donor)];
  const rings = kinds.flatMap((k, i) => ligandOf(k).rings.map(([a, b]) => ({ ids: [`${i}.${a}`, `${i}.${b}`], line: [at(i, a), at(i, b)] as const })));
  const pairs: ('Δ' | 'Λ')[] = [];
  for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
    if (rings[i].ids.some((x) => rings[j].ids.includes(x))) continue;
    const s = skew(rings[i].line, rings[j].line);
    if (s) pairs.push(s > 0 ? 'Δ' : 'Λ');
  }
  const net = pairs.reduce((t, x) => t + (x === 'Δ' ? 1 : -1), 0);
  return net ? { name: net > 0 ? 'Δ' : 'Λ', pairs } : null;
}

export interface Index {
  /** Indice de configuration, sans « prime ». */
  readonly digits: string;
  /** Symbole de chiralité, s'il se lit sans recourir aux « primes ». */
  readonly letter: 'A' | 'C' | 'R' | 'S' | null;
  /** Sommets de l'axe de référence, puis du plan dans l'ordre horaire vu depuis l'axe. */
  readonly axis: number;
  readonly ring: readonly number[];
}
/** Suite lue en partant du ligand le plus prioritaire ; la plus basse si plusieurs départs sont possibles. */
function lowest(ring: readonly number[], pr: readonly number[]): { text: string; from: number } {
  return ring.map((_, k) => ({ from: k, text: ring.map((__, j) => pr[ring[(k + j) % ring.length]]).join('') })).sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0))[0];
}
export function configuration(pr: readonly number[], p: Polyhedron): Index | null {
  const top = pr.map((r, i) => (r === 1 ? i : -1)).filter((i) => i >= 0);
  if (p === 'T-4') {
    if (new Set(pr).size < 4) return null;
    const by = [1, 2, 3, 4].map((r) => SITES[p][pr.indexOf(r)]);
    // Vu à l'opposé du dernier : a → b → c dans le sens horaire donne R.
    const turn = dot(cross(minus(by[1], by[0]), minus(by[2], by[0])), by[3]);
    return { digits: '', letter: turn > 0 ? 'R' : 'S', axis: pr.indexOf(4), ring: [] };
  }
  if (p === 'L-2' || p === 'TP-3') return null;
  const clockwise = (axis: number, u: V3): number[] => { const e = across(u); const f = cross(e, u); const angle = (i: number) => (Math.atan2(dot(SITES[p][i], f), dot(SITES[p][i], e)) + 2 * Math.PI) % (2 * Math.PI); return SITES[p].flatMap((_, i) => (i === axis || opposite(p, i, axis) ? [] : [i])).sort((i, j) => angle(i) - angle(j)); };
  if (p === 'TBPY-5') {
    const axis = pr[0] <= pr[1] ? 0 : 1;
    const ring = clockwise(axis, SITES[p][axis]);
    const distinct = pr[0] !== pr[1] && new Set(ring.map((i) => pr[i])).size === 3;
    const [cw, ccw] = [lowest(ring, pr), lowest([...ring].reverse(), pr)];
    const list = distinct && ccw.text < cw.text ? { l: [...ring].reverse(), from: ccw.from } : { l: ring, from: cw.from };
    return { digits: `${pr[axis]}${pr[1 - axis]}`, letter: !distinct ? null : cw.text < ccw.text ? 'C' : 'A', axis, ring: list.l.map((_, j) => list.l[(list.from + j) % 3]) };
  }
  if (p === 'SPY-5') {
    const ring = clockwise(0, SITES[p][0]);
    const best = Math.min(...ring.map((i) => pr[i]));
    const second = Math.max(...ring.filter((i) => pr[i] === best).map((i) => pr[transSite(p, i)]));
    const back = [...ring].reverse();
    const [cw, ccw] = [lowest(ring, pr), lowest(back, pr)];
    const list = ccw.text < cw.text ? { l: back, from: ccw.from } : { l: ring, from: cw.from };
    return { digits: `${pr[0]}${second}`, letter: cw.text === ccw.text ? null : cw.text < ccw.text ? 'C' : 'A', axis: 0, ring: list.l.map((_, j) => list.l[(list.from + j) % 4]) };
  }
  const facing = Math.max(...top.map((i) => pr[transSite(p, i)]));
  if (p === 'SP-4') return { digits: String(facing), letter: null, axis: top.find((i) => pr[transSite(p, i)] === facing)!, ring: [] };
  const read = top.filter((i) => pr[transSite(p, i)] === facing).map((axis) => {
    const u = SITES[p][axis];
    const e = across(u);
    // Vu depuis le ligand prioritaire (le regard descend le long de −u), le sens horaire tourne de e vers e × u.
    const f = cross(e, u);
    const ring = [e, f, scale(e, -1), scale(f, -1)].map((v) => SITES[p].findIndex((s) => length(minus(s, v)) < 1e-6));
    const best = Math.min(...ring.map((i) => pr[i]));
    const second = Math.max(...ring.filter((i) => pr[i] === best).map((i) => pr[transSite(p, i)]));
    const back = [...ring].reverse();
    const [cw, ccw] = [lowest(ring, pr), lowest(back, pr)];
    const chosen = ccw.text < cw.text ? { list: back, from: ccw.from } : { list: ring, from: cw.from };
    return { axis, second, letter: cw.text === ccw.text ? null : cw.text < ccw.text ? ('C' as const) : ('A' as const), ring: chosen.list.map((_, j) => chosen.list[(chosen.from + j) % 4]) };
  });
  const second = Math.max(...read.map((r) => r.second));
  const same = read.filter((r) => r.second === second);
  const letters = new Set(same.map((r) => r.letter));
  const pick = same.find((r) => r.letter) ?? same[0];
  return { digits: `${facing}${second}`, letter: letters.size === 1 ? pick.letter : null, axis: pick.axis, ring: pick.ring };
}

/** Relations de voisinage parlantes : fac/mer pour trois donneurs identiques, cis/trans pour deux. */
export interface Relation { readonly word: 'cis' | 'trans' | 'fac' | 'mer'; readonly rank: number }
export function relations(pr: readonly number[], p: Polyhedron): Relation[] {
  if (p !== 'OC-6' && p !== 'SP-4') return [];
  const out: Relation[] = [];
  for (let r = 1; r <= Math.max(...pr); r++) {
    const at = pr.flatMap((x, i) => (x === r ? [i] : []));
    const facing = at.some((i) => at.includes(transSite(p, i)));
    if (at.length === 2) out.push({ word: facing ? 'trans' : 'cis', rank: r });
    if (at.length === 3 && p === 'OC-6') out.push({ word: facing ? 'mer' : 'fac', rank: r });
  }
  return out;
}

// ---------------------------------------------------------------- formule

/** Formule du complexe : ligands dans l'ordre alphabétique de leur symbole. */
export function complexFormula(m: Metal, kinds: readonly string[]): { parts: { text: string; count: number; group: boolean }[]; charge: number } {
  const count = new Map<string, number>();
  for (const k of kinds) count.set(k, (count.get(k) ?? 0) + 1);
  const order = [...count.keys()].sort((a, b) => { const [x, y] = [ligandOf(a).symbol.toLowerCase(), ligandOf(b).symbol.toLowerCase()]; return x < y ? -1 : x > y ? 1 : 0; });
  return { parts: order.map((k) => ({ text: ligandOf(k).symbol, count: count.get(k)!, group: k.length > 2 || /^[a-z]/.test(k) || ['CO', 'CN', 'OH'].includes(k) })), charge: m.charge + kinds.reduce((s, k) => s + ligandOf(k).charge, 0) };
}

// ---------------------------------------------------------------- géométrie

export interface ComplexModel {
  readonly atoms: ReadonlyArray<V3 & { readonly el: string }>;
  readonly bonds: ReadonlyArray<{ readonly a: number; readonly b: number; readonly order: 1 | 2 | 3 }>;
  /** Atome donneur de chaque sommet ; le métal est l'atome 0. */
  readonly donors: readonly number[];
  /** Cycles chélatés : les deux donneurs, puis leurs voisins dans le cycle. */
  readonly rings: ReadonlyArray<{ readonly ligand: number; readonly donors: readonly [number, number]; readonly next: readonly [number, number] }>;
  /** Premier atome de chaque ligand, puis fin. */
  readonly spans: ReadonlyArray<readonly [number, number]>;
  readonly worst: number;
}
const RADIUS: Readonly<Record<string, number>> = { H: 0.31, C: 0.76, N: 0.71, O: 0.66, F: 0.57, P: 1.07, S: 1.05, Cl: 1.02, Br: 1.2, I: 1.39 };
const COS: Readonly<Record<number, number>> = { 2: -1, 3: -0.5, 4: -1 / 3 };

/** Structure idéalisée : sommets du polyèdre, longueurs et angles usuels, angle de chélation typique. `twist` : sens du plissement de chaque ligand. */
export function buildComplex(m: Metal, kinds: readonly string[], seats: Arrangement, p: Polyhedron, twist: readonly (1 | -1)[] = []): ComplexModel {
  const atoms: { el: string; shape: 2 | 3 | 4 }[] = [{ el: m.el, shape: 4 }];
  const pos: V3[] = [v3(0, 0, 0)];
  const bonds: { a: number; b: number; order: 1 | 2 | 3 }[] = [];
  const donors: number[] = [];
  const spans: [number, number][] = [];
  const rings: { ligand: number; donors: [number, number]; next: [number, number] }[] = [];
  const bend = new Map<number, number>();
  const stretch = new Map<number, number>();
  const site = (i: number, d: number) => seats.findIndex((s) => s.ligand === i && s.donor === d);
  const around: number[][] = [[]];
  const link = (a: number, b: number, order: 1 | 2 | 3) => { bonds.push({ a, b, order }); around[a].push(b); around[b].push(a); };
  kinds.forEach((k, i) => {
    const l = ligandOf(k);
    const base = atoms.length;
    const u = l.donors.map((_, d) => SITES[p][site(i, d)]);
    l.start(u, twist[i] ?? 1).forEach((q, j) => { atoms.push({ el: l.atoms[j][0], shape: l.atoms[j][2] }); pos.push(q); around.push([]); });
    for (const [a, b, o] of l.bonds) link(base + a, base + b, o ?? 1);
    l.donors.forEach((d, j) => { donors[site(i, j)] = base + d; link(0, base + d, 1); if (l.bend) bend.set(base + d, l.bend); if (l.stretch) stretch.set(base + d, l.stretch); });
    l.atoms.forEach(([, h], j) => {
      const c = base + j;
      if (!h) return;
      const near = around[c].map((n) => unit(minus(pos[n], pos[c])));
      let out = scale(near.reduce(plus, v3(0, 0, 0)), -1);
      if (length(out) < 0.15) out = across(near[0] ?? v3(1, 0, 0));
      out = unit(out);
      const side = near.length > 1 && length(cross(near[0], near[1])) > 0.05 ? unit(cross(near[0], near[1])) : across(out);
      const up = unit(cross(out, side));
      for (let q = 0; q < h; q++) {
        const t = h === 1 ? 0 : (2 * Math.PI * q) / h;
        const tilt = h === 1 ? 0 : 0.95;
        const dir = plus(scale(out, Math.cos(tilt)), scale(plus(scale(side, Math.cos(t)), scale(up, Math.sin(t))), Math.sin(tilt)));
        atoms.push({ el: 'H', shape: 4 });
        pos.push(plus(pos[c], scale(dir, 1)));
        around.push([]);
        link(c, atoms.length - 1, 1);
      }
    });
    spans.push([base, atoms.length]);
  });
  kinds.forEach((k, i) => {
    const l = ligandOf(k);
    for (const [a, b] of l.rings) {
      const pair: [number, number] = [spans[i][0] + l.donors[a], spans[i][0] + l.donors[b]];
      rings.push({ ligand: i, donors: pair, next: pathBetween(around, pair[0], pair[1]) });
    }
  });

  // ---- ressorts
  const rigid = new Set<string>();
  const bondLength = (a: number, b: number, order: number): number => {
    if (a === 0) return m.bond + (RADIUS[atoms[b].el] - RADIUS.N) + (atoms[b].el === 'C' ? -0.12 : 0) + (atoms[b].el === 'P' ? -0.1 : 0) + (stretch.get(b) ?? 0);
    const flat = atoms[a].shape === 3 && atoms[b].shape === 3;
    return RADIUS[atoms[a].el] + RADIUS[atoms[b].el] - (order === 3 ? 0.28 : atoms[a].shape === 2 || atoms[b].shape === 2 ? 0.2 : flat ? (inRing(around, a, b) ? 0.12 : order === 2 ? 0.17 : 0.08) : 0);
  };
  const pull: [number, number, number, number][] = [];
  const target = new Map<string, number>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const { a, b, order } of bonds) { const d = bondLength(Math.min(a, b), Math.max(a, b), order); target.set(key(a, b), d); pull.push([a, b, d, 8]); rigid.add(key(a, b)); }
  const flat: [number, number, number, number][] = [];
  for (let c = 1; c < atoms.length; c++) {
    const ns = around[c];
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
      const angle = (ns[i] === 0 || ns[j] === 0) && bend.has(c) && atoms[ns[i]].el !== 'H' && atoms[ns[j]].el !== 'H' ? Math.cos((bend.get(c)! * Math.PI) / 180) : atoms[c].shape === 3 && inFive(around, c) ? (inFive(around, c, ns[i], ns[j]) ? -0.309 : -0.588) : COS[atoms[c].shape];
      const [p1, p2] = [target.get(key(c, ns[i]))!, target.get(key(c, ns[j]))!];
      if (rigid.has(key(ns[i], ns[j]))) continue;
      rigid.add(key(ns[i], ns[j]));
      pull.push([ns[i], ns[j], Math.sqrt(p1 * p1 + p2 * p2 - 2 * p1 * p2 * angle), 2.5]);
    }
    if (atoms[c].shape === 3 && ns.length === 3) flat.push([ns[0], c, ns[1], ns[2]]);
  }
  const bite = new Map<string, number>();
  kinds.forEach((k, i) => { const l = ligandOf(k); for (const [a, b] of l.rings) if (l.bite) bite.set(key(spans[i][0] + l.donors[a], spans[i][0] + l.donors[b]), l.bite); });
  donors.forEach((a, i) => donors.forEach((b, j) => {
    if (j <= i) return;
    const [r, s] = [target.get(key(0, a))!, target.get(key(0, b))!];
    const cos = bite.has(key(a, b)) ? Math.cos((bite.get(key(a, b))! * Math.PI) / 180) : dot(SITES[p][i], SITES[p][j]);
    rigid.add(key(a, b));
    pull.push([a, b, Math.sqrt(r * r + s * s - 2 * r * s * cos), bite.has(key(a, b)) ? 2 : 0.8]);
  }));
  const near = new Set<string>();
  for (const { a, b } of bonds) for (const i of around[a]) for (const j of around[b]) {
    if (i === b || j === a || i === j) continue;
    near.add(key(i, j));
    // Deux atomes plans liés : tout ce qui les entoure reste dans le même plan.
    if (a && b && atoms[a].shape === 3 && atoms[b].shape === 3) { flat.push([i, a, b, j]); rigid.add(key(i, j)); }
  }
  const push: [number, number, number][] = [];
  const reach = (el: string) => (el === 'H' ? 1.12 : el === 'C' || el === 'N' || el === 'O' || el === 'F' ? 1.5 : 1.75);
  for (let a = 1; a < atoms.length; a++) for (let b = a + 1; b < atoms.length; b++) if (!rigid.has(key(a, b))) push.push([a, b, (reach(atoms[a].el) + reach(atoms[b].el)) * (near.has(key(a, b)) ? 1.04 : 1)]);
  const springs: Springs = { pull, flat, push };
  const r = relax(pos, springs);
  const o = r.points[0];
  return { atoms: atoms.map((a, i) => ({ el: a.el, ...minus(r.points[i], o) })), bonds, donors, rings, spans, worst: r.worst };
}

function inRing(around: readonly number[][], a: number, b: number): boolean {
  // Cycle du ligand lui-même : le chemin ne passe pas par le métal.
  const seen = new Set([a, 0]);
  const queue = around[a].filter((x) => x !== b && x !== 0);
  for (let q = 0; q < queue.length; q++) { const x = queue[q]; if (x === b) return true; if (seen.has(x)) continue; seen.add(x); queue.push(...around[x].filter((y) => !seen.has(y))); }
  return false;
}
/** L'atome est-il dans un cycle à cinq du ligand ; et, si on les donne, ces deux voisins sont-ils dans ce même cycle ? */
function inFive(around: readonly number[][], c: number, a?: number, b?: number): boolean {
  const sides = a === undefined || b === undefined ? around[c].flatMap((p) => around[c].filter((q) => q > p).map((q) => [p, q] as const)) : [[a, b] as const];
  return sides.some(([p, q]) => p !== 0 && q !== 0 && around[p].some((x) => x !== c && x !== 0 && around[x].some((y) => y !== p && y !== c && y !== 0 && around[y].includes(q))));
}
/** Voisins des deux donneurs sur le plus court chemin qui les relie dans le ligand. */
function pathBetween(around: readonly number[][], from: number, to: number): [number, number] {
  const prev = new Map([[from, from], [0, 0]]);
  const queue = [from];
  for (let q = 0; q < queue.length; q++) for (const x of around[queue[q]]) if (!prev.has(x)) { prev.set(x, queue[q]); queue.push(x); }
  const path = [to];
  while (path.at(-1) !== from) path.push(prev.get(path.at(-1)!)!);
  return [path[path.length - 2], path[1]];
}

/** Conformation δ ou λ d'un cycle chélaté plissé, ou null s'il est plan. */
export function pucker(c: ComplexModel, ring: ComplexModel['rings'][number]): 'δ' | 'λ' | null {
  const at = (i: number) => c.atoms[i];
  const s = skew([at(ring.donors[0]), at(ring.donors[1])], [at(ring.next[0]), at(ring.next[1])]);
  return s ? (s > 0 ? 'δ' : 'λ') : null;
}
