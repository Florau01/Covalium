// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { ELEMENTS, metalEntry } from './metals';

/** Colonne du métal ; le lutécium, absent de la liste des complexes, sert aux hydrogénations de Marks. */
const groupOf = (el: string): number => (el === 'Lu' ? 3 : metalEntry(el).group);

/** Famille d'un ligand, pour ranger la palette. */
export type OrgFamily = 'X' | 'L' | 'pi' | 'multi';
export interface OrgLigand {
  readonly key: string;
  /** Écriture dans la formule ; un hapto s'écrit « η5-C5H5 ». */
  readonly symbol: string;
  readonly name: string;
  readonly family: OrgFamily;
  /** Décompte covalent (Green) : l doublets donnés, x électrons partagés un par un. */
  readonly l: number;
  readonly x: number;
  /** Charge du ligand dans le modèle ionique, quand elle ne vaut pas −x. */
  readonly q?: number;
  /** Sites occupés autour du métal, quand ils ne valent pas l + x. */
  readonly sites?: number;
  readonly note?: string;
}
const lig = (family: OrgFamily, key: string, symbol: string, name: string, l: number, x: number, o: Partial<OrgLigand> = {}): OrgLigand => ({ key, symbol, name, family, l, x, ...o });

export const ORG_LIGANDS: readonly OrgLigand[] = [
  lig('X', 'H', 'H', 'hydrure', 0, 1), lig('X', 'Cl', 'Cl', 'halogénure', 0, 1), lig('X', 'I', 'I', 'iodure', 0, 1), lig('X', 'CH3', 'CH3', 'alkyle', 0, 1), lig('X', 'Ph', 'Ph', 'aryle ou vinyle', 0, 1),
  lig('X', 'acyl', 'COR', 'acyle', 0, 1), lig('X', 'CN', 'CN', 'cyanure', 0, 1), lig('X', 'OR', 'OR', 'alcoolate, hydroxyde, acétate à une dent', 0, 1), lig('X', 'NR2', 'NR2', 'amidure', 0, 1),
  lig('L', 'CO', 'CO', 'carbonyle', 1, 0), lig('L', 'PR3', 'PR3', 'phosphine', 1, 0), lig('L', 'NH3', 'NH3', 'amine, pyridine', 1, 0), lig('L', 'H2O', 'H2O', 'eau, éther, solvant', 1, 0), lig('L', 'RCN', 'RCN', 'nitrile, isonitrile', 1, 0),
  lig('L', 'NHC', 'NHC', 'carbène N-hétérocyclique', 1, 0), lig('L', 'dppe', 'dppe', 'diphosphine', 2, 0), lig('L', 'H2', 'H2', 'dihydrogène lié par sa liaison σ', 1, 0),
  lig('pi', 'ene', 'η2-C2H4', 'alcène', 1, 0), lig('pi', 'yne', 'η2-C2R2', 'alcyne, compté 2 électrons', 1, 0, { note: 'Un alcyne peut aussi donner ses deux doublets π : 4 électrons.' }),
  lig('pi', 'allyl', 'η3-C3H5', 'allyle', 1, 1), lig('pi', 'diene', 'η4-C4H6', 'butadiène', 2, 0), lig('pi', 'cod', 'cod', 'cycloocta-1,5-diène', 2, 0), lig('pi', 'Cp', 'η5-C5H5', 'cyclopentadiényle (Cp)', 2, 1), lig('pi', 'arene', 'η6-C6H6', 'benzène', 3, 0),
  lig('multi', 'fischer', '=C(OR)R', 'carbène de Fischer', 1, 0, { note: 'Compté neutre, comme une phosphine.' }), lig('multi', 'schrock', '=CHR', 'carbène de Schrock (alkylidène)', 0, 2, { sites: 1, note: 'Compté R2C²⁻ dans le modèle ionique.' }),
  lig('multi', 'carbyne', '≡CR', 'carbyne (alkylidyne)', 0, 3, { sites: 1 }), lig('multi', 'O', '=O', 'oxo', 0, 2, { sites: 1, note: 'Un oxo peut donner en plus un de ses doublets.' }), lig('multi', 'imido', '=NR', 'imido', 0, 2, { sites: 1, note: 'Un imido linéaire peut donner en plus son doublet.' }),
  lig('multi', 'NOl', 'NO', 'nitrosyle linéaire, NO⁺', 1, 1, { q: 1, sites: 1, note: 'Linéaire : 3 électrons, compté NO⁺ dans le modèle ionique.' }), lig('multi', 'NOb', 'NO coudé', 'nitrosyle coudé, NO⁻', 0, 1, { note: 'Coudé : 1 électron, compté NO⁻ dans le modèle ionique.' }),
  lig('multi', 'acac', 'acac', 'acétylacétonate, acétate chélatant', 1, 1),
];
export const orgLigand = (key: string): OrgLigand => { const l = ORG_LIGANDS.find((x) => x.key === key); if (!l) throw new Error(`Ligand inconnu : ${key}`); return l; };
/** Charge du ligand dans le modèle ionique. */
const charged = (l: OrgLigand) => l.q ?? -l.x;

export interface OrgComplex { readonly metal: string; readonly charge: number; /** Liaisons métal–métal portées par ce métal. */ readonly mm: number; readonly ligands: readonly string[] }
export interface Count {
  readonly group: number;
  /** Formule de Green : [MLlXx]q. */
  readonly l: number; readonly x: number;
  readonly state: number;
  readonly d: number;
  readonly sites: number;
  readonly total: number;
  /** Une ligne par sorte de ligand : électrons dans chaque modèle. */
  readonly rows: readonly { readonly ligand: OrgLigand; readonly n: number; readonly covalent: number; readonly ionic: number; readonly charge: number }[];
}
/** Les deux décomptes d'un même complexe ; leur total est forcément le même. */
export function count(c: OrgComplex): Count {
  const group = groupOf(c.metal);
  const rows = [...new Set(c.ligands)].map((key) => {
    const ligand = orgLigand(key);
    const n = c.ligands.filter((k) => k === key).length;
    const own = 2 * ligand.l + ligand.x;
    return { ligand, n, covalent: n * own, ionic: n * (own - charged(ligand)), charge: n * charged(ligand) };
  });
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const state = c.charge - sum((r) => r.charge);
  return {
    group, rows, state, d: group - state, l: sum((r) => r.n * r.ligand.l), x: sum((r) => r.n * r.ligand.x), sites: sum((r) => r.n * (r.ligand.sites ?? r.ligand.l + r.ligand.x)),
    total: group - c.charge + sum((r) => r.covalent) + c.mm,
  };
}
/** Le bloc d, du groupe 3 au groupe 12. */
export const D_METALS = ELEMENTS.map((g) => g.list.filter((e) => e.group)).filter((l) => l.length);
export const possible = (n: Count): boolean => n.d >= 0 && n.d <= 10 && n.state <= n.group;

export type Verdict = 'full' | 'square' | 'linear' | 'open' | 'over';
export function verdict(n: Count): Verdict {
  if (n.total === 18) return 'full';
  if (n.total > 18) return 'over';
  if (n.total === 16 && n.d === 8 && n.group >= 9) return 'square';
  if (n.total === 14 && n.d === 10) return 'linear';
  return 'open';
}

/** Amas de carbonyles et assimilés : N électrons de valence pour n métaux, x = (18 n − N) / 2 liaisons M–M. */
export function cluster(metal: string, n: number, co: number, h: number, charge: number): { readonly total: number; readonly bonds: number } {
  const total = n * metalEntry(metal).group + 2 * co + h - charge;
  return { total, bonds: (18 * n - total) / 2 };
}
/** Squelette qui porte ce nombre de liaisons, quand la règle des 18 électrons suffit. */
const CAGES: Readonly<Record<string, string>> = { '2-1': 'Deux métaux liés', '3-3': 'Triangle', '3-2': 'Chaîne coudée ou linéaire', '4-6': 'Tétraèdre', '4-5': 'Papillon', '4-4': 'Carré', '5-9': 'Bipyramide trigonale', '5-8': 'Pyramide à base carrée' };
export const cage = (n: number, bonds: number): string | null => CAGES[`${n}-${bonds}`] ?? null;

const of = (metal: string, charge: number, ligands: readonly (string | readonly [string, number])[], mm = 0): OrgComplex => ({ metal, charge, mm, ligands: ligands.flatMap((l) => (typeof l === 'string' ? [l] : Array.from({ length: l[1] }, () => l[0]))) });
/** Complexes du cours et grands classiques. */
export const ORG_EXAMPLES: readonly { readonly name: string; readonly c: OrgComplex }[] = [
  { name: 'Ferrocène', c: of('Fe', 0, [['Cp', 2]]) },
  { name: 'Cobaltocénium', c: of('Co', 1, [['Cp', 2]]) },
  { name: 'Hexacarbonylchrome', c: of('Cr', 0, [['CO', 6]]) },
  { name: 'Pentacarbonylfer', c: of('Fe', 0, [['CO', 5]]) },
  { name: 'Tétracarbonylnickel', c: of('Ni', 0, [['CO', 4]]) },
  { name: 'Décacarbonyldimanganèse, un Mn', c: of('Mn', 0, [['CO', 5]], 1) },
  { name: 'Bis(allyl)nickel', c: of('Ni', 0, [['allyl', 2]]) },
  { name: 'Bis(benzène)molybdène', c: of('Mo', 0, [['arene', 2]]) },
  { name: 'Dichlorure de titanocène', c: of('Ti', 0, [['Cp', 2], ['Cl', 2]]) },
  { name: 'Tétrahydrure de molybdène', c: of('Mo', 0, [['H', 4], ['PR3', 4]]) },
  { name: 'Sel de Zeise', c: of('Pt', -1, ['ene', ['Cl', 3]]) },
  { name: 'Catalyseur de Wilkinson', c: of('Rh', 0, ['Cl', ['PR3', 3]]) },
  { name: 'Complexe de Vaska', c: of('Ir', 0, ['Cl', 'CO', ['PR3', 2]]) },
  { name: 'Catalyseur de Grubbs II', c: of('Ru', 0, [['Cl', 2], 'fischer', 'NHC', 'PR3']) },
  { name: 'Tétrachloropalladate', c: of('Pd', -2, [['Cl', 4]]) },
  { name: 'Hexacarbonylvanadium', c: of('V', 0, [['CO', 6]]) },
];

// ---------------------------------------------------------------- champ cristallin

export type Field = 'OC-6' | 'T-4' | 'SP-4' | 'SPY-5' | 'TBPY-5' | 'TP-3' | 'L-2';
export type DOrbital = 'z²' | 'x²−y²' | 'xy' | 'xz' | 'yz';
const D_NAMES: readonly DOrbital[] = ['z²', 'x²−y²', 'xy', 'xz', 'yz'];
const SQ3 = Math.sqrt(3);
type Dir = readonly [number, number, number];
const T = 1 / SQ3; const H = SQ3 / 2;
const DIRS: Readonly<Record<Field, readonly Dir[]>> = {
  'OC-6': [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 'T-4': [[T, T, T], [-T, -T, T], [-T, T, -T], [T, -T, -T]],
  'SP-4': [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], 'SPY-5': [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]],
  'TBPY-5': [[1, 0, 0], [-0.5, H, 0], [-0.5, -H, 0], [0, 0, 1], [0, 0, -1]], 'TP-3': [[1, 0, 0], [-0.5, H, 0], [-0.5, -H, 0]], 'L-2': [[0, 0, 1], [0, 0, -1]],
};
export const FIELDS = Object.keys(DIRS) as Field[];
/** Valeur des cinq orbitales d dans une direction, et les deux rangées voisines : effet d'un ligand selon σ, π et δ. */
const shape = ([x, y, z]: Dir): number[] => [(3 * z * z - 1) / 2, (SQ3 / 2) * (x * x - y * y), SQ3 * x * y, SQ3 * x * z, SQ3 * y * z];
/**
 * Niveaux d dans le modèle des charges ponctuelles, en unités de Δo. Chaque ligand ajoute sa part : 0,514 à l'orbitale qui le regarde,
 * 0,057 aux deux orbitales π et −0,314 aux deux δ. On retrouve ainsi les tables publiées pour toutes les géométries.
 */
export function levels(f: Field): { readonly orbitals: readonly DOrbital[]; readonly e: number }[] {
  const e = [0, 0, 0, 0, 0];
  for (const u of DIRS[f]) {
    const s = shape(u);
    // Part π : longueur du gradient tangentiel, divisée par trois.
    const h = 1e-4;
    const grad = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((k) => { const p = u.map((c, i) => c + h * k[i]); const m = u.map((c, i) => c - h * k[i]); const n = (v: number[]): Dir => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }; const [a, b] = [shape(n(p)), shape(n(m))]; return a.map((v, i) => (v - b[i]) / (2 * h)); });
    for (let i = 0; i < 5; i++) { const pi = grad.reduce((t, g) => t + g[i] ** 2, 0) / 3; e[i] += 0.514 * s[i] ** 2 + 0.057 * pi - 0.314 * (1 - s[i] ** 2 - pi); }
  }
  const out: { orbitals: DOrbital[]; e: number }[] = [];
  e.forEach((v, i) => { const same = out.find((o) => Math.abs(o.e - v) < 5e-3); if (same) same.orbitals.push(D_NAMES[i]); else out.push({ orbitals: [D_NAMES[i]], e: Math.round(v * 1000) / 1000 || 0 }); });
  return out.sort((a, b) => a.e - b.e);
}
export interface Filling { /** Électrons de chaque orbitale, niveau par niveau. */ readonly boxes: readonly (readonly number[])[]; readonly unpaired: number; readonly energy: number; readonly pairs: number }
/** Remplit les niveaux : champ fort, les plus bas d'abord ; champ faible, une orbitale à la fois. */
export function fill(ls: ReturnType<typeof levels>, d: number, strong: boolean): Filling {
  const boxes = ls.map((l) => l.orbitals.map(() => 0));
  let left = d;
  const pass = (k: number) => { for (let i = 0; i < boxes[k].length && left > 0; i++) if (boxes[k][i] < 2) { boxes[k][i]++; left--; } };
  if (strong) ls.forEach((_, k) => { pass(k); pass(k); });
  else { ls.forEach((_, k) => pass(k)); ls.forEach((_, k) => pass(k)); }
  const flat = boxes.flat();
  return { boxes, unpaired: flat.filter((x) => x === 1).length, pairs: flat.filter((x) => x === 2).length, energy: ls.reduce((s, l, k) => s + l.e * boxes[k].reduce((t, x) => t + x, 0), 0) };
}
/** Moment magnétique de spin seul, en magnétons de Bohr. */
export const spinOnly = (n: number): number => Math.sqrt(n * (n + 2));
/** Effet Jahn-Teller d'un octaèdre : marqué si un niveau eg est inégalement rempli, faible pour t2g. */
export function jahnTeller(f: Filling): 'strong' | 'weak' | null {
  const uneven = (b: readonly number[]) => new Set(b).size > 1;
  return uneven(f.boxes[1]) ? 'strong' : uneven(f.boxes[0]) ? 'weak' : null;
}
/** Ce que le ligand fait, en plus de sa liaison σ, avec les orbitales t2g du métal. */
export type PiRole = 'donor' | 'sigma' | 'acceptor';
export interface FieldLigand {
  /** Même clé que dans la liste des ligands, quand il y est. */
  readonly key: string; readonly symbol: string; readonly name: string; readonly role: PiRole;
  /** Effet π faible. */
  readonly weak?: boolean;
  /** Atome qui se lie, quand le ligand peut le faire de deux façons. */
  readonly by?: 'S' | 'N';
}
const f = (key: string, symbol: string, name: string, role: PiRole, o: Partial<FieldLigand> = {}): FieldLigand => ({ key, symbol, name, role, ...o });
/**
 * Série spectrochimique, du champ le plus faible au plus fort, dans l'ordre exact de C. Schaller (College of Saint Benedict, « CC10 »).
 * L'oxalate y est avant l'eau, comme dans LibreTexts 11.5 ; Wikipédia les met aujourd'hui dans l'autre sens. La pyridine y est avant l'ammoniac, comme partout.
 * Rôle π : l'atome lié garde un autre doublet, donneur ; il est déjà pris dans une liaison π, accepteur (même page). LibreTexts 10.4.4 le confirme
 * pour les halogénures, OH⁻, NH3, en, la pyridine (accepteur faible), bipy, phen, NO2⁻, CN⁻ et CO ; J. Korean Chem. Soc. pour NCS⁻, donneur π sur le chrome(III).
 */
export const SPECTRO: readonly FieldLigand[] = [
  f('I', 'I⁻', 'iodure', 'donor'), f('Br', 'Br⁻', 'bromure', 'donor'), f('S', 'S²⁻', 'sulfure', 'donor'), f('SCN', 'SCN⁻', 'thiocyanate lié par S', 'donor', { by: 'S' }), f('Cl', 'Cl⁻', 'chlorure', 'donor'), f('NO3', 'NO3⁻', 'nitrate', 'donor'),
  f('N3', 'N3⁻', 'azoture', 'donor'), f('F', 'F⁻', 'fluorure', 'donor'), f('OH', 'OH⁻', 'hydroxyde', 'donor'), f('ox', 'C2O4²⁻', 'oxalate', 'donor'), f('H2O', 'H2O', 'eau', 'donor', { weak: true }), f('NCS', 'NCS⁻', 'thiocyanate lié par N', 'donor', { by: 'N' }),
  f('NCMe', 'CH3CN', 'acétonitrile', 'acceptor', { weak: true }), f('py', 'py', 'pyridine', 'acceptor', { weak: true }), f('NH3', 'NH3', 'ammoniac', 'sigma'), f('en', 'en', 'éthane-1,2-diamine', 'sigma'),
  f('bpy', 'bipy', '2,2′-bipyridine', 'acceptor'), f('phen', 'phen', '1,10-phénanthroline', 'acceptor'), f('NO2', 'NO2⁻', 'nitrite lié par N (nitro)', 'acceptor', { by: 'N' }), f('PPh3', 'PPh3', 'triphénylphosphane', 'acceptor'), f('CN', 'CN⁻', 'cyanure', 'acceptor'), f('CO', 'CO', 'monoxyde de carbone', 'acceptor'),
];
const FIRST_ROW = ['Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn'];
export type Spin = { readonly spin: 'high' | 'low'; readonly why: 'weak' | 'strong' | 'row' | 'tetra' } | { readonly spin: 'only' | 'unsure'; readonly why: 'single' | 'middle' | 'shape' };
/**
 * Spin probable, jamais certain. On ne se prononce qu'aux deux bouts de la série, pour les géométries où une règle existe ;
 * au milieu, le ligand seul ne suffit pas.
 */
export function likelySpin(el: string, charge: number, shape: Field, d: number, ligand: FieldLigand): Spin {
  const ls = levels(shape);
  if (fill(ls, d, false).unpaired === fill(ls, d, true).unpaired) return { spin: 'only', why: 'single' };
  const first = FIRST_ROW.includes(el);
  if (shape === 'T-4') return first ? { spin: 'high', why: 'tetra' } : { spin: 'unsure', why: 'shape' };
  if (shape !== 'OC-6') return { spin: 'unsure', why: 'shape' };
  if (!first) return { spin: 'low', why: 'row' };
  const at = SPECTRO.indexOf(ligand);
  if (at >= SPECTRO.length - 2) return { spin: 'low', why: 'strong' };
  // Un ion très chargé écarte fort les niveaux, même avec un fluorure.
  if (at <= SPECTRO.findIndex((x) => x.key === 'F') && charge <= 3) return { spin: 'high', why: 'weak' };
  return { spin: 'unsure', why: 'middle' };
}

// ---------------------------------------------------------------- phosphines

/** Angle de cône (°) et ν(CO) A1 de [Ni(CO)3L] (cm⁻¹), Tolman 1977. */
export const PHOSPHINES: readonly (readonly [name: string, cone: number, nu: number])[] = [
  ['PF3', 104, 2110.8], ['PCl3', 124, 2097], ['P(C6F5)3', 184, 2090.9], ['P(OPh)3', 128, 2085.3], ['PH3', 87, 2083.2], ['P(OMe)3', 107, 2079.5], ['P(OEt)3', 109, 2076.3], ['P(OiPr)3', 130, 2075.9], ['PPh3', 145, 2068.9],
  ['PMePh2', 136, 2067], ['P(oTol)3', 194, 2066.6], ['PMe2Ph', 122, 2065.3], ['PMe3', 118, 2064.1], ['PEt3', 132, 2061.7], ['P(iPr)3', 160, 2059.2], ['PCy3', 170, 2056.4], ['P(tBu)3', 182, 2056.1],
];
/** ν(CO) de carbonyles homoleptiques isoélectroniques, en cm⁻¹ : l'effet de la charge. */
export const CARBONYLS: readonly { readonly d: number; readonly list: readonly (readonly [string, number])[] }[] = [
  { d: 10, list: [['Ni(CO)4', 2060], ['[Co(CO)4]⁻', 1890], ['[Fe(CO)4]²⁻', 1790]] },
  { d: 6, list: [['[Mn(CO)6]⁺', 2090], ['Cr(CO)6', 2000], ['[V(CO)6]⁻', 1860]] },
];
