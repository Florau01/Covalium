// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { cross, dot, length, minus, plus, scale, unit, type V3, v3 } from './space';

/** Position 1 à 6, numérotée dans le sens horaire vue de dessus. */
export type Position = 1 | 2 | 3 | 4 | 5 | 6;
export type Face = 'up' | 'down';
/** Chaise A : la position 1 a sa liaison axiale vers le haut. La chaise B est l'autre. */
export type Conformer = 'A' | 'B';
export const POSITIONS: readonly Position[] = [1, 2, 3, 4, 5, 6];
export const FACES: readonly Face[] = ['up', 'down'];

/** Arbre d'un groupe : élément, ordre de la liaison qui l'attache, charge, puis ses branches. */
export type Tree = readonly [string, 1 | 2 | 3, number, ...Tree[]];
export interface Group {
  readonly label: string;
  readonly name: string;
  /** Valeur A en kJ/mol : énergie de la position axiale par rapport à l'équatoriale. `null` : aucune valeur publiée fiable n'a été trouvée. */
  readonly a: number | null;
  /** Pas de mesure pour ce groupe : valeur reprise d'un groupe de même forme près du cycle. */
  readonly like?: string;
  /** null : phényle. Les éléments « @phényle », « @cyclohexyle » sont des cycles entiers ; « R » remplace un groupe trop compliqué. */
  readonly tree: Tree | null;
  /** Rangé dans « Plus de groupes ». */
  readonly rare?: true;
  readonly leaving?: true;
  /** Groupe carboné, qui compte pour la substitution d'une double liaison. */
  readonly carbon?: true;
}
const C: Tree = ['C', 1, 0];

/**
 * Valeurs A : E. L. Eliel et S. H. Wilen, Stereochemistry of Organic Compounds, 1994, arrondies (table Cengage) ; OH, OCH3 et NH2 en milieu apolaire.
 * CF3, SH et N(CH3)2 : moyennes de W. Reusch, Michigan State University (2,4, 1,2 et 2,0 kcal/mol). Les adresses sont dans `links.ts`.
 */
export const GROUPS = {
  CH3: { label: 'CH3', name: 'méthyle', a: 7.3, tree: C, carbon: true },
  C2H5: { label: 'C2H5', name: 'éthyle', a: 7.5, tree: ['C', 1, 0, C], carbon: true },
  iPr: { label: 'CH(CH3)2', name: 'isopropyle', a: 9.2, tree: ['C', 1, 0, C, C], carbon: true },
  tBu: { label: 'C(CH3)3', name: 'tert-butyle', a: 20, tree: ['C', 1, 0, C, C, C], carbon: true },
  Ph: { label: 'C6H5', name: 'phényle', a: 11.7, tree: null, carbon: true },
  OH: { label: 'OH', name: 'hydroxyle', a: 2.5, tree: ['O', 1, 0] },
  OMe: { label: 'OCH3', name: 'méthoxy', a: 2.5, tree: ['O', 1, 0, C] },
  NH2: { label: 'NH2', name: 'amino', a: 5.2, tree: ['N', 1, 0] },
  COOH: { label: 'COOH', name: 'acide carboxylique', a: 5.9, tree: ['C', 1, 0, ['O', 2, 0], ['O', 1, 0]], carbon: true },
  COOMe: { label: 'COOCH3', name: 'ester méthylique', a: 5.2, tree: ['C', 1, 0, ['O', 2, 0], ['O', 1, 0, C]], carbon: true },
  CN: { label: 'CN', name: 'nitrile', a: 0.8, tree: ['C', 1, 0, ['N', 3, 0]], carbon: true },
  NO2: { label: 'NO2', name: 'nitro', a: 4.8, tree: ['N', 1, 1, ['O', 2, 0], ['O', 1, -1]] },
  N3: { label: 'N3', name: 'azoture', a: 2.1, tree: ['N', 1, 0, ['N', 2, 1, ['N', 2, -1]]] },
  SMe: { label: 'SCH3', name: 'méthylsulfanyle', a: 4.2, tree: ['S', 1, 0, C] },
  F: { label: 'F', name: 'fluor', a: 1, tree: ['F', 1, 0] },
  Cl: { label: 'Cl', name: 'chlore', a: 2.5, tree: ['Cl', 1, 0], leaving: true },
  Br: { label: 'Br', name: 'brome', a: 2.5, tree: ['Br', 1, 0], leaving: true },
  I: { label: 'I', name: 'iode', a: 2, tree: ['I', 1, 0], leaving: true },
  OTs: { label: 'OTs', name: 'tosylate', a: 2.5, tree: ['O', 1, 0, ['S', 1, 0, ['O', 2, 0], ['O', 2, 0], C]], leaving: true },
  nPr: { label: 'CH2CH2CH3', name: 'propyle', a: 7.5, like: 'C2H5', tree: ['C', 1, 0, ['C', 1, 0, C]], carbon: true, rare: true },
  nBu: { label: 'CH2CH2CH2CH3', name: 'butyle', a: 7.5, like: 'C2H5', tree: ['C', 1, 0, ['C', 1, 0, ['C', 1, 0, C]]], carbon: true, rare: true },
  iBu: { label: 'CH2CH(CH3)2', name: 'isobutyle', a: 7.5, like: 'C2H5', tree: ['C', 1, 0, ['C', 1, 0, C, C]], carbon: true, rare: true },
  sBu: { label: 'CH(CH3)CH2CH3', name: 'sec-butyle', a: 9.2, like: 'CH(CH3)2', tree: ['C', 1, 0, C, ['C', 1, 0, C]], carbon: true, rare: true },
  Cy: { label: 'C6H11', name: 'cyclohexyle', a: 9.2, tree: ['@cyclohexyle', 1, 0], carbon: true, rare: true },
  Bn: { label: 'CH2C6H5', name: 'benzyle', a: null, tree: ['C', 1, 0, ['@phényle', 1, 0]], carbon: true, rare: true },
  vinyl: { label: 'CH=CH2', name: 'vinyle', a: 6.2, tree: ['C', 1, 0, ['C', 2, 0]], carbon: true, rare: true },
  ethynyl: { label: 'C≡CH', name: 'éthynyle', a: 2.1, tree: ['C', 1, 0, ['C', 3, 0]], carbon: true, rare: true },
  CH2OH: { label: 'CH2OH', name: 'hydroxyméthyle', a: null, tree: ['C', 1, 0, ['O', 1, 0]], carbon: true, rare: true },
  CHO: { label: 'CHO', name: 'formyle', a: 3, tree: ['C', 1, 0, ['O', 2, 0]], carbon: true, rare: true },
  Ac: { label: 'COCH3', name: 'acétyle', a: 5.1, tree: ['C', 1, 0, ['O', 2, 0], C], carbon: true, rare: true },
  CF3: { label: 'CF3', name: 'trifluorométhyle', a: 10, tree: ['C', 1, 0, ['F', 1, 0], ['F', 1, 0], ['F', 1, 0]], carbon: true, rare: true },
  SH: { label: 'SH', name: 'sulfanyle', a: 5, tree: ['S', 1, 0], rare: true },
  NMe2: { label: 'N(CH3)2', name: 'diméthylamino', a: 8.4, tree: ['N', 1, 0, C, C], rare: true },
} as const satisfies Record<string, Group>;
export type GroupKey = keyof typeof GROUPS;
/** Groupe lu sur un dessin et absent de la liste : montré sans valeur A. */
export type OtherKey = `autre:${string}`;
export type AnyGroup = GroupKey | OtherKey;
const others = new Map<OtherKey, Group>();
export const groupOf = (k: AnyGroup): Group => (GROUPS as Readonly<Record<string, Group>>)[k] ?? others.get(k as OtherKey)!;
export function registerGroup(label: string, tree: Tree, carbon: boolean): OtherKey {
  // Deux groupes de même formule mais de formes différentes restent distincts.
  const key: OtherKey = `autre:${label}|${JSON.stringify(tree)}`;
  if (!others.has(key)) others.set(key, { label, name: label, a: null, tree, ...(carbon ? { carbon } : {}) });
  return key;
}

export interface Substituent { readonly at: Position; readonly face: Face; readonly group: AnyGroup }
export type Ring = readonly Substituent[];

export const step = (p: Position, k: number): Position => ((((p - 1 + k) % 6) + 6) % 6 + 1) as Position;
export const other = (f: Face): Face => (f === 'up' ? 'down' : 'up');
export const isAxial = (at: Position, face: Face, c: Conformer): boolean => (face === 'up') === ((at % 2 === 1) === (c === 'A'));
export const find = (r: Ring, at: Position, face: Face): Substituent | undefined => r.find((s) => s.at === at && s.face === face);
export const place = (r: Ring, at: Position, face: Face, group: AnyGroup | null): Ring => [...r.filter((s) => s.at !== at || s.face !== face), ...(group ? [{ at, face, group }] : [])].sort((p, q) => p.at - q.at);
/** Chaise où cette position est axiale. */
export const axialIn = (at: Position, face: Face): Conformer => (isAxial(at, face, 'A') ? 'A' : 'B');

// ---------------------------------------------------------------- énergie

export interface Strain {
  /** Somme des valeurs A des groupes axiaux, en kJ/mol. */
  readonly energy: number;
  /** Couples de groupes axiaux du même côté, en 1,3 : bien plus gênants que la somme des valeurs A. */
  readonly clashes: readonly (readonly [Substituent, Substituent])[];
  /** Groupes axiaux dont la valeur A est inconnue : ils manquent dans la somme. */
  readonly unknown: number;
}
/** Deux méthyles axiaux face à face : 15,5 kJ/mol au lieu des deux interactions avec H qu'ils remplacent. */
export function strain(r: Ring, c: Conformer): Strain {
  const axial = r.filter((s) => isAxial(s.at, s.face, c));
  const clashes = axial.flatMap((p, i) => axial.slice(i + 1).filter((q) => q.face === p.face).map((q) => [p, q] as const));
  return { energy: axial.reduce((s, x) => s + (groupOf(x.group).a ?? 0), 0), clashes, unknown: axial.filter((x) => groupOf(x.group).a === null).length };
}
export interface Balance {
  readonly A: Strain;
  readonly B: Strain;
  /** Part de la chaise A à 25 °C, de 0 à 1, d'après les valeurs A. `null` s'il en manque une. */
  readonly share: number | null;
  readonly favoured: Conformer | null;
  /** Les valeurs A s'additionnent mal : groupes voisins, géminés, ou axiaux du même côté. */
  readonly rough: boolean;
}
export function balanceOf(r: Ring): Balance {
  const [A, B] = [strain(r, 'A'), strain(r, 'B')];
  const share = A.unknown + B.unknown ? null : 1 / (1 + Math.exp((A.energy - B.energy) / (0.0083145 * 298.15)));
  const near = r.some((s) => r.some((t) => t !== s && (t.at === s.at || t.at === step(s.at, 1))));
  const [a, b] = [A.energy + 8 * A.clashes.length, B.energy + 8 * B.clashes.length];
  // Valeur inconnue : rien n'est chiffré ; la 3D s'ouvre sur la chaise qui a le moins de ces groupes en axial.
  const lead = A.unknown - B.unknown || a - b;
  return { A, B, share, favoured: Math.abs(lead) < 0.05 ? null : lead < 0 ? 'A' : 'B', rough: near || A.clashes.length + B.clashes.length > 0 };
}

// ---------------------------------------------------------------- géométrie

/** Rayon et demi-épaisseur d'une chaise dont les liaisons mesurent 1,53 Å. */
const RADIUS = 1.446;
const HALF = 0.25;

/** Hauteurs des six atomes par les coordonnées de Cremer et Pople : theta 0 = chaise A, 90 = bateau croisé, 180 = chaise B. */
export function pucker(theta: number, phi = 30): number[] {
  const Q = HALF * Math.sqrt(6);
  const [t, p] = [(theta * Math.PI) / 180, (phi * Math.PI) / 180];
  return POSITIONS.map((_, j) => Math.sqrt(1 / 3) * Q * Math.sin(t) * Math.cos(p + (2 * Math.PI * j) / 3) + Math.sqrt(1 / 6) * Q * Math.cos(t) * (j % 2 ? -1 : 1));
}
/** Demi-chaise d'un cyclohexène ou d'un époxyde C1–C2 : quatre atomes dans un plan, C4 et C5 de part et d'autre. */
export const halfChair = (c: Conformer): number[] => { const s = c === 'A' ? 1 : -1; return [0, 0, 0.05 * s, -0.36 * s, 0.36 * s, -0.05 * s]; };

export interface RingShape {
  readonly atoms: readonly V3[];
  /** Directions unitaires des deux liaisons hors du cycle. */
  readonly up: readonly V3[];
  readonly down: readonly V3[];
}
/** Positions des atomes du cycle, l'axe z vers le haut, et directions des substituants. */
export function ringShape(z: readonly number[]): RingShape {
  // Sens horaire vu de dessus : l'angle décroît.
  const atoms = z.map((h, j) => v3(RADIUS * Math.cos((-j * Math.PI) / 3), RADIUS * Math.sin((-j * Math.PI) / 3), h));
  const dirs = atoms.map((c, j) => {
    const [p, n] = [atoms[(j + 5) % 6], atoms[(j + 1) % 6]];
    const out = unit(minus(scale(c, 2), plus(p, n)));
    let side = unit(cross(minus(n, c), minus(p, c)));
    if (side.z < 0) side = scale(side, -1);
    const half = (54.75 * Math.PI) / 180;
    const go = (s: number) => unit(plus(scale(out, Math.cos(half)), scale(side, s * Math.sin(half))));
    return [go(1), go(-1)];
  });
  return { atoms, up: dirs.map((d) => d[0]), down: dirs.map((d) => d[1]) };
}
export const chairShape = (c: Conformer): RingShape => ringShape(pucker(c === 'A' ? 0 : 180));

/** Une liaison est-elle plutôt axiale (parallèle à l'axe) ? Mesure sur la géométrie elle-même. */
export const verticality = (d: V3): number => Math.abs(d.z) / (length(d) || 1);

// ---------------------------------------------------------------- modèle 3D

export interface Built3D {
  readonly atoms: { el: string; x: number; y: number; z: number; id: number | null }[];
  readonly bonds: { a: number; b: number; order: 1 | 2 | 3 }[];
}
const RADII: Readonly<Record<string, number>> = { H: 0.32, C: 0.76, N: 0.71, O: 0.66, F: 0.6, S: 1.04, Cl: 1.0, Br: 1.17, I: 1.36, B: 0.82, Li: 1.1 };
const bondLength = (a: string, b: string, order: number) => ((RADII[a] ?? 0.9) + (RADII[b] ?? 0.9)) * (order === 3 ? 0.78 : order === 2 ? 0.87 : 1);
const VALENCE: Readonly<Record<string, number>> = { C: 4, N: 3, O: 2, S: 2 };

/** Ajoute un groupe à partir d'un atome, dans une direction. `inward` montre où ranger sa plus petite branche. */
export function growGroup(m: Built3D, parent: number, dir: V3, inward: V3, tree: Tree | null): number {
  if (!tree || tree[0] === '@phényle') return phenyl(m, parent, dir, inward);
  if (tree[0] === '@cyclohexyle') return cyclohexyl(m, parent, dir, inward);
  const [el, order, charge, ...kids] = tree;
  const p = m.atoms[parent];
  const at = plus(p, scale(unit(dir), bondLength(p.el, el, order)));
  const id = m.atoms.push({ el, ...at, id: null }) - 1;
  m.bonds.push({ a: parent, b: id, order });
  const used = order + kids.reduce((s, k) => s + k[1], 0);
  const free = Math.max(0, (VALENCE[el] ?? 1) + (el === 'N' ? charge : el === 'O' ? charge : 0) - used);
  const all: Tree[] = [...kids, ...Array.from({ length: free }, (): Tree => ['H', 1, 0])].sort((a, b) => weight(a) - weight(b));
  if (!all.length) return id;
  const k = unit(dir);
  const u = perpendicular(inward, k);
  const w = cross(k, u);
  const multiple = [order, ...kids.map((x) => x[1])];
  const linear = multiple.includes(3) || multiple.filter((x) => x === 2).length === 2 && el !== 'S';
  const flat = !linear && multiple.includes(2) && el !== 'S';
  const spread = linear ? 0 : flat ? 60 : 70.5;
  // La plus petite branche va vers l'intérieur ; les autres s'écartent.
  const turns = linear ? [0] : flat ? [0, 180] : all.length === 1 ? [180] : [0, 120, 240];
  all.forEach((t, i) => {
    const a = ((turns[i] ?? 0) * Math.PI) / 180;
    const c = Math.cos((spread * Math.PI) / 180); const s = Math.sin((spread * Math.PI) / 180);
    const d = plus(scale(k, c), scale(plus(scale(u, Math.cos(a)), scale(w, Math.sin(a))), s));
    growGroup(m, id, d, scale(k, -1), t);
  });
  return id;
}
const weight = (t: Tree): number => 1 + (t[0] === 'H' ? -1 : 0) + (t.slice(3) as Tree[]).reduce((s, x) => s + weight(x), 0);
function perpendicular(v: V3, k: V3): V3 {
  const p = minus(v, scale(k, dot(v, k)));
  return length(p) > 0.05 ? unit(p) : unit(cross(k, Math.abs(k.x) < 0.8 ? v3(1, 0, 0) : v3(0, 1, 0)));
}
/** Second cycle, attaché par une liaison équatoriale : sa position de loin la plus stable. */
function cyclohexyl(m: Built3D, parent: number, dir: V3, inward: V3): number {
  const s = chairShape('A');
  const face = FACES.find((f) => !isAxial(1, f, 'A'))!;
  // Repère du cycle posé (sortie équatoriale, normale) vers repère voulu (retour vers le parent, plan mis de champ).
  const from = [s[face][0], perpendicular(v3(0, 0, 1), s[face][0])] as const;
  const back = scale(unit(dir), -1);
  const to = [back, cross(back, perpendicular(inward, back))] as const;
  const third = [cross(from[0], from[1]), cross(to[0], to[1])] as const;
  const turn = (v: V3): V3 => plus(plus(scale(to[0], dot(v, from[0])), scale(to[1], dot(v, from[1]))), scale(third[1], dot(v, third[0])));
  const p = m.atoms[parent];
  const origin = plus(p, scale(unit(dir), bondLength(p.el, 'C', 1)));
  const first = m.atoms.length;
  for (const a of s.atoms) m.atoms.push({ el: 'C', ...plus(origin, turn(minus(a, s.atoms[0]))), id: null });
  m.bonds.push({ a: parent, b: first, order: 1 });
  for (let i = 0; i < 6; i++) m.bonds.push({ a: first + i, b: first + ((i + 1) % 6), order: 1 });
  POSITIONS.forEach((at, i) => { for (const f of FACES) if (at !== 1 || f !== face) growGroup(m, first + i, turn(s[f][i]), turn(scale(s.atoms[i], -1)), ['H', 1, 0]); });
  return first;
}
function phenyl(m: Built3D, parent: number, dir: V3, inward: V3): number {
  const k = unit(dir);
  // Le plan du cycle est mis de champ par rapport au centre, position la moins gênée.
  const w = cross(k, perpendicular(inward, k));
  const p = m.atoms[parent];
  const c = plus(p, scale(k, bondLength(p.el, 'C', 1) + 1.39));
  const first = m.atoms.length;
  for (let i = 0; i < 6; i++) { const a = Math.PI + (i * Math.PI) / 3; m.atoms.push({ el: 'C', ...plus(c, scale(plus(scale(k, Math.cos(a)), scale(w, Math.sin(a))), 1.39)), id: null }); }
  m.bonds.push({ a: parent, b: first, order: 1 });
  for (let i = 0; i < 6; i++) m.bonds.push({ a: first + i, b: first + ((i + 1) % 6), order: i % 2 ? 1 : 2 });
  for (let i = 1; i < 6; i++) { const a = m.atoms[first + i]; const h = m.atoms.push({ el: 'H', ...plus(a, scale(unit(minus(a, c)), 1.08)), id: null }) - 1; m.bonds.push({ a: first + i, b: h, order: 1 }); }
  return first;
}

/** Cycle complet avec ses groupes. Les atomes 0 à 5 sont ceux du cycle ; `id` y vaut leur position. */
export function ringModel(r: Ring, shape: RingShape, extra: { readonly epoxide?: Face } = {}): Built3D {
  const m: Built3D = { atoms: shape.atoms.map((a, i) => ({ el: 'C', ...a, id: i + 1 })), bonds: shape.atoms.map((_, i) => ({ a: i, b: (i + 1) % 6, order: 1 as const })) };
  if (extra.epoxide) {
    const mid = scale(plus(shape.atoms[0], shape.atoms[1]), 0.5);
    const s = extra.epoxide === 'up' ? 1 : -1;
    const o = m.atoms.push({ el: 'O', ...plus(mid, plus(scale(unit(v3(mid.x, mid.y, 0)), 0.62), v3(0, 0, s * 1.06))), id: 7 }) - 1;
    m.bonds.push({ a: 0, b: o, order: 1 }, { a: 1, b: o, order: 1 });
  }
  POSITIONS.forEach((at, i) => {
    const inward = scale(shape.atoms[i], -1);
    for (const face of FACES) {
      if (extra.epoxide && i < 2 && face === extra.epoxide) continue;
      const s = find(r, at, face);
      growGroup(m, i, shape[face][i], inward, s ? groupOf(s.group).tree : ['H', 1, 0]);
    }
  });
  return m;
}

// ---------------------------------------------------------------- réactivité

export interface E2Path {
  /** Carbone voisin qui perd son hydrogène. */
  readonly beta: Position;
  /** Substituants carbonés de l'alcène formé, liaisons de cycle non comptées. */
  readonly degree: number;
}
export interface E2 {
  readonly leaving: Substituent;
  /** Seule chaise où le groupe partant est axial, donc antipériplanaire à un H axial. */
  readonly conformer: Conformer;
  readonly paths: readonly E2Path[];
  readonly blocked: readonly Position[];
  readonly major: readonly Position[];
  /** Le seul alcène possible n'est pas le plus substitué. */
  readonly antiZaitsev: boolean;
  /** Énergie à payer pour atteindre la chaise réactive, en kJ/mol (0 si c'est la plus stable, `null` si une valeur A manque). */
  readonly cost: number | null;
}
export const leavingOf = (r: Ring): Substituent | undefined => r.find((s) => groupOf(s.group).leaving);

export function eliminate(r: Ring, base: 'small' | 'bulky'): E2 | null {
  const x = leavingOf(r);
  if (!x) return null;
  const carbons = (p: Position) => r.filter((s) => s.at === p && s !== x && groupOf(s.group).carbon).length;
  const all = [step(x.at, 1), step(x.at, -1)].map((beta) => ({ beta, degree: carbons(x.at) + carbons(beta), free: !find(r, beta, other(x.face)) }));
  // Un carbone sans aucun hydrogène ne peut pas perdre de proton : il ne compte pas dans la règle de Zaïtsev.
  const useful = all.filter((p) => r.filter((s) => s.at === p.beta).length < 2);
  const paths = all.filter((p) => p.free);
  const best = paths.length ? (base === 'small' ? Math.max : Math.min)(...paths.map((p) => p.degree)) : 0;
  const conformer = axialIn(x.at, x.face);
  const b = balanceOf(r);
  const [mine, theirs] = conformer === 'A' ? [b.A, b.B] : [b.B, b.A];
  return {
    leaving: x, conformer, paths: paths.map(({ beta, degree }) => ({ beta, degree })), blocked: useful.filter((p) => !p.free).map((p) => p.beta),
    major: paths.filter((p) => p.degree === best).map((p) => p.beta),
    antiZaitsev: paths.length > 0 && Math.max(...useful.map((p) => p.degree)) > Math.max(...paths.map((p) => p.degree)),
    cost: b.share === null ? null : Math.max(0, mine.energy - theirs.energy),
  };
}

export type SN2Obstacle = 'tertiary' | 'neopentyl' | null;
export interface SN2 { readonly leaving: Substituent; readonly product: Ring; readonly axialIn: Conformer; readonly obstacle: SN2Obstacle; readonly cost: number | null }
export function substitute(r: Ring, nucleophile: GroupKey): SN2 | null {
  const x = leavingOf(r);
  if (!x) return null;
  const at = (p: Position) => r.filter((s) => s.at === p && s !== x);
  const conformer = axialIn(x.at, x.face);
  const b = balanceOf(r);
  const [mine, theirs] = conformer === 'A' ? [b.A, b.B] : [b.B, b.A];
  return {
    leaving: x, axialIn: conformer, product: place(r.filter((s) => s !== x), x.at, other(x.face), nucleophile),
    obstacle: at(x.at).length ? 'tertiary' : [step(x.at, 1), step(x.at, -1)].some((p) => at(p).length === 2) ? 'neopentyl' : null,
    cost: b.share === null ? null : Math.max(0, mine.energy - theirs.energy),
  };
}

/** Époxyde porté par C1 et C2, sur la face donnée. */
export interface Opening {
  readonly attacked: 1 | 2;
  readonly product: Ring;
  /** Chaise où le nucléophile et l'oxygène sont tous deux axiaux : c'est celle qui se forme d'abord. */
  readonly diaxial: Conformer;
  /** Énergie des autres groupes dans la demi-chaise qui y conduit. */
  readonly energy: number;
}
export interface Epoxide {
  readonly openings: readonly [Opening, Opening];
  /** Carbone attaqué, ou null si les deux voies se valent. */
  readonly major: 1 | 2 | null;
  readonly reason: 'substituted' | 'free' | 'chair' | 'equal';
}
export function openEpoxide(r: Ring, face: Face, nucleophile: GroupKey, medium: 'basic' | 'acid'): Epoxide {
  const make = (attacked: 1 | 2): Opening => {
    const oxygen: Position = attacked === 1 ? 2 : 1;
    const diaxial = axialIn(oxygen, face);
    const rest = r.filter((s) => s.at > 2);
    return { attacked, diaxial, product: place(place(r, oxygen, face, 'OH'), attacked, other(face), nucleophile), energy: strain(rest, diaxial).energy + 8 * strain(rest, diaxial).clashes.length };
  };
  const openings = [make(1), make(2)] as const;
  const [n1, n2] = ([1, 2] as const).map((p) => r.filter((s) => s.at === p && groupOf(s.group).carbon).length);
  if (n1 !== n2) {
    const more: 1 | 2 = n1 > n2 ? 1 : 2;
    return { openings, major: medium === 'acid' ? more : more === 1 ? 2 : 1, reason: medium === 'acid' ? 'substituted' : 'free' };
  }
  const missing = openings.map((o) => strain(r.filter((s) => s.at > 2), o.diaxial).unknown);
  const d = missing[0] - missing[1] || openings[0].energy - openings[1].energy;
  return Math.abs(d) < 0.05 ? { openings, major: null, reason: 'equal' } : { openings, major: d < 0 ? 1 : 2, reason: 'chair' };
}

// ---------------------------------------------------------------- état de transition de Zimmerman et Traxler

export type Enolate = 'Z' | 'E';
/**
 * Chaise à six : 1 métal, 2 oxygène de l'énolate, 3 son carbone, 4 carbone alpha, 5 carbone de l'aldéhyde, 6 son oxygène.
 * Le groupe alpha est axial pour un énolate Z, équatorial pour un E ; le groupe de l'aldéhyde se place de préférence en équatorial.
 */
export const TS_ATOMS = ['M', 'O', 'C', 'C', 'C', 'O'] as const;
export interface AldolTS { readonly alpha: { readonly at: Position; readonly face: Face }; readonly aldehyde: { readonly at: Position; readonly face: Face }; readonly outcome: 'syn' | 'anti' }
export function aldolTS(enolate: Enolate, aldehydeEquatorial = true): AldolTS {
  const c: Conformer = 'A';
  const where = (at: Position, axial: boolean): Face => FACES.find((f) => isAxial(at, f, c) === axial)!;
  const alpha = { at: 4 as const, face: where(4, enolate === 'Z') };
  const aldehyde = { at: 5 as const, face: where(5, !aldehydeEquatorial) };
  return { alpha, aldehyde, outcome: outcomeOf(alpha.face, aldehyde.face) };
}
/**
 * Relation dans le produit écrit en zigzag, chaîne C3–C4–C5–R.
 * Le groupe R de l'aldéhyde prolonge la chaîne et OH remplace l'oxygène du cycle : on lit le relief sur la géométrie même.
 */
function outcomeOf(alpha: Face, aldehyde: Face): 'syn' | 'anti' {
  const s = chairShape('A');
  const [c3, c4, c5, o6] = [2, 3, 4, 5].map((i) => s.atoms[i]);
  const [me, r] = [s[alpha][3], s[aldehyde][4]];
  // Tourne C5 pour mettre R en zigzag avec C3 : le signe de chaque centre ne dépend pas de cette rotation.
  const hand = (o: V3, back: V3, front: V3, sub: V3) => Math.sign(dot(cross(unit(minus(back, o)), front), sub));
  const a = hand(c4, c3, unit(minus(c5, c4)), me);
  const b = hand(c5, c4, r, unit(minus(o6, c5)));
  // Le long d'un zigzag, deux substituants du même côté tournent en sens opposés d'un carbone au suivant.
  return a === b ? 'anti' : 'syn';
}

/** Modèle 3D de l'état de transition : cycle M–O–C–C–C–O, ses groupes et les ligands du métal. */
export function aldolModel(ts: AldolTS, metal: 'B' | 'Li', parts: { readonly aldehyde: Tree | null; readonly alpha: Tree | null; readonly ketone: Tree | null }): Built3D {
  const shape = chairShape('A');
  const el = [metal, 'O', 'C', 'C', 'C', 'O'];
  const m: Built3D = { atoms: shape.atoms.map((a, i) => ({ el: el[i], ...a, id: i + 1 })), bonds: shape.atoms.map((_, i) => ({ a: i, b: (i + 1) % 6, order: 1 as const })) };
  const put = (at: Position, face: Face, t: Tree | null) => growGroup(m, at - 1, shape[face][at - 1], scale(shape.atoms[at - 1], -1), t);
  const H: Tree = ['H', 1, 0];
  put(4, ts.alpha.face, parts.alpha);
  put(4, other(ts.alpha.face), H);
  put(5, ts.aldehyde.face, parts.aldehyde);
  put(5, other(ts.aldehyde.face), H);
  // Le carbone de l'énolate est plan : son groupe est dans la direction équatoriale.
  put(3, FACES.find((f) => !isAxial(3, f, 'A'))!, parts.ketone);
  if (metal === 'B') for (const f of FACES) put(1, f, C);
  return m;
}
