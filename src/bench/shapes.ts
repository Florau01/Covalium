// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Briques communes au dessin du matériel, en unités de dessin, axe vertical et y vers le bas. */

export interface Pt { readonly x: number; readonly y: number }
export type Look =
  | 'glass' | 'edge' | 'thin' | 'frost' | 'metal' | 'dark' | 'body' | 'rubber' | 'powder' | 'sand' | 'cotton' | 'paper' | 'plate' | 'red' | 'spot' | 'liquid' | 'liquid2' | 'surface' | 'knob' | 'balloon' | 'arrow' | 'amber' | 'flame' | 'alert';
export interface Shape { readonly look: Look; readonly pts: readonly Pt[]; readonly closed: boolean }
export interface Text { readonly at: Pt; readonly text: string; readonly anchor: 'start' | 'middle' | 'end'; readonly key?: boolean }

/** cone : rodage ; mouth/spout : col ouvert et tige ; seat/base : fond rond ; flat/foot : fond plat ; neck/grip : col et pince ; bulb : haut de pipette et poire. */
export type Fit = 'cone' | 'open' | 'round' | 'flat' | 'grip' | 'bulb';
export interface Port extends Pt {
  readonly name: string;
  readonly fit: Fit;
  readonly male: boolean;
  /** Direction sortante en degrés, 0 vers la droite, 90 vers le bas. */
  readonly dir: number;
  /** Le port n'impose que la position, pas l'orientation. */
  readonly loose?: boolean;
}
/** Embout de tuyau : sens d'écoulement décidé à l'affichage, l'eau entrant toujours par le bas. */
export interface Nozzle extends Pt { /** Sa place sur l'axe de la pièce. */ readonly along: number; readonly dir: number; readonly flow: 'water' | 'vacuum' | 'gas' | 'thermostat' | /** Gaz qui arrive : son nom est le texte de la pièce. */ 'supply' }

export type Category = 'vessels' | 'weighing' | 'liquids' | 'columns' | 'adapters' | 'separation' | 'heating' | 'supports' | 'measure' | 'safety';
export type Inside = 'none' | 'bar' | 'stones';

/** Réglages d'une pièce posée qui changent son dessin. */
export interface Look3 { readonly size: number; readonly text: string; readonly inside: Inside }

export interface Built {
  readonly shapes: readonly Shape[];
  readonly over: readonly Shape[];
  readonly ports: readonly Port[];
  readonly nozzles: readonly Nozzle[];
  /** Volume intérieur, pour les liquides. */
  readonly cavity: readonly Pt[] | null;
  readonly texts: readonly Text[];
}

export interface Kind {
  readonly name: string;
  readonly category: Category;
  /** Ordre de dessin : les supports derrière, les bains devant. */
  readonly layer: number;
  /** Niveau de liquide proposé, ou null si la pièce n'en contient pas. */
  readonly level?: number;
  /** Couleur proposée pour le contenu ; incolore sinon. */
  readonly tint?: 'white';
  /** Seconde phase possible (ampoule à décanter, Dean-Stark). */
  readonly phases?: true;
  readonly holds?: true;
  readonly size?: { readonly label: string; readonly min: number; readonly max: number; readonly start: number };
  readonly text?: { readonly label: string; readonly start: string };
  readonly build: (o: Look3) => Built;
}

export const pt = (x: number, y: number): Pt => ({ x, y });
export const RAD = Math.PI / 180;
export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, ry = r): Pt[] => {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 6));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * RAD;
    return pt(cx + r * Math.cos(a), cy + ry * Math.sin(a));
  });
};
export const shape = (look: Look, pts: readonly Pt[], closed = false): Shape => ({ look, pts, closed });
export const line = (look: Look, ...c: number[]): Shape => shape(look, Array.from({ length: c.length / 2 }, (_, i) => pt(c[2 * i], c[2 * i + 1])));
export const box = (look: Look, x: number, y: number, w: number, h: number, r = 0): Shape =>
  shape(look, r ? [...arc(x + w - r, y + r, r, -90, 0), ...arc(x + w - r, y + h - r, r, 0, 90), ...arc(x + r, y + h - r, r, 90, 180), ...arc(x + r, y + r, r, 180, 270)] : [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)], true);
/** Profil droit, de haut en bas, complété par symétrie : récipient ouvert en haut, ou tube si `tube`. */
export const revolve = (look: Look, right: readonly Pt[], tube = false): Shape[] => {
  const left = right.map((p) => pt(-p.x, p.y));
  if (tube) return [shape(look === 'glass' ? 'glass' : look, [...left, ...[...right].reverse()], false), shape('edge', right), shape('edge', left)].slice(0, look === 'glass' ? 3 : 1);
  return [shape(look, [...left, ...[...right].reverse()])];
};
export const outline = (right: readonly Pt[]): Pt[] => [...right.map((p) => pt(-p.x, p.y)), ...[...right].reverse()];
export const circle = (look: Look, x: number, y: number, r: number) => shape(look, arc(x, y, r, 0, 360).slice(0, -1), true);
export const shift = (s: Shape, x: number, y: number): Shape => ({ ...s, pts: s.pts.map((p) => pt(p.x + x, p.y + y)) });
export const turn = (p: Pt, deg: number): Pt => {
  const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
  return pt(p.x * c - p.y * s, p.x * s + p.y * c);
};
export const spin = (s: Shape, deg: number, x: number, y: number): Shape => ({ ...s, pts: s.pts.map((p) => { const q = turn(p, deg); return pt(q.x + x, q.y + y); }) });

// Rodage 20/40 schématisé : longueur, demi-largeurs du mâle et de la femelle.
export const J = 20;
export const F = 10.6;
export const W = 8.4;
export const coneM = (x: number, y: number, dir = 90): Shape => spin(shape('frost', [pt(-W, 0), pt(W, 0), pt(6.8, J - 2), pt(-6.8, J - 2)], true), dir - 90, x, y);
export const female = (name: string, x: number, y: number, dir = -90): Port => ({ name, x, y, dir, fit: 'cone', male: false });
export const male = (name: string, x: number, y: number, dir = 90): Port => ({ name, x, y, dir, fit: 'cone', male: true });
export const port = (name: string, fit: Fit, isMale: boolean, x: number, y: number, dir: number): Port => ({ name, fit, male: isMale, x, y, dir, loose: fit === 'grip' });
export const built = (b: Partial<Built>): Built => ({ shapes: [], over: [], ports: [], nozzles: [], cavity: null, texts: [], ...b });
export const nozzle = (x: number, y: number, side: 1 | -1): Shape[] => [
  shape('glass', [pt(x, y - 3.2), pt(x + side * 13, y - 3.2), pt(x + side * 13, y + 3.2), pt(x, y + 3.2)]),
  line('thin', x + side * 5, y - 4.4, x + side * 5, y + 4.4), line('thin', x + side * 9, y - 4.4, x + side * 9, y + 4.4),
];
export const tap = (y: number, open = false): Shape[] => [
  circle('body', 0, y, 6.5), box('knob', 5, y - 3, 12, 6, 2),
  ...(open ? [line('edge', 0, y - 4.500, 0, y + 4.5)] : [line('edge', -4.5, y, 4.5, y)]),
];
export const marks = (x: number, y0: number, y1: number, n: number): Shape[] =>
  Array.from({ length: n + 1 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / n; return line('thin', x, y, x - (i % 5 ? 4.5 : 8), y); });

/** Barreau aimanté ou pierre ponce, posés au fond. */
export const inside = (what: Inside, y: number): Shape[] =>
  what === 'bar' ? [box('body', -10, y - 6, 20, 6, 3)]
    : what === 'stones' ? [[-8, -4, 3], [0, -3, 2.6], [7, -4, 3.1]].map(([x, dy, r]) => shape('sand', [0, 70, 130, 200, 290].map((a) => pt(x + r * Math.cos(a * RAD), y + dy + r * Math.sin(a * RAD))), true)) : [];

export function vessel(right: readonly Pt[], o: Look3, bottom: number, extra: Partial<Built>, holds = true): Built {
  const pts = outline(right);
  return built({
    shapes: [shape('glass', pts)], cavity: pts, ...extra,
    over: [...(holds ? inside(o.inside, bottom - 2) : []), ...(extra.over ?? [])],
    ports: [port('fond', 'flat', true, 0, bottom, 90), ...(extra.ports ?? [])],
  });
}
