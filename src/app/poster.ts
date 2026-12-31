// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { family, FAMILIES, FAMILY_NAMES, type Line, type Phase, phaseAt, SERIES, trend } from '../core/atoms';
import { type Cell, PERIODIC } from '../core/periodic';
import { type Fonts, type Mark, type Page, type TextStyle, write } from '../draw/pdf';
import { NAME } from './brand';
import { celsius, elementData, Named, say, sheetOf, temperature } from './atoms';
import { cellLines, lineHelp, LINE_NAMES, linePredicted, PHASES } from './fields';
import { colon, tr } from './i18n';
import { between, heat, hex } from './tints';

export const TINTS = ['block', 'family', 'trend', 'heat', 'phase', 'none'] as const;
export type PaperTint = (typeof TINTS)[number];
export interface PosterOptions { readonly tint: PaperTint; readonly names: boolean; readonly a3: boolean }

/** Couleurs du papier : claires, pour garder le texte noir bien lisible et ménager l'encre. */
const BLOCKS = { s: '#f8dfec', p: '#fdebd0', d: '#dbe6f7', f: '#d8efe2' } as const;
export const FAMILY_INKS = {
  alkali: '#f9cfcb', earth: '#fbdcb4', transition: '#d3e1f7', lanthanide: '#c3e9dc', actinide: '#dcd0f3', post: '#cfdae0',
  metalloid: '#e4e6a8', nonmetal: '#cdeab8', halogen: '#b7e4f0', noble: '#f4cbea', unknown: '#ffffff',
} as const;
const PHASE_INKS = { s: '#dfe6e8', l: '#cfdff7', g: '#f8dfec', '?': '#ffffff' } as const;
const [PALE, DEEP] = [[246, 249, 254], [122, 154, 203]];
const blue = (t: number) => hex(between(PALE, DEEP, t));
const GREY = '#4c5f67';
const EDGE = '#9fb0b7';

/** Une page A4 ou A3 en paysage pour une ligne du tableau. */
export function poster(line: Line, o: PosterOptions, fonts: Fonts): Page {
  const k = o.a3 ? Math.SQRT2 : 1;
  const [W, H] = [841.89, 595.28];
  const [left, top, w, h, gapF] = [37, 32, 43.3, 57, 10];
  const marks: Mark[] = [];
  const text = (t: string, x: number, y: number, s: TextStyle) => marks.push(...write(fonts, t, x, y, s));
  const box = (x: number, y: number, bw: number, bh: number, fill: string, r = 2.5) => marks.push({ kind: 'box', x, y, w: bw, h: bh, r, fill, stroke: EDGE });
  const ranks = o.tint === 'trend' || o.tint === 'heat' ? trend(elementData.value!.fiches, line) : null;
  // Une ligne sans grandeur (nom, bloc, isotope) n'a pas de tendance : les blocs la remplacent.
  const tint: PaperTint = ranks && !ranks.size ? 'block' : o.tint;
  const ramp = tint === 'heat' ? (t: number) => heat(t, 'light') : blue;
  const fill = (c: Cell) => {
    if (tint === 'none') return '#ffffff';
    if (tint === 'family') return FAMILY_INKS[family(c.z)];
    if (tint === 'phase') return PHASE_INKS[phaseAt(sheetOf(c.z), temperature.value)];
    if (tint === 'trend' || tint === 'heat') { const t = ranks!.get(c.symbol); return t === undefined ? '#ffffff' : ramp(t); }
    return BLOCKS[c.block];
  };
  const X = (column: number) => left + (column - 1) * w;
  const Y = (row: number) => top + (row - 1) * h + (row > 7 ? gapF : 0);

  for (let g = 1; g <= 18; g++) {
    const row = Math.min(...PERIODIC.filter((c) => c.column === g && c.row <= 7).map((c) => c.row));
    text(String(g), X(g) + w / 2, Y(row) - 4, { size: 8, bold: true, color: GREY, anchor: 'middle' });
  }
  for (let p = 1; p <= 7; p++) text(String(p), left - 6, Y(p) + h / 2 + 2, { size: 8, bold: true, color: GREY, anchor: 'end' });
  for (const row of [8, 9]) text(tr('Bloc f, période {p}', { p: row - 2 }), X(3) - 8, Y(row) + h / 2 + 2, { size: 8, color: GREY, anchor: 'end' });

  for (const c of PERIODIC) {
    const [x, y, mid, room] = [X(c.column) + 1, Y(c.row) + 1, X(c.column) + w / 2, w - 6];
    const italic = linePredicted(sheetOf(c.z), line);
    box(x, y, w - 2, h - 2, fill(c));
    text(String(c.z), x + 3.5, y + 9, { size: 7.5 });
    text(c.symbol, mid, y + 27, { size: 19, bold: true, anchor: 'middle' });
    if (line === 'name') text(Named(c), mid, y + 43, { size: 8, anchor: 'middle', max: room });
    else {
      const lines = cellLines(c, line);
      if (o.names) text(Named(c), mid, y + 37, { size: 6.4, anchor: 'middle', max: room });
      // Deux lignes pour une configuration longue : plus petites, dans la même place.
      if (lines.length > 1) lines.forEach((t, i) => text(t, mid, y + (o.names ? 44.8 : 41.5) + i * (o.names ? 7.2 : 8.6), { size: o.names ? 6.8 : 7.8, anchor: 'middle', max: room, italic }));
      else text(lines[0], mid, y + (o.names ? 48.5 : 44), { size: o.names ? 8.6 : 9, anchor: 'middle', max: room, italic });
    }
  }

  // Le vide au-dessus du bloc d porte le titre, la case modèle et la légende.
  const [x0, room] = [X(3) + 14, w * 10 - 28];
  text(tr('Tableau périodique des éléments'), x0, 42, { size: 21, bold: true, max: room });
  if (line !== 'name') text(lineHelp(line), x0, 59, { size: 10.5, color: GREY, max: room });
  const model = PERIODIC[25];
  const [mx, my, ms] = [x0, 74, 1.62];
  box(mx, my, (w - 2) * ms, (h - 2) * ms, fill(model), 4);
  const cx = mx + (w - 2) * ms / 2;
  const rows: [string, number][] = [[tr('Numéro atomique'), 13], [tr('Symbole'), 42]];
  text(String(model.z), mx + 6, my + 14, { size: 12 });
  text(model.symbol, cx, my + 43, { size: 30, bold: true, anchor: 'middle' });
  if (line === 'name') { text(Named(model), cx, my + 69, { size: 12, anchor: 'middle' }); rows.push([tr('Nom'), 68]); }
  else {
    if (o.names) { text(Named(model), cx, my + 59, { size: 10, anchor: 'middle' }); rows.push([tr('Nom'), 58]); }
    const lines = cellLines(model, line);
    lines.forEach((t, i) => text(t, cx, my + (lines.length > 1 ? 71 + 11 * i : 78), { size: lines.length > 1 ? 10.5 : 13, anchor: 'middle', max: (w - 2) * ms - 8 })); rows.push([tr(LINE_NAMES[line][0]), 77]);
  }
  for (const [t, dy] of rows) text(t, mx + (w - 2) * ms + 10, my + dy, { size: 9 });

  const lx = X(3) + w * 4.6;
  const swatch = (list: readonly (readonly [string, string])[], columns: number, wide: number) => list.forEach(([color, name], i) => {
    const per = Math.ceil(list.length / columns);
    const [sx, sy] = [lx + Math.floor(i / per) * wide, my + 4 + (i % per) * 14.5];
    box(sx, sy, 11, 11, color, 2);
    text(name, sx + 16, sy + 8.8, { size: 9, max: wide - 20 });
  });
  if (tint === 'block') swatch((['s', 'p', 'd', 'f'] as const).map((b) => [BLOCKS[b], tr('Bloc {b}', { b })]), 1, 200);
  if (tint === 'family') swatch(FAMILIES.map((f) => [FAMILY_INKS[f], tr(FAMILY_NAMES[f])]), 2, 112);
  if (tint === 'family') text([15, 16].map((g) => `${tr('Groupe {g}{c} {n}', { g, c: colon().trimEnd(), n: say(SERIES[g]) })}.`).join(' '), lx, my + 104, { size: 8.5, color: GREY, max: 232 });
  if (tint === 'phase') {
    swatch((['s', 'l', 'g', '?'] as Phase[]).map((p) => [PHASE_INKS[p], tr(PHASES[p])]), 1, 200);
    text(tr('État à {t} °C', { t: celsius(temperature.value) }), lx, my + 78, { size: 9 });
  }
  if (tint === 'trend' || tint === 'heat') {
    text(tr(LINE_NAMES[line][0]), lx, my + 13, { size: 10.5, bold: true });
    for (let i = 0; i < 24; i++) marks.push({ kind: 'box', x: lx + i * 7, y: my + 20, w: 7.3, h: 12, r: 0, fill: ramp(i / 23) });
    text(tr('faible'), lx, my + 43, { size: 9 });
    text(tr('élevée'), lx + 168, my + 43, { size: 9, anchor: 'end' });
    if (ranks!.size < 118) { box(lx, my + 53, 11, 11, '#ffffff', 2); text(tr('Pas de donnée'), lx + 16, my + 61.8, { size: 9 }); }
  }
  text(NAME, left, H - 14, { size: 8, bold: true, color: GREY });
  if (PERIODIC.some((c) => linePredicted(sheetOf(c.z), line))) text(tr('En italique, valeur prédite par le calcul'), W - 25, H - 14, { size: 8, italic: true, color: GREY, anchor: 'end' });
  const name = tr(LINE_NAMES[line][0]);
  if (k === 1) return { name, width: W, height: H, marks };
  return { name, width: W * k, height: H * k, marks: marks.map((m): Mark => (m.kind === 'box' ? { ...m, x: m.x * k, y: m.y * k, w: m.w * k, h: m.h * k, r: m.r * k } : m.kind === 'text' ? { ...m, x: m.x * k, y: m.y * k, size: m.size * k } : m)) };
}
