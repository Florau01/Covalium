// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Built, type Inside, isKind, kindOf, type Nozzle, type PieceKind, type Port, type Pt, turn } from './pieces';

export const TINTS = ['water', 'yellow', 'orange', 'red', 'pink', 'violet', 'blue', 'green', 'brown', 'white'] as const;
export type Tint = (typeof TINTS)[number];

export interface Piece {
  readonly id: number;
  readonly kind: PieceKind;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly flip: boolean;
  /** Hauteur de liquide, de 0 (vide) à 1. */
  readonly level: number;
  readonly tint: Tint;
  /** Intensité de la couleur, de 0 (incolore) à 1 : une solution diluée est plus pâle. */
  readonly strength: number;
  /** Hauteur de la phase inférieure, comptée dans la même échelle. */
  readonly level2: number;
  readonly tint2: Tint;
  readonly inside: Inside;
  /** Montre le sens de circulation de l'eau, du vide ou du gaz. */
  readonly flow: boolean;
  readonly size: number;
  readonly text: string;
}

export interface Note {
  readonly id: number;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** Bout du trait de rappel : dans le repère d'une pièce, ou sur la feuille si `piece` est nul. */
  readonly to: { readonly piece: number | null; readonly x: number; readonly y: number } | null;
  /** Ligne du tableau de réactifs reprise dans la légende. */
  readonly reagent: number | null;
}

export interface Scheme { readonly pieces: readonly Piece[]; readonly notes: readonly Note[]; readonly nextId: number }
export const EMPTY_SCHEME: Scheme = { pieces: [], notes: [], nextId: 1 };
export const MAX_ITEMS = 200;

export function newPiece(kind: PieceKind, id: number, patch: Partial<Piece> = {}): Piece {
  const k = kindOf(kind);
  return {
    id, kind, x: 0, y: 0, angle: 0, flip: false, level: k.level ?? 0, tint: k.tint ?? 'water', strength: 1, level2: k.phases ? (k.level ?? 0) * 0.55 : 0, tint2: 'yellow', inside: 'none', flow: false,
    size: k.size?.start ?? 0, text: k.text?.start ?? '', ...patch,
  };
}

export const kindOfPiece = (p: Pick<Piece, 'kind'>) => kindOf(p.kind);
const cache = new Map<string, Built>();
/** Géométrie locale d'une pièce ; seuls quelques réglages la changent, elle est donc gardée en mémoire. */
export function geometry(p: Pick<Piece, 'kind' | 'size' | 'text' | 'inside'>): Built {
  const key = `${p.kind}|${p.size}|${p.inside}|${p.text}`;
  let b = cache.get(key);
  if (!b) {
    if (cache.size > 500) cache.clear();
    b = kindOf(p.kind).build({ size: p.size, text: p.text, inside: p.inside });
    cache.set(key, b);
  }
  return b;
}

const wrap = (a: number) => ((((a % 360) + 540) % 360) - 180);
export const place = (p: Pick<Piece, 'x' | 'y' | 'angle' | 'flip'>, q: Pt): Pt => {
  const r = turn({ x: p.flip ? -q.x : q.x, y: q.y }, p.angle);
  return { x: p.x + r.x, y: p.y + r.y };
};
export const unplace = (p: Pick<Piece, 'x' | 'y' | 'angle' | 'flip'>, q: Pt): Pt => {
  const r = turn({ x: q.x - p.x, y: q.y - p.y }, -p.angle);
  return { x: p.flip ? -r.x : r.x, y: r.y };
};
const worldDir = (p: Pick<Piece, 'angle' | 'flip'>, dir: number) => wrap((p.flip ? 180 - dir : dir) + p.angle);
export interface WorldPort extends Port { readonly piece: number; readonly index: number }
export const portsOf = (p: Piece): WorldPort[] => geometry(p).ports.map((q, index) => ({ ...q, ...place(p, q), dir: worldDir(p, q.dir), piece: p.id, index }));
export const nozzlesOf = (p: Piece): Nozzle[] => geometry(p).nozzles.map((n) => ({ ...n, ...place(p, n), dir: worldDir(p, n.dir) }));

/** Un mâle entre dans une femelle du même genre ; une tige entre aussi dans un rodage, et un rodage dans un col ouvert. */
export const compatible = (a: Port, b: Port): boolean =>
  a.male !== b.male && (a.fit === b.fit || ((a.fit === 'cone' || a.fit === 'open') && (b.fit === 'cone' || b.fit === 'open')));

const touching = (a: WorldPort, b: WorldPort) =>
  compatible(a, b) && Math.hypot(a.x - b.x, a.y - b.y) < 1 && (a.loose || Math.abs(wrap(a.dir - b.dir - 180)) < 2);

export interface Link { readonly a: WorldPort; readonly b: WorldPort }
/** Les emboîtements se lisent dans la géométrie : rien à tenir à jour. */
export function links(s: Pick<Scheme, 'pieces'>): Link[] {
  const all = s.pieces.map(portsOf);
  const out: Link[] = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) for (const a of all[i]) for (const b of all[j]) if (touching(a, b)) out.push({ a, b });
  return out;
}

/** Pièces solidaires de `id`, elle comprise. */
export function assembly(s: Scheme, id: number): Set<number> {
  const ls = links(s);
  const seen = new Set([id]);
  const todo = [id];
  while (todo.length) {
    const p = todo.pop()!;
    for (const l of ls) {
      for (const [m, n] of [[l.a, l.b], [l.b, l.a]] as const) if (m.piece === p && !seen.has(n.piece)) { seen.add(n.piece); todo.push(n.piece); }
    }
  }
  return seen;
}

/** Déplace des pièces avec leurs légendes, et les légendes libres désignées. */
export function shiftPieces(s: Scheme, ids: ReadonlySet<number>, dx: number, dy: number): Scheme {
  return {
    ...s,
    pieces: s.pieces.map((p) => (ids.has(p.id) ? { ...p, x: p.x + dx, y: p.y + dy } : p)),
    notes: s.notes.map((n) => (ids.has(n.id) || (n.to?.piece != null && ids.has(n.to.piece)) ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
  };
}

/** Fait tourner un groupe de pièces autour d'un point ; les textes restent droits. */
export function rotateAround(s: Scheme, ids: ReadonlySet<number>, c: Pt, deg: number): Scheme {
  if (!deg) return s;
  const go = <T extends Pt>(p: T): T => { const r = turn({ x: p.x - c.x, y: p.y - c.y }, deg); return { ...p, x: c.x + r.x, y: c.y + r.y }; };
  return {
    ...s,
    pieces: s.pieces.map((p) => (ids.has(p.id) ? { ...go(p), angle: wrap(p.angle + deg) } : p)),
    notes: s.notes.map((n) => (ids.has(n.id) || (n.to?.piece != null && ids.has(n.to.piece)) ? go(n) : n)),
  };
}

export interface Snap { readonly scheme: Scheme; readonly at: Pt }

/** Emboîte le groupe déplacé si l'un de ses ports libres est assez près d'un port libre compatible. */
export function snap(s: Scheme, moving: ReadonlySet<number>, reach: number): Snap | null {
  const busy = new Set(links(s).flatMap((l) => [`${l.a.piece}:${l.a.index}`, `${l.b.piece}:${l.b.index}`]));
  const free = s.pieces.flatMap(portsOf).filter((p) => !busy.has(`${p.piece}:${p.index}`));
  const [mine, others] = [free.filter((p) => moving.has(p.piece)), free.filter((p) => !moving.has(p.piece))];
  let best: { a: WorldPort; b: WorldPort; d: number } | null = null;
  for (const a of mine) for (const b of others) {
    if (!compatible(a, b)) continue;
    // Un assemblage ne bascule pas tout entier pour s'emboîter ; une pièce seule, si.
    const tilt = a.loose ? 0 : Math.abs(wrap(b.dir + 180 - a.dir));
    if (moving.size > 1 && tilt > 1) continue;
    const d = Math.hypot(a.x - b.x, a.y - b.y) + tilt * 0.02;
    if (d < reach && (!best || d < best.d)) best = { a, b, d };
  }
  if (best) {
    const { a, b } = best;
    const turned = a.loose ? s : rotateAround(s, moving, a, wrap(b.dir + 180 - a.dir));
    return { scheme: shiftPieces(turned, moving, b.x - a.x, b.y - a.y), at: b };
  }
  return snapRod(s, moving, reach);
}

/** La noix d'une pince ou d'un anneau vient se placer sur la tige d'une potence, à n'importe quelle hauteur. */
function snapRod(s: Scheme, moving: ReadonlySet<number>, reach: number): Snap | null {
  const nuts = s.pieces.filter((p) => p.kind === 'clamp' || p.kind === 'ring');
  for (const st of s.pieces.filter((p) => p.kind === 'stand')) for (const n of nuts) {
    if (moving.has(st.id) === moving.has(n.id)) continue;
    const nut = place(n, { x: -n.size, y: 0 });
    const dx = st.x - nut.x;
    if (Math.abs(dx) > 0.01 && Math.abs(dx) < reach && nut.y < st.y && nut.y > st.y - st.size) {
      return { scheme: shiftPieces(s, moving, moving.has(n.id) ? dx : -dx, 0), at: { x: st.x, y: nut.y } };
    }
  }
  return null;
}

/** Ajoute une pièce en l'emboîtant sur `on` si un port libre s'y prête, sinon au point donné. */
export function addPiece(s: Scheme, kind: PieceKind, at: Pt, on: number | null = null, patch: Partial<Piece> = {}): { scheme: Scheme; id: number; joined: boolean } {
  const id = s.nextId;
  const fresh = newPiece(kind, id, { x: at.x, y: at.y, ...patch });
  const base: Scheme = { ...s, pieces: [...s.pieces, fresh], nextId: id + 1 };
  if (on !== null) {
    const group = assembly(s, on);
    const busy = new Set(links(s).flatMap((l) => [`${l.a.piece}:${l.a.index}`, `${l.b.piece}:${l.b.index}`]));
    // La pièce choisie d'abord, puis le reste du montage.
    const free = s.pieces.filter((p) => group.has(p.id)).sort((a, b) => Number(b.id === on) - Number(a.id === on)).flatMap(portsOf).filter((p) => !busy.has(`${p.piece}:${p.index}`));
    for (const b of free) for (const a of portsOf(fresh)) {
      if (!compatible(a, b)) continue;
      return { scheme: join(base, a, b), id, joined: true };
    }
  }
  return { scheme: base, id, joined: false };
}

function join(s: Scheme, a: WorldPort, b: WorldPort): Scheme {
  const ids = new Set([a.piece]);
  const turned = a.loose ? s : rotateAround(s, ids, a, wrap(b.dir + 180 - a.dir));
  return shiftPieces(turned, ids, b.x - a.x, b.y - a.y);
}

/** Emboîte deux ports désignés par leur nom : sert à écrire les montages de départ. */
export function attach(s: Scheme, kind: PieceKind, own: string, to: number, their: string, patch: Partial<Piece> = {}): { scheme: Scheme; id: number } {
  const target = s.pieces.find((p) => p.id === to);
  const b = target && portsOf(target).find((p) => p.name === their);
  const { scheme, id } = addPiece(s, kind, { x: 0, y: 0 }, null, patch);
  const a = portsOf(scheme.pieces.at(-1)!).find((p) => p.name === own);
  if (!a || !b || !compatible(a, b)) throw new Error(`Emboîtement impossible : ${kind}.${own} sur ${target?.kind}.${their}`);
  return { scheme: join(scheme, a, b), id };
}

export const updatePiece = (s: Scheme, id: number, patch: Partial<Piece>): Scheme => ({ ...s, pieces: s.pieces.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
export const updateNote = (s: Scheme, id: number, patch: Partial<Note>): Scheme => ({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
export function addNote(s: Scheme, n: Omit<Note, 'id'>): { scheme: Scheme; id: number } {
  return { scheme: { ...s, notes: [...s.notes, { ...n, id: s.nextId }], nextId: s.nextId + 1 }, id: s.nextId };
}

/** Retire des pièces et des légendes ; les légendes des pièces retirées partent avec elles. */
export function removeItems(s: Scheme, ids: ReadonlySet<number>): Scheme {
  return {
    ...s, pieces: s.pieces.filter((p) => !ids.has(p.id)),
    notes: s.notes.filter((n) => !ids.has(n.id) && !(n.to?.piece != null && ids.has(n.to.piece))),
  };
}

export function duplicateItems(s: Scheme, ids: ReadonlySet<number>): { scheme: Scheme; ids: Set<number> } {
  let next = s.nextId;
  const map = new Map<number, number>();
  const pieces = s.pieces.filter((p) => ids.has(p.id)).map((p) => { map.set(p.id, next); return { ...p, id: next++, x: p.x + 40, y: p.y + 24 }; });
  const notes = s.notes.filter((n) => ids.has(n.id) || (n.to?.piece != null && ids.has(n.to.piece)))
    .map((n) => { map.set(n.id, next); return { ...n, id: next++, x: n.x + 40, y: n.y + 24, to: n.to && { ...n.to, piece: n.to.piece === null ? null : (map.get(n.to.piece) ?? null) } }; });
  return { scheme: { pieces: [...s.pieces, ...pieces], notes: [...s.notes, ...notes], nextId: next }, ids: new Set(map.values()) };
}

/** Contenu lu dans un fichier : tout est vérifié et borné. */
export function parseScheme(raw: unknown): Scheme {
  if (raw === undefined || raw === null) return EMPTY_SCHEME;
  const bad = (): never => { throw new Error('Le schéma de montage de ce fichier est abîmé'); };
  const r = raw as { pieces?: unknown; notes?: unknown };
  if (typeof raw !== 'object' || !Array.isArray(r.pieces) || !Array.isArray(r.notes) || r.pieces.length > MAX_ITEMS || r.notes.length > MAX_ITEMS) return bad();
  const n = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : bad());
  const t = (v: unknown, max: number): string => (typeof v === 'string' ? clean(v, max) : bad());
  const one = <T extends string>(v: unknown, list: readonly T[]): T => (list.includes(v as T) ? (v as T) : bad());
  const id = (v: unknown): number => (Number.isInteger(v) && (v as number) > 0 && (v as number) < 1e9 ? (v as number) : bad());
  const seen = new Set<number>();
  const unique = (v: unknown) => { const i = id(v); if (seen.has(i)) bad(); seen.add(i); return i; };
  const pieces = (r.pieces as Record<string, unknown>[]).map((p): Piece => {
    if (!p || !isKind(p.kind)) return bad();
    const size = kindOf(p.kind).size;
    return {
      id: unique(p.id), kind: p.kind, x: n(p.x, -1e5, 1e5), y: n(p.y, -1e5, 1e5), angle: wrap(n(p.angle, -360, 360)), flip: p.flip === true, level: n(p.level, 0, 1), tint: one(p.tint, TINTS), strength: p.strength === undefined ? 1 : n(p.strength, 0, 1), level2: n(p.level2, 0, 1), tint2: one(p.tint2, TINTS),
      inside: one(p.inside, ['none', 'bar', 'stones']), flow: p.flow === true, size: size ? n(p.size, size.min, size.max) : 0, text: t(p.text, 200),
    };
  });
  const known = new Set(pieces.map((p) => p.id));
  const notes = (r.notes as Record<string, unknown>[]).map((v): Note => {
    if (!v) return bad();
    const to = v.to as Record<string, unknown> | null;
    const piece = to?.piece === null || to?.piece === undefined ? null : id(to.piece);
    if (piece !== null && !known.has(piece)) return bad();
    return {
      id: unique(v.id), text: t(v.text, 400), x: n(v.x, -1e5, 1e5), y: n(v.y, -1e5, 1e5),
      to: to ? { piece, x: n(to.x, -1e5, 1e5), y: n(to.y, -1e5, 1e5) } : null, reagent: v.reagent === null || v.reagent === undefined ? null : id(v.reagent),
    };
  });
  return { pieces, notes, nextId: Math.max(0, ...seen) + 1 };
}
export const clean = (v: string, max: number): string => v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, max);
