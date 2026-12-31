// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Composition d'un mélange de deux stéréoisomères. Les fractions vont de 0 à 1. */
const R = 8.314462618e-3;
export const KELVIN = 273.15;

/** Excès énantiomérique (ou diastéréomérique) signé, d'après la fraction du premier isomère. */
export const excessOf = (first: number): number => 2 * first - 1;
export const firstOf = (excess: number): number => (1 + excess) / 2;
/** Pouvoir rotatoire spécifique : α mesuré en degrés, l en dm, c en g/mL. */
export const specificRotation = (alpha: number, l: number, c: number): number | null => (l > 0 && c > 0 ? alpha / (l * c) : null);
/** Écart d'énergie libre d'activation (kJ/mol) qui donne ce rapport à la température T (K). */
export const barrierGap = (first: number, T: number): number | null => (first > 0 && first < 1 && T > 0 ? R * T * Math.log(first / (1 - first)) : null);
export const shareFromGap = (gap: number, T: number): number => 1 / (1 + Math.exp(-gap / (R * T)));
