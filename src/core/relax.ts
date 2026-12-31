// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { V3 } from './space';

/** Ressorts d'une structure idéalisée. Ce n'est pas un calcul d'énergie : seules les longueurs et les angles usuels sont imposés. */
export interface Springs {
  /** Couples i, j, distance visée, raideur. */
  readonly pull: ReadonlyArray<readonly [number, number, number, number]>;
  /** Quatre atomes à garder dans un même plan. */
  readonly flat: ReadonlyArray<readonly [number, number, number, number]>;
  /** Couples qui se repoussent en dessous d'une distance. */
  readonly push: ReadonlyArray<readonly [number, number, number]>;
}

/** Descente amortie (FIRE), entièrement déterministe. */
export function relax(start: readonly V3[], s: Springs, steps = 1500): { points: V3[]; worst: number } {
  const n = start.length;
  const x = new Float64Array(3 * n);
  start.forEach((p, i) => { x[3 * i] = p.x; x[3 * i + 1] = p.y; x[3 * i + 2] = p.z; });
  const v = new Float64Array(3 * n);
  const f = new Float64Array(3 * n);
  const pair = (i: number, j: number, d0: number, k: number, onlyPush: boolean) => {
    const [a, b] = [3 * i, 3 * j];
    const [dx, dy, dz] = [x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (onlyPush && d2 >= d0 * d0) return;
    const d = Math.sqrt(d2) || 1e-6;
    const g = (-2 * k * (d - d0)) / d;
    f[a] += g * dx; f[a + 1] += g * dy; f[a + 2] += g * dz;
    f[b] -= g * dx; f[b + 1] -= g * dy; f[b + 2] -= g * dz;
  };
  const forces = () => {
    f.fill(0);
    for (const [i, j, d, k] of s.pull) pair(i, j, d, k, false);
    for (const [i, j, d] of s.push) pair(i, j, d, 0.6, true);
    for (const [i, j, k, l] of s.flat) {
      const [I, J, K, L] = [3 * i, 3 * j, 3 * k, 3 * l];
      const [ax, ay, az] = [x[I] - x[J], x[I + 1] - x[J + 1], x[I + 2] - x[J + 2]];
      const [bx, by, bz] = [x[K] - x[J], x[K + 1] - x[J + 1], x[K + 2] - x[J + 2]];
      const [cx, cy, cz] = [x[L] - x[J], x[L + 1] - x[J + 1], x[L + 2] - x[J + 2]];
      const [ux, uy, uz] = [by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx];
      const [vx, vy, vz] = [cy * az - cz * ay, cz * ax - cx * az, cx * ay - cy * ax];
      const [wx, wy, wz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const g = -0.5 * (ax * ux + ay * uy + az * uz);
      f[I] += g * ux; f[I + 1] += g * uy; f[I + 2] += g * uz;
      f[K] += g * vx; f[K + 1] += g * vy; f[K + 2] += g * vz;
      f[L] += g * wx; f[L + 1] += g * wy; f[L + 2] += g * wz;
      f[J] -= g * (ux + vx + wx); f[J + 1] -= g * (uy + vy + wy); f[J + 2] -= g * (uz + vz + wz);
    }
  };
  let dt = 0.05;
  let alpha = 0.1;
  let good = 0;
  let worst = Infinity;
  for (let t = 0; t < steps && worst > 1e-3; t++) {
    forces();
    let p = 0;
    let ff = 0;
    let vv = 0;
    worst = 0;
    for (let i = 0; i < 3 * n; i++) { p += f[i] * v[i]; ff += f[i] * f[i]; vv += v[i] * v[i]; worst = Math.max(worst, Math.abs(f[i])); }
    if (p > 0) {
      const mix = alpha * Math.sqrt(vv / (ff || 1));
      for (let i = 0; i < 3 * n; i++) v[i] = (1 - alpha) * v[i] + mix * f[i];
      if (++good > 5) { dt = Math.min(dt * 1.1, 0.22); alpha *= 0.99; }
    } else { v.fill(0); dt *= 0.5; alpha = 0.1; good = 0; }
    for (let i = 0; i < 3 * n; i++) {
      v[i] += dt * f[i];
      // Un pas borné évite tout emballement au départ.
      x[i] += Math.max(-0.15, Math.min(0.15, dt * v[i]));
    }
  }
  return { points: Array.from({ length: n }, (_, i) => ({ x: x[3 * i], y: x[3 * i + 1], z: x[3 * i + 2] })), worst };
}
