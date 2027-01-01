// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal, useComputed, useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { CATEGORIES, type Category, KINDS, kindOf, type PieceKind, type Pt } from '../../bench/pieces';
import { PRESET_KINDS, PRESETS } from '../../bench/presets';
import { extent, type Inks, inOrder, LINE, type Mark, NIGHT, paint, type Painted, paintNote, PAPER, PLAIN, sceneBox, schemeSvg, type Words } from '../../bench/render';
import {
  addNote, addPiece, assembly, clean, compatible, duplicateItems, links, MAX_ITEMS, newPiece, type Note, type Piece, portsOf, removeItems, rotateAround, type Scheme, shiftPieces, snap, TINTS, unplace, updateNote, updatePiece,
} from '../../bench/scheme';
import { report } from '../../core/stoichiometry';
import { plain } from '../../core/library';
import { colon, english, known, lang, loadEnglish, percent, semicolon, tr } from '../i18n';
import { inPolygon } from '../../draw/geometry';
import { bench, dark, notify, picked, reagents, settings, tab } from '../state';
import { Contacts, eraserEnd } from '../contacts';
import { boxSelection, grabs, readScroll } from '../gestures';
import { extras } from '../spaces';
import { Icon } from './Icon';
import { WideSheet } from './WideSheet';
import { sig } from './Reagents';

const inks = (): Inks => (dark.value ? NIGHT : PAPER);
const words = (): Words => ({ cold: tr('eau froide'), drain: tr('sortie d’eau'), from: tr('eau du thermostat'), back: tr('retour'), vacuum: tr('vers la trompe à vide'), air: tr('air libre') });

/** Texte d'une légende ; celle d'un réactif suit le tableau. */
function noteText(n: Note): string {
  if (n.reagent === null) return n.text;
  const l = report(reagents.value.value).lines.find((x) => x.reagent.id === n.reagent);
  if (!l) return n.text || tr('(ligne retirée du tableau)');
  const r = l.reagent;
  const values = r.role === 'product'
    ? [l.mass !== null && `m = ${sig(l.mass, 3)} g`, l.yield !== null && `${tr('Rendement')}${colon()}${percent(sig(l.yield, 3))}`]
    : [r.given !== 'volume' && l.mass !== null && `m = ${sig(l.mass, 3)} g`, (r.given === 'volume' || r.concentration !== null) && l.volume !== null && `V = ${sig(l.volume, 3)} mL`, r.concentration !== null && `C = ${sig(r.concentration, 3)} mol/L`, l.amount !== null && `n = ${sig(l.amount, 3)} mmol`];
  return [n.text, r.name || r.formula, values.filter(Boolean).join(semicolon())].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------- vue

const size = signal({ w: 800, h: 600 });
const view = signal({ x: 400, y: 300, k: 1 });
/** Légende dont le texte est ouvert. */
const writing = signal<number | null>(null);
/** Schéma provisoire pendant un geste. */
const draft = signal<Scheme | null>(null);
const carry = signal<{ kind: PieceKind; at: Pt } | null>(null);

const zoom = (px: number, py: number, f: number) => {
  const { x, y, k } = view.value;
  const n = Math.min(6, Math.max(0.2, k * f));
  view.value = { x: px - ((px - x) * n) / k, y: py - ((py - y) * n) / k, k: n };
};
export function fitBench(s: Scheme = bench.value.value): void {
  const { w, h } = size.value;
  if (!s.pieces.length && !s.notes.length) { view.value = { x: w / 2, y: h / 2, k: Math.min(1.2, w / 500) }; return; }
  const b = sceneBox(s, s.pieces.map((p) => paint(p, PAPER, words())), s.notes.map((n) => paintNote(s, n, noteText(n))));
  const k = Math.min(1.7, (w - 50) / b.w, (h - 120) / b.h);
  view.value = { x: w / 2 - (b.x + b.w / 2) * k, y: (h - 60) / 2 - (b.y + b.h / 2) * k + 8, k };
}
const center = (): Pt => ({ x: (size.value.w / 2 - view.value.x) / view.value.k, y: (size.value.h / 2 - view.value.y) / view.value.k });

// ---------------------------------------------------------------- actions

const commit = (s: Scheme, ids?: ReadonlySet<number>, key?: string) => batch(() => {
  bench.commit(s, key);
  if (ids) picked.value = ids;
});
const full = (n = 1) => {
  const s = bench.value.value;
  if (s.pieces.length + s.notes.length + n <= MAX_ITEMS) return false;
  notify('Le schéma est plein', 'error');
  return true;
};
const pieces = () => bench.value.value.pieces.filter((p) => picked.value.has(p.id));
const only = (): Piece | null => { const p = pieces(); return p.length === 1 && picked.value.size === 1 ? p[0] : null; };

/** Une pièce ajoutée d'un clic, qui ne s'emboîte nulle part, se pose à côté du reste plutôt que dessus. */
function aside(s: Scheme, id: number): Scheme {
  if (links(s).some((l) => l.a.piece === id || l.b.piece === id)) return s;
  const me = extent(s.pieces.find((p) => p.id === id)!);
  const others = s.pieces.filter((p) => p.id !== id).map(extent);
  if (!others.some((o) => o.x < me.x + me.w + 6 && me.x < o.x + o.w + 6 && o.y < me.y + me.h + 6 && me.y < o.y + o.h + 6)) return s;
  const [right, floor] = [Math.max(...others.map((o) => o.x + o.w)), Math.max(...others.map((o) => o.y + o.h))];
  return shiftPieces(s, new Set([id]), right + 26 - me.x, floor - me.y - me.h);
}
function drop(kind: PieceKind, at?: Pt): void {
  if (full()) return;
  const s = bench.value.value;
  const on = at ? null : (only()?.id ?? null);
  const e = extent(newPiece(kind, 0));
  const c = at ?? center();
  const r = addPiece(s, kind, { x: c.x - (e.x + e.w / 2), y: c.y - (e.y + e.h / 2) }, on, start(kind));
  const near = at && snap(r.scheme, new Set([r.id]), 26);
  commit(near ? near.scheme : at ? r.scheme : aside(r.scheme, r.id), new Set([r.id]));
  const b = extent(bench.value.value.pieces.at(-1)!);
  const { x, y, k } = view.value;
  if (b.x * k + x < 0 || b.y * k + y < 0 || (b.x + b.w) * k + x > size.value.w || (b.y + b.h) * k + y > size.value.h - 60) fitBench();
}
function write(reagent: number | null = null): void {
  if (full()) return;
  const s = bench.value.value;
  const p = only();
  const b = p ? extent(p) : null;
  const c = center();
  const text = reagent === null ? tr('Légende') : '';
  const target = b && p ? unplace(p, { x: b.x + b.w * 0.6, y: b.y + b.h * 0.7 }) : null;
  const r = addNote(s, { text, reagent, x: b ? b.x + b.w + 50 : c.x, y: b ? b.y + b.h * 0.45 : c.y, to: p && target ? { piece: p.id, ...target } : null });
  commit(r.scheme, new Set([r.id]));
  if (reagent === null) writing.value = r.id;
}
const erase = () => { if (picked.value.size) commit(removeItems(bench.value.value, picked.value), new Set()); };
const copy = () => { if (picked.value.size && !full(picked.value.size)) { const r = duplicateItems(bench.value.value, picked.value); commit(r.scheme, r.ids); } };
function spin(deg: number): void {
  const p = pieces();
  if (!p.length) return;
  const ids = new Set(p.flatMap((x) => [...assembly(bench.value.value, x.id)]));
  const b = extent(p[0]);
  commit(rotateAround(bench.value.value, ids, { x: b.x + b.w / 2, y: b.y + b.h / 2 }, deg), undefined, 'tourner');
}
/** Retourne une pièce sur place en gardant son emboîtement. */
function flip(): void {
  const p = only();
  if (!p) return;
  const l = links(bench.value.value).map((x) => (x.a.piece === p.id ? x.a : x.b.piece === p.id ? x.b : null)).find((x) => x);
  let s = updatePiece(bench.value.value, p.id, { flip: !p.flip });
  if (l) {
    const now = portsOf(s.pieces.find((x) => x.id === p.id)!)[l.index];
    if (!l.loose) s = rotateAround(s, new Set([p.id]), now, l.dir - now.dir);
    const after = portsOf(s.pieces.find((x) => x.id === p.id)!)[l.index];
    s = shiftPieces(s, new Set([p.id]), l.x - after.x, l.y - after.y);
  }
  commit(s);
}
const joined = () => { const p = only(); return !!p && assembly(bench.value.value, p.id).size > 1; };
function detach(): void {
  const p = only();
  if (p) commit(shiftPieces(bench.value.value, new Set([p.id]), 46, -30));
}

/** Raccourcis de l'espace ; vrai si la touche est prise en charge. */
function benchKey(e: KeyboardEvent): boolean {
  const k = e.key.toLowerCase();
  const s = bench.value.value;
  if (e.ctrlKey || e.metaKey) {
    if (k === 'a') picked.value = new Set([...s.pieces, ...s.notes].map((x) => x.id));
    else if (k === 'd') copy();
    else return false;
    return true;
  }
  const step = e.shiftKey ? 10 : 1;
  const move = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[k];
  if (move && picked.value.size) {
    if ((e.target as Element).closest('button, input, textarea')) return false;
    commit(shiftPieces(s, new Set([...picked.value].flatMap((id) => (s.pieces.some((p) => p.id === id) ? [...assembly(s, id)] : [id]))), move[0], move[1]), undefined, 'flèches');
  } else if (k === 'delete' || k === 'backspace') erase();
  else if (k === 'escape') picked.value = new Set();
  else if (k === 'r') spin(e.shiftKey ? -15 : 15);
  else if (k === 't') write();
  else if (k === 'm') hand.value = !hand.value;
  else return false;
  return true;
}

extras.bench = {
  key: benchKey,
  draw: (o) => schemeSvg(bench.value.value, noteText, words(), { inks: o.plain ? PLAIN : PAPER, background: o.transparent ? null : '#ffffff' }),
};

// ---------------------------------------------------------------- dessin

const Marks = ({ marks }: { marks: readonly Mark[] }) => (
  <>{marks.map((m, i) => <path key={i} d={m.d} fill={m.fill ?? 'none'} stroke={m.stroke ?? 'none'} stroke-width={m.width} fill-opacity={m.opacity} />)}</>
);
const painted = new WeakMap<Piece, { key: string; value: Painted }>();
function paintOnce(p: Piece): Painted {
  const key = `${dark.value}${lang.value}`;
  const old = painted.get(p);
  if (old?.key === key) return old.value;
  const value = paint(p, inks(), words());
  painted.set(p, { key, value });
  return value;
}

export function Preview({ scheme, pad = 6, real }: { scheme: Scheme; pad?: number; real?: boolean }) {
  const theme = dark.value;
  const { list, b } = useMemo(() => {
    const all = inOrder(scheme).map((p) => paint({ ...p, flow: false }, inks(), words()));
    return { list: all, b: sceneBox(scheme, all, []) };
  }, [scheme, theme]);
  return (
    <svg viewBox={`${b.x - pad} ${b.y - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}`} {...(real ? { width: b.w, height: b.h } : {})} aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
      {list.map((p) => <g key={p.piece}><Marks marks={p.marks} /></g>)}
    </svg>
  );
}

type Gesture =
  | { kind: 'pan'; at: Pt }
  | { kind: 'move'; from: Pt; ids: ReadonlySet<number>; base: Scheme; moved: boolean; click: number }
  | { kind: 'aim'; note: number; base: Scheme }
  | { kind: 'lasso'; from: Pt; keep: ReadonlySet<number>; /** Tracé libre ; `null` pour un rectangle. */ path: Pt[] | null };

/** Outil Main : tout geste déplace la feuille, même en partant d'une pièce. */
const hand = signal(false);

function BenchCanvas() {
  const host = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const contacts = useRef(new Contacts<Pt>()).current;
  const pinch = useRef<{ d: number; mid: Pt } | null>(null);
  const held = useRef(false);
  const glow = useSignal<Pt | null>(null);
  const box = useSignal<{ a: Pt; b: Pt } | null>(null);
  const loop = useSignal<readonly Pt[] | null>(null);
  const shown = useComputed(() => draft.value ?? bench.value.value);

  const local = (e: { clientX: number; clientY: number }): Pt => { const r = host.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const model = (p: Pt): Pt => ({ x: (p.x - view.value.x) / view.value.k, y: (p.y - view.value.y) / view.value.k });

  useEffect(() => {
    const el = host.current!;
    let first = true;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const old = size.value;
      size.value = { w: r.width, h: r.height };
      if (first) fitBench();
      else view.value = { ...view.value, x: view.value.x + (r.width - old.w) / 2, y: view.value.y + (r.height - old.h) / 2 };
      first = false;
    });
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      const s = readScroll(e);
      if (s.kind === 'pan') view.value = { ...view.value, x: view.value.x + s.dx, y: view.value.y + s.dy };
      else zoom(p.x, p.y, s.factor);
    };
    const down = (e: KeyboardEvent) => { if (e.key === ' ' && !/INPUT|TEXTAREA|BUTTON/.test((e.target as Element).tagName)) { held.current = true; e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (e.key === ' ') held.current = false; };
    el.addEventListener('wheel', wheel, { passive: false });
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => { ro.disconnect(); el.removeEventListener('wheel', wheel); removeEventListener('keydown', down); removeEventListener('keyup', up); draft.value = null; writing.value = null; };
  }, []);

  const cancel = () => { gesture.current = null; draft.value = null; glow.value = null; box.value = null; loop.value = null; };

  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('textarea')) return;
    const p = local(e);
    const mine = contacts.down(e, p);
    if (mine === 'ignore') return;
    if (mine === 'replace') { pinch.current = null; cancel(); }
    writing.value = null;
    host.current!.setPointerCapture(e.pointerId);
    if (contacts.size === 2) {
      cancel();
      const [a, b] = contacts.pair();
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    if (contacts.size > 2) return;
    const s = bench.value.value;
    const hit = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<SVGElement>('[data-item], [data-aim]')).find((x) => x);
    if (grabs(e) || held.current || hand.value) { gesture.current = { kind: 'pan', at: p }; return; }
    if (eraserEnd(e)) { if (hit?.dataset.item) { picked.value = new Set([Number(hit.dataset.item)]); erase(); } return; }
    if (e.button !== 0) return;
    if (hit?.dataset.aim) { gesture.current = { kind: 'aim', note: Number(hit.dataset.aim), base: s }; return; }
    if (!hit) {
      // Au doigt, le vide déplace la feuille, sauf si l'on a choisi une forme de sélection.
      if (e.pointerType === 'touch' && settings.value.select === 'auto') { gesture.current = { kind: 'pan', at: p }; if (!e.shiftKey) picked.value = new Set(); return; }
      const keep = e.shiftKey ? picked.value : new Set<number>();
      picked.value = keep;
      gesture.current = { kind: 'lasso', from: model(p), keep, path: boxSelection(e) ? null : [model(p)] };
      return;
    }
    const id = Number(hit.dataset.item);
    if (e.shiftKey) { const next = new Set(picked.value); if (!next.delete(id)) next.add(id); picked.value = next; return; }
    if (!picked.value.has(id)) picked.value = new Set([id]);
    // Une pièce entraîne tout ce qui y est emboîté ; Alt la sort du montage.
    const ids = new Set([...picked.value].flatMap((i) => (!e.altKey && s.pieces.some((x) => x.id === i) ? [...assembly(s, i)] : [i])));
    gesture.current = { kind: 'move', from: model(p), ids, base: s, moved: false, click: id };
  };

  const move = (e: PointerEvent) => {
    const p = local(e);
    if (!contacts.move(e, p)) return;
    if (pinch.current && contacts.size >= 2) {
      const [a, b] = contacts.pair();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const old = pinch.current;
      view.value = { ...view.value, x: view.value.x + mid.x - old.mid.x, y: view.value.y + mid.y - old.mid.y };
      zoom(mid.x, mid.y, d / Math.max(1, old.d));
      pinch.current = { d, mid };
      return;
    }
    const g = gesture.current;
    if (!g) return;
    const q = model(p);
    if (g.kind === 'pan') { view.value = { ...view.value, x: view.value.x + p.x - g.at.x, y: view.value.y + p.y - g.at.y }; g.at = p; }
    else if (g.kind === 'move') {
      const [dx, dy] = [q.x - g.from.x, q.y - g.from.y];
      if (!g.moved && Math.hypot(dx, dy) * view.value.k < 4) return;
      g.moved = true;
      const moved = shiftPieces(g.base, g.ids, dx, dy);
      const s = e.altKey && !g.base.pieces.some((x) => g.ids.has(x.id)) ? null : snap(moved, g.ids, 16 / Math.max(0.6, view.value.k));
      glow.value = s?.at ?? null;
      draft.value = s?.scheme ?? moved;
    } else if (g.kind === 'aim') {
      const over = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<SVGElement>('[data-piece]')).find((x) => x);
      const owner = over && g.base.pieces.find((x) => x.id === Number(over.dataset.piece));
      draft.value = updateNote(g.base, g.note, { to: owner ? { piece: owner.id, ...unplace(owner, q) } : { piece: null, ...q } });
    } else if (g.path) {
      g.path.push(q);
      loop.value = [...g.path];
      const inside = (b: { x: number; y: number; w: number; h: number }) => inPolygon({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, g.path!);
      const s = bench.value.value;
      picked.value = new Set([...g.keep, ...s.pieces.filter((x) => inside(extent(x))).map((x) => x.id), ...s.notes.filter((n) => inside(paintNote(s, n, noteText(n)).box)).map((n) => n.id)]);
    } else {
      box.value = { a: g.from, b: q };
      const [x0, x1, y0, y1] = [Math.min(g.from.x, q.x), Math.max(g.from.x, q.x), Math.min(g.from.y, q.y), Math.max(g.from.y, q.y)];
      const inside = (b: { x: number; y: number; w: number; h: number }) => b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0;
      const s = bench.value.value;
      picked.value = new Set([...g.keep, ...s.pieces.filter((x) => inside(extent(x))).map((x) => x.id), ...s.notes.filter((n) => inside(paintNote(s, n, noteText(n)).box)).map((n) => n.id)]);
    }
  };

  const up = (e: PointerEvent) => {
    if (!contacts.up(e)) return;
    if (pinch.current) { if (contacts.size < 2) pinch.current = null; cancel(); return; }
    const g = gesture.current;
    if (draft.value) commit(draft.value);
    else if (g?.kind === 'move' && !g.moved && picked.value.size > 1 && !e.shiftKey) picked.value = new Set([g.click]);
    cancel();
  };

  const dbl = (e: MouseEvent) => {
    const id = Number((e.target as Element).closest<SVGElement>('[data-note]')?.dataset.item);
    const n = bench.value.value.notes.find((x) => x.id === id);
    if (n) { writing.value = id; return; }
    // Comme dans Molécule : un double-clic prend tout ce qui tient ensemble.
    const piece = Number((e.target as Element).closest<SVGElement>('[data-piece]')?.dataset.piece);
    if (bench.value.value.pieces.some((x) => x.id === piece)) picked.value = new Set(assembly(bench.value.value, piece));
  };

  const s = shown.value;
  const c = inks();
  const { x, y, k } = view.value;
  const list = inOrder(s).map((p) => ({ p, art: paintOnce(p) }));
  const notes = s.notes.map((n) => ({ n, art: paintNote(s, n, noteText(n)) }));
  const chosen = picked.value;
  const moving = gesture.current?.kind === 'move' && draft.value ? gesture.current.ids : null;
  const targets = useMemo(() => {
    if (!moving) return [];
    const all = s.pieces.flatMap(portsOf);
    const mine = all.filter((q) => moving.has(q.piece));
    return all.filter((q) => !moving.has(q.piece) && !q.loose && mine.some((m) => compatible(m, q)));
  }, [moving && s]);
  const open = notes.find((q) => q.n.id === writing.value);
  return (
    <div
      ref={host} class={`canvas bench${hand.value ? ' tool-hand' : ''}`} role="application" aria-label={tr('Schéma du montage')}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { if (contacts.up(e)) { pinch.current = null; cancel(); } }} onDblClick={dbl}
      onContextMenu={(e) => e.preventDefault()}
      style={{ backgroundSize: `${60 * k}px ${60 * k}px`, backgroundPosition: `${x}px ${y}px` }}
    >
      <svg width="100%" height="100%">
        <g transform={`translate(${x} ${y}) scale(${k})`} stroke-linejoin="round" stroke-linecap="round">
          {list.filter((q) => chosen.has(q.p.id)).map(({ p, art }) => <g key={`s${p.id}`} class="halo">{art.marks.filter((m) => m.stroke).map((m, i) => <path key={i} d={m.d} />)}</g>)}
          {list.map(({ p, art }) => <g key={p.id} data-item={p.id} data-piece={p.id} data-kind={p.kind}><Marks marks={art.marks} />{art.marks.length > 0 && <path d={art.marks.map((m) => m.d).join('')} class="grab" />}</g>)}
          {targets.map((q) => <circle key={`${q.piece}-${q.index}`} class="port" cx={q.x} cy={q.y} r={6 / k} stroke-width={2 / k} />)}
          {glow.value && <circle class="port on" cx={glow.value.x} cy={glow.value.y} r={11 / k} stroke-width={3 / k} />}
          {list.flatMap(({ art }) => art.texts.map((t, i) => <text key={`${art.piece}-${i}`} x={t.at.x} y={t.at.y} text-anchor={t.anchor} font-size={t.size} fill={t.key ? c.arrow : c.ink}>{t.text}</text>))}
          {notes.map(({ n, art }) => (
            <g key={n.id} class={chosen.has(n.id) ? 'note on' : 'note'}>
              {art.leader && <><line x1={art.leader.from.x} y1={art.leader.from.y} x2={art.leader.to.x} y2={art.leader.to.y} stroke={c.ink} /><circle cx={art.leader.to.x} cy={art.leader.to.y} r="2" fill={c.ink} /></>}
              <g data-item={n.id} data-note={n.id}>
                <rect x={art.box.x - 5} y={art.box.y - 3} width={art.box.w + 10} height={art.box.h + 5} rx="3" />
                {writing.value !== n.id && <text fill={c.ink} font-size="14">{art.lines.map((l, i) => <tspan key={i} x={art.box.x} y={art.box.y + 13 + i * LINE}>{l}</tspan>)}</text>}
              </g>
              {chosen.has(n.id) && art.leader && <circle class="aim" data-aim={n.id} cx={art.leader.to.x} cy={art.leader.to.y} r={7 / k} stroke-width={2 / k} />}
            </g>
          ))}
          {loop.value && <polygon class="lasso" points={loop.value.map((p) => `${p.x},${p.y}`).join(' ')} />}
          {box.value && <rect class="lasso" x={Math.min(box.value.a.x, box.value.b.x)} y={Math.min(box.value.a.y, box.value.b.y)} width={Math.abs(box.value.a.x - box.value.b.x)} height={Math.abs(box.value.a.y - box.value.b.y)} />}
        </g>
      </svg>
      {open && open.n.reagent === null && (
        <textarea
          key={open.n.id} aria-label={tr('Texte de la légende')} class="write" value={open.n.text} maxLength={400} spellcheck={false} ref={(el) => { if (el && document.activeElement !== el) { el.focus(); el.select(); } }}
          rows={Math.max(1, open.art.lines.length)} style={{ left: `${(open.art.box.x - 5) * k + x}px`, top: `${(open.art.box.y - 3) * k + y}px`, width: `${Math.max(140, (open.art.box.w + 34) * k)}px`, fontSize: `${14 * k}px`, lineHeight: `${LINE * k}px` }}
          onInput={(e) => commit(updateNote(bench.value.value, open.n.id, { text: clean(e.currentTarget.value, 400) }), undefined, `texte${open.n.id}`)}
          onKeyDown={(e) => { if (e.key === 'Escape') { writing.value = null; } }}
          onBlur={() => (writing.value = null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- palette

const samples = new Map<string, Scheme>();
/** Texte de départ d'une pièce, dans la langue choisie : étiquette, afficheur… */
const start = (kind: PieceKind): Partial<Piece> => { const t = kindOf(kind).text?.start; return t ? { text: tr(t) } : {}; };
const sample = (kind: PieceKind): Scheme => {
  const key = `${lang.value}${kind}`;
  let s = samples.get(key);
  if (!s) samples.set(key, (s = { pieces: [newPiece(kind, 1, { ...start(kind), ...(kind === 'stand' ? { size: 190 } : {}) })], notes: [], nextId: 2 }));
  return s;
};

const wanted = signal('');
const openGroups = signal<ReadonlySet<Category>>(new Set(['vessels', 'columns']));
function Palette() {
  const start = useRef<{ kind: PieceKind; x: number; y: number } | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = start.current;
      if (s && !carry.value && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
      if (s) carry.value = { kind: s.kind, at: { x: e.clientX, y: e.clientY } };
    };
    const up = (e: PointerEvent) => {
      const c = carry.value;
      start.current = null;
      if (!c) return;
      const el = document.querySelector('.canvas.bench');
      const r = el?.getBoundingClientRect();
      if (r && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) drop(c.kind, { x: (e.clientX - r.left - view.value.x) / view.value.k, y: (e.clientY - r.top - view.value.y) / view.value.k });
      // Le clic qui suit le glisser ne doit pas ajouter une seconde pièce.
      setTimeout(() => (carry.value = null));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); carry.value = null; };
  }, []);
  const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = fold(wanted.value).split(/\s+/).filter(Boolean);
  const matches = (kind: PieceKind) => words.every((w) => fold(tr(KINDS[kind].name)).includes(w));
  const groups = CATEGORIES.map(([cat, name]) => ({ cat, name, list: (Object.keys(KINDS) as PieceKind[]).filter((x) => KINDS[x].category === cat && matches(x)) })).filter((g) => g.list.length);
  const toggle = (cat: Category) => { const n = new Set(openGroups.value); if (!n.delete(cat)) n.add(cat); openGroups.value = n; };
  return (
    <div class="rail palette" role="group" aria-label={tr('Matériel')}>
      <label class="piece-search"><Icon name="search" size={16} /><input type="search" value={wanted.value} placeholder={tr('Chercher une pièce')} aria-label={tr('Chercher une pièce')} onInput={(e) => (wanted.value = e.currentTarget.value)} /></label>
      <div class="shelves">
      {groups.length === 0 && <p class="muted">{tr('Aucune pièce de ce nom.')}</p>}
      {groups.map(({ cat, name, list }) => {
        const open = words.length > 0 || openGroups.value.has(cat);
        return (
          <section key={cat} aria-label={tr(name)}>
            <h2><button class="fold" aria-expanded={open} onClick={() => toggle(cat)}><Icon name="chevron-down" size={15} />{tr(name)}<span>{list.length}</span></button></h2>
            {open && <div>
              {list.map((kind) => (
                <button
                  key={kind} class="piece" aria-label={tr(KINDS[kind].name)} title={tr(KINDS[kind].name)} onClick={() => { if (!carry.value) drop(kind); }}
                  onPointerDown={(e) => { if (e.pointerType !== 'touch' && e.button === 0) { start.current = { kind, x: e.clientX, y: e.clientY }; e.preventDefault(); } }}
                ><Preview scheme={sample(kind)} /><span>{tr(KINDS[kind].name)}</span></button>
              ))}
            </div>}
          </section>
        );
      })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- réglages

const TINT_NAMES: Readonly<Record<(typeof TINTS)[number], string>> = {
  water: 'Incolore', yellow: 'Jaune', orange: 'Orange', red: 'Rouge', pink: 'Rose', violet: 'Violet', blue: 'Bleu', green: 'Vert', brown: 'Brun', white: 'Blanc',
};
const set = (p: Piece, patch: Partial<Piece>, key?: string) => commit(updatePiece(bench.value.value, p.id, patch), undefined, key && `${p.id}${key}`);

function Slider({ label, value, min, max, step, onValue }: { label: string; value: number; min: number; max: number; step: number; onValue: (v: number) => void }) {
  return <label class="field"><span>{tr(label)}</span><input type="range" min={min} max={max} step={step} value={value} onInput={(e) => onValue(Number(e.currentTarget.value))} /></label>;
}
function Colors({ value, onPick, label }: { value: string; label: string; onPick: (t: (typeof TINTS)[number]) => void }) {
  return (
    <div class="tints" role="group" aria-label={tr(label)}>
      {TINTS.map((t) => <button key={t} aria-pressed={value === t} aria-label={tr(TINT_NAMES[t])} title={tr(TINT_NAMES[t])} style={{ background: inks().tints[t] }} onClick={() => onPick(t)} />)}
    </div>
  );
}

/** Change la longueur d'une pince ou la hauteur d'une potence sans décrocher le reste. */
function resize(p: Piece, v: number): void { set(p, { size: v }, 'taille'); }

function PieceForm({ p }: { p: Piece }) {
  const kd = kindOf(p.kind);
  const flows = useMemo(() => kd.build({ size: p.size, text: p.text, inside: 'none' }).nozzles[0]?.flow, [p.kind]);
  return (
    <div class="form">
      <h2>{tr(kd.name)}</h2>
      {kd.level !== undefined && (
        <>
          <Slider label={kd.phases ? 'Niveau total' : 'Niveau de liquide'} min={0} max={1} step={0.01} value={p.level} onValue={(v) => set(p, { level: v }, 'niveau')} />
          {p.level > 0 && <Colors label={kd.phases ? 'Couleur de la phase du haut' : 'Couleur du liquide'} value={p.tint} onPick={(t) => set(p, { tint: t })} />}
          {p.level > 0 && !kd.phases && <Slider label="Intensité de la couleur" min={0} max={1} step={0.05} value={p.strength} onValue={(v) => set(p, { strength: v }, 'intensité')} />}
        </>
      )}
      {kd.phases && p.level > 0 && (
        <>
          <Slider label="Phase du bas" min={0} max={1} step={0.01} value={p.level2} onValue={(v) => set(p, { level2: v }, 'phase')} />
          {p.level2 > 0 && <Colors label="Couleur de la phase du bas" value={p.tint2} onPick={(t) => set(p, { tint2: t })} />}
        </>
      )}
      {kd.holds && (
        <div class="field"><span>{tr('Au fond')}</span>
          <div class="segments" role="group" aria-label={tr('Au fond')}>
            {([['none', 'Rien'], ['bar', 'Barreau aimanté'], ['stones', 'Pierre ponce']] as const).map(([k, l]) => <button key={k} aria-pressed={p.inside === k} onClick={() => set(p, { inside: k })}>{tr(l)}</button>)}
          </div>
        </div>
      )}
      {kd.size && <Slider label={kd.size.label} min={kd.size.min} max={kd.size.max} step={1} value={p.size} onValue={(v) => resize(p, v)} />}
      {kd.text && <label class="field"><span>{tr(kd.text.label)}</span><input type="text" value={p.text} maxLength={200} spellcheck={false} onInput={(e) => set(p, { text: clean(e.currentTarget.value, 200) }, 'texte')} /></label>}
      {flows && <label class="switch"><input type="checkbox" role="switch" checked={p.flow} onChange={(e) => set(p, { flow: e.currentTarget.checked })} />{tr(flows === 'water' || flows === 'thermostat' ? 'Circulation de l’eau' : flows === 'vacuum' ? 'Vers le vide' : flows === 'supply' ? 'Arrivée du gaz' : 'Mise à l’air')}</label>}
      {flows === 'water' && p.flow && <p class="muted">{tr('L’eau entre par le bas du réfrigérant, pour que le manchon reste plein.')}</p>}
      <button class="secondary" onClick={() => write()}><Icon name="type" size={17} />{tr('Ajouter une légende')}</button>
    </div>
  );
}

function NoteForm({ n }: { n: Note }) {
  return (
    <div class="form">
      <h2>{tr('Légende')}</h2>
      {n.reagent === null
        ? <label class="field"><span>{tr('Texte')}</span><textarea rows={3} value={n.text} maxLength={400} onInput={(e) => commit(updateNote(bench.value.value, n.id, { text: clean(e.currentTarget.value, 400) }), undefined, `texte${n.id}`)} /></label>
        : <p class="muted">{tr('Cette légende suit le tableau de réactifs : ses valeurs changent avec lui.')}</p>}
      <label class="switch">
        <input type="checkbox" role="switch" checked={n.to !== null} onChange={(e) => commit(updateNote(bench.value.value, n.id, { to: e.currentTarget.checked ? { piece: null, x: n.x - 50, y: n.y + 30 } : null }))} />{tr('Trait de rappel')}
      </label>
      {n.to && <p class="muted">{tr('Tire le rond bleu pour montrer un autre endroit.')}</p>}
    </div>
  );
}

function Setups() {
  const made = useMemo(() => PRESETS.map((p) => ({ name: p.name, kind: p.kind, find: plain(`${p.name} ${known(p.name) ?? ''} ${p.kind} ${p.words}`), scheme: p.build((t) => tr(t)) })), [lang.value, english.value]);
  // La recherche connaît aussi les noms anglais.
  useEffect(() => { void loadEnglish().catch(() => {}); }, []);
  const query = useSignal('');
  const terms = plain(query.value).split(/\s+/).filter(Boolean);
  const shown = made.filter((m) => terms.every((t) => m.find.includes(t)));
  const open = (s: Scheme) => {
    const old = bench.value.value;
    if (!old.pieces.length && !old.notes.length) commit(s, new Set());
    else {
      // Un second montage se pose à droite du premier.
      if (full(s.pieces.length + s.notes.length)) return;
      const box = (q: Scheme) => sceneBox(q, q.pieces.map((p) => paint(p, PAPER, words())), q.notes.map((n) => paintNote(q, n, noteText(n))));
      const [a, b] = [box(old), box(s)];
      const [dx, dy] = [a.x + a.w + 60 - b.x, a.y + a.h - (b.y + b.h)];
      const up = old.nextId;
      const add = {
        pieces: s.pieces.map((p) => ({ ...p, id: p.id + up, x: p.x + dx, y: p.y + dy })),
        notes: s.notes.map((n) => ({ ...n, id: n.id + up, x: n.x + dx, y: n.y + dy, to: n.to && { ...n.to, piece: n.to.piece === null ? null : n.to.piece + up } })),
      };
      commit({ pieces: [...old.pieces, ...add.pieces], notes: [...old.notes, ...add.notes], nextId: up + s.nextId }, new Set([...add.pieces, ...add.notes].map((q) => q.id)));
    }
    tab.value = 'draw';
    requestAnimationFrame(() => fitBench());
  };
  return (
    <>
      <h2>{tr('Montages de départ')}<span class="count">{made.length}</span></h2>
      <label class="find wide-find"><Icon name="search" size={17} /><input type="search" value={query.value} maxLength={60} placeholder={tr('Chercher un montage')} aria-label={tr('Chercher un montage')} onInput={(e) => (query.value = e.currentTarget.value)} /></label>
      {!shown.length && <p class="muted">{tr('Aucun montage ne correspond.')}</p>}
      {PRESET_KINDS.map((k) => ({ k, list: shown.filter((m) => m.kind === k) })).filter((g) => g.list.length).map((g) => <section class="setup-kind" key={g.k}><h3>{tr(g.k)}</h3><ul class="setups">{g.list.map((m) => <li key={m.name}><button onClick={() => open(m.scheme)}><Preview scheme={m.scheme} /><span>{tr(m.name)}</span></button></li>)}</ul></section>)}
    </>
  );
}

function FromTable() {
  const list = reagents.value.value;
  return (
    <>
      <h2>{tr('Légendes du tableau de réactifs')}</h2>
      {list.length === 0 ? <p class="muted">{tr('Remplis l’espace Réactifs : chaque ligne pourra servir de légende, avec ses quantités toujours à jour.')}</p>
        : <ul class="families">{list.map((r) => <li key={r.id}><button onClick={() => write(r.id)}>{r.name || r.formula || tr('Ligne sans nom')}<Icon name="plus" size={16} /></button></li>)}</ul>}
    </>
  );
}

export function BenchSpace() {
  const s = bench.value.value;
  const p = only();
  const n = picked.value.size === 1 ? s.notes.find((x) => picked.value.has(x.id)) : undefined;
  const some = picked.value.size > 0;
  const c = carry.value;
  return (
    <>
      <div class="tabs" role="group" aria-label={tr('Affichage')}>
        {([['draw', 'Schéma'], ['why', 'Réglages et montages']] as const).map(([k, l]) => <button key={k} aria-pressed={tab.value === k} onClick={() => (tab.value = k)}>{tr(l)}</button>)}
      </div>
      <Palette />
      <main>
        <BenchCanvas />
        {!s.pieces.length && !s.notes.length && <p class="invite">{tr('Choisis un montage de départ, ou ajoute une pièce de verrerie')}</p>}
        <div class="dock" role="group" aria-label={tr('Actions sur le schéma')}>
          <button class="tool" title={tr('Déplacer la feuille : glisse sans toucher aux pièces (M)')} aria-label={tr('Déplacer la feuille')} aria-pressed={hand.value} onClick={() => (hand.value = !hand.value)}><Icon name="hand" size={18} /></button>
          <button title={tr('Ajouter une légende (T)')} onClick={() => write()}><Icon name="type" size={18} /><span>{tr('Légende')}</span></button>
          {pieces().length > 0 && (
            <>
              <button class="tool" title={tr('Tourner à gauche')} aria-label={tr('Tourner à gauche')} onClick={() => spin(-15)}><Icon name="rotate-ccw" size={18} /></button>
              <button class="tool" title={tr('Tourner à droite (R)')} aria-label={tr('Tourner à droite')} onClick={() => spin(15)}><Icon name="rotate-cw" size={18} /></button>
            </>
          )}
          {p && <button class="tool" title={tr('Retourner la pièce')} aria-label={tr('Retourner la pièce')} onClick={flip}><Icon name="flip-horizontal-2" size={18} /></button>}
          {joined() && <button title={tr('Sortir la pièce du montage (Alt et glisser)')} onClick={detach}><Icon name="unlink" size={18} /><span>{tr('Détacher')}</span></button>}
          {some && (
            <>
              <button class="tool" title={tr('Dupliquer (Ctrl D)')} aria-label={tr('Dupliquer')} onClick={copy}><Icon name="copy" size={18} /></button>
              <button class="tool" title={tr('Effacer la sélection (Suppr)')} aria-label={tr('Effacer la sélection')} onClick={erase}><Icon name="trash-2" size={18} /></button>
            </>
          )}
          <span class="rule-v" />
          <button class="tool" title={tr('Réduire')} aria-label={tr('Réduire')} onClick={() => zoom(size.value.w / 2, size.value.h / 2, 1 / 1.25)}><Icon name="minus" size={18} /></button>
          <button class="tool" title={tr('Agrandir')} aria-label={tr('Agrandir')} onClick={() => zoom(size.value.w / 2, size.value.h / 2, 1.25)}><Icon name="plus" size={18} /></button>
          <button class="tool" title={tr('Voir tout le dessin')} aria-label={tr('Voir tout le dessin')} onClick={() => fitBench()}><Icon name="focus" size={18} /></button>
          <WideSheet />
        </div>
      </main>
      <aside class="side"><div class="scroll">
        {p && <PieceForm key={p.id} p={p} />}
        {n && <NoteForm key={n.id} n={n} />}
        {!p && !n && picked.value.size > 1 && <p class="muted">{tr('{n} éléments choisis', { n: picked.value.size })}</p>}
        <Setups />
        <FromTable />
      </div></aside>
      {c && <div class="carried" style={{ left: `${c.at.x}px`, top: `${c.at.y}px`, scale: String(view.value.k) }}><Preview scheme={sample(c.kind)} pad={0} real /></div>}
    </>
  );
}
