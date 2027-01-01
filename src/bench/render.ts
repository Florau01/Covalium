// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Look, type Nozzle, type Pt, type Text, turn } from './pieces';
import { geometry, kindOfPiece, nozzlesOf, type Note, type Piece, place, type Scheme, type Tint } from './scheme';

/** Couleurs du dessin ; `null` pour ne rien remplir. */
export interface Inks { readonly ink: string; readonly glass: string; readonly frost: string; readonly metal: string; readonly body: string; readonly rubber: string; readonly powder: string; readonly sand: string; readonly paper: string; readonly plate: string; readonly knob: string; readonly spot: string; readonly balloon: string; readonly tints: Readonly<Record<Tint, string>>; readonly red: string; readonly arrow: string; readonly amber: string; readonly flame: string }

const TINTS: Readonly<Record<Tint, string>> = { water: '#a9d3ec', yellow: '#f2d65a', orange: '#f0a04b', red: '#dd6257', pink: '#ee9cc4', violet: '#a889d6', blue: '#5b9ae0', green: '#7fc08a', brown: '#a97c50', white: '#e9edef' };
export const PAPER: Inks = {
  ink: '#14232b', glass: '#eaf3f7', frost: '#c3cfd4', metal: '#c9d1d5', body: '#ffffff', rubber: '#7d5a44', powder: '#f3f0e6', sand: '#d9c08e', paper: '#ffffff', plate: '#f7f6ef', knob: '#4c5f67', spot: '#7b4fb0', balloon: '#f6d9e6', tints: TINTS, red: '#c62828', arrow: '#1c4fa0', amber: '#b9793a', flame: '#7fb7ee',
};
export const NIGHT: Inks = {
  ink: '#eaf1f1', glass: '#1d333d', frost: '#5a7079', metal: '#50626b', body: '#2c424c', rubber: '#a87f66', powder: '#cfcbbd', sand: '#a98f5f', paper: '#dfe7e8', plate: '#d9d8cf', knob: '#a9bbc1', spot: '#9a6fd0', balloon: '#6a3a54', red: '#ff8a80', arrow: '#8db4f2', amber: '#7a4f27', flame: '#5b93cf',
  tints: { water: '#3f7c9f', yellow: '#b89a24', orange: '#b8702a', red: '#b04a42', pink: '#b3648c', violet: '#7a5cae', blue: '#3b71b5', green: '#4d8a5a', brown: '#7d5a38', white: '#9fb0b6' },
};
export const PLAIN: Inks = {
  ink: '#000000', glass: '#ffffff', frost: '#d4d4d4', metal: '#e6e6e6', body: '#ffffff', rubber: '#8c8c8c', powder: '#f2f2f2', sand: '#c9c9c9', paper: '#ffffff', plate: '#ffffff', knob: '#555555', spot: '#666666', balloon: '#ffffff', red: '#000000', arrow: '#000000', amber: '#a8a8a8', flame: '#dcdcdc',
  tints: { water: '#e2e2e2', yellow: '#d6d6d6', orange: '#c4c4c4', red: '#b0b0b0', pink: '#cfcfcf', violet: '#a6a6a6', blue: '#b8b8b8', green: '#c0c0c0', brown: '#989898', white: '#f0f0f0' },
};

export interface Mark { readonly d: string; readonly fill: string | null; readonly stroke: string | null; readonly width: number; readonly opacity?: number }
export interface Painted { readonly piece: number; readonly marks: readonly Mark[]; readonly texts: readonly (Text & { readonly size: number })[] }

const f = (v: number) => String(Math.round(v * 100) / 100);
const path = (pts: readonly Pt[], closed: boolean) => (pts.length ? `M${pts.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}${closed ? 'Z' : ''}` : '');

/** Coupe un contour fermé par un demi-plan horizontal : partie entre `top` et le bas, et tracé de la surface. */
export function fillBelow(poly: readonly Pt[], top: number): { body: Pt[]; surface: [Pt, Pt][] } {
  const body: Pt[] = [];
  const cuts: number[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if (a.y >= top) body.push(a);
    if (a.y >= top !== b.y >= top) {
      const x = a.x + ((b.x - a.x) * (top - a.y)) / (b.y - a.y);
      body.push({ x, y: top });
      cuts.push(x);
    }
  });
  cuts.sort((a, b) => a - b);
  const surface: [Pt, Pt][] = [];
  for (let i = 0; i + 1 < cuts.length; i += 2) surface.push([{ x: cuts[i], y: top }, { x: cuts[i + 1], y: top }]);
  return { body, surface };
}

function style(look: Look, c: Inks): { fill: string | null; stroke: string | null; width: number; opacity?: number } {
  switch (look) {
    case 'glass': return { fill: c.glass, stroke: c.ink, width: 1.7 };
    case 'edge': return { fill: null, stroke: c.ink, width: 1.7 };
    case 'thin': return { fill: null, stroke: c.ink, width: 0.9 };
    case 'frost': return { fill: c.frost, stroke: c.ink, width: 1 };
    case 'metal': return { fill: c.metal, stroke: c.ink, width: 1.4 };
    case 'dark': return { fill: c.ink, stroke: null, width: 0 };
    case 'body': return { fill: c.body, stroke: c.ink, width: 1.5 };
    case 'rubber': return { fill: c.rubber, stroke: c.ink, width: 1.2 };
    case 'powder': return { fill: c.powder, stroke: c.ink, width: 0.7 };
    case 'sand': return { fill: c.sand, stroke: c.ink, width: 0.9 };
    case 'cotton': return { fill: c.paper, stroke: c.ink, width: 0.8 };
    case 'paper': return { fill: null, stroke: c.ink, width: 2.4 };
    case 'plate': return { fill: c.plate, stroke: c.ink, width: 1.4 };
    case 'red': return { fill: null, stroke: c.red, width: 2 };
    case 'spot': return { fill: c.spot, stroke: null, width: 0, opacity: 0.8 };
    case 'knob': return { fill: c.knob, stroke: c.ink, width: 1 };
    case 'balloon': return { fill: c.balloon, stroke: c.ink, width: 1.4 };
    case 'amber': return { fill: c.amber, stroke: c.ink, width: 1.6 };
    case 'alert': return { fill: c.red, stroke: c.ink, width: 1.4 };
    case 'flame': return { fill: c.flame, stroke: c.ink, width: 0.9, opacity: 0.85 };
    case 'arrow': return { fill: null, stroke: c.arrow, width: 1.8 };
    default: return { fill: null, stroke: null, width: 0 };
  }
}

export interface Words { readonly cold: string; readonly drain: string; readonly from: string; readonly back: string; readonly vacuum: string; readonly air: string }

/** Traduit une pièce posée en tracés dans le repère de la feuille. */
export function paint(p: Piece, c: Inks, words: Words): Painted {
  const g = geometry(p);
  const kind = kindOfPiece(p);
  const marks: Mark[] = [];
  const world = (pts: readonly Pt[]) => pts.map((q) => place(p, q));
  const front = kind.layer === 4;
  for (const s of g.shapes) {
    const st = style(s.look, c);
    // Un bain est vu par transparence devant le ballon.
    marks.push({ d: path(world(s.pts), s.closed), ...st, ...(front && s.look === 'glass' ? { fill: null } : {}) });
  }
  if (g.cavity && p.level > 0) {
    const poly = world(g.cavity);
    const ys = poly.map((q) => q.y);
    const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
    const layer = (level: number, tint: string, strength = 1) => {
      const { body, surface } = fillBelow(poly, hi - level * (hi - lo));
      marks.push({ d: path(body, true), fill: tint, stroke: null, width: 0, opacity: (front ? 0.55 : 0.9) * strength });
      for (const [a, b] of surface) marks.push({ d: path([a, b], false), fill: null, stroke: c.ink, width: 0.9 });
    };
    layer(p.level, c.tints[p.tint], p.strength);
    if (kind.phases && p.level2 > 0) layer(Math.min(p.level2, p.level), c.tints[p.tint2]);
    // Le verre repasse par-dessus le liquide.
    for (const s of g.shapes) if (s.look === 'glass') marks.push({ d: path(world(s.pts), s.closed), fill: null, stroke: c.ink, width: 1.7 });
  }
  for (const s of g.over) marks.push({ d: path(world(s.pts), s.closed), ...style(s.look, c) });
  const texts: (Text & { size: number })[] = g.texts.map((t) => ({ ...t, at: place(p, t.at), size: 13, anchor: p.flip && t.anchor !== 'middle' ? (t.anchor === 'start' ? 'end' as const : 'start' as const) : t.anchor }));
  if (p.flow) {
    const nozzles = nozzlesOf(p);
    // L'eau entre par l'extrémité basse du manchon, quelle que soit l'inclinaison : il reste toujours plein.
    const depth = (n: Nozzle) => place(p, { x: 0, y: n.along }).y;
    const lowest = Math.max(...nozzles.map(depth));
    for (const n of nozzles) {
      const entering = n.flow === 'supply' || ((n.flow === 'water' || n.flow === 'thermostat') && depth(n) === lowest);
      const out = turn({ x: 1, y: 0 }, n.dir);
      const [near, far] = [4, 26].map((d) => ({ x: n.x + out.x * d, y: n.y + out.y * d }));
      const [from, to] = entering ? [far, near] : [near, far];
      const u = { x: (to.x - from.x) / 22, y: (to.y - from.y) / 22 };
      const wing = (s: number) => ({ x: to.x - u.x * 7 - u.y * 4 * s, y: to.y - u.y * 7 + u.x * 4 * s });
      marks.push({ d: path([from, to], false), ...style('arrow', c) }, { d: path([wing(1), to, wing(-1)], false), ...style('arrow', c) });
      const right = out.x > 0.35; const left = out.x < -0.35;
      texts.push({
        at: { x: n.x + out.x * 31, y: n.y + out.y * 31 + (right || left ? 4.5 : out.y > 0 ? 13 : -4) }, anchor: right ? 'start' : left ? 'end' : 'middle', size: 13, key: true,
        text: n.flow === 'water' ? (entering ? words.cold : words.drain) : n.flow === 'thermostat' ? (entering ? words.from : words.back) : n.flow === 'vacuum' ? words.vacuum : n.flow === 'supply' ? p.text : words.air,
      });
    }
  }
  return { piece: p.id, marks, texts };
}

export const LINE = 17;
const LETTER = 7.1;
export interface PaintedNote { readonly note: number; readonly lines: readonly string[]; readonly box: { x: number; y: number; w: number; h: number }; readonly leader: { from: Pt; to: Pt } | null }

/** Légende : texte sur plusieurs lignes et trait de rappel partant du bord le plus proche. */
export function paintNote(s: Scheme, n: Note, text: string): PaintedNote {
  const lines = text.split('\n').slice(0, 12);
  const w = Math.max(10, ...lines.map((l) => l.length * LETTER));
  const box = { x: n.x, y: n.y, w, h: lines.length * LINE };
  let leader: PaintedNote['leader'] = null;
  if (n.to) {
    const owner = n.to.piece === null ? null : s.pieces.find((p) => p.id === n.to!.piece);
    const to = owner ? place(owner, n.to) : { x: n.to.x, y: n.to.y };
    const mid = box.y + LINE / 2;
    const from = to.x < box.x ? { x: box.x - 5, y: mid } : to.x > box.x + w ? { x: box.x + w + 5, y: mid } : { x: box.x + w / 2, y: to.y < box.y ? box.y - 2 : box.y + box.h + 3 };
    leader = { from, to };
  }
  return { note: n.id, lines, box, leader };
}

export const inOrder = (s: Scheme): Piece[] => [...s.pieces].sort((a, b) => kindOfPiece(a).layer - kindOfPiece(b).layer || a.id - b.id);

export function extent(p: Piece): { x: number; y: number; w: number; h: number } {
  const g = geometry(p);
  const pts = [...g.shapes, ...g.over].flatMap((s) => s.pts.map((q) => place(p, q)));
  const [xs, ys] = [pts.map((q) => q.x), pts.map((q) => q.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Rectangle qui contient tout le schéma, textes compris. */
export function sceneBox(s: Scheme, painted: readonly Painted[], notes: readonly PaintedNote[]): { x: number; y: number; w: number; h: number } {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (b: { x: number; y: number; w: number; h: number }) => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); };
  for (const p of s.pieces) add(extent(p));
  for (const p of painted) for (const t of p.texts) { const w = t.text.length * LETTER; add({ x: t.anchor === 'start' ? t.at.x : t.anchor === 'end' ? t.at.x - w : t.at.x - w / 2, y: t.at.y - 12, w, h: 16 }); }
  for (const n of notes) add(n.box);
  return x0 > x1 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FONT = 'Arial, Helvetica, sans-serif';

/** Document SVG autonome. */
export function schemeSvg(s: Scheme, textOf: (n: Note) => string, words: Words, o: { inks: Inks; background: string | null }): { svg: string; width: number; height: number } {
  const painted = inOrder(s).map((p) => paint(p, o.inks, words));
  const notes = s.notes.map((n) => paintNote(s, n, textOf(n)));
  const b = sceneBox(s, painted, notes);
  const pad = 14;
  const [width, height] = [Math.ceil(b.w + 2 * pad), Math.ceil(b.h + 2 * pad)];
  const mark = (m: Mark) => `<path d="${m.d}" fill="${m.fill ?? 'none'}"${m.stroke ? ` stroke="${m.stroke}" stroke-width="${m.width}"` : ''}${m.opacity !== undefined ? ` fill-opacity="${m.opacity}"` : ''}/>`;
  const body = [
    ...painted.map((p) => `<g>${p.marks.map(mark).join('')}</g>`),
    ...notes.flatMap((n) => (n.leader ? [`<path d="${path([n.leader.from, n.leader.to], false)}" fill="none" stroke="${o.inks.ink}" stroke-width="1"/><circle cx="${f(n.leader.to.x)}" cy="${f(n.leader.to.y)}" r="2" fill="${o.inks.ink}"/>`] : [])),
    ...painted.flatMap((p) => p.texts.map((t) => `<text x="${f(t.at.x)}" y="${f(t.at.y)}" text-anchor="${t.anchor}" font-size="${t.size}" fill="${t.key ? o.inks.arrow : o.inks.ink}">${xml(t.text)}</text>`)),
    ...notes.map((n) => `<text font-size="14" fill="${o.inks.ink}">${n.lines.map((l, i) => `<tspan x="${f(n.box.x)}" y="${f(n.box.y + 13 + i * LINE)}">${xml(l)}</tspan>`).join('')}</text>`),
  ].join('');
  const back = o.background ? `<rect x="${f(b.x - pad)}" y="${f(b.y - pad)}" width="${width}" height="${height}" fill="${o.background}"/>` : '';
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${f(b.x - pad)} ${f(b.y - pad)} ${width} ${height}" font-family="${FONT}" stroke-linejoin="round" stroke-linecap="round">${back}${body}</svg>`, width, height };
}
