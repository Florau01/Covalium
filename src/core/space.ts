// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Géométrie dans l'espace : torsions et rotations autour d'une liaison. */
export interface V3 { readonly x: number; readonly y: number; readonly z: number }
export const v3 = (x: number, y: number, z: number): V3 => ({ x, y, z });
export const minus = (a: V3, b: V3): V3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const plus = (a: V3, b: V3): V3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const scale = (a: V3, k: number): V3 => v3(a.x * k, a.y * k, a.z * k);
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const length = (a: V3): number => Math.sqrt(dot(a, a));
export const unit = (a: V3): V3 => scale(a, 1 / (length(a) || 1));

/** Angle dièdre a–b–c–d en degrés, dans ]-180, 180] ; positif si d est tourné dans le sens horaire vu de b vers c. */
export function torsion(a: V3, b: V3, c: V3, d: V3): number {
  const axis = unit(minus(c, b));
  const flat = (v: V3) => minus(v, scale(axis, dot(v, axis)));
  const [u, w] = [flat(minus(a, b)), flat(minus(d, c))];
  return (Math.atan2(dot(cross(u, w), axis), dot(u, w)) * 180) / Math.PI;
}

/** Tourne un point autour de l'axe passant par `o`, de direction unitaire `k`. */
export function turnAbout(p: V3, o: V3, k: V3, deg: number): V3 {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const v = minus(p, o);
  return plus(o, plus(plus(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c))));
}

/** Atomes du côté de `to` quand on coupe la liaison from–to, ou null si elle appartient à un cycle. */
export function sideOf(bonds: ReadonlyArray<{ a: number; b: number }>, from: number, to: number): Set<number> | null {
  const near = new Map<number, number[]>();
  for (const { a, b } of bonds) for (const [p, q] of [[a, b], [b, a]]) (near.get(p) ?? near.set(p, []).get(p)!).push(q);
  const seen = new Set([to]);
  const todo = [to];
  while (todo.length) {
    const u = todo.pop()!;
    for (const n of near.get(u) ?? []) {
      if (u === to && n === from) continue;
      if (n === from) return null;
      if (!seen.has(n)) { seen.add(n); todo.push(n); }
    }
  }
  return seen;
}
