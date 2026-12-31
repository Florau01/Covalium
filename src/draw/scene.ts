// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Atom, graphOf, type Graph, type Molecule } from '../core/molecule';
import { written } from '../core/generic';
import type { Point } from './geometry';
import { bridge, cover, electronSpot, lobesOf, node, overlapsOf } from './orbitals';

/** Longueur d'une liaison à l'écran, en pixels, pour un zoom de 1. */
export const BOND = 44;
/** Écriture de la formule : topologique, semi-développée ou développée. */
export type FormulaMode = 'skeletal' | 'semi' | 'full';
export const MODES: readonly FormulaMode[] = ['skeletal', 'semi', 'full'];

/**
 * Quand les carbones sont écrits, les liaisons doivent s'allonger par rapport aux lettres.
 * On rapetisse plutôt les lettres et les traits, et le zoom compense : les positions des
 * atomes, donc toute l'édition, restent les mêmes dans les trois écritures.
 */
export const LETTER_SCALE: Readonly<Record<FormulaMode, number>> = { skeletal: 1, semi: 0.56, full: 0.6 };

/** Proportions du style ACS, rapportées à la longueur de liaison. */
interface Style { readonly line: number; readonly gap: number; readonly wedge: number; readonly font: number; readonly margin: number }
const ACS: Style = { line: 2, gap: 0.18 * BOND, wedge: 0.14 * BOND, font: 23, margin: 2.8 };
function styleFor(mode: FormulaMode): Style {
  const f = LETTER_SCALE[mode];
  return { line: ACS.line * f, gap: ACS.gap * (mode === 'skeletal' ? 1 : 0.72), wedge: ACS.wedge * (0.4 + 0.6 * f), font: ACS.font * f, margin: ACS.margin * f };
}
export const LABEL_FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';

export interface SceneOptions {
  /** Couleurs des hétéroatomes, ou null pour un dessin tout en noir. */
  readonly color: Palette | null;
  /** Affiche les CH₃ terminaux (écriture topologique seulement). */
  readonly terminal: boolean;
  readonly mode: FormulaMode;
  /** Montre le recouvrement des orbitales voisines (oui, sauf avis contraire). */
  readonly overlap?: boolean;
}

interface Owned { readonly atom?: number; readonly bond?: number }
export type Shape = Owned &
  (
    | { readonly t: 'line'; readonly p: Point; readonly q: Point; readonly c1: string | null; readonly c2: string | null }
    | { readonly t: 'poly'; readonly pts: readonly Point[] }
    | { readonly t: 'path'; readonly d: string }
    | { readonly t: 'text'; readonly at: Point; readonly text: string; readonly size: number; readonly color: string | null }
    /** Lobe d'une orbitale, avec sa phase ; `pts` donne la place qu'il prend. */
    | { readonly t: 'lobe'; readonly d: string; readonly sign: 1 | -1; readonly orbital: number; readonly pts: readonly Point[] }
    | { readonly t: 'band'; readonly d: string; readonly edges: string; readonly sign: 1 | -1 }
    | { readonly t: 'node'; readonly d: string }
    | { readonly t: 'dot'; readonly at: Point }
  );

export interface Scene {
  /** Épaisseur des traits. */
  readonly line: number;
  readonly shapes: readonly Shape[];
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

export type Palette = Readonly<Record<string, string>>;
/** Contraste d'au moins 4,5 sur le fond correspondant. */
export const LIGHT: Palette = {
  O: '#c42a24', N: '#2a5bd0', S: '#7d6200', P: '#a84e0c', F: '#1f7540', Cl: '#1f7540', Br: '#93422a', I: '#7437a8', B: '#9c4b4a',
};
export const DARK: Palette = {
  O: '#ff7a70', N: '#8fb3ff', S: '#e6c34a', P: '#ffa25e', F: '#74d69a', Cl: '#74d69a', Br: '#f0a085', I: '#cfa0f5', B: '#f0a8a6',
};

// Chasses d'Arial, en millièmes de cadratin : la mise en page ne dépend ainsi d'aucun navigateur.
const WIDTH: Readonly<Record<string, number>> = {
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778,
  P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611, '+': 584, '−': 584,
  i: 222, l: 222, j: 222, f: 278, t: 278, r: 333, m: 833, w: 722, k: 500, c: 500, s: 500, v: 500, x: 500, y: 500, z: 500, '′': 187, '″': 355,
};
export const textWidth = (s: string, size: number) => ([...s].reduce((w, ch) => w + (WIDTH[ch] ?? 556), 0) / 1000) * size;

export const toScreen = (p: Point): Point => ({ x: p.x * BOND, y: -p.y * BOND });
export const toModel = (p: Point): Point => ({ x: p.x / BOND, y: -p.y / BOND });

interface Rect { x0: number; y0: number; x1: number; y1: number }

function labelFor(g: Graph, i: number, o: SceneOptions): boolean {
  if (o.mode !== 'skeletal') return true;
  const a = g.mol.atoms[i];
  if (a.el !== 'C' || a.charge || a.isotope || a.hydrogens !== null) return true;
  const nb = g.neighbors[i];
  if (!nb.length) return true;
  if (o.terminal && nb.length === 1) return true;
  if (nb.length !== 2) return false;
  // Un carbone au milieu de deux liaisons alignées serait invisible.
  const [p, q] = nb.map((n) => g.mol.atoms[n.atom]);
  const u = [p.x - a.x, p.y - a.y];
  const v = [q.x - a.x, q.y - a.y];
  const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1);
  return cos < -0.995 && g.mol.bonds[nb[0].bond].order === g.mol.bonds[nb[1].bond].order;
}

/** Compose le symbole d'un atome : isotope, élément, hydrogènes, charge. */
function layoutLabel(g: Graph, i: number, color: string | null, shapes: Shape[], S: Style, mode: FormulaMode): Rect[] {
  const a: Atom = g.mol.atoms[i];
  const c = toScreen(a);
  const size = S.font;
  const small = size * 0.7;
  const cap = size * 0.716;
  const rects: Rect[] = [];
  const base = c.y + cap / 2;
  const put = (text: string, x: number, y: number, s: number) => {
    shapes.push({ t: 'text', atom: a.id, at: { x, y }, text, size: s, color });
    rects.push({ x0: x, y0: y - s * 0.74, x1: x + textWidth(text, s), y1: y + s * 0.03 });
    return x + textWidth(text, s);
  };
  const name = written(a.el);
  const w = textWidth(name, size);
  const left = c.x - w / 2;
  let right = put(name, left, base, size);
  let start = left;
  if (a.isotope) {
    start -= textWidth(String(a.isotope), small) + 1;
    put(String(a.isotope), start, base - cap * 0.55, small);
  }
  // En formule développée, les hydrogènes sont dessinés à part, avec leur liaison.
  const h = mode === 'full' && g.neighbors[i].length + g.implicitH[i] > 0 ? 0 : g.implicitH[i];
  const charge = a.charge ? `${Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ''}${a.charge > 0 ? '+' : '−'}` : '';
  const dirs = g.neighbors[i].map((n) => {
    const p = toScreen(g.mol.atoms[n.atom]);
    const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
    return { x: (p.x - c.x) / d, y: (p.y - c.y) / d };
  });
  const clash = (x: number, y: number) => Math.max(-1, ...dirs.map((d) => d.x * x + d.y * y));
  if (h) {
    const hw = textWidth('H', size) + (h > 1 ? textWidth(String(h), small) : 0);
    // Droite de préférence, puis gauche, puis dessous ou dessus si les deux côtés sont pris.
    // En semi-développée, « CH₂ » s'écrit d'un seul tenant même entre deux liaisons.
    const side = clash(1, 0) < 0.6 ? 'r' : clash(-1, 0) < 0.6 ? 'l' : mode === 'semi' ? 'r' : clash(0, 1) <= clash(0, -1) ? 'b' : 't';
    const lone = !dirs.length && 'OSFClBrI'.includes(a.el) && !a.charge;
    if (side === 'r' && !lone) {
      right = put('H', right, base, size);
      if (h > 1) right = put(String(h), right, base + cap * 0.28, small);
    } else if (side === 'l' || lone) {
      const x = put('H', start - hw - 0.5, base, size);
      if (h > 1) put(String(h), x, base + cap * 0.28, small);
    } else {
      const y = side === 'b' ? base + size * 0.86 : base - size * 0.86;
      const x = put('H', c.x - textWidth('H', size) / 2, y, size);
      if (h > 1) put(String(h), x, y + cap * 0.28, small);
    }
  }
  // La charge passe à gauche si une liaison part vers le haut à droite.
  const chargeLeft = !h && !a.isotope && clash(0.87, -0.5) > 0.7 && clash(-0.87, -0.5) < 0.7;
  if (charge) put(charge, chargeLeft ? left - textWidth(charge, small) - 1 : right + 1, base - cap * 0.62, small);
  return rects;
}

/** Raccourcit [p, q] côté p pour ne pas toucher les rectangles donnés. */
function trim(p: Point, q: Point, rects: readonly Rect[], m: number): Point {
  let t = 0;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  for (const r of rects) {
    const [x0, x1, y0, y1] = [r.x0 - m, r.x1 + m, r.y0 - m, r.y1 + m];
    let a = 0;
    let b = 1;
    let miss = false;
    for (const [s, d, lo, hi] of [[p.x, dx, x0, x1], [p.y, dy, y0, y1]]) {
      if (Math.abs(d) < 1e-9) { if (s < lo || s > hi) miss = true; continue; }
      const u = (lo - s) / d;
      const v = (hi - s) / d;
      a = Math.max(a, Math.min(u, v));
      b = Math.min(b, Math.max(u, v));
    }
    if (!miss && a < b && a < 0.5 && b < 0.95) t = Math.max(t, b);
  }
  return { x: p.x + dx * t, y: p.y + dy * t };
}

/** Centre du plus petit cycle contenant la liaison, en préférant le plus insaturé. */
function ringCenter(g: Graph, bond: number): Point | null {
  const size = g.ringSize[bond];
  if (!size) return null;
  const [start, goal] = g.ends[bond];
  let best: { center: Point; doubles: number } | null = null;
  let visits = 0;
  const path = [start];
  const walk = (u: number, doubles: number) => {
    if (++visits > 4000) return;
    if (path.length === size) {
      if (u !== goal) return;
      if (!best || doubles > best.doubles) {
        const c = path.reduce((s, k) => ({ x: s.x + g.mol.atoms[k].x / size, y: s.y + g.mol.atoms[k].y / size }), { x: 0, y: 0 });
        best = { center: c, doubles };
      }
      return;
    }
    for (const n of g.neighbors[u]) {
      if (n.bond === bond || !g.ringBond[n.bond] || path.includes(n.atom)) continue;
      path.push(n.atom);
      walk(n.atom, doubles + (g.mol.bonds[n.bond].order === 2 ? 1 : 0));
      path.pop();
    }
  };
  if (size <= 12) walk(start, 0);
  return (best as { center: Point } | null)?.center ?? null;
}

/** Longueur des liaisons vers les hydrogènes dessinés, en longueurs de liaison. */
export const H_BOND = 0.72;

/** Directions (radians) des hydrogènes d'un atome en formule développée. */
export function hydrogenAngles(g: Graph, i: number): number[] {
  const count = g.implicitH[i];
  if (!count) return [];
  const a = g.mol.atoms[i];
  const tau = 2 * Math.PI;
  const around = g.neighbors[i]
    .map((n) => ({ angle: (Math.atan2(g.mol.atoms[n.atom].y - a.y, g.mol.atoms[n.atom].x - a.x) + tau) % tau, ring: g.ringBond[n.bond] }))
    .sort((p, q) => p.angle - q.angle);
  const used = around.map((x) => x.angle);
  // Atome isolé : l'eau coudée, l'ammoniac en trépied, le méthane en croix.
  if (!used.length) return Array.from({ length: count }, (_, k) => (count === 2 ? -Math.PI / 6 - (k * 2 * Math.PI) / 3 : -Math.PI / 2 + (k * tau) / count));
  const gaps = used.map((from, k) => {
    const next = (k + 1) % used.length;
    const size = used.length === 1 ? tau : (used[next] - from + tau) % tau;
    // L'intérieur d'un cycle reste libre tant qu'il y a de la place dehors.
    const inside = used.length > 1 && around[k].ring && around[next].ring && size < Math.PI;
    return { from, size, n: 0, weight: inside ? 0.4 : 1 };
  });
  const room = (x: (typeof gaps)[number]) => (x.weight * x.size) / (x.n + 2);
  for (let k = 0; k < count; k++) gaps.reduce((best, x) => (room(x) > room(best) + 1e-6 ? x : best)).n++;
  return gaps.flatMap((x) => Array.from({ length: x.n }, (_, k) => x.from + (x.size * (k + 1)) / (x.n + 1)));
}

export function buildScene(mol: Molecule, o: SceneOptions): Scene {
  const g = graphOf(mol);
  const S = styleFor(o.mode);
  const text: Shape[] = [];
  const shapes: Shape[] = [];
  if (mol.orbitals) {
    if (o.overlap !== false) for (const x of overlapsOf(mol)) if (x.kind !== 'none') for (const l of x.links) {
      if (l.sign) { const { band, edges } = bridge(l); shapes.push({ t: 'band', d: band, edges, sign: l.sign }); } else if (x.kind === 'antibonding') shapes.push({ t: 'node', d: node(l) });
    }
    for (const x of mol.orbitals) for (const l of lobesOf(mol, x)) shapes.push({ t: 'lobe', d: l.d, sign: l.sign, orbital: x.id, pts: cover(l.discs) });
    for (const x of mol.orbitals) {
      const p = electronSpot(mol, x);
      if (p) for (const dx of x.electrons === 2 ? [-3.8, 3.8] : [0]) shapes.push({ t: 'dot', at: { x: p.x + dx, y: p.y } });
    }
  }
  const tint = (el: string) => o.color?.[el] ?? null;
  const rects = mol.atoms.map((a, i) => (labelFor(g, i, o) ? layoutLabel(g, i, tint(a.el), text, S, o.mode) : []));

  mol.bonds.forEach((b, k) => {
    const [i, j] = g.ends[k];
    const own = { bond: b.id };
    const P = toScreen(mol.atoms[i]);
    const Q = toScreen(mol.atoms[j]);
    const len = Math.hypot(Q.x - P.x, Q.y - P.y);
    if (len < 1) return;
    const ux = (Q.x - P.x) / len;
    const uy = (Q.y - P.y) / len;
    const nx = -uy;
    const ny = ux;
    const c1 = rects[i].length ? tint(mol.atoms[i].el) : null;
    const c2 = rects[j].length ? tint(mol.atoms[j].el) : null;
    const shifted = (p: Point, s: number, along = 0): Point => ({ x: p.x + nx * s + ux * along, y: p.y + ny * s + uy * along });
    const stroke = (s: number, inset1 = 0, inset2 = 0) => {
      const p = shifted(P, s, inset1);
      const q = shifted(Q, s, -inset2);
      shapes.push({ t: 'line', ...own, p: trim(p, q, rects[i], S.margin), q: trim(q, p, rects[j], S.margin), c1, c2 });
    };
    if (b.order === 1 && b.stereo !== 'none') {
      const p = trim(P, Q, rects[i], S.margin);
      const q = trim(Q, P, rects[j], S.margin);
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      const w = S.wedge;
      if (b.stereo === 'up') {
        const h = S.line / 2;
        shapes.push({
          t: 'poly', ...own,
          pts: [shifted(p, h * 0.6), shifted(q, w), shifted(q, -w), shifted(p, -h * 0.6)],
        });
      } else if (b.stereo === 'down') {
        const n = Math.max(4, Math.round(l / (2.5 * S.line)));
        for (let s = 0; s <= n; s++) {
          const f = s / n;
          const m = { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f };
          const half = 0.35 * S.line + (w - 0.35 * S.line) * f;
          shapes.push({ t: 'line', ...own, p: shifted(m, half), q: shifted(m, -half), c1: null, c2: null });
        }
      } else {
        const n = Math.max(4, 2 * Math.round(l / 11));
        const f = (x: number) => x.toFixed(2);
        let d = `M${f(p.x)} ${f(p.y)}`;
        for (let s = 0; s < n; s++) {
          const mid = shifted(p, s % 2 ? -w : w, (l * (s + 0.5)) / n);
          const end = shifted(p, 0, (l * (s + 1)) / n);
          d += `Q${f(mid.x)} ${f(mid.y)} ${f(end.x)} ${f(end.y)}`;
        }
        shapes.push({ t: 'path', ...own, d });
      }
      return;
    }
    if (b.order === 1) return stroke(0);
    const gap = S.gap;
    if (b.order === 3) {
      stroke(0);
      stroke(gap * 0.85);
      stroke(-gap * 0.85);
      return;
    }
    if (b.stereo === 'either') {
      // Double liaison de géométrie inconnue : traits croisés.
      const p = trim(P, Q, rects[i], S.margin);
      const q = trim(Q, P, rects[j], S.margin);
      shapes.push({ t: 'line', ...own, p: shifted(p, gap / 2), q: shifted(q, -gap / 2), c1, c2 });
      shapes.push({ t: 'line', ...own, p: shifted(p, -gap / 2), q: shifted(q, gap / 2), c1, c2 });
      return;
    }
    const center = ringCenter(g, k);
    const others = (e: number) => g.neighbors[e].filter((n) => n.bond !== k);
    let side = 0;
    if (center) {
      const c = toScreen(center);
      side = (c.x - P.x) * nx + (c.y - P.y) * ny > 0 ? 1 : -1;
    } else if (others(i).length && others(j).length) {
      let s = 0;
      for (const [e, base] of [[i, P], [j, Q]] as const) {
        for (const n of others(e)) {
          const r = toScreen(mol.atoms[n.atom]);
          s += Math.sign(Math.round(((r.x - base.x) * nx + (r.y - base.y) * ny) * 100));
        }
      }
      side = s === 0 ? 1 : Math.sign(s);
      if (rects[i].length && rects[j].length) side = 0;
    }
    if (!side) {
      stroke(gap / 2);
      stroke(-gap / 2);
      return;
    }
    stroke(0);
    // Le trait intérieur recule là où une autre liaison part du même côté.
    const inset = (e: number, base: Point) =>
      others(e).some((n) => {
        const r = toScreen(mol.atoms[n.atom]);
        return ((r.x - base.x) * nx + (r.y - base.y) * ny) * side > 2;
      }) ? gap * 0.62 : 0;
    stroke(side * gap, rects[i].length ? 0 : inset(i, P), rects[j].length ? 0 : inset(j, Q));
  });

  if (o.mode === 'full') {
    mol.atoms.forEach((a, i) => {
      const c = toScreen(a);
      for (const angle of hydrogenAngles(g, i)) {
        const q = { x: c.x + H_BOND * BOND * Math.cos(angle), y: c.y - H_BOND * BOND * Math.sin(angle) };
        const w = textWidth('H', S.font);
        const cap = S.font * 0.716;
        const r: Rect = { x0: q.x - w / 2, y0: q.y - cap / 2, x1: q.x + w / 2, y1: q.y + cap / 2 };
        shapes.push({ t: 'line', atom: a.id, p: trim(c, q, rects[i], S.margin), q: trim(q, c, [r], S.margin), c1: null, c2: null });
        text.push({ t: 'text', atom: a.id, at: { x: r.x0, y: r.y1 }, text: 'H', size: S.font, color: null });
      }
    });
  }
  shapes.push(...text);
  return { line: S.line, shapes, box: boxOf(shapes, mol) };
}

function boxOf(shapes: readonly Shape[], mol: Molecule): Scene['box'] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  };
  for (const s of shapes) {
    if (s.t === 'line') { add(s.p.x, s.p.y); add(s.q.x, s.q.y); }
    else if (s.t === 'poly' || s.t === 'lobe') s.pts.forEach((p) => add(p.x, p.y));
    else if (s.t === 'text') { add(s.at.x, s.at.y - s.size * 0.8); add(s.at.x + textWidth(s.text, s.size), s.at.y + s.size * 0.22); }
  }
  for (const a of mol.atoms) { const p = toScreen(a); add(p.x, p.y); }
  return x1 < x0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Position libre pour une étiquette (R/S, Z/E, priorité) près d'un atome ou d'une liaison. */
export function tagPosition(mol: Molecule, target: { atom: number } | { bond: number }, reach = 0.5, mode: FormulaMode = 'skeletal'): Point {
  const g = graphOf(mol);
  if ('bond' in target) {
    const [i, j] = g.ends[target.bond];
    const [a, b] = [mol.atoms[i], mol.atoms[j]];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const n = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const at = (s: number) => ({ x: mid.x + s * n.x * reach, y: mid.y + s * n.y * reach });
    const free = (p: Point) => Math.min(9, ...mol.atoms.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
    return toScreen(free(at(1)) >= free(at(-1)) ? at(1) : at(-1));
  }
  const c = mol.atoms[target.atom];
  let best = { x: c.x, y: c.y + reach };
  let score = -Infinity;
  // En développée, les hydrogènes dessinés prennent aussi de la place.
  const drawn = mode === 'full' ? hydrogenAngles(g, target.atom) : [];
  for (let k = 0; k < 24; k++) {
    const t = (k * Math.PI) / 12;
    const p = { x: c.x + reach * Math.cos(t), y: c.y + reach * Math.sin(t) };
    let s = 9;
    for (const n of g.neighbors[target.atom]) {
      const q = mol.atoms[n.atom];
      const cos = ((q.x - c.x) * Math.cos(t) + (q.y - c.y) * Math.sin(t)) / (Math.hypot(q.x - c.x, q.y - c.y) || 1);
      s = Math.min(s, Math.acos(Math.max(-1, Math.min(1, cos))));
    }
    for (const a of drawn) s = Math.min(s, Math.acos(Math.max(-1, Math.min(1, Math.cos(a - t)))));
    for (const q of mol.atoms) if (q !== c) s = Math.min(s, 1.6 * Math.hypot(q.x - p.x, q.y - p.y));
    if (s > score + 1e-6) [score, best] = [s, p];
  }
  return toScreen(best);
}

// ---------------------------------------------------------------- export

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n2 = (x: number) => String(Math.round(x * 100) / 100);

/** Orbitales dans un fichier : bleu et orange, ou gris et blanc pour une impression en noir. */
export function orbitalSvg(s: Shape, color: boolean): string | null {
  const [plus, minus] = color ? [{ fill: '#3b78c9', o: 0.42, ink: '#1f4f91' }, { fill: '#e98a3a', o: 0.38, ink: '#a4540f' }] : [{ fill: '#000000', o: 0.38, ink: '#000000' }, { fill: '#ffffff', o: 0.75, ink: '#000000' }];
  if (s.t === 'lobe') { const c = s.sign > 0 ? plus : minus; return `<path d="${s.d}" fill="${c.fill}" fill-opacity="${c.o}" stroke="${c.ink}" stroke-width="1.2"/>`; }
  if (s.t === 'band') { const c = s.sign > 0 ? plus : minus; return `<path d="${s.d}" fill="${c.fill}" fill-opacity="${n2(c.o * 0.45)}"/><path d="${s.edges}" fill="none" stroke="${c.ink}" stroke-width="1.2" stroke-dasharray="3 3.5"/>`; }
  if (s.t === 'node') return `<path d="${s.d}" fill="none" stroke="${color ? '#b3261e' : '#000000'}" stroke-width="1.6" stroke-dasharray="4 3.5"/>`;
  return s.t === 'dot' ? `<circle cx="${n2(s.at.x)}" cy="${n2(s.at.y)}" r="2.2" fill="#000000"/>` : null;
}

export interface ExportOptions extends SceneOptions {
  readonly background: string | null;
  readonly tags: ReadonlyArray<{ readonly text: string; readonly at: Point; readonly color: string }>;
}

/** Document SVG autonome, sans police ni ressource externe. */
export function toSvg(mol: Molecule, o: ExportOptions): { svg: string; width: number; height: number } {
  const { shapes, box, line } = buildScene(mol, o);
  const f = LETTER_SCALE[o.mode];
  const pad = 8 * f;
  let { x: x0, y: y0 } = box;
  let x1 = x0 + box.w;
  let y1 = y0 + box.h;
  for (const t of o.tags) {
    x0 = Math.min(x0, t.at.x - 12 * f); x1 = Math.max(x1, t.at.x + 12 * f);
    y0 = Math.min(y0, t.at.y - 10 * f); y1 = Math.max(y1, t.at.y + 10 * f);
  }
  // Les lettres gardent la même taille à l'impression dans les trois écritures.
  const [w, h] = [x1 - x0 + 2 * pad, y1 - y0 + 2 * pad];
  const width = Math.ceil(w / f);
  const height = Math.ceil(h / f);
  const ink = '#000000';
  const out: string[] = [];
  for (const s of shapes) {
    if (s.t === 'line') {
      const seg = (p: Point, q: Point, c: string) =>
        `<line x1="${n2(p.x)}" y1="${n2(p.y)}" x2="${n2(q.x)}" y2="${n2(q.y)}" stroke="${c}"/>`;
      if (s.c1 === s.c2) out.push(seg(s.p, s.q, s.c1 ?? ink));
      else {
        const m = { x: (s.p.x + s.q.x) / 2, y: (s.p.y + s.q.y) / 2 };
        out.push(seg(s.p, m, s.c1 ?? ink), seg(m, s.q, s.c2 ?? ink));
      }
    } else if (s.t === 'poly') {
      out.push(`<polygon points="${s.pts.map((p) => `${n2(p.x)},${n2(p.y)}`).join(' ')}" fill="${ink}"/>`);
    } else if (s.t === 'path') {
      out.push(`<path d="${s.d}" fill="none" stroke="${ink}"/>`);
    } else if (s.t !== 'text') out.push(orbitalSvg(s, !!o.color) ?? '');
    else {
      out.push(`<text x="${n2(s.at.x)}" y="${n2(s.at.y)}" font-size="${n2(s.size)}" fill="${s.color ?? ink}">${esc(s.text)}</text>`);
    }
  }
  for (const t of o.tags) {
    out.push(`<text x="${n2(t.at.x)}" y="${n2(t.at.y + 5.5 * f)}" font-size="${n2(16 * f)}" font-style="italic" text-anchor="middle" fill="${t.color}">${esc(t.text)}</text>`);
  }
  const bg = o.background ? `<rect x="${n2(x0 - pad)}" y="${n2(y0 - pad)}" width="${n2(w)}" height="${n2(h)}" fill="${o.background}"/>` : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${n2(x0 - pad)} ${n2(y0 - pad)} ${n2(w)} ${n2(h)}">` +
    `${bg}<g font-family="${esc(LABEL_FONT)}" stroke-width="${n2(line)}" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</g></svg>`;
  return { svg, width, height };
}
