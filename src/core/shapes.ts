// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type V3, v3 } from './space';

/** Molécule d'étude, posée dans l'orientation standard de son groupe : axe principal selon z. */
export interface Shape3D {
  readonly group: string;
  readonly name: string;
  readonly formula: string;
  readonly atoms: ReadonlyArray<V3 & { readonly el: string }>;
  readonly bonds: ReadonlyArray<{ readonly a: number; readonly b: number; readonly order: 1 | 2 | 3 }>;
}
const RAD = Math.PI / 180;
/** Point en coordonnées cylindriques : rayon, azimut en degrés, hauteur. */
const cyl = (r: number, deg: number, z: number): V3 => v3(r * Math.cos(deg * RAD), r * Math.sin(deg * RAD), z);
type A = readonly [string, V3];
type B = readonly [number, number, (1 | 2 | 3)?];
const shape = (group: string, name: string, formula: string, atoms: readonly A[], bonds: readonly B[]): Shape3D =>
  ({ group, name, formula, atoms: atoms.map(([el, p]) => ({ el, ...p })), bonds: bonds.map(([a, b, order]) => ({ a, b, order: order ?? 1 })) });
const star = (n: number): B[] => Array.from({ length: n }, (_, i): B => [0, i + 1]);
const turn = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + (360 * i) / n);

/** Direction faisant l'angle `t` avec z, à l'azimut donné. */
const tilt = (r: number, t: number, deg: number, up = 0): V3 => cyl(r * Math.sin(t * RAD), deg, up + r * Math.cos(t * RAD));

const ethane = (top: number, bottom: number, end: readonly [string, number] = ['H', 1.09], other: readonly [string, number] = ['H', 1.09]): [A[], B[]] => [
  [['C', v3(0, 0, 0.765)], ['C', v3(0, 0, -0.765)], ...turn(3, top).map((d): A => [end[0], tilt(end[1], 70.5, d, 0.765)]), ...turn(3, bottom).map((d): A => { const p = tilt(other[1], 70.5, d); return [other[0], v3(p.x, p.y, -0.765 - p.z)]; })],
  [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], [1, 7]],
];
const ferrocene = (top: number, bottom: number): [A[], B[]] => {
  const ring = (from: number, z: number): A[] => [...turn(5, from).map((d): A => ['C', cyl(1.21, d, z)]), ...turn(5, from).map((d): A => ['H', cyl(2.29, d, z)])];
  const links = (s: number): B[] => Array.from({ length: 5 }, (_, i) => [[s + i, s + ((i + 1) % 5)], [s + i, s + 5 + i], [0, s + i]] as B[]).flat();
  return [[['Fe', v3(0, 0, 0)], ...ring(top, 1.66), ...ring(bottom, -1.66)], [...links(1), ...links(11)]];
};
const phenyl = (s: 1 | -1, deg: number, from: number): [A[], B[]] => {
  const at = (r: number, k: number): V3 => { const a = (k * 60 + 180) * RAD; const p = cyl(r * Math.sin(a), deg, 0); return v3(p.x, p.y, s * (0.745 + 1.39 + r * Math.cos(a))); };
  return [[...[0, 1, 2, 3, 4, 5].map((k): A => ['C', at(1.39, k)]), ...[1, 2, 3, 4, 5].map((k): A => ['H', at(2.47, k)])],
    [...[0, 1, 2, 3, 4, 5].map((k): B => [from + k, from + ((k + 1) % 6), k % 2 ? 1 : 2]), ...[1, 2, 3, 4, 5].map((k): B => [from + k, from + 5 + k])]];
};
const T = 1 / Math.sqrt(3);
const TETRA: readonly V3[] = [v3(T, T, T), v3(-T, -T, T), v3(-T, T, -T), v3(T, -T, -T)];
const by = (v: V3, k: number): V3 => v3(v.x * k, v.y * k, v.z * k);
const w = 104.5 / 2;
const biphenyl = (() => { const [p, q] = [phenyl(1, 22, 0), phenyl(-1, -22, 11)]; return [[...p[0], ...q[0]], [...p[1], ...q[1], [0, 11]]] as [A[], B[]]; })();

export const SHAPES: readonly Shape3D[] = [
  shape('C1', 'Bromochlorofluorométhane', 'CHBrClF', [['C', v3(0, 0, 0)], ['H', by(TETRA[0], 1.09)], ['F', by(TETRA[1], 1.36)], ['Cl', by(TETRA[2], 1.76)], ['Br', by(TETRA[3], 1.93)]], star(4)),
  shape('Cs', 'Acide hypochloreux', 'HOCl', [['O', v3(0, 0, 0)], ['Cl', v3(1.69, 0, 0)], ['H', v3(-0.21, 0.94, 0)]], star(2)),
  shape('Ci', '1,2-Dichloro-1,2-difluoroéthane, méso anti', 'C2H2Cl2F2', (() => {
    const half: A[] = [['C', v3(0, 0, 0.765)], ['H', tilt(1.09, 70.5, 0, 0.765)], ['F', tilt(1.36, 70.5, 120, 0.765)], ['Cl', tilt(1.77, 70.5, 240, 0.765)]];
    return [...half, ...half.map(([el, p]): A => [el, by(p, -1)])];
  })(), [[0, 4], [0, 1], [0, 2], [0, 3], [4, 5], [4, 6], [4, 7]]),
  shape('C2', 'Eau oxygénée', 'H2O2', [['O', v3(0, 0.73, 0)], ['O', v3(0, -0.73, 0)], ['H', v3(0.79, 0.9, 0.53)], ['H', v3(-0.79, -0.9, 0.53)]], [[0, 1], [0, 2], [1, 3]]),
  shape('C3', '1,1,1-Trichloroéthane, à mi-rotation', 'C2H3Cl3', ...ethane(0, 25, ['Cl', 1.77])),
  shape('C2v', 'Eau', 'H2O', [['O', v3(0, 0, 0.12)], ['H', tilt(-0.96, w, 90, 0.12)], ['H', tilt(-0.96, w, 270, 0.12)]], star(2)),
  shape('C2v', 'Méthanal', 'CH2O', [['C', v3(0, 0, 0)], ['O', v3(0, 0, 1.21)], ['H', v3(0, 0.94, -0.58)], ['H', v3(0, -0.94, -0.58)]], [[0, 1, 2], [0, 2], [0, 3]]),
  shape('C3v', 'Ammoniac', 'NH3', [['N', v3(0, 0, 0.1)], ...turn(3).map((d): A => ['H', cyl(0.94, d, -0.27)])], star(3)),
  shape('C3v', 'Chloroforme', 'CHCl3', [['C', v3(0, 0, 0)], ...turn(3).map((d): A => ['Cl', tilt(1.76, 109.5, d)]), ['H', v3(0, 0, 1.09)]], star(4)),
  shape('C4v', 'Pentafluorure de brome', 'BrF5', [['Br', v3(0, 0, 0)], ...turn(4).map((d): A => ['F', cyl(1.77, d, -0.15)]), ['F', v3(0, 0, 1.69)]], star(5)),
  shape('C2h', 'trans-1,2-Dichloroéthène', 'C2H2Cl2', [['C', v3(0.66, 0, 0)], ['C', v3(-0.66, 0, 0)], ['Cl', v3(1.53, 1.5, 0)], ['Cl', v3(-1.53, -1.5, 0)], ['H', v3(1.2, -0.94, 0)], ['H', v3(-1.2, 0.94, 0)]], [[0, 1, 2], [0, 2], [1, 3], [0, 4], [1, 5]]),
  shape('C3h', 'Acide borique', 'B(OH)3', [['B', v3(0, 0, 0)], ...turn(3).map((d): A => ['O', cyl(1.37, d, 0)]), ...turn(3).map((d): A => { const o = cyl(1.37, d, 0); const h = cyl(0.96, d + 68, 0); return ['H', v3(o.x + h.x, o.y + h.y, 0)]; })], [[0, 1], [0, 2], [0, 3], [1, 4], [2, 5], [3, 6]]),
  shape('D2', 'Biphényle, cycles à 44°', 'C12H10', ...biphenyl),
  shape('D3', 'Éthane, entre décalé et éclipsé', 'C2H6', ...ethane(12, -12)),
  shape('D2h', 'Éthène', 'C2H4', [['C', v3(0, 0, 0.667)], ['C', v3(0, 0, -0.667)], ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([y, z]): A => ['H', v3(0, y * 0.93, z * 1.24)])], [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]]),
  shape('D3h', 'Trifluorure de bore', 'BF3', [['B', v3(0, 0, 0)], ...turn(3).map((d): A => ['F', cyl(1.31, d, 0)])], star(3)),
  shape('D3h', 'Pentachlorure de phosphore', 'PCl5', [['P', v3(0, 0, 0)], ...turn(3).map((d): A => ['Cl', cyl(2.02, d, 0)]), ['Cl', v3(0, 0, 2.14)], ['Cl', v3(0, 0, -2.14)]], star(5)),
  shape('D3h', 'Cyclopropane', 'C3H6', [...turn(3).map((d): A => ['C', cyl(0.87, d, 0)]), ...turn(3).flatMap((d): A[] => [['H', cyl(1.45, d, 0.91)], ['H', cyl(1.45, d, -0.91)]])], [[0, 1], [1, 2], [2, 0], [0, 3], [0, 4], [1, 5], [1, 6], [2, 7], [2, 8]]),
  shape('D4h', 'Tétrafluorure de xénon', 'XeF4', [['Xe', v3(0, 0, 0)], ...turn(4).map((d): A => ['F', cyl(1.95, d, 0)])], star(4)),
  shape('D5h', 'Ferrocène éclipsé', 'Fe(C5H5)2', ...ferrocene(0, 0)),
  shape('D6h', 'Benzène', 'C6H6', [...turn(6).map((d): A => ['C', cyl(1.39, d, 0)]), ...turn(6).map((d): A => ['H', cyl(2.48, d, 0)])], [0, 1, 2, 3, 4, 5].flatMap((i): B[] => [[i, (i + 1) % 6, i % 2 ? 1 : 2], [i, i + 6]])),
  shape('D2d', 'Allène', 'C3H4', [['C', v3(0, 0, 0)], ['C', v3(0, 0, 1.31)], ['C', v3(0, 0, -1.31)], ['H', cyl(0.93, 45, 1.87)], ['H', cyl(0.93, 225, 1.87)], ['H', cyl(0.93, 135, -1.87)], ['H', cyl(0.93, 315, -1.87)]], [[0, 1, 2], [0, 2, 2], [1, 3], [1, 4], [2, 5], [2, 6]]),
  shape('D3d', 'Éthane décalé', 'C2H6', ...ethane(90, 270)),
  shape('D5d', 'Ferrocène décalé', 'Fe(C5H5)2', ...ferrocene(90, 270)),
  shape('Td', 'Méthane', 'CH4', [['C', v3(0, 0, 0)], ...TETRA.map((d): A => ['H', by(d, 1.09)])], star(4)),
  shape('Td', 'Phosphore blanc', 'P4', TETRA.map((d): A => ['P', by(d, 1.35)]), [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]),
  shape('Oh', 'Hexafluorure de soufre', 'SF6', [['S', v3(0, 0, 0)], ...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]): A => ['F', by(v3(x, y, z), 1.56)])], star(6)),
  shape('Oh', 'Cubane', 'C8H8', (() => { const c = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => v3(x, y, z)))); return [...c.map((p): A => ['C', by(p, 0.785)]), ...c.map((p): A => ['H', by(p, 1.42)])]; })(),
    [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): B => [i, i + 8])]),
  shape('C∞v', 'Cyanure d’hydrogène', 'HCN', [['C', v3(0, 0, 0)], ['N', v3(0, 0, 1.16)], ['H', v3(0, 0, -1.07)]], [[0, 1, 3], [0, 2]]),
  shape('D∞h', 'Dioxyde de carbone', 'CO2', [['C', v3(0, 0, 0)], ['O', v3(0, 0, 1.16)], ['O', v3(0, 0, -1.16)]], [[0, 1, 2], [0, 2, 2]]),
];
