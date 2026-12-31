// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Geometry, Species } from '../core/catalysis';

/** Dessin d'un complexe en perspective, en unités d'écran, métal au centre. */
export type Mark =
  | { readonly t: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly dash?: true }
  | { readonly t: 'wedge'; readonly d: string }
  | { readonly t: 'text'; readonly x: number; readonly y: number; readonly text: string; readonly metal?: true };
export interface Sketch { readonly marks: readonly Mark[]; readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }

type Place = readonly [x: number, y: number, kind: 'plain' | 'hash' | 'wedge'];
const [BL, BR, FR, FL, UP, DOWN]: readonly Place[] = [[-42, -19, 'hash'], [42, -19, 'hash'], [42, 22, 'wedge'], [-42, 22, 'wedge'], [0, -48, 'plain'], [0, 48, 'plain']];
const PLACES: Readonly<Record<Geometry, readonly Place[]>> = {
  sp4: [BL, BR, FR, FL], spy5: [BL, BR, FR, FL, UP], oc6: [BL, BR, FR, FL, UP, DOWN], tbp5: [UP, DOWN, [-48, 0, 'plain'], BR, FR],
  t4: [[0, -48, 'plain'], [44, 6, 'hash'], [28, 40, 'wedge'], [-42, 24, 'plain']], tp3: [[-46, 0, 'plain'], [38, -28, 'plain'], [38, 28, 'plain']], l2: [[-48, 0, 'plain'], [48, 0, 'plain']], bare: [],
  bent3: [[-38, -30, 'plain'], [-38, 30, 'plain'], [48, 0, 'plain']], bent2: [[-38, -30, 'plain'], [-38, 30, 'plain'], [40, -26, 'plain'], [40, 26, 'plain']], mcb: [[-28, -38, 'plain'], [-46, 6, 'hash'], [-28, 38, 'wedge'], [0, 0, 'plain']],
};
/** À gauche du métal, l'atome donneur s'écrit en dernier. */
const MIRROR: Readonly<Record<string, string>> = { PPh3: 'Ph3P', PR3: 'R3P', PCy3: 'Cy3P', CO: 'OC', CN: 'NC', CH3: 'H3C', OH: 'HO', NR2: 'R2N', HNR2: 'R2HN', SiEt3: 'Et3Si', CH2CH2R: 'RCH2CH2', 'CH(CH3)R': 'R(H3C)CH', 'CH2CH(R)R′': 'R′(R)CHCH2', 'C(R)=CH2': 'H2C=(R)C', CH2CH2OH: 'HOCH2CH2', 'CH(R′)CH2R': 'RCH2(R′)CH', 'CH=CHR': 'RHC=HC', 'C≡CR′': 'R′C≡C' };
export const SIZE = 16;
/** Longueur approchée : les indices et les minuscules étroites prennent moins de place. */
export const widthOf = (s: string): number => [...s].reduce((w, c) => w + (/\d/.test(c) ? 0.4 : /[il′().,*]/.test(c) ? 0.3 : /[A-Z=≡]/.test(c) ? 0.68 : 0.52), 0) * SIZE;

export function sketch(s: Species): Sketch {
  const marks: Mark[] = [];
  let [x0, y0, x1, y1] = [-14, -14, 14, 14];
  const grow = (ax: number, ay: number, bx: number, by: number) => { x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by); };
  const text = (x: number, y: number, t: string, anchor: 'start' | 'end' | 'middle' = 'start', metal = false) => {
    const w = widthOf(t); const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    marks.push({ t: 'text', x: left, y: y + SIZE * 0.36, text: t, ...(metal ? { metal: true as const } : {}) });
    grow(left - 2, y - SIZE * 0.62, left + w + 2, y + SIZE * 0.62);
  };
  const line = (x1: number, y1: number, x2: number, y2: number, dash = false) => { marks.push({ t: 'line', x1, y1, x2, y2, ...(dash ? { dash: true as const } : {}) }); grow(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)); };
  s.at.forEach((label, k) => {
    const [px, py, kind] = PLACES[s.geo][k];
    const [head, tail = ''] = label.split(':');
    if (head === 'MCB') {
      // Métallacyclobutane : le métal, puis C1, C2, C3 en carré.
      const [a, b] = [16, 44];
      line(a, 0, b, 0); line(b, 0, b, b); line(b, b, 0, b); line(0, b, 0, a);
      if (tail === 'R') { line(0, b, -18, b + 18); text(-20, b + 24, 'R', 'end'); } else if (tail) { line(b, 0, b + 20, -14); text(b + 22, -16, 'R'); line(b, b, b + 20, b + 14); text(b + 22, b + 18, 'R'); }
      return;
    }
    const l = Math.hypot(px, py); const [ux, uy] = [px / l, py / l]; const [nx, ny] = [-uy, ux];
    const from = Math.abs(uy) > 0.8 ? 12 : 15;
    const pi = head === 'ene' || head === 'yne';
    const twin = head === '=CH2' || head === '=CHR';
    if (kind === 'wedge') marks.push({ t: 'wedge', d: `M${ux * from} ${uy * from}L${px + nx * 4.6} ${py + ny * 4.6}L${px - nx * 4.6} ${py - ny * 4.6}Z` });
    else if (kind === 'hash') for (let i = 0; i <= 6; i++) { const t = from + ((l - from) * i) / 6; const w = 0.8 + 3.8 * (i / 6); marks.push({ t: 'line', x1: ux * t + nx * w, y1: uy * t + ny * w, x2: ux * t - nx * w, y2: uy * t - ny * w }); }
    else if (twin) for (const d of [-2.4, 2.4]) line(ux * from + nx * d, uy * from + ny * d, px + nx * d, py + ny * d);
    else line(ux * from, uy * from, px, py, head === '□');
    grow(px - 5, py - 5, px + 5, py + 5);
    if (pi) {
      // Une double (ou triple) liaison posée en travers, liée par son milieu ; en biais, on la dessine verticale.
      const flat = Math.abs(uy) > 0.8;
      const [dx, dy] = flat ? [1, 0] : [0, 1]; const out = flat ? [0, Math.sign(uy)] : [Math.sign(ux), 0];
      const c = { x: px + out[0] * 3, y: py + out[1] * 3 };
      for (const d of head === 'ene' ? [0, 5] : [0, 4.5, 9]) line(c.x - dx * 14 + out[0] * d, c.y - dy * 14 + out[1] * d, c.x + dx * 14 + out[0] * d, c.y + dy * 14 + out[1] * d);
      const mid = head === 'ene' ? 2.5 : 4.5;
      // « R,R′ » : un groupe à chaque bout ; « R&R′ » : les deux sur le même carbone, le second tourné vers le métal.
      const gem = tail.includes('&');
      tail.split(/[,&]/).filter(Boolean).forEach((r, i) => {
        const side = (i && !gem ? -1 : 1) * (!flat && py < 0 ? -1 : 1); const e = { x: c.x + dx * 14 * side + out[0] * mid, y: c.y + dy * 14 * side + out[1] * mid };
        const bend = head === 'yne' ? 0 : gem && i ? -1 : 1;
        const to = { x: e.x + dx * 12 * side + out[0] * 12 * bend, y: e.y + dy * 12 * side + out[1] * 12 * bend };
        line(e.x, e.y, to.x, to.y);
        if (flat) text(to.x + 3 * side, to.y + out[1] * 5 * bend, r, side > 0 ? 'start' : 'end'); else text(to.x + out[0] * 3 * (bend || 1), to.y + 5 * side, r, out[0] * (bend || 1) > 0 ? 'start' : 'end');
      });
      return;
    }
    const word = head.replace('=', head === '=CH2' || head === '=CHR' ? '' : '=');
    if (Math.abs(ux) < 0.3) { const first = widthOf(word[0]); text(px - first / 2, py + Math.sign(uy) * 11, word); } else if (ux > 0) text(px + 4, py, word); else text(px - 4, py, MIRROR[word] ?? word, 'end');
  });
  text(0, 0, s.metal, 'middle', true);
  if (s.charge) {
    const pad = 7;
    [x0, x1] = [x0 - pad, x1 + pad];
    for (const [x, d] of [[x0, 1], [x1, -1]]) { marks.push({ t: 'line', x1: x, y1: y0, x2: x, y2: y1 }, { t: 'line', x1: x, y1: y0, x2: x + 6 * d, y2: y0 }, { t: 'line', x1: x, y1: y1, x2: x + 6 * d, y2: y1 }); }
    const q = Math.abs(s.charge) > 1 ? String(Math.abs(s.charge)) : '';
    text(x1 + 3, y0 + 2, `${q}${s.charge > 0 ? '+' : '−'}`);
  }
  return { marks, box: { x: x0 - 3, y: y0 - 3, w: x1 - x0 + 6, h: y1 - y0 + 6 } };
}
