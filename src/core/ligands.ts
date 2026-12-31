// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { cross, minus, plus, scale, unit, type V3 } from './space';

/** Géométrie autour d'un atome du ligand, le métal compris. */
type Shape = 2 | 3 | 4;
/** Atome lourd : élément, hydrogènes portés, géométrie, charge formelle. */
export type LigandAtom = readonly [el: string, h: number, shape: Shape, charge?: number];
export interface Ligand {
  readonly key: string;
  /** Symbole dans la formule du complexe. */
  readonly symbol: string;
  readonly name: string;
  readonly charge: number;
  readonly atoms: readonly LigandAtom[];
  readonly bonds: ReadonlyArray<readonly [number, number, (1 | 2 | 3)?]>;
  /** Atomes donneurs. */
  readonly donors: readonly number[];
  /** Cycles chélatés : couples de donneurs (rangs dans `donors`) forcément voisins. */
  readonly rings: ReadonlyArray<readonly [number, number]>;
  /** Couples de donneurs forcément opposés. */
  readonly facing?: ReadonlyArray<readonly [number, number]>;
  /** Permutations des donneurs qui laissent le ligand inchangé (l'identité est sous-entendue). */
  readonly swaps: ReadonlyArray<readonly number[]>;
  /** Angle donneur–métal–donneur typique, en degrés. */
  readonly bite?: number;
  /** Angle métal–donneur–voisin, en degrés, quand le cycle l'impose. */
  readonly bend?: number;
  /** Écart à la longueur habituelle de la liaison avec le métal, en Å (oxo : liaison multiple). */
  readonly stretch?: number;
  /** Positions approchées des atomes lourds ; `u` : directions des donneurs, `twist` : sens du plissement. */
  readonly start: (u: readonly V3[], twist: 1 | -1) => V3[];
}

const sum = (...t: readonly (readonly [V3, number])[]): V3 => t.reduce((s, [v, k]) => plus(s, scale(v, k)), { x: 0, y: 0, z: 0 });
/** Direction perpendiculaire à u, choisie toujours de la même façon. */
export const across = (u: V3): V3 => unit(cross(u, Math.abs(u.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }));
/** Plan de départ d'un ligand à une dent : tournant d'un axe à l'autre, pour que six ligands plans ne se gênent pas. */
const spin = (u: V3): V3 => (Math.abs(u.z) > 0.9 ? { x: 1, y: 0, z: 0 } : Math.abs(u.x) > 0.9 ? { x: 0, y: 1, z: 0 } : Math.abs(u.y) > 0.9 ? { x: 0, y: 0, z: 1 } : across(u));
/** Quatre sommets qui complètent un hexagone posé sur le côté a–b, à l'opposé de `from` ; le premier suit b. */
function hexagon(a: V3, b: V3, from: V3): V3[] {
  const mid = scale(plus(a, b), 0.5);
  const e = unit(minus(b, a));
  const w = minus(mid, from);
  const out = unit(minus(w, scale(e, w.x * e.x + w.y * e.y + w.z * e.z)));
  const l = 1.4;
  return [sum([mid, 1], [e, l], [out, l * 0.87]), sum([mid, 1], [e, l / 2], [out, l * 1.73]), sum([mid, 1], [e, -l / 2], [out, l * 1.73]), sum([mid, 1], [e, -l], [out, l * 0.87])];
}
/** Repère d'un chélate à deux donneurs : x vers l'extérieur, y le long des donneurs, z perpendiculaire. */
function frame(u: readonly V3[]): { X: V3; Y: V3; Z: V3; at: (x: number, y: number, z?: number) => V3 } {
  const X = unit(plus(u[0], u[1]));
  const Y = unit(minus(u[0], u[1]));
  const Z = cross(X, Y);
  return { X, Y, Z, at: (x, y, z = 0) => sum([X, x], [Y, y], [Z, z]) };
}

const mono = (key: string, symbol: string, name: string, charge: number, atoms: readonly LigandAtom[], bonds: Ligand['bonds'] = [], start: (u: V3, v: V3) => V3[] = (u) => [scale(u, 2)], bend?: number): Ligand =>
  ({ key, symbol, name, charge, atoms, bonds, donors: [0], rings: [], swaps: [], start: (u) => start(u[0], spin(u[0])), ...(bend ? { bend } : {}) });
/** Chaîne droite le long de la liaison avec le métal. */
const rod = (n: number) => (u: V3) => Array.from({ length: n }, (_, i) => scale(u, 2 + 1.2 * i));

const CH: LigandAtom = ['C', 1, 3];
const C: LigandAtom = ['C', 0, 3];
const O: LigandAtom = ['O', 0, 3];
const pyridine = (n: number, c: readonly number[]): Ligand['bonds'] => [[n, c[0], 2], [c[0], c[1]], [c[1], c[2], 2], [c[2], c[3]], [c[3], c[4], 2], [c[4], n]];

export const LIGANDS: readonly Ligand[] = [
  mono('H', 'H', 'hydrure', -1, [['H', 0, 4]]),
  mono('F', 'F', 'fluorure', -1, [['F', 0, 4]]),
  mono('Cl', 'Cl', 'chlorure', -1, [['Cl', 0, 4]]),
  mono('Br', 'Br', 'bromure', -1, [['Br', 0, 4]]),
  mono('I', 'I', 'iodure', -1, [['I', 0, 4]]),
  mono('NH3', 'NH3', 'ammoniac', 0, [['N', 3, 4]]),
  mono('H2O', 'H2O', 'eau', 0, [['O', 2, 3]]),
  mono('OH', 'OH', 'hydroxyde', -1, [['O', 1, 4]]),
  mono('CO', 'CO', 'monoxyde de carbone', 0, [['C', 0, 2], ['O', 0, 2]], [[0, 1, 3]], rod(2)),
  mono('CN', 'CN', 'cyanure', -1, [['C', 0, 2], ['N', 0, 2]], [[0, 1, 3]], rod(2)),
  mono('NCS', 'NCS', 'thiocyanate lié par N', -1, [['N', 0, 2], ['C', 0, 2], ['S', 0, 2]], [[0, 1, 2], [1, 2, 2]], rod(3)),
  mono('NO2', 'NO2', 'nitrite lié par N (nitro)', -1, [['N', 0, 3], O, O], [[0, 1, 2], [0, 2]], (u, v) => [scale(u, 2), sum([u, 2.6], [v, 1.05]), sum([u, 2.6], [v, -1.05])]),
  mono('ONO', 'ONO', 'nitrite lié par O (nitrito)', -1, [O, ['N', 0, 3], O], [[0, 1], [1, 2, 2]], (u, v) => [scale(u, 2), sum([u, 2.6], [v, 1.1]), sum([u, 3.7], [v, 1.1])]),
  mono('PMe3', 'PMe3', 'triméthylphosphane', 0, [['P', 0, 4], ['C', 3, 4], ['C', 3, 4], ['C', 3, 4]], [[0, 1], [0, 2], [0, 3]], (u, v) => {
    const w = cross(u, v);
    return [scale(u, 2.3), ...[0, 120, 240].map((d) => sum([u, 2.95], [v, 1.7 * Math.cos((d * Math.PI) / 180)], [w, 1.7 * Math.sin((d * Math.PI) / 180)]))];
  }),
  mono('NCMe', 'NCMe', 'acétonitrile', 0, [['N', 0, 2], ['C', 0, 2], ['C', 3, 4]], [[0, 1, 3], [1, 2]], rod(3)),
  mono('N3', 'N3', 'azoture', -1, [['N', 0, 3], ['N', 0, 2], ['N', 0, 2]], [[0, 1, 2], [1, 2, 2]], (u, v) => [scale(u, 2), sum([u, 2.6], [v, 1]), sum([u, 3.2], [v, 2])]),
  mono('SCN', 'SCN', 'thiocyanate lié par S', -1, [['S', 0, 4], ['C', 0, 2], ['N', 0, 2]], [[0, 1], [1, 2, 3]], (u, v) => [scale(u, 2.3), sum([u, 2.9], [v, 1.5]), sum([u, 3.3], [v, 2.6])]),
  mono('NO', 'NO', 'nitrosyle, compté NO⁺', 1, [['N', 0, 2], ['O', 0, 2]], [[0, 1, 3]], rod(2)),
  { ...mono('O', 'O', 'oxyde (oxo)', -2, [['O', 0, 4]]), stretch: -0.32 },
  mono('CH3', 'CH3', 'méthyle', -1, [['C', 3, 4]]),
  mono('OAc', 'OAc', 'acétate', -1, [['O', 0, 3], ['C', 0, 3], ['O', 0, 3], ['C', 3, 4]], [[0, 1], [1, 2, 2], [1, 3]], (u, v) => [scale(u, 2), sum([u, 2.65], [v, 1.1]), sum([u, 2.1], [v, 2.2]), sum([u, 4.1], [v, 1.3])]),
  mono('dmso', 'dmso', 'diméthylsulfoxyde lié par S', 0, [['S', 0, 4], ['O', 0, 4], ['C', 3, 4], ['C', 3, 4]], [[0, 1, 2], [0, 2], [0, 3]], (u, v) => { const w = cross(u, v); return [scale(u, 2.3), ...[0, 120, 240].map((d) => sum([u, 2.9], [v, 1.6 * Math.cos((d * Math.PI) / 180)], [w, 1.6 * Math.sin((d * Math.PI) / 180)]))]; }),
  mono('PPh3', 'PPh3', 'triphénylphosphane', 0, [['P', 0, 4], ...Array.from({ length: 3 }, (): LigandAtom[] => [['C', 0, 3], CH, CH, CH, CH, CH]).flat()], [0, 1, 2].flatMap((k): (readonly [number, number, (1 | 2 | 3)?])[] => { const c = 1 + 6 * k; return [[0, c], [c, c + 1, 2], [c + 1, c + 2], [c + 2, c + 3, 2], [c + 3, c + 4], [c + 4, c + 5, 2], [c + 5, c]]; }), (u, v) => {
    const w = cross(u, v);
    return [scale(u, 2.3), ...[0, 120, 240].flatMap((d) => {
      const out = sum([v, Math.cos((d * Math.PI) / 180)], [w, Math.sin((d * Math.PI) / 180)]);
      const side = cross(u, out);
      // Trois cycles inclinés dans le même sens, en hélice.
      const [far, wide] = [sum([out, 0.94], [u, 0.34]), sum([side, 0.77], [u, 0.6], [out, -0.22])];
      const root = sum([u, 2.9], [out, 1.7]);
      return [[0, 0], [0.7, 1.21], [2.1, 1.21], [2.8, 0], [2.1, -1.21], [0.7, -1.21]].map(([a, b]) => sum([root, 1], [far, a], [wide, b]));
    })];
  }),
  mono('im', 'im', 'imidazole', 0, [['N', 0, 3], CH, ['N', 1, 3], CH, CH], [[0, 1, 2], [1, 2], [2, 3], [3, 4, 2], [4, 0]], (u, v) => [scale(u, 2.05), sum([u, 2.85], [v, 1.1]), sum([u, 4.1], [v, 0.7]), sum([u, 4.1], [v, -0.7]), sum([u, 2.85], [v, -1.1])]),
  mono('thf', 'thf', 'tétrahydrofurane', 0, [['O', 0, 3], ['C', 2, 4], ['C', 2, 4], ['C', 2, 4], ['C', 2, 4]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]], (u, v) => { const w = cross(u, v); return [scale(u, 2.05), sum([u, 2.85], [v, 1.15], [w, 0.1]), sum([u, 4.2], [v, 0.75], [w, 0.25]), sum([u, 4.2], [v, -0.75], [w, -0.25]), sum([u, 2.85], [v, -1.15], [w, -0.1])]; }),
  mono('py', 'py', 'pyridine', 0, [['N', 0, 3], CH, CH, CH, CH, CH], pyridine(0, [1, 2, 3, 4, 5]), (u, v) => [scale(u, 2.05), sum([u, 2.7], [v, 1.15]), sum([u, 4.1], [v, 1.2]), scale(u, 4.8), sum([u, 4.1], [v, -1.2]), sum([u, 2.7], [v, -1.15])]),
  {
    key: 'en', symbol: 'en', name: 'éthane-1,2-diamine', charge: 0, atoms: [['N', 2, 4], ['C', 2, 4], ['C', 2, 4], ['N', 2, 4]], bonds: [[0, 1], [1, 2], [2, 3]], donors: [0, 3], rings: [[0, 1]], swaps: [[1, 0]], bite: 85,
    start: (u, k) => { const { at } = frame(u); return [at(1.45, 1.4), at(2.75, 0.72, 0.35 * k), at(2.75, -0.72, -0.35 * k), at(1.45, -1.4)]; },
  },
  {
    key: 'tn', symbol: 'tn', name: 'propane-1,3-diamine', charge: 0, atoms: [['N', 2, 4], ['C', 2, 4], ['C', 2, 4], ['C', 2, 4], ['N', 2, 4]], bonds: [[0, 1], [1, 2], [2, 3], [3, 4]], donors: [0, 4], rings: [[0, 1]], swaps: [[1, 0]], bite: 91,
    start: (u) => { const { at } = frame(u); return [at(1.45, 1.45), at(2.6, 1.3, 0.75), at(3.35, 0, 0.35), at(2.6, -1.3, 0.75), at(1.45, -1.45)]; },
  },
  {
    key: 'cat', symbol: 'cat', name: 'catécholate', charge: -2, atoms: [O, C, C, O, CH, CH, CH, CH], bonds: [[0, 1], [2, 3], [1, 2, 2], [2, 4], [4, 5, 2], [5, 6], [6, 7, 2], [7, 1]], donors: [0, 3], rings: [[0, 1]], swaps: [[1, 0]], bite: 84, bend: 111,
    start: (u) => { const { at } = frame(u); return [at(1.45, 1.35), at(2.65, 0.7), at(2.65, -0.7), at(1.45, -1.35), at(3.86, -1.4), at(5.07, -0.7), at(5.07, 0.7), at(3.86, 1.4)]; },
  },
  {
    key: 'dtc', symbol: 'dtc', name: 'diméthyldithiocarbamate', charge: -1, atoms: [['S', 0, 4], C, ['S', 0, 4], ['N', 0, 3], ['C', 3, 4], ['C', 3, 4]], bonds: [[0, 1, 2], [1, 2], [1, 3], [3, 4], [3, 5]], donors: [0, 2], rings: [[0, 1]], swaps: [[1, 0]], bite: 76, bend: 86,
    start: (u) => { const { at } = frame(u); return [at(1.85, 1.45), at(2.8, 0), at(1.85, -1.45), at(4.15, 0), at(4.85, 1.25), at(4.85, -1.25)]; },
  },
  {
    key: 'dppe', symbol: 'dppe', name: '1,2-bis(diphénylphosphino)éthane', charge: 0,
    atoms: [['P', 0, 4], ['C', 2, 4], ['C', 2, 4], ['P', 0, 4], ...Array.from({ length: 4 }, (): LigandAtom[] => [['C', 0, 3], CH, CH, CH, CH, CH]).flat()],
    bonds: [[0, 1], [1, 2], [2, 3], ...[0, 1, 2, 3].flatMap((k): (readonly [number, number, (1 | 2 | 3)?])[] => { const c = 4 + 6 * k; return [[k < 2 ? 0 : 3, c], [c, c + 1, 2], [c + 1, c + 2], [c + 2, c + 3, 2], [c + 3, c + 4], [c + 4, c + 5, 2], [c + 5, c]]; })],
    donors: [0, 3], rings: [[0, 1]], swaps: [[1, 0]], bite: 84,
    start: (u, k) => {
      const { at, X, Y, Z } = frame(u);
      const rings = [1, -1].flatMap((s) => [1, -1].flatMap((t) => {
        const root = at(2.05, 2.3 * s, 1.55 * t);
        const far = unit(sum([X, 0.15], [Y, 0.5 * s], [Z, 0.85 * t]));
        const wide = unit(sum([X, 1], [far, -(X.x * far.x + X.y * far.y + X.z * far.z)]));
        return [[0, 0], [0.7, 1.21], [2.1, 1.21], [2.8, 0], [2.1, -1.21], [0.7, -1.21]].map(([a, b]) => sum([root, 1], [far, a], [wide, b]));
      }));
      return [at(1.65, 1.6), at(3.05, 0.72, 0.3 * k), at(3.05, -0.72, -0.3 * k), at(1.65, -1.6), ...rings];
    },
  },
  {
    key: 'tacn', symbol: 'tacn', name: '1,4,7-triazacyclononane', charge: 0,
    atoms: [['N', 1, 4], ['N', 1, 4], ['N', 1, 4], ...Array.from({ length: 6 }, (): LigandAtom => ['C', 2, 4])], bonds: [[0, 3], [3, 4], [4, 1], [1, 5], [5, 6], [6, 2], [2, 7], [7, 8], [8, 0]],
    donors: [0, 1, 2], rings: [[0, 1], [1, 2], [0, 2]], swaps: [[1, 2, 0], [2, 0, 1], [1, 0, 2], [0, 2, 1], [2, 1, 0]], bite: 83,
    start: (u, k) => { const top = unit(sum([u[0], 1], [u[1], 1], [u[2], 1])); return [...u.map((d) => scale(d, 2)), ...[[0, 1], [1, 2], [2, 0]].flatMap(([a, b]) => [sum([u[a], 2.35], [u[b], 1.25], [top, 0.35 + 0.25 * k]), sum([u[a], 1.25], [u[b], 2.35], [top, 0.35 - 0.25 * k])])]; },
  },
  {
    key: 'tren', symbol: 'tren', name: 'tris(2-aminoéthyl)amine', charge: 0,
    atoms: [['N', 0, 4], ...Array.from({ length: 3 }, (): LigandAtom[] => [['C', 2, 4], ['C', 2, 4], ['N', 2, 4]]).flat()], bonds: [0, 1, 2].flatMap((k): (readonly [number, number])[] => [[0, 1 + 3 * k], [1 + 3 * k, 2 + 3 * k], [2 + 3 * k, 3 + 3 * k]]),
    donors: [0, 3, 6, 9], rings: [[0, 1], [0, 2], [0, 3]], swaps: [[0, 1, 3, 2], [0, 2, 1, 3], [0, 3, 2, 1], [0, 2, 3, 1], [0, 3, 1, 2]], bite: 83,
    start: (u) => [scale(u[0], 2), ...[1, 2, 3].flatMap((k) => [sum([u[0], 2.45], [u[k], 1.35]), sum([u[0], 1.4], [u[k], 2.45]), scale(u[k], 2)])],
  },
  {
    key: 'por', symbol: 'por', name: 'porphyrine (porphinate)', charge: -2,
    // Quatre pyrroles (N, Cα, Cβ, Cβ, Cα), puis les quatre CH qui les relient.
    atoms: [...Array.from({ length: 4 }, (): LigandAtom[] => [['N', 0, 3], C, CH, CH, C]).flat(), CH, CH, CH, CH],
    bonds: [
      [0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 0], [5, 6], [6, 7, 2], [7, 8], [8, 9, 2], [9, 5], [10, 11], [11, 12], [12, 13, 2], [13, 14], [14, 10, 2], [15, 16], [16, 17], [17, 18, 2], [18, 19], [19, 15],
      [4, 20, 2], [20, 6], [9, 21], [21, 11, 2], [14, 22], [22, 16, 2], [19, 23, 2], [23, 1],
    ],
    donors: [0, 5, 10, 15], rings: [[0, 1], [1, 2], [2, 3], [0, 3]], facing: [[0, 2], [1, 3]], swaps: [[1, 2, 3, 0], [2, 3, 0, 1], [3, 0, 1, 2], [3, 2, 1, 0], [2, 1, 0, 3], [1, 0, 3, 2], [0, 3, 2, 1]], bite: 90, bend: 127,
    start: (u) => {
      const rings = u.flatMap((d, k) => { const n = u[(k + 1) % 4]; return [scale(d, 2.05), sum([d, 2.87], [n, -1.1]), sum([d, 4.22], [n, -0.68]), sum([d, 4.22], [n, 0.68]), sum([d, 2.87], [n, 1.1])]; });
      return [...rings, ...u.map((d, k) => sum([d, 2.43], [u[(k + 1) % 4], 2.43]))];
    },
  },
  {
    key: 'gly', symbol: 'gly', name: 'glycinate', charge: -1, atoms: [['N', 2, 4], ['C', 2, 4], C, ['O', 0, 3], O], bonds: [[0, 1], [1, 2], [2, 3], [2, 4, 2]], donors: [0, 3], rings: [[0, 1]], swaps: [], bite: 84, bend: 112,
    start: (u) => { const { at } = frame(u); return [at(1.45, 1.4), at(2.75, 0.75), at(2.75, -0.75), at(1.45, -1.35), at(3.8, -1.4)]; },
  },
  {
    key: 'ox', symbol: 'ox', name: 'oxalate', charge: -2, atoms: [O, C, C, O, O, O], bonds: [[0, 1], [1, 2], [2, 3], [1, 4, 2], [2, 5, 2]], donors: [0, 3], rings: [[0, 1]], swaps: [[1, 0]], bite: 82, bend: 114,
    start: (u) => { const { at } = frame(u); return [at(1.5, 1.35), at(2.7, 0.77), at(2.7, -0.77), at(1.5, -1.35), at(3.8, 1.35), at(3.8, -1.35)]; },
  },
  {
    key: 'CO3', symbol: 'CO3', name: 'carbonate', charge: -2, atoms: [O, C, O, O], bonds: [[0, 1], [1, 2], [1, 3, 2]], donors: [0, 2], rings: [[0, 1]], swaps: [[1, 0]], bite: 69, bend: 90,
    start: (u) => { const { at } = frame(u); return [at(1.6, 1.1), at(2.3, 0), at(1.6, -1.1), at(3.5, 0)]; },
  },
  {
    key: 'acac', symbol: 'acac', name: 'acétylacétonate', charge: -1, atoms: [O, C, CH, C, O, ['C', 3, 4], ['C', 3, 4]], bonds: [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [1, 5], [3, 6]], donors: [0, 4], rings: [[0, 1]], swaps: [[1, 0]], bite: 91, bend: 126,
    start: (u) => { const { at } = frame(u); return [at(1.4, 1.4), at(2.65, 1.25), at(3.3, 0), at(2.65, -1.25), at(1.4, -1.4), at(3.4, 2.55), at(3.4, -2.55)]; },
  },
  {
    key: 'bpy', symbol: 'bpy', name: '2,2′-bipyridine', charge: 0,
    atoms: [['N', 0, 3], C, CH, CH, CH, CH, ['N', 0, 3], C, CH, CH, CH, CH], bonds: [...pyridine(0, [1, 2, 3, 4, 5]), ...pyridine(6, [7, 8, 9, 10, 11]), [1, 7]], donors: [0, 6], rings: [[0, 1]], swaps: [[1, 0]], bite: 79, bend: 116,
    start: (u) => { const { at, X } = frame(u); const half = (s: number) => { const [n, c] = [at(1.6, 1.32 * s), at(2.85, 0.74 * s)]; return [n, c, ...hexagon(n, c, scale(X, 1.7))]; }; return [...half(1), ...half(-1)]; },
  },
  {
    key: 'phen', symbol: 'phen', name: '1,10-phénanthroline', charge: 0,
    atoms: [['N', 0, 3], C, C, CH, CH, CH, ['N', 0, 3], C, C, CH, CH, CH, CH, CH], bonds: [...pyridine(0, [1, 2, 3, 4, 5]), ...pyridine(6, [7, 8, 9, 10, 11]), [1, 7], [2, 12], [8, 13], [12, 13, 2]], donors: [0, 6], rings: [[0, 1]], swaps: [[1, 0]], bite: 80, bend: 113,
    start: (u) => { const { at, X } = frame(u); const half = (s: number) => { const [n, c] = [at(1.6, 1.32 * s), at(2.85, 0.72 * s)]; return [n, c, ...hexagon(n, c, scale(X, 1.7))]; }; return [...half(1), ...half(-1), at(5.3, 0.68), at(5.3, -0.68)]; },
  },
  {
    key: 'ppy', symbol: 'ppy', name: '2-phénylpyridinate', charge: -1,
    atoms: [['N', 0, 3], C, CH, CH, CH, CH, C, C, CH, CH, CH, CH], bonds: [...pyridine(0, [1, 2, 3, 4, 5]), [6, 7, 2], [7, 8], [8, 9, 2], [9, 10], [10, 11, 2], [11, 6], [1, 7]], donors: [0, 6], rings: [[0, 1]], swaps: [], bite: 80, bend: 115,
    start: (u) => { const { at, X } = frame(u); const half = (s: number) => { const [n, c] = [at(1.6, 1.32 * s), at(2.85, 0.74 * s)]; return [n, c, ...hexagon(n, c, scale(X, 1.7))]; }; return [...half(1), ...half(-1)]; },
  },
  {
    key: 'terpy', symbol: 'terpy', name: '2,2′:6′,2″-terpyridine', charge: 0,
    atoms: [['N', 0, 3], C, CH, CH, CH, CH, ['N', 0, 3], C, CH, CH, CH, C, ['N', 0, 3], C, CH, CH, CH, CH],
    bonds: [...pyridine(0, [1, 2, 3, 4, 5]), ...pyridine(6, [7, 8, 9, 10, 11]), ...pyridine(12, [13, 14, 15, 16, 17]), [1, 7], [11, 13]],
    donors: [0, 6, 12], rings: [[0, 1], [1, 2]], facing: [[0, 2]], swaps: [[2, 1, 0]], bite: 79, bend: 117,
    start: (u) => {
      const [Y, X] = [u[0], u[1]];
      const at = (x: number, y: number) => sum([X, x], [Y, y]);
      const side = (s: number) => { const [n, c] = [at(0.35, 2 * s), at(1.65, 2.4 * s)]; return [n, c, ...hexagon(n, c, at(0.9, 0.9 * s))]; };
      const [p, q] = [side(1), side(-1)];
      return [...p, at(1.95, 0), at(2.6, 1.18), at(4, 1.2), at(4.7, 0), at(4, -1.2), at(2.6, -1.18), ...q];
    },
  },
  {
    key: 'edta', symbol: 'edta', name: 'éthylènediaminetétraacétate', charge: -4,
    // N1, N2, pont C–C, puis quatre bras CH2–C(=O)–O : deux sur N1, deux sur N2.
    atoms: [['N', 0, 4], ['N', 0, 4], ['C', 2, 4], ['C', 2, 4], ...Array.from({ length: 4 }, (): LigandAtom[] => [['C', 2, 4], C, O, O]).flat()],
    bonds: [[0, 2], [2, 3], [3, 1], ...[0, 1, 2, 3].flatMap((k): (readonly [number, number, (1 | 2 | 3)?])[] => [[k < 2 ? 0 : 1, 4 + 4 * k], [4 + 4 * k, 5 + 4 * k], [5 + 4 * k, 6 + 4 * k], [5 + 4 * k, 7 + 4 * k, 2]])],
    donors: [0, 1, 6, 10, 14, 18], rings: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]],
    swaps: [[0, 1, 3, 2, 4, 5], [0, 1, 2, 3, 5, 4], [0, 1, 3, 2, 5, 4], [1, 0, 4, 5, 2, 3], [1, 0, 5, 4, 2, 3], [1, 0, 4, 5, 3, 2], [1, 0, 5, 4, 3, 2]], bite: 86, bend: 113,
    start: (u, k) => {
      const [a, b] = [u[0], u[1]];
      const Z = cross(a, b);
      const out = [scale(a, 2), scale(b, 2), sum([a, 2.45], [b, 1.4], [Z, 0.35 * k]), sum([a, 1.4], [b, 2.45], [Z, -0.35 * k])];
      for (let i = 0; i < 4; i++) { const n = i < 2 ? a : b; const o = u[2 + i]; out.push(sum([n, 2.45], [o, 1.4]), sum([n, 1.4], [o, 2.45]), scale(o, 2), sum([n, 1.95], [o, 3.55])); }
      return out;
    },
  },
];
export const ligandOf = (key: string): Ligand => {
  const l = LIGANDS.find((x) => x.key === key);
  if (!l) throw new Error(`Ligand inconnu : ${key}`);
  return l;
};
