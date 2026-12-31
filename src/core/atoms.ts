// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Block, type Cell, PERIODIC } from './periodic';
import type { V3 } from './space';

/** Texte français puis anglais. */
export type Pair = readonly [string, string];
/** [A, masse en u, abondance naturelle en %, demi-vie en s (−1 : stable, 0 : non mesurée), spin et parité, modes de désintégration [mode, %]] */
export type Isotope = readonly [number, number, number, number, string, (readonly (readonly [string, number])[])?];
export type Lattice = 'cfc' | 'cc' | 'hc' | 'dhc' | 'sm' | 'cs' | 'diamant' | 'graphite' | 'tc' | 'etain' | 'helice' | 'couches' | 'moleculaire' | 's8' | 'rhombo' | 'a7' | 'complexe';
export interface Crystal {
  readonly k: Lattice; readonly n?: number; readonly sg?: string;
  /** Paramètres de maille en Å, angles en degrés, positions fractionnaires. */
  readonly a?: readonly [number, number, number]; readonly g?: readonly [number, number, number]; readonly at?: readonly V3Tuple[];
  /** Masse volumique calculée, forme cristalline, température de la mesure en K. */
  readonly rho?: number; readonly form?: string; readonly T?: number;
  /** Chaque point est une molécule de tant d'atomes. */
  readonly mol?: number;
  readonly cn?: number; readonly src: string;
}
type V3Tuple = readonly [number, number, number];
export interface Sheet {
  readonly s: string; readonly an: number | Pair; readonly qui: Pair; readonly look: Pair; readonly texte: Pair; readonly fait: Pair;
  readonly m: number; readonly cas: string; readonly smi: string; readonly cid?: number; readonly conf: string;
  /** Masse volumique (g/cm³), fusion, ébullition, sublimation (K), phase à 25 °C. */
  readonly rho?: number; readonly mp?: number; readonly bp?: number; readonly sub?: number; readonly ph: 's' | 'l' | 'g';
  /** Chaleurs de fusion et de vaporisation (kJ/mol), capacités (J/g/K, J/mol/K), conductivité thermique (W/m/K), dilatation (10⁻⁶/K). */
  readonly hf?: number; readonly hv?: number; readonly cp?: number; readonly cpm?: number; readonly k?: number; readonly dil?: number;
  /** Affinité électronique (eV ; 0 : anion instable), électronégativités de Pauling et d'Allen. */
  readonly ea?: number; readonly en?: number; readonly ena?: number;
  readonly ox: readonly number[]; readonly oxc?: readonly number[];
  /** Énergies d'ionisation successives (eV) ; à partir du rang eic, valeurs calculées ou interpolées. */
  readonly ei: readonly number[]; readonly eic?: number;
  /** Rayons en pm : atomique mesuré, atomique calculé, covalent, de van der Waals, métallique. */
  readonly ra?: number; readonly rk?: number; readonly rc?: number; readonly rw?: number; readonly rm?: number;
  /** Résistivité (Ω·m), magnétisme, Curie, Néel, transition supraconductrice (K), indice de réfraction, dureté, module d'Young. */
  readonly res?: number; readonly mag?: 'dia' | 'para' | 'ferro' | 'antiferro'; readonly tc?: number; readonly tn?: number; readonly sc?: number; readonly ind?: number; readonly mohs?: number; readonly young?: number;
  /** [mini, maxi, année, isotope éventuel] en USD par kg. */
  readonly prix?: readonly number[];
  /** Fractions massiques : univers, croûte, mer, corps humain ; air sec en volume. */
  readonly ab?: { readonly u?: number; readonly c?: number; readonly m?: number; readonly h?: number; readonly a?: number }; readonly vital?: 'o' | 'n' | '?';
  readonly pot?: readonly (readonly [string, string, number])[]; readonly clp?: readonly (readonly [string, readonly string[]])[];
  readonly radio: boolean;
  /** Raies visibles : [nm dans l'air, intensité de 1 à 100, 1 atome neutre ou 2 ion M⁺]. */
  readonly raies?: readonly (readonly [number, number, number])[];
  readonly cr?: Crystal; readonly iso: readonly [number, number]; readonly vie: number; readonly viea: number;
  readonly pred?: readonly string[];
}
export interface ElementData { readonly fiches: readonly Sheet[]; readonly h: Readonly<Record<string, Pair>> }

// ---------------------------------------------------------------- familles

export type Family = 'alkali' | 'earth' | 'transition' | 'lanthanide' | 'actinide' | 'post' | 'metalloid' | 'nonmetal' | 'halogen' | 'noble' | 'unknown';
const FAMILY = (z: number, c: Cell): Family => {
  if (c.block === 'f' || z === 71 || z === 103) return z < 89 ? 'lanthanide' : 'actinide';
  if (z >= 109 && z !== 112 && z !== 114) return 'unknown';
  if ([5, 14, 32, 33, 51, 52].includes(z)) return 'metalloid';
  if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'nonmetal';
  if (c.group === 1) return 'alkali';
  if (c.group === 2) return 'earth';
  if (c.group === 17) return 'halogen';
  if (c.group === 18) return 'noble';
  return c.block === 'd' ? 'transition' : 'post';
};
export const family = (z: number): Family => FAMILY(z, PERIODIC[z - 1]);
export const FAMILIES = ['alkali', 'earth', 'transition', 'post', 'metalloid', 'nonmetal', 'halogen', 'noble', 'lanthanide', 'actinide', 'unknown'] as const satisfies readonly Family[];
export const FAMILY_NAMES: Readonly<Record<Family, string>> = {
  alkali: 'Métal alcalin', earth: 'Métal alcalino-terreux', transition: 'Métal de transition', lanthanide: 'Lanthanide', actinide: 'Actinide', post: 'Métal pauvre',
  metalloid: 'Métalloïde', nonmetal: 'Non-métal', halogen: 'Halogène', noble: 'Gaz noble', unknown: 'Propriétés inconnues',
};

/** Noms de colonnes retenus par l'IUPAC (Livre rouge 2005). Ce sont des groupes, pas des familles : As est un métalloïde et un pnictogène. */
export const SERIES: Readonly<Record<number, Pair>> = {
  1: ['métaux alcalins', 'alkali metals'], 2: ['métaux alcalino-terreux', 'alkaline earth metals'], 15: ['pnictogènes', 'pnictogens'], 16: ['chalcogènes', 'chalcogens'], 17: ['halogènes', 'halogens'], 18: ['gaz nobles', 'noble gases'],
};
/** De Mc à Og, la chimie n'est pas encore établie : l'élément est dans la colonne, sans qu'on affirme qu'il se comporte comme elle. */
export const unproven = (z: number): boolean => z >= 115;
/** Nom de la colonne d'un élément ; rien pour l'hydrogène, qui n'est pas un métal alcalin. */
export const seriesOf = (c: Cell): Pair | null => (c.z === 1 || unproven(c.z) || !c.group ? null : SERIES[c.group] ?? null);

// ---------------------------------------------------------------- électrons

export interface Subshell { readonly n: number; readonly l: 0 | 1 | 2 | 3; readonly e: number }
const L = 'spdf';
const NOBLES: Readonly<Record<string, number>> = { He: 2, Ne: 10, Ar: 18, Kr: 36, Xe: 54, Rn: 86 };
/** Ordre de remplissage de Klechkowski : n + l croissant, puis n croissant. */
const ORDER: readonly (readonly [number, 0 | 1 | 2 | 3])[] = [1, 2, 3, 4, 5, 6, 7].flatMap((n) => ([0, 1, 2, 3] as const).filter((l) => l < n).map((l) => [n, l] as const))
  .sort((a, b) => a[0] + a[1] - b[0] - b[1] || a[0] - b[0]).slice(0, 19);
export const capacity = (l: number) => 4 * l + 2;
/** Configuration prévue par la règle, sans exception. */
export function klechkowski(z: number): Subshell[] {
  const out: Subshell[] = [];
  let left = z;
  for (const [n, l] of ORDER) { if (!left) break; const e = Math.min(left, capacity(l)); out.push({ n, l, e }); left -= e; }
  return out;
}
/** Configuration réelle, complète, dans l'ordre de remplissage. */
export function subshells(conf: string): Subshell[] {
  const core = /^\[(\w+)\]/.exec(conf);
  const out = core ? klechkowski(NOBLES[core[1]]) : [];
  for (const [, n, l, e] of conf.matchAll(/(\d)([spdf])(\d+)/g)) out.push({ n: Number(n), l: L.indexOf(l) as 0, e: Number(e) });
  const rank = (x: Subshell) => ORDER.findIndex(([n, l]) => n === x.n && l === x.l);
  return out.sort((a, b) => rank(a) - rank(b));
}
export const isException = (z: number, conf: string): boolean => JSON.stringify(subshells(conf)) !== JSON.stringify(klechkowski(z));
export const SHELLS = ['K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'] as const;
/** Électrons par couche, de K à la dernière occupée. */
export function shells(conf: string): number[] {
  const out: number[] = [];
  for (const s of subshells(conf)) out[s.n - 1] = (out[s.n - 1] ?? 0) + s.e;
  return Array.from(out, (x) => x ?? 0);
}
/**
 * Sous-couches de valence : celles de la couche la plus externe et celles, plus internes, encore incomplètes.
 * Une sous-couche d ou f pleine ne compte plus, sauf si rien n'est au-dessus d'elle (palladium).
 */
export function valenceShells(conf: string): Subshell[] {
  const all = subshells(conf);
  const top = Math.max(...all.map((s) => s.n));
  // Palladium : [Kr] 4d10, sans électron s au-dessus. Ce sont ses dix électrons d qui comptent.
  const d = all.find((s) => s.l === 2 && s.n === top && s.e === 10);
  return d ? [d] : all.filter((s) => s.n === top || s.e < capacity(s.l));
}
export const valenceElectrons = (conf: string): number => valenceShells(conf).reduce((t, s) => t + s.e, 0);
/** Cases quantiques d'une sous-couche, règle de Hund : 2 électrons, 1 ou 0 par case. */
export const boxes = (s: Subshell): number[] => Array.from({ length: 2 * s.l + 1 }, (_, i) => (i < s.e ? 1 : 0) + (i + 2 * s.l + 1 < s.e ? 1 : 0));
export const unpaired = (conf: string): number => subshells(conf).reduce((t, s) => t + boxes(s).filter((x) => x === 1).length, 0);
/** Valences usuelles : valeurs absolues des degrés d'oxydation courants. */
/** Degrés d'oxydation courants, ou à défaut tous ceux qui sont prévus. Un corps toujours seul garde 0. */
export const oxidations = (s: Sheet): readonly number[] => s.oxc ?? (s.ox.length > 1 ? s.ox.filter((n) => n !== 0) : s.pred?.includes('ox') ? [] : s.ox);
export const valences = (s: Sheet): number[] => [...new Set((s.oxc ?? (s.ox.length === 1 ? [0] : [])).map(Math.abs))].sort((a, b) => a - b);

// ---------------------------------------------------------------- état physique

export type Phase = 's' | 'l' | 'g' | '?';
/** État à une température donnée, sous une atmosphère. */
export function phaseAt(s: Sheet, T: number): Phase {
  if (s.s === 'He') return T < s.bp! ? 'l' : 'g';
  if (s.sub) return T < s.sub ? 's' : 'g';
  if (s.mp === undefined) return s.bp !== undefined && T >= s.bp ? 'g' : T <= 298.15 ? s.ph : '?';
  if (T < s.mp) return 's';
  // Ébullition inconnue : au-dessus du point de fusion, on sait seulement que ce n'est plus un solide.
  return s.bp === undefined ? (T < s.mp * 1.5 ? 'l' : '?') : T < s.bp ? 'l' : 'g';
}

// ---------------------------------------------------------------- noyau

const YEAR = 31556926;
const UNITS: readonly (readonly [number, string])[] = [[YEAR, 'an'], [86400, 'j'], [3600, 'h'], [60, 'min'], [1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns'], [1e-12, 'ps'], [1e-15, 'fs']];
const sup = (n: number | string) => String(n).replace(/[-\d]/g, (c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]));
export { sup as superscript };
/** Nombre à trois chiffres significatifs, en puissance de dix quand il le faut. La virgule décimale est posée par l'appelant. */
export function short(x: number, digits = 3): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)) + 1e-9);
  if (e < -3 || e > 5) { const m = Number((x / 10 ** e).toPrecision(digits)); const [k, p] = Math.abs(m) >= 10 ? [m / 10, e + 1] : [m, e]; return k === 1 ? `10${sup(p)}` : `${k} × 10${sup(p)}`; }
  return String(Number(x.toPrecision(Math.max(digits, e + 1))));
}
/** Demi-vie lisible : [nombre, unité]. */
export function lifetime(s: number): readonly [string, string] {
  const [k, u] = UNITS.find(([k]) => s >= k * 0.9995) ?? [YEAR, 'an'];
  if (s < 1e-15) return [short(s), 's'];
  const v = s / k;
  return [short(v), u === 'an' && v >= 1.9995 ? 'ans' : u];
}
/** Position d'une demi-vie entre 0 (10⁻⁹ s et moins) et 1 (l'âge de l'Univers et plus), sur une échelle logarithmique. */
export const lifeScale = (s: number): number => (s < 0 ? 1 : s === 0 ? 0 : Math.min(1, Math.max(0, (Math.log10(s) + 9) / 27)));

// ---------------------------------------------------------------- lumière

/** Couleur approchée d'une longueur d'onde visible (nm), pour l'œil et l'écran. */
export function wavelengthColor(nm: number): string {
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (nm - a) / (b - a)));
  const [r, g, b] = nm < 440 ? [1 - ramp(380, 440), 0, 1] : nm < 490 ? [0, ramp(440, 490), 1] : nm < 510 ? [0, 1, 1 - ramp(490, 510)] : nm < 580 ? [ramp(510, 580), 1, 0] : nm < 645 ? [1, 1 - ramp(580, 645), 0] : [1, 0, 0];
  const edge = nm < 420 ? 0.35 + 0.65 * ramp(380, 420) : nm > 700 ? 0.35 + 0.65 * (1 - ramp(700, 780)) : 1;
  const c = (x: number) => Math.round(255 * (x * edge) ** 0.8);
  return `rgb(${c(r)} ${c(g)} ${c(b)})`;
}

// ---------------------------------------------------------------- cristal

export interface Lump { readonly atoms: readonly V3[]; readonly bonds: readonly (readonly [number, number])[]; readonly edges: readonly (readonly [V3, V3])[]; readonly near: number; readonly size: number }
/** Vecteurs de maille dans un repère orthonormé (Å). */
export function cellVectors(a: readonly number[], g: readonly number[]): [V3, V3, V3] {
  const [al, be, ga] = g.map((x) => (x * Math.PI) / 180);
  const cx = Math.cos(be), cy = (Math.cos(al) - Math.cos(be) * Math.cos(ga)) / Math.sin(ga);
  return [{ x: a[0], y: 0, z: 0 }, { x: a[1] * Math.cos(ga), y: a[1] * Math.sin(ga), z: 0 }, { x: a[2] * cx, y: a[2] * cy, z: a[2] * Math.sqrt(Math.max(0, 1 - cx * cx - cy * cy)) }];
}
/** Atomes d'un bloc de n × n × n mailles, faces, arêtes et sommets compris, centré sur l'origine. */
export function crystalBlock(c: Crystal, n: number): Lump {
  const v = cellVectors(c.a!, c.g!);
  const place = (f: readonly number[]): V3 => ({ x: f[0] * v[0].x + f[1] * v[1].x + f[2] * v[2].x, y: f[0] * v[0].y + f[1] * v[1].y + f[2] * v[2].y, z: f[0] * v[0].z + f[1] * v[1].z + f[2] * v[2].z });
  const mid = place([n / 2, n / 2, n / 2]);
  const off = (p: V3): V3 => ({ x: p.x - mid.x, y: p.y - mid.y, z: p.z - mid.z });
  const d = (p: V3, q: V3) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  // Plus proche voisin dans le cristal entier : on regarde aussi les mailles voisines.
  let near = Infinity;
  const p0 = place(c.at![0]);
  for (const f of c.at!) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const x = d(p0, place([f[0] + i, f[1] + j, f[2] + k])); if (x > 0.3) near = Math.min(near, x); }
  const inside = (q: readonly number[]) => q.every((x) => x >= -1e-3 && x <= n + 1e-3);
  const atoms: V3[] = [];
  if (c.k === 'moleculaire' || c.k === 's8') {
    // Molécules entières : on garde celles dont le centre est dans le bloc, même si un atome dépasse.
    const all: (readonly [number, number, number])[] = [];
    for (const f of c.at!) for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) for (let k = -1; k <= n; k++) { const q = [f[0] + i, f[1] + j, f[2] + k] as const; if (q.every((x) => x > -0.45 && x < n + 0.45)) all.push(q); }
    const xyz = all.map(place);
    const seen = new Set<number>();
    for (let i = 0; i < all.length; i++) {
      if (seen.has(i)) continue;
      const group = [i];
      seen.add(i);
      for (const a of group) for (let b = 0; b < all.length; b++) if (!seen.has(b) && Math.abs(xyz[a].x - xyz[b].x) < near * 1.1 && d(xyz[a], xyz[b]) < near * 1.06) { seen.add(b); group.push(b); }
      if (group.length === (c.k === 's8' ? 8 : 2) && inside([0, 1, 2].map((t) => group.reduce((s, a) => s + all[a][t], 0) / group.length))) for (const a of group) atoms.push(off(xyz[a]));
    }
  } else for (const f of c.at!) for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) { const q = [f[0] + i, f[1] + j, f[2] + k]; if (inside(q)) atoms.push(off(place(q))); }
  const bonds: [number, number][] = [];
  const reach = near * (['hc', 'dhc', 'sm', 'tc', 'etain', 'rhombo'].includes(c.k) ? 1.12 : c.k === 'complexe' ? 1.15 : 1.04);
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) if (d(atoms[i], atoms[j]) <= reach) bonds.push([i, j]);
  const edges: [V3, V3][] = [];
  for (const [p, q] of [[1, 2], [2, 0], [0, 1]] as const) {
    const r = 3 - p - q;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const f = [0, 0, 0]; f[p] = i; f[q] = j; const g = [...f]; g[r] = n; edges.push([off(place(f)), off(place(g))]); }
  }
  return { atoms, bonds, edges, near, size: d(place([0, 0, 0]), place([n, n, n])) / 2 };
}
export const LATTICES: Readonly<Record<Lattice, readonly [string, string]>> = {
  cfc: ['Cubique à faces centrées', 'Un atome à chaque sommet et au centre de chaque face. L’empilement est compact : 74 % du volume est occupé.'],
  cc: ['Cubique centré', 'Un atome à chaque sommet et un au centre du cube : 68 % du volume est occupé.'],
  hc: ['Hexagonal compact', 'Des plans d’atomes serrés, empilés en alternance ABAB : 74 % du volume est occupé dans le cas idéal.'],
  dhc: ['Hexagonal compact double', 'Des plans d’atomes serrés, empilés dans l’ordre ABAC : la maille est deux fois plus haute.'],
  sm: ['Rhomboédrique, type samarium', 'Des plans d’atomes serrés, empilés selon une séquence de neuf plans.'],
  cs: ['Cubique simple', 'Un atome à chaque sommet seulement : 52 % du volume est occupé. Le polonium est le seul élément dans ce cas aux conditions ordinaires.'],
  diamant: ['Type diamant', 'Chaque atome est lié à quatre voisins en tétraèdre.'],
  graphite: ['Hexagonal en feuillets', 'Des feuillets d’hexagones, forts dans le plan et faiblement liés entre eux.'],
  tc: ['Quadratique centré', 'Un cube centré légèrement étiré ou aplati selon un axe.'],
  etain: ['Quadratique, type étain blanc', 'Un réseau de type diamant fortement aplati.'],
  helice: ['Trigonal en hélices', 'Des chaînes d’atomes en hélice, parallèles entre elles : la structure est chirale.'],
  couches: ['Orthorhombique en couches', 'Des couches ondulées d’atomes liés entre eux.'],
  moleculaire: ['Cristal moléculaire', 'Des molécules diatomiques entières, retenues entre elles par des forces faibles.'],
  s8: ['Orthorhombique, couronnes S₈', 'Des couronnes de huit atomes de soufre, empilées.'],
  rhombo: ['Rhomboédrique', 'Un cube simple étiré le long d’une diagonale.'],
  a7: ['Rhomboédrique, type arsenic', 'Des doubles couches ondulées où chaque atome a trois voisins proches.'],
  complexe: ['Structure complexe', 'Une maille peu symétrique, où les atomes n’occupent pas de positions simples.'],
};
export const crystalSystem = (n: number): string => (n < 3 ? 'Triclinique' : n < 16 ? 'Monoclinique' : n < 75 ? 'Orthorhombique' : n < 143 ? 'Quadratique' : n < 168 ? 'Trigonal' : n < 195 ? 'Hexagonal' : 'Cubique');

// ---------------------------------------------------------------- ligne du bas et recherche

export const LINES = ['name', 'mass', 'config', 'valence', 'block', 'radius', 'en', 'halflife', 'year', 'isotope', 'density', 'melting', 'ionisation', 'affinity', 'oxidation', 'price'] as const;
export type Line = (typeof LINES)[number];
/** Grandeur portée par une couleur de tendance, ou null si elle n'existe pas pour cet élément. */
export function magnitude(s: Sheet, line: Line): number | null {
  switch (line) {
    case 'mass': return s.m;
    case 'valence': { const v = valences(s); return v.length ? Math.max(...v) : null; }
    case 'radius': return s.ra ?? s.rk ?? null;
    case 'en': return s.en ?? null;
    case 'halflife': return lifeScale(s.vie);
    case 'year': return typeof s.an === 'number' ? s.an : null;
    case 'density': return s.rho === undefined ? null : Math.log10(s.rho);
    case 'melting': return s.mp ?? s.sub ?? null;
    case 'ionisation': return s.ei[0];
    case 'affinity': return s.ea ?? null;
    case 'oxidation': { const l = oxidations(s); return l.length ? Math.max(...l) : null; }
    case 'price': return s.prix ? Math.log10(s.prix[1]) : null;
    default: return null;
  }
}
/** Rang de chaque valeur entre 0 et 1 : une valeur extrême n'écrase pas les autres. */
export function trend(sheets: readonly Sheet[], line: Line): Map<string, number> {
  const list = sheets.flatMap((s) => { const v = magnitude(s, line); return v === null ? [] : [[s.s, v] as const]; });
  if (line === 'halflife') return new Map(list);
  const order = [...new Set(list.map(([, v]) => v))].sort((a, b) => a - b);
  return new Map(list.map(([s, v]) => [s, order.length > 1 ? order.indexOf(v) / (order.length - 1) : 0.5]));
}
/** Configuration sur deux lignes au plus, pour une case étroite : [Xe] 4f14 puis 5d10 6s1. */
export function confLines(conf: string): string[] {
  const t = conf.split(' ');
  return t.length < 3 ? [conf] : [t.slice(0, t.length >> 1).join(' '), t.slice(t.length >> 1).join(' ')];
}
const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export interface Filters { readonly text: string; readonly block: Block | null; readonly state: 's' | 'l' | 'g' | null; readonly kind: 'metal' | 'metalloid' | 'nonmetal' | null; readonly radio: boolean | null }
export const NO_FILTER: Filters = { text: '', block: null, state: null, kind: null, radio: null };
const kindOf = (f: Family): Filters['kind'] => (f === 'metalloid' ? 'metalloid' : ['nonmetal', 'halogen', 'noble'].includes(f) ? 'nonmetal' : f === 'unknown' ? null : 'metal');
export function matches(c: Cell, s: Sheet, f: Filters): boolean {
  if (f.block && c.block !== f.block) return false;
  if (f.state && s.ph !== f.state) return false;
  if (f.kind && kindOf(family(c.z)) !== f.kind) return false;
  if (f.radio !== null && s.radio !== f.radio) return false;
  const t = plain(f.text);
  if (!t) return true;
  if (/^\d+$/.test(t)) return String(c.z) === t;
  const column = /^groupe? ?(\d{1,2})$/.exec(t);
  if (column) return c.group === Number(column[1]);
  if (t.length > 3 && seriesOf(c)?.some((n) => plain(n).startsWith(t))) return true;
  return plain(c.symbol) === t || plain(c.name).includes(t) || plain(c.english).includes(t) || (t.length > 4 && s.cas.startsWith(t));
}
