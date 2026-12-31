// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { textWidth } from '../draw/scene';

/** Largeur d'une formule courte, chiffres en indice, écrite en gras comme le plus large des cas. */
export const labelWidth = (text: string, size = 16): number => 1.08 * text.split(/(\d+)/).reduce((w, p, i) => w + textWidth(p, i % 2 ? size * 0.72 : size), 0);

/** Demi-largeur d'une vue centrée où des étiquettes partent de `reach` vers l'extérieur : aucune n'est coupée, quel que soit l'angle. */
export const halfWidth = (least: number, reach: number, labels: readonly string[]): number => Math.ceil(Math.max(least, ...labels.map((t) => reach + labelWidth(t) + 6)));
