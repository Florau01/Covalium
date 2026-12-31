// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Arrow, freeElectrons, landing } from '../core/mechanism';
import { bondBetween, graphOf, type Molecule } from '../core/molecule';
import { written } from '../core/generic';
import type { Point } from './geometry';
import { angleOf as angleOfOrbital, electronSpot } from './orbitals';
import { BOND, type Scene, textWidth, toScreen } from './scene';

const angleOf = (p: Point, q: Point) => Math.atan2(q.y - p.y, q.x - p.x);
const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const dir = (a: number): Point => ({ x: Math.cos(a), y: Math.sin(a) });
const go = (p: Point, u: Point, d: number): Point => ({ x: p.x + u.x * d, y: p.y + u.y * d });
const gapTo = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- lettres

interface Box { readonly atom: number | undefined; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
type Text = Extract<Scene['shapes'][number], { t: 'text' }>;
const boxOf = (s: Text): Box => ({ atom: s.atom, x0: s.at.x, y0: s.at.y - s.size * 0.72, x1: s.at.x + textWidth(s.text, s.size), y1: s.at.y });
const toBox = (p: Point, b: Box) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1));
/** Symbole d'un atome : demi-largeur et demi-hauteur de la lettre, sans ses blancs, et rondeur de ses coins. */
interface Glyph { readonly w: number; readonly h: number; readonly p: number }
const glyphOf = (s: Text): Glyph => ({ w: textWidth(s.text, s.size) / 2 - 1.2, h: s.size * 0.36, p: /^[OCSGQ]$/.test(s.text) ? 2 : 4 });
/** Distance du centre au bord de la lettre dans une direction. */
const radius = ({ w, h, p }: Glyph, a: number) => (Math.abs(Math.cos(a) / w) ** p + Math.abs(Math.sin(a) / h) ** p) ** (-1 / p);
/** Distance du centre à la droite qui touche la lettre, perpendiculaire à une direction. */
const support = ({ w, h, p }: Glyph, a: number) => { const q = p / (p - 1); return (Math.abs(w * Math.cos(a)) ** q + Math.abs(h * Math.sin(a)) ** q) ** (1 / q); };
const BARE: Glyph = { w: 2.5, h: 2.5, p: 2 };

// ---------------------------------------------------------------- doublets

/** Doublet (tiret) ou électron seul (point), à l'écran. */
export interface Lone { readonly atom: number; readonly at: Point; readonly angle: number; readonly pair: boolean; /** Déjà dessiné dans une orbitale. */ readonly inside?: true }
const HALF = 6;
/** Extrémités du tiret d'un doublet. */
export const dash = (l: Lone): [Point, Point] => { const u = dir(l.angle + Math.PI / 2); return [go(l.at, u, -HALF), go(l.at, u, HALF)]; };
/** Les deux points d'un doublet, dans l'écriture de Lewis à points. */
export const dots = (l: Lone): readonly [Point, Point] => { const u = dir(l.angle + Math.PI / 2); return [go(l.at, u, -3.6), go(l.at, u, 3.6)]; };

/**
 * Place les électrons non liants comme le veut VSEPR dans le plan : doublets et liaisons se repoussent tous,
 * et l'on garde la disposition la plus écartée. Les H, la charge et les voisins gardent leur place.
 */
export function loneMarks(mol: Molecule, scene: Scene): Lone[] {
  const g = graphOf(mol);
  const free = freeElectrons(mol);
  const texts = scene.shapes.filter((s): s is Text => s.t === 'text');
  const boxes = texts.map(boxOf);
  const spots = mol.atoms.map(toScreen);
  const out: Lone[] = [];
  const spotted = new Map<number, number>();
  for (const o of mol.orbitals ?? []) {
    const p = electronSpot(mol, o);
    if (!p) continue;
    spotted.set(o.atoms[0], (spotted.get(o.atoms[0]) ?? 0) + o.electrons);
    out.push({ atom: o.atoms[0], at: p, angle: -angleOfOrbital(mol, o), pair: o.electrons === 2, inside: true });
  }
  mol.atoms.forEach((a, i) => {
    // Les électrons placés dans une orbitale ne se dessinent pas deux fois.
    const n = Math.max(0, (free[i] ?? 0) - (spotted.get(a.id) ?? 0));
    // Un métal garde ses électrons d dans l'ombre : ils ne servent pas aux flèches.
    if (!n || n > 8) return;
    const c = spots[i];
    const own = texts.findIndex((s) => s.atom === a.id && s.text === written(a.el));
    const glyph = own < 0 ? BARE : glyphOf(texts[own]);
    const place = (angle: number) => go(c, dir(angle), support(glyph, angle) + (own < 0 ? 5.5 : 4.6));
    // La charge s'écartera s'il le faut : elle ne dérange pas les doublets de son atome.
    const near = boxes.filter((b, k) => k !== own && toBox(c, b) < BOND && !(b.atom === a.id && isCharge(texts[k])));
    const mine = near.filter((b) => b.atom === a.id);
    const bonds = g.neighbors[i].map((x) => angleOf(c, spots[x.atom]));
    // Une orbitale dessinée occupe sa place, comme une liaison.
    for (const o of mol.orbitals ?? []) if (o.atoms.length === 1 && o.atoms[0] === a.id && (o.kind === 'p' || o.kind.startsWith('sp'))) { const w = -angleOfOrbital(mol, o); bonds.push(w); if (o.kind === 'p') bonds.push(w + Math.PI); }
    const others = g.ends.filter(([p, q]) => p !== i && q !== i && segment(c, spots[p], spots[q]) < BOND * 0.8);
    // Les places suivent la liaison ; à côté de H écrits, elles restent droites comme les lettres.
    const upright = mine.length > 0 || !bonds.length;
    const base = upright ? 0 : bonds[0];
    const count = Math.ceil(n / 2);
    const slots = Array.from({ length: 24 }, (_, k) => {
      const angle = base + k * 15 * DEG;
      const at = place(angle);
      const u = dir(angle + Math.PI / 2);
      const tips = [at, go(at, u, -HALF), go(at, u, HALF)];
      let cost = bonds.reduce((s, b) => s + 1 / Math.max(0.2, Math.abs(turn(angle, b))) ** 2, 0);
      for (const b of near) { const d = Math.min(...tips.map((t) => toBox(t, b))); if (d < 3.4) cost += (b.atom === a.id ? 12 : 6) * (3.4 - d); }
      for (const [p, q] of others) { const d = Math.min(...tips.map((t) => segment(t, spots[p], spots[q]))); if (d < 5) cost += 5 - d; }
      if (upright && k % 6) cost += 0.12;
      return { angle, at, cost };
    });
    let best: readonly number[] = []; let low = Infinity;
    const pick = (chosen: readonly number[], from: number, cost: number): void => {
      if (cost >= low) return;
      if (chosen.length === count) { best = chosen; low = cost - 1e-6; return; }
      for (let k = from; k <= 24 - (count - chosen.length); k++) {
        const push = chosen.reduce((s, x) => s + 1 / (Math.min(k - x, 24 - k + x) * 15 * DEG) ** 2, 0);
        pick([...chosen, k], k + 1, cost + slots[k].cost + push);
      }
    };
    pick([], 0, 0);
    best.forEach((k, x) => out.push({ atom: a.id, at: slots[k].at, angle: slots[k].angle, pair: x < Math.floor(n / 2) }));
  });
  return out;
}

const isCharge = (s: Text) => /^\d*[+−]$/.test(s.text);
/** Écarte les charges que touche un doublet du même atome. */
export function clearCharges(scene: Scene, lone: readonly Lone[]): Scene {
  let moved = false;
  const shapes = scene.shapes.map((s) => {
    if (s.t !== 'text' || !isCharge(s)) return s;
    const mine = lone.filter((l) => l.atom === s.atom);
    const el = scene.shapes.find((x) => x.t === 'text' && x.atom === s.atom) as Text;
    const away = s.at.x < el.at.x ? -1 : 1;
    const clash = (at: Point) => { const b = boxOf({ ...s, at }); return mine.some((l) => dash(l).concat(l.at).some((p) => toBox(p, b) < 3)); };
    for (const [x, y] of [[0, 0], [2, -4], [5, -4], [8, -2], [8, -6], [11, -5]]) {
      const at = { x: s.at.x + away * x, y: s.at.y + y };
      if (clash(at)) continue;
      if (x) moved = true;
      return x ? { ...s, at } : s;
    }
    return s;
  });
  return moved ? { ...scene, shapes, box: { ...scene.box, x: scene.box.x - 11, w: scene.box.w + 22, y: scene.box.y - 6, h: scene.box.h + 6 } } : scene;
}

// ---------------------------------------------------------------- flèches courbes

export interface Curve {
  readonly id: number; readonly d: string; readonly head: string; readonly mid: Point; readonly points: readonly Point[];
  /** Hauteur de l'arc en son milieu, en longueurs de liaison ; son signe donne le côté. */
  readonly bend: number;
}
const f1 = (x: number) => x.toFixed(1);
const HEAD = 10;
const cross = (u: Point, v: Point) => u.x * v.y - u.y * v.x;

/** Un tracé possible : il part de `p` dans la direction `u` et arrive en `q` dans la direction `v`. */
interface Path { readonly p: Point; readonly u: Point; readonly q: Point; readonly v: Point; readonly h: number; readonly g: number }
const bezier = ({ p, u, q, v, h, g }: Path, t: number): Point => {
  const s = 1 - t; const [a, b, c, d] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  return { x: (a + b) * p.x + b * h * u.x + (c + d) * q.x - c * g * v.x, y: (a + b) * p.y + b * h * u.y + (c + d) * q.y - c * g * v.y };
};
function draw(id: number, w: Path, half: boolean): Curve {
  const { p, u, q, v, h, g } = w;
  const points = Array.from({ length: 17 }, (_, k) => bezier(w, k / 16));
  const side = { x: -v.y, y: v.x };
  const barb = (s: number) => go(go(q, v, -HEAD), side, s * 3.9);
  const notch = go(q, v, -HEAD * 0.72);
  const chord = { x: q.x - p.x, y: q.y - p.y };
  const l = Math.hypot(chord.x, chord.y) || 1;
  const mid = points[8];
  const height = cross(chord, { x: mid.x - p.x, y: mid.y - p.y }) / l;
  // Hameçon : la demi-pointe est du côté bombé.
  const head = half ? [q, barb(height > 0 ? 1 : -1), notch] : [q, barb(1), notch, barb(-1)];
  const [a, b] = [go(p, u, h), go(q, v, -Math.max(g, HEAD))];
  const end = go(q, v, -HEAD * 0.6);
  return {
    id, points, mid, bend: height / BOND, d: `M${f1(p.x)} ${f1(p.y)}C${f1(a.x)} ${f1(a.y)} ${f1(b.x)} ${f1(b.y)} ${f1(end.x)} ${f1(end.y)}`,
    head: `M${head.map((x) => `${f1(x.x)} ${f1(x.y)}`).join('L')}Z`,
  };
}

function segment(p: Point, a: Point, b: Point): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
}

/** Toutes les flèches d'une étape : elles partent des électrons et pointent sur leur cible, par l'arc le plus dégagé. */
export function arrowCurves(mol: Molecule, scene: Scene, lone: readonly Lone[], arrows: readonly Arrow[]): Curve[] {
  const g = graphOf(mol);
  const spots = mol.atoms.map(toScreen);
  const texts = scene.shapes.filter((s): s is Text => s.t === 'text');
  const boxes = texts.map(boxOf);
  const glyphs = mol.atoms.map((a) => { const s = texts.find((t) => t.atom === a.id && t.text === written(a.el)); return s ? glyphOf(s) : null; });
  const at = (id: number) => g.atomIndex.get(id)!;
  const lines = scene.shapes.flatMap((s) => (s.t === 'line' && s.bond !== undefined ? [s] : []));
  /** Place où une flèche touche une liaison, d'un côté : au milieu, juste après le dernier trait. */
  const onBond = (i: number, j: number, side: number): readonly [Point, Point] => {
    const [p, q] = [spots[i], spots[j]];
    const l = gapTo(p, q) || 1;
    const n = { x: (-(q.y - p.y) / l) * side, y: ((q.x - p.x) / l) * side };
    const id = bondBetween(mol, mol.atoms[i].id, mol.atoms[j].id)?.id;
    const own = lines.filter((s) => s.bond === id);
    const m0 = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    // Le milieu du trait visible, pas de la liaison : une lettre large en cache une partie.
    const seen = own.reduce<{ p: Point; q: Point } | null>((b, s) => (!b || gapTo(s.p, s.q) > gapTo(b.p, b.q) ? s : b), null);
    const e = { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
    const slide = seen ? ((seen.p.x + seen.q.x) / 2 - m0.x) * e.x + ((seen.p.y + seen.q.y) / 2 - m0.y) * e.y : 0;
    const far = Math.max(0, ...own.map((s) => ((s.p.x + s.q.x) / 2 - m0.x) * n.x + ((s.p.y + s.q.y) / 2 - m0.y) * n.y));
    return [go(go(m0, e, slide), n, far + 3.2), n];
  };
  const out: Curve[] = [];
  for (const a of arrows) {
    const end = landing(mol, a);
    if (!end || ![...a.from, ...a.to].every((id) => g.atomIndex.has(id))) continue;
    // Départs : les doublets de l'atome, ou les deux côtés de la liaison.
    const starts: { p: Point; a: number; lone?: Lone }[] = [];
    if (a.from.length === 2) for (const s of [1, -1]) { const [p, n] = onBond(at(a.from[0]), at(a.from[1]), s); starts.push({ p, a: Math.atan2(n.y, n.x) }); }
    else {
      const mine = lone.filter((x) => x.atom === a.from[0]); const right = mine.filter((x) => x.pair !== a.half);
      const held = right.filter((x) => x.inside);
      // Une orbitale dessinée avec ses électrons dit d'où part le doublet.
      for (const x of held.length ? held : right.length ? right : mine) starts.push({ p: go(x.at, dir(x.angle), 4), a: x.angle, lone: x });
      const i = at(a.from[0]);
      if (!starts.length) for (let k = 0; k < 12; k++) { const w = k * 30 * DEG; starts.push({ p: go(spots[i], dir(w), radius(glyphs[i] ?? BARE, w) + 4), a: w }); }
    }
    // Arrivées : tout autour de l'atome visé, ou contre la liaison qui se renforce.
    const goals: { q: Point; v: number; cost: number }[] = [];
    const known = 'pair' in end && bondBetween(mol, end.pair[0], end.pair[1]);
    if (known) for (const s of [1, -1]) { const [q, n] = onBond(at(end.pair[0]), at(end.pair[1]), s); for (const t of [-30, -15, 0, 15, 30]) goals.push({ q: go(q, n, 1), v: Math.atan2(-n.y, -n.x) + t * DEG, cost: Math.abs(t) * 0.004 }); }
    else {
      const id = 'atom' in end ? end.atom : end.pair.find((x) => !a.from.includes(x)) ?? end.pair[1];
      const i = at(id);
      const rays = g.neighbors[i].map((x) => angleOf(spots[i], spots[x.atom]));
      for (let k = 0; k < 24; k++) {
        const w = k * 15 * DEG;
        const q = go(spots[i], dir(w), radius(glyphs[i] ?? BARE, w) + (glyphs[i] ? 3.6 : 2.6));
        let cost = 0;
        for (const r of rays) { const d = Math.abs(turn(w, r)) / DEG; if (d < 45) cost += ((45 - d) / 45) * 1.2; }
        for (const b of boxes) { const d = toBox(q, b); if ((b.atom !== id || b.x0 > spots[i].x || b.x1 < spots[i].x) && d < 4) cost += (4 - d) * 0.5; }
        for (const e of lone) { const d = Math.min(...dash(e).map((t) => gapTo(q, t)), gapTo(q, e.at)); if (d < 7) cost += (7 - d) * 0.14; }
        goals.push({ q, v: w + Math.PI, cost });
      }
    }
    const wanted = a.bend === null ? null : Math.max(0.08, Math.abs(a.bend)) * BOND;
    const tries: { w: Path; cost: number; lone?: Lone }[] = [];
    for (const loose of [false, true]) {
      for (const s of starts) for (const tilt of a.from.length === 2 ? [-45, -30, -15, 0, 15, 30, 45] : [-60, -40, -20, 0, 20, 40, 60]) {
        const u = dir(s.a + tilt * DEG);
        for (const e of goals) {
          const v = dir(e.v);
          const c = { x: e.q.x - s.p.x, y: e.q.y - s.p.y };
          const l = Math.hypot(c.x, c.y);
          if (l < 5) continue;
          const [t0, t1] = [turn(Math.atan2(c.y, c.x), s.a + tilt * DEG), turn(e.v, Math.atan2(c.y, c.x))];
          // Toujours un seul arc, jamais un S.
          if (t0 * t1 <= 0 || Math.abs(t0) > 140 * DEG || Math.abs(t1) > 140 * DEG) { if (!loose) continue; }
          const side = -Math.sign(t0 + t1);
          if (a.bend !== null && side !== Math.sign(a.bend || 1) && !loose) continue;
          const total = Math.abs(t0) + Math.abs(t1);
          // Longueur des tangentes d'un arc de cercle qui tourne d'autant.
          const round = (l * (2 / 3) * Math.tan(Math.min(total, 250 * DEG) / 4)) / Math.max(0.35, Math.sin(Math.min(total, 250 * DEG) / 2));
          // Une tangente ne dépasse pas l'endroit où elle croise l'autre : l'arc reste bombé d'un seul côté.
          const apex = total < 175 * DEG && t0 * t1 > 0 ? l / Math.sin(total) : Infinity;
          const [most, last] = [0.92 * apex * Math.sin(Math.abs(t1)), 0.92 * apex * Math.sin(Math.abs(t0))];
          const rise = (h: number, g: number) => 0.375 * (Math.abs(cross(c, u)) * h + Math.abs(cross(c, v)) * g) / l;
          const ideal = known ? 110 : l < BOND * 0.8 ? 175 : l < BOND * 1.6 ? 130 : 105;
          const base = Math.abs(tilt) * 0.007 + e.cost + (l / BOND) * 0.4 + Math.abs(Math.abs(t0) - Math.abs(t1)) * 0.4 + (Math.abs(total / DEG - ideal) / 100) * 0.4 + (loose && t0 * t1 <= 0 ? 3 : 0);
          if (wanted !== null) {
            const h0 = Math.min(wanted / Math.max(0.05, rise(1, 1)), 5 * BOND);
            const [h, g] = [Math.min(h0, most), Math.min(h0, last)];
            tries.push({ w: { p: s.p, u, q: e.q, v, h, g }, cost: base * 0.5 + Math.abs(rise(h, g) - wanted) * 0.2 + Math.abs(Math.log((h0 + 1) / (round + 1))) * 0.8, lone: s.lone });
          } else for (const k of [1, 1.3, 1.7]) {
            const [h, g] = [Math.min(round * k, most), Math.min(round * k, last)];
            const high = rise(h, g);
            tries.push({ w: { p: s.p, u, q: e.q, v, h, g }, cost: base + (k - 1) * 0.25 + Math.max(0, 11 - high) * 0.09 + Math.max(0, high - BOND * 1.1) * 0.03 + Math.max(0, 17 - Math.min(h, g)) * 0.05, lone: s.lone });
          }
        }
      }
      if (tries.length) break;
    }
    tries.sort((x, y) => x.cost - y.cost);
    const from = new Set(a.from);
    let best: Path | null = null; let low = Infinity;
    for (const x of tries) {
      if (x.cost >= low) break;
      let cost = x.cost;
      if (wanted === null) for (let t = 0.5; t < 14 && cost < low; t++) {
        const p = bezier(x.w, t / 14);
        for (const b of boxes) { const d = toBox(p, b); if (d < 5) cost += (5 - d) * 0.16; }
        for (const e of lone) if (e !== x.lone) { const [q, r] = dash(e); const d = segment(p, q, r); if (d < 5) cost += (5 - d) * 0.09; }
        for (const o of out) for (const q of o.points) { const d = gapTo(p, q); if (d < 7) cost += (7 - d) * 0.03; }
        g.ends.forEach(([i, j]) => { const d = segment(p, spots[i], spots[j]); if (d < 6 && !(t < 4 && from.has(mol.atoms[i].id) && from.has(mol.atoms[j].id))) cost += (6 - d) * 0.05; });
        // Longer un cycle par l'intérieur ou passer sur un sommet se lit mal.
        spots.forEach((q, i) => { if (!glyphs[i]) { const d = gapTo(p, q); if (d < 9 && t < 12) cost += (9 - d) * 0.05; } });
      }
      if (cost < low) { low = cost; best = x.w; }
    }
    if (best) out.push(draw(a.id, best, a.half));
  }
  return out;
}
