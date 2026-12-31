// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Dégradés multicolores des tendances, du froid au chaud. Chaque teinte garde le texte lisible. */
const COLD_TO_HOT = {
  light: [[169, 200, 245], [168, 224, 220], [246, 236, 156], [251, 199, 135], [245, 154, 139]],
  dark: [[43, 74, 134], [31, 96, 100], [106, 97, 28], [127, 74, 26], [138, 47, 44]],
} as const;
export const hex = (rgb: readonly number[]): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export const between = (a: readonly number[], b: readonly number[], t: number): number[] => a.map((v, i) => v + (b[i] - v) * t);
export function heat(t: number, theme: keyof typeof COLD_TO_HOT): string {
  const stops = COLD_TO_HOT[theme];
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return hex(between(stops[i], stops[i + 1], x - i));
}
