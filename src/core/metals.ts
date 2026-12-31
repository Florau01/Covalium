// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Polyhedron } from './complex';

interface Entry { readonly el: string; /** Colonne du tableau périodique. */ readonly group: number; /** Rayon covalent (Cordero 2008), en Å. */ readonly radius: number; /** Degrés d'oxydation courants, puis plus rares. */ readonly common: readonly number[]; readonly rare: readonly number[] }
const m = (el: string, group: number, radius: number, common: readonly number[], rare: readonly number[] = []): Entry => ({ el, group, radius, common, rare });

/**
 * Degrés d'oxydation connus dans des composés à un seul centre métallique.
 * Les degrés rencontrés seulement dans des alliages ou des amalgames (Zn −2, Hg −2…) et le dimère Hg₂²⁺ ne sont pas proposés.
 */
export const ELEMENTS: readonly { readonly title: string; readonly list: readonly Entry[] }[] = [
  { title: 'Première série', list: [
    m('Sc', 3, 1.7, [3], [0, 1, 2]), m('Ti', 4, 1.6, [3, 4], [-2, -1, 0, 1, 2]), m('V', 5, 1.53, [2, 3, 4, 5], [-3, -1, 0, 1]), m('Cr', 6, 1.39, [0, 2, 3, 6], [-4, -2, -1, 1, 4, 5]), m('Mn', 7, 1.39, [1, 2, 3, 4, 7], [-3, -2, -1, 0, 5, 6]),
    m('Fe', 8, 1.32, [0, 2, 3], [-2, -1, 1, 4, 5, 6, 7]), m('Co', 9, 1.26, [2, 3], [-3, -1, 0, 1, 4, 5]), m('Ni', 10, 1.24, [0, 2], [-1, 1, 3, 4]), m('Cu', 11, 1.32, [1, 2], [0, 3, 4]), m('Zn', 12, 1.22, [2], [0, 1])] },
  { title: 'Deuxième série', list: [
    m('Y', 3, 1.9, [3], [0, 1, 2]), m('Zr', 4, 1.75, [4], [-2, 0, 1, 2, 3]), m('Nb', 5, 1.64, [5], [-3, -1, 0, 1, 2, 3, 4]), m('Mo', 6, 1.54, [0, 2, 4, 5, 6], [-4, -2, -1, 1, 3]), m('Tc', 7, 1.47, [1, 4, 5, 7], [-1, 0, 2, 3, 6]),
    m('Ru', 8, 1.46, [2, 3], [-2, -1, 0, 1, 4, 5, 6, 7, 8]), m('Rh', 9, 1.42, [1, 3], [-3, -1, 0, 2, 4, 5, 6, 7]), m('Pd', 10, 1.39, [0, 2, 4], [1, 3, 5]), m('Ag', 11, 1.45, [1], [0, 2, 3]), m('Cd', 12, 1.44, [2], [0, 1])] },
  { title: 'Troisième série', list: [
    m('La', 3, 2.07, [3], [0, 1, 2]), m('Hf', 4, 1.75, [4], [-2, 0, 1, 2, 3]), m('Ta', 5, 1.7, [5], [-3, -1, 0, 1, 2, 3, 4]), m('W', 6, 1.62, [0, 4, 5, 6], [-4, -2, -1, 1, 2, 3]), m('Re', 7, 1.51, [1, 3, 5, 7], [-3, -1, 0, 2, 4, 6]),
    m('Os', 8, 1.44, [2, 3, 4, 6, 8], [-2, -1, 0, 1, 5, 7]), m('Ir', 9, 1.41, [1, 3, 4], [-3, -1, 0, 2, 5, 6, 7, 8, 9]), m('Pt', 10, 1.36, [0, 2, 4], [1, 3, 5, 6]), m('Au', 11, 1.36, [1, 3], [0, 2, 5]), m('Hg', 12, 1.32, [2])] },
  { title: 'Autres métaux', list: [
    m('Be', 0, 0.96, [2]), m('Mg', 0, 1.41, [2], [1]), m('Ca', 0, 1.76, [2]), m('Al', 0, 1.21, [3], [1, 2]), m('Ga', 0, 1.22, [3], [1, 2]), m('In', 0, 1.42, [3], [1, 2]), m('Sn', 0, 1.39, [2, 4]), m('Pb', 0, 1.46, [2, 4])] },
];
export const metalEntry = (el: string): Entry => {
  const e = ELEMENTS.flatMap((g) => g.list).find((x) => x.el === el);
  if (!e) throw new Error(`Métal inconnu : ${el}`);
  return e;
};

/** Longueurs M–N moyennes bien connues ; ailleurs, somme des rayons covalents un peu raccourcie. */
const BONDS: Readonly<Record<string, number>> = { Co3: 1.97, Co2: 2.1, Cr3: 2.07, Fe2: 1.98, Fe3: 2, Ni2: 2.08, Cu2: 2, Zn2: 2.08, Ru2: 2.06, Rh3: 2.06, Ir3: 2.07, Pd2: 2.03, Pt2: 2.03, Pt4: 2.05 };
export const bondOf = (el: string, charge: number): number => BONDS[`${el}${charge}`] ?? Math.min(2.45, metalEntry(el).radius + 0.66);

/** Électrons d d'un métal de transition, ou null hors du bloc d. */
export function dElectrons(el: string, charge: number): number | null {
  const { group } = metalEntry(el);
  const n = group - charge;
  return group && n >= 0 && n <= 10 ? n : null;
}

/** Géométries habituelles, la plus fréquente d'abord. Les autres restent possibles. */
export function usualShapes(el: string, charge: number): readonly Polyhedron[] {
  const known: Readonly<Record<string, readonly Polyhedron[]>> = {
    Cu1: ['T-4', 'L-2', 'TP-3'], Ag1: ['L-2', 'T-4', 'TP-3'], Au1: ['L-2'], Hg2: ['T-4', 'L-2'], Zn2: ['T-4', 'OC-6', 'TBPY-5'], Cd2: ['OC-6', 'T-4'], Be2: ['T-4'],
    Ni0: ['T-4', 'TP-3'], Pd0: ['T-4', 'TP-3', 'L-2'], Pt0: ['T-4', 'TP-3', 'L-2'], Fe0: ['TBPY-5', 'SPY-5'], Ru0: ['TBPY-5'], Os0: ['TBPY-5'], 'Fe-2': ['T-4'], 'Ru-2': ['T-4'], 'Os-2': ['T-4'], 'Co-1': ['T-4'], 'Rh-1': ['T-4'], 'Ir-1': ['T-4'], 'Mn-1': ['TBPY-5'], 'Tc-1': ['TBPY-5'], 'Re-1': ['TBPY-5'],
    Co1: ['TBPY-5', 'SPY-5', 'T-4'], Rh1: ['SP-4', 'TBPY-5'], Ir1: ['SP-4', 'TBPY-5'], Pd2: ['SP-4'], Pt2: ['SP-4'], Au3: ['SP-4'], Ag3: ['SP-4'], Cu3: ['SP-4'], Ni2: ['OC-6', 'SP-4', 'T-4', 'TBPY-5', 'SPY-5'], Ag2: ['SP-4'],
    Cu2: ['OC-6', 'SP-4', 'SPY-5', 'TBPY-5'], Co2: ['OC-6', 'T-4', 'TBPY-5'], Fe3: ['OC-6', 'T-4', 'SPY-5'], Fe2: ['OC-6', 'SPY-5', 'T-4'], Mn2: ['OC-6', 'T-4'], V4: ['SPY-5', 'OC-6'], V5: ['T-4', 'OC-6', 'SPY-5', 'TBPY-5'], Ti4: ['OC-6', 'T-4'],
    Cr6: ['T-4'], Mn7: ['T-4'], Mn6: ['T-4'], Mn5: ['T-4'], Fe6: ['T-4'], Tc7: ['T-4'], Re7: ['T-4'], Mo6: ['OC-6', 'T-4'], W6: ['OC-6', 'T-4'], Ru8: ['T-4'], Os8: ['T-4', 'OC-6'], Ru7: ['T-4'], Ru6: ['T-4'], Tc5: ['SPY-5', 'OC-6'], Re5: ['OC-6', 'SPY-5'], Nb5: ['OC-6', 'TBPY-5'], Ta5: ['OC-6', 'TBPY-5'],
    Al3: ['OC-6', 'T-4'], Ga3: ['OC-6', 'T-4'], Sn4: ['OC-6', 'T-4', 'TBPY-5'], Pb4: ['T-4', 'OC-6'], Mg2: ['OC-6', 'T-4'],
  };
  return known[`${el}${charge}`] ?? ['OC-6'];
}
