// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Mechanism, Step } from '../core/mechanism';
import { bondBetween, graphOf, type Molecule, moveAtoms, subset } from '../core/molecule';
import { relax } from '../core/relax';
import { arrowCurves, clearCharges, type Curve, dash, dots, type Lone, loneMarks } from './arrows';
import { fragmentOf } from './edit';
import { bestDirection, type Point } from './geometry';
import { BOND, buildScene, LABEL_FONT, orbitalSvg, type Palette, type Scene } from './scene';

const TAU = 2 * Math.PI;
const angleOf = (p: Point, q: Point) => Math.atan2(q.y - p.y, q.x - p.x);
const wrapTurn = (a: number) => ((a % TAU) + TAU) % TAU;

// ---------------------------------------------------------------- mise en place après une étape

/** Composantes connexes, dans l'ordre des atomes. */
export function fragments(mol: Molecule): Set<number>[] {
  const out: Set<number>[] = [];
  const seen = new Set<number>();
  for (const a of mol.atoms) if (!seen.has(a.id)) { const f = fragmentOf(mol, a.id); f.forEach((x) => seen.add(x)); out.push(f); }
  return out;
}
const at = (m: Molecule, id: number) => m.atoms.find((a) => a.id === id)!;
const turnAbout = (m: Molecule, ids: ReadonlySet<number>, c: Point, a: number) =>
  moveAtoms(m, (p) => ({ x: c.x + (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a), y: c.y + (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a) }), ids);

/** Range les molécules d'une étape côte à côte, dans leur ordre de gauche à droite. */
export function lineUp(mol: Molecule, gap = 1): Molecule {
  const list = fragments(mol).map((ids) => {
    const { box } = buildScene(subset(mol, ids), { color: null, terminal: false, mode: 'skeletal' });
    return { ids, x: box.x / BOND, y: -box.y / BOND, w: box.w / BOND, h: box.h / BOND };
  }).sort((p, q) => p.x + p.w / 2 - (q.x + q.w / 2));
  if (list.length < 2) return mol;
  let x = 0;
  let out = mol;
  for (const f of list) {
    const [dx, dy] = [x - f.x, -(f.y - f.h / 2)];
    out = moveAtoms(out, (p) => ({ x: p.x + dx, y: p.y + dy }), f.ids);
    x += f.w + gap;
  }
  return out;
}

/** Redessine proprement le résultat d'une étape : seul ce qui a changé bouge. */
export function settle(before: Molecule, after: Molecule, touched: ReadonlySet<number>): Molecule {
  const fresh = after.bonds.filter((b) => !bondBetween(before, b.a, b.b));
  const cut = before.bonds.some((b) => !bondBetween(after, b.a, b.b));
  let m: Molecule = { ...after, bonds: after.bonds.filter((b) => !fresh.includes(b)) };
  // Deux molécules qui se lient : la plus petite vient se placer au bout de l'autre.
  for (const b of fresh) {
    const [A, B] = [fragmentOf(m, b.a), fragmentOf(m, b.b)];
    // Deux liaisons à la fois entre les mêmes molécules : un cycle se ferme, le dessin est déjà en place.
    const twin = fresh.some((x) => x !== b && ((A.has(x.a) && B.has(x.b)) || (A.has(x.b) && B.has(x.a))));
    if (!A.has(b.b) && !twin) {
      const [still, mover, moving] = A.size >= B.size ? [b.a, b.b, B] : [b.b, b.a, A];
      const degree = (id: number) => m.bonds.filter((x) => x.a === id || x.b === id).length;
      const [p, q] = [at(m, still), at(m, mover)];
      const dir = degree(still) ? bestDirection(m, still) : angleOf(p, q);
      if (degree(mover)) m = turnAbout(m, moving, q, dir + Math.PI - bestDirection(m, mover));
      m = moveAtoms(m, (x) => ({ x: x.x + p.x + Math.cos(dir) - q.x, y: x.y + p.y + Math.sin(dir) - q.y }), moving);
    }
    m = { ...m, bonds: [...m.bonds, b] };
  }
  // Les bras d'un atome modifié se répartissent autour de lui.
  const g = graphOf(m);
  // Un petit cycle qui s'ouvre libère aussi ses autres atomes.
  const was = graphOf(before);
  const freed = after.atoms.filter((a) => {
    const [i, j] = [was.atomIndex.get(a.id), g.atomIndex.get(a.id)!];
    return i !== undefined && was.neighbors[i].some((x) => was.ringSize[x.bond] > 0 && was.ringSize[x.bond] < 6) && !g.neighbors[j].some((x) => g.ringBond[x.bond]);
  }).map((a) => a.id);
  for (const id of new Set([...touched, ...freed])) {
    const i = g.atomIndex.get(id)!;
    const links = g.neighbors[i];
    const c = at(m, id);
    const inner = links.filter((x) => g.ringBond[x.bond]);
    if (inner.length === 2 && links.length === 4) {
      // Atome d'un cycle qui porte deux bras : ils se partagent l'extérieur.
      const [p, q] = inner.map((x) => wrapTurn(angleOf(c, m.atoms[x.atom])));
      const wide = wrapTurn(q - p) > Math.PI ? { from: p, size: wrapTurn(q - p) } : { from: q, size: wrapTurn(p - q) };
      const outer = links.filter((x) => !g.ringBond[x.bond]).map((x) => ({ x, a: wrapTurn(angleOf(c, m.atoms[x.atom]) - wide.from) })).sort((u, v) => u.a - v.a);
      outer.forEach(({ x, a }, k) => { m = turnAbout(m, fragmentOf({ ...m, bonds: m.bonds.filter((_, y) => y !== x.bond) }, m.atoms[x.atom].id), c, (wide.size * (k + 1)) / 3 - a); });
      continue;
    }
    if (links.length < 2 || inner.length) continue;
    const arms = links.map((x) => {
      const far = m.atoms[x.atom].id;
      const branch = fragmentOf({ ...m, bonds: m.bonds.filter((_, k) => k !== x.bond) }, far);
      return { branch, angle: wrapTurn(angleOf(c, at(m, far))), order: m.bonds[x.bond].order };
    }).sort((p, q) => p.angle - q.angle);
    const n = arms.length;
    const linear = n === 2 && arms.reduce((s, x) => s + x.order, 0) >= 4;
    const step = n === 2 ? (linear ? Math.PI : TAU / 3) : TAU / n;
    const gaps = arms.map((x, k) => wrapTurn(arms[(k + 1) % n].angle - x.angle) || TAU);
    if (Math.min(...gaps) > step - 0.2 && (!linear || Math.max(...gaps) < Math.PI + 0.2)) continue;
    const ref = arms.reduce((best, x, k) => (x.branch.size > arms[best].branch.size ? k : best), 0);
    for (let k = 1; k < n; k++) {
      const arm = arms[(ref + k) % n];
      const goal = arms[ref].angle + (n === 2 && gaps[ref] > Math.PI ? -step : k * step);
      m = turnAbout(m, arm.branch, c, goal - arm.angle);
    }
  }
  // Un cycle qui se forme : on ramène les liaisons à leur longueur.
  const lengths = m.bonds.map((b) => Math.hypot(at(m, b.a).x - at(m, b.b).x, at(m, b.a).y - at(m, b.b).y));
  if (lengths.some((l) => Math.abs(l - 1) > 0.12)) m = regular(m);
  if (!fresh.length && !cut) return m;
  for (const f of fragments(m)) if (f.size > 5 && f.size <= 80 && [...touched].some((id) => f.has(id))) m = spreadOut(m, f);
  return lineUp(m);
}

/** Écarte ce qui se chevauche dans un dessin, sans toucher à la molécule. */
export const untangle = (mol: Molecule): Molecule => fragments(mol).reduce((m, f) => (f.size <= 80 ? spreadOut(m, f) : m), mol);

const CLOSE = 0.9;
/** Des parties de la molécule se chevauchent : on retourne ou on tourne un bras jusqu'à ce qu'elles s'écartent. */
function spreadOut(mol: Molecule, ids: ReadonlySet<number>): Molecule {
  const part = subset(mol, ids);
  const g = graphOf(part);
  const n = part.atoms.length;
  const next = part.atoms.map((_, i) => new Set(g.neighbors[i].map((x) => x.atom)));
  // Voisins de voisins : l'angle entre deux liaisons, déjà réglé, compte un peu moins.
  const reach = part.atoms.map((_, i) => part.atoms.map((_, j) => (i === j || next[i].has(j) ? 0 : [...next[i]].some((k) => next[j].has(k)) ? 0.8 : CLOSE)));
  const cost = (p: readonly Point[]) => {
    let sum = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = reach[i][j] - Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y); if (reach[i][j] && d > 0) sum += d * d; }
    for (const [a, b] of g.ends) for (let i = 0; i < n; i++) {
      if (i === a || i === b || next[a].has(i) || next[b].has(i)) continue;
      const d = 0.7 - Math.hypot((p[a].x + p[b].x) / 2 - p[i].x, (p[a].y + p[b].y) / 2 - p[i].y);
      if (d > 0) sum += d * d;
    }
    return sum;
  };
  let points: Point[] = part.atoms.map((a) => ({ x: a.x, y: a.y }));
  let best = cost(points);
  if (best < 0.05) return mol;
  const arms = part.bonds.flatMap((b, k) => {
    if (g.ringBond[k]) return [];
    const [a, c] = g.ends[k];
    const side = new Set([c]);
    for (const i of side) for (const x of g.neighbors[i]) if (x.bond !== k) side.add(x.atom);
    const [root, tip, list] = side.size * 2 <= n ? [a, c, side] : [c, a, new Set(part.atoms.map((_, i) => i).filter((i) => !side.has(i)))];
    // Retourner un bras changerait un coin en son contraire, ou une double liaison E en Z.
    const flip = b.order === 1 && list.size > 1 && !part.bonds.some((x, y) => x.stereo !== 'none' && (list.has(g.ends[y][0]) || list.has(g.ends[y][1])));
    return [{ root, tip, list, flip }];
  });
  for (let round = 0; round < 12 && best > 0.02; round++) {
    let found: Point[] | null = null;
    for (const { root, tip, list, flip } of arms) {
      const c = points[root];
      const w = angleOf(c, points[tip]);
      const turned = [-TAU / 12, -TAU / 24, TAU / 24, TAU / 12].map((a) => (p: Point) => ({ x: c.x + (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a), y: c.y + (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a) }));
      const mirror = (p: Point) => { const [x, y] = [p.x - c.x, p.y - c.y]; return { x: c.x + x * Math.cos(2 * w) + y * Math.sin(2 * w), y: c.y + x * Math.sin(2 * w) - y * Math.cos(2 * w) }; };
      for (const move of flip ? [mirror, ...turned] : turned) {
        const trial = points.map((p, i) => (list.has(i) ? move(p) : p));
        const v = cost(trial);
        if (v < best - 1e-3) { best = v; found = trial; }
      }
    }
    if (!found) break;
    points = found;
  }
  const place = new Map(part.atoms.map((a, i) => [a.id, points[i]]));
  return { ...mol, atoms: mol.atoms.map((a) => ({ ...a, ...place.get(a.id) })) };
}

/** Longueurs égales et angles usuels, en partant du dessin existant. */
function regular(mol: Molecule): Molecule {
  const g = graphOf(mol);
  const pull: [number, number, number, number][] = g.ends.map(([a, b]) => [a, b, 1, 1]);
  const push: [number, number, number][] = [];
  const near = new Set(g.ends.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
  mol.atoms.forEach((_, i) => {
    const nb = g.neighbors[i];
    for (let p = 0; p < nb.length; p++) for (let q = p + 1; q < nb.length; q++) {
      const [a, b] = [nb[p].atom, nb[q].atom];
      const k = `${Math.min(a, b)}-${Math.max(a, b)}`;
      if (near.has(k)) continue;
      const ring = g.ringBond[nb[p].bond] && g.ringBond[nb[q].bond] ? Math.max(g.ringSize[nb[p].bond], g.ringSize[nb[q].bond]) : 0;
      const angle = ring >= 3 && ring <= 8 ? Math.PI - TAU / ring : nb.length === 4 ? Math.PI / 2 : TAU / 3;
      // À quatre voisins, deux bras opposés ne sont pas tenus à 90°.
      if (ring || nb.length < 4) pull.push([a, b, 2 * Math.sin(angle / 2), 0.5]);
      near.add(k);
    }
  });
  for (let i = 0; i < mol.atoms.length; i++) for (let j = i + 1; j < mol.atoms.length; j++) if (!near.has(`${i}-${j}`)) push.push([i, j, 1.5]);
  const { points } = relax(mol.atoms.map((a) => ({ x: a.x, y: a.y, z: 0 })), { pull, flat: [], push }, 1200);
  return { ...mol, atoms: mol.atoms.map((a, i) => ({ ...a, x: points[i].x, y: points[i].y })) };
}

// ---------------------------------------------------------------- étape et mécanisme complets

export interface StepScene { readonly scene: Scene; readonly lone: readonly Lone[]; readonly curves: readonly Curve[]; readonly box: Scene['box'] }
export interface MechanismOptions { readonly color: Palette | null; readonly terminal: boolean; readonly pairs: boolean; readonly overlap?: boolean; /** Doublets écrits par deux points au lieu d'un tiret. */ readonly points?: boolean }
export function stepScene(step: Step, o: MechanismOptions): StepScene {
  const plain = buildScene(step.mol, { color: o.color, terminal: o.terminal, mode: 'skeletal', overlap: o.overlap });
  const all = loneMarks(step.mol, plain);
  const scene = clearCharges(plain, all);
  const curves = arrowCurves(step.mol, scene, all, step.arrows);
  // Sans l'affichage des doublets, ceux dont part une flèche et les électrons seuls restent visibles.
  const used = new Set(step.arrows.filter((a) => a.from.length === 1).map((a) => a.from[0]));
  const lone = all.filter((x) => !x.inside && (o.pairs || !x.pair || used.has(x.atom)));
  let [x0, y0, x1, y1] = [scene.box.x, scene.box.y, scene.box.x + scene.box.w, scene.box.y + scene.box.h];
  const add = (p: Point, r: number) => { x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r); y0 = Math.min(y0, p.y - r); y1 = Math.max(y1, p.y + r); };
  lone.forEach((l) => add(l.at, 7));
  curves.forEach((c) => c.points.forEach((p) => add(p, 5)));
  return { scene, lone, curves, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

/** Texte d'une flèche ou d'un titre : les chiffres collés à une lettre passent en indice, sauf dans SN2 ou E1. */
export function chemRuns(text: string): { readonly t: string; readonly sub: boolean }[] {
  return [...text.matchAll(/(?<=[A-Za-z)\]])(?<!\b(?:SN|E))\d+|(?:(?:(?<![A-Za-z)\]])|(?<=\b(?:SN|E)))\d|\D)+/g)].map(([t], i) => ({ t, sub: i > 0 && /^\d+$/.test(t) }));
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lerp = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
const n2 = (x: number) => String(Math.round(x * 100) / 100);
const spans = (t: string, size: number) => chemRuns(t).map((r, i) => (r.sub ? `<tspan font-size="${Math.round(size * 0.7)}" dy="3">${esc(r.t)}</tspan>` : i ? `<tspan dy="-3">${esc(r.t)}</tspan>` : esc(r.t))).join('');
const widthOf = (t: string, size: number) => [...t].length * size * 0.54;

/** Flèche de réaction horizontale, de (0,0) à (l,0). */
export function linkPath(kind: Step['link'], l: number): { readonly line: string; readonly head: string } {
  if (kind === 'equilibrium') return { line: `M0 -4H${n2(l)}M0 4H${n2(l)}`, head: `M${n2(l)} -4l-10 -6v6zM0 4l10 6v-6z` };
  return { line: `M${kind === 'resonance' ? 9 : 0} 0H${n2(l - 9)}`, head: `M${n2(l)} 0l-12 -5 3 5 -3 5z${kind === 'resonance' ? 'M0 0l12 -5 -3 5 3 5z' : ''}` };
}

export interface MechanismExport extends MechanismOptions { readonly background: string | null; readonly titles: boolean; readonly accent: string }
/** Mécanisme entier en un document SVG autonome, à raison de plusieurs étapes par ligne. */
export function mechanismSvg(m: Mechanism, o: MechanismExport, wide = 1050): { svg: string; width: number; height: number } {
  const parts: { svg: string; w: number; up: number; down: number; link?: { svg: string; w: number } }[] = m.steps.map((s, k) => {
    const v = stepScene(s, o);
    const out: string[] = [];
    const seg = (p: Point, q: Point, c: string, w = '') => out.push(`<line x1="${n2(p.x)}" y1="${n2(p.y)}" x2="${n2(q.x)}" y2="${n2(q.y)}" stroke="${c}"${w}/>`);
    for (const x of v.scene.shapes) {
      if (x.t === 'line') { if (x.c1 === x.c2) seg(x.p, x.q, x.c1 ?? '#000000'); else { const h = lerp(x.p, x.q, 0.5); seg(x.p, h, x.c1 ?? '#000000'); seg(h, x.q, x.c2 ?? '#000000'); } }
      else if (x.t === 'poly') out.push(`<polygon points="${x.pts.map((p) => `${n2(p.x)},${n2(p.y)}`).join(' ')}" fill="#000000"/>`);
      else if (x.t === 'path') out.push(`<path d="${x.d}" fill="none" stroke="#000000"/>`);
      else if (x.t !== 'text') out.push(orbitalSvg(x, !!o.color) ?? '');
      else out.push(`<text x="${n2(x.at.x)}" y="${n2(x.at.y)}" font-size="${n2(x.size)}" fill="${x.color ?? '#000000'}">${esc(x.text)}</text>`);
    }
    for (const l of v.lone) { const spots = !l.pair ? [l.at] : o.points ? dots(l) : null;
      if (spots) for (const c of spots) out.push(`<circle cx="${n2(c.x)}" cy="${n2(c.y)}" r="${l.pair ? 2.1 : 2.6}" fill="#000000"/>`); else { const [p, q] = dash(l); seg(p, q, '#000000'); } }
    for (const c of v.curves) out.push(`<path d="${c.d}" fill="none" stroke="${o.accent}"/><path d="${c.head}" fill="${o.accent}"/>`);
    const label = o.titles && s.title ? s.title : '';
    const w = Math.max(v.box.w, widthOf(label, 15));
    const text = label ? `<text x="${n2(w / 2)}" y="${n2(v.box.h / 2 + 30)}" font-size="15" text-anchor="middle" fill="#4c5f67">${spans(label, 15)}</text>` : '';
    const svg = `<g transform="translate(${n2((w - v.box.w) / 2 - v.box.x)} ${n2(-v.box.y - v.box.h / 2)})">${out.join('')}</g>${text}`;
    const base = { svg, w, up: v.box.h / 2, down: v.box.h / 2 + (label ? 38 : 0) };
    if (k === m.steps.length - 1) return base;
    const long = Math.max(64, widthOf(s.over, 14) + 22);
    const { line, head } = linkPath(s.link, long);
    const over = s.over ? `<text x="${n2(long / 2)}" y="-11" font-size="14" text-anchor="middle" fill="#000000">${spans(s.over, 14)}</text>` : '';
    return { ...base, link: { w: long, svg: `<path d="${line}" fill="none" stroke="#000000"/><path d="${head}" fill="#000000"/>${over}` } };
  });
  const rows: (typeof parts)[] = [];
  let used = 0;
  for (const p of parts) {
    const need = p.w + 28;
    if (!rows.length || used + need > wide) { rows.push([]); used = 0; }
    rows.at(-1)!.push(p);
    used += need + (p.link ? p.link.w + 28 : 0);
  }
  const pad = 12;
  let y = pad; let width = 0;
  const body = rows.map((r) => {
    const up = Math.max(24, ...r.map((p) => p.up)); const down = Math.max(20, ...r.map((p) => p.down));
    let x = pad;
    const out = r.map((p) => {
      let g = `<g transform="translate(${n2(x)} ${n2(y + up)})">${p.svg}</g>`;
      x += p.w + 28;
      if (p.link) { g += `<g transform="translate(${n2(x)} ${n2(y + up)})">${p.link.svg}</g>`; x += p.link.w + 28; }
      return g;
    }).join('');
    width = Math.max(width, x - 28 + pad);
    y += up + down + 34;
    return out;
  }).join('');
  const height = Math.max(1, y - 34 + pad);
  const bg = o.background ? `<rect width="${n2(width)}" height="${n2(height)}" fill="${o.background}"/>` : '';
  return { width: Math.ceil(width), height: Math.ceil(height), svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="${Math.ceil(height)}" viewBox="0 0 ${n2(width)} ${n2(height)}">${bg}<g font-family="${esc(LABEL_FONT)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>` };
}
