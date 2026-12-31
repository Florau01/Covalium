// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { V3 } from '../core/space';
import { UFF } from './uffParams';

export interface UffAtom extends V3 { readonly el: string }
export interface UffBond { readonly a: number; readonly b: number; /** 1,5 pour une liaison aromatique. */ readonly order: number }

/** Colonne 16 : la torsion y suit une règle à part. */
const CHALCOGENS = new Set(['O', 'S', 'Se', 'Te']);
/** Avec deux voisins seulement, ces métaux sont linéaires : R–Mg–X, R–Zn–R… */
const LINEAR = new Set(['Be', 'Mg', 'Zn', 'Cd', 'Hg']);
type Row = (typeof UFF)[string];

/** Type UFF d'un atome d'après ses liaisons. */
function typeOf(el: string, sum: number, orders: readonly number[], flat: boolean): string {
  const [triple, doubles, aromatic] = [orders.some((o) => o === 3), orders.filter((o) => o === 2).length, orders.some((o) => o === 1.5)];
  const linear = triple || doubles > 1;
  const pick = (one: string, res: string, two: string, three: string) => (linear ? one : aromatic || (flat && !doubles) ? res : doubles ? two : three);
  switch (el) {
    case 'H': return 'H_';
    case 'C': return pick('C_1', 'C_R', 'C_2', 'C_3');
    case 'N': return doubles > 1 && orders.length > 2 ? 'N_R' : pick('N_1', 'N_R', 'N_2', 'N_3');
    case 'O': return pick('O_1', 'O_R', 'O_2', 'O_3');
    case 'S': return aromatic ? 'S_R' : orders.length === 1 && doubles ? 'S_2' : sum > 5 ? 'S_3+6' : sum > 3 ? 'S_3+4' : 'S_3+2';
    case 'P': return sum > 3 ? 'P_3+5' : 'P_3+3';
    case 'B': return orders.length > 3 ? 'B_3' : 'B_2';
  }
  const known = Object.keys(UFF).filter((k) => k === el || k === `${el}_` || (k.startsWith(el) && /^[_\d+]/.test(k.slice(el.length))));
  if (!known.length) throw new Error(`Aucun paramètre pour ${el}`);
  // Plusieurs états d'oxydation : celui dont la valence est la plus proche.
  return known.sort((p, q) => Math.abs(Number(p.split('+')[1] ?? sum) - sum) - Math.abs(Number(q.split('+')[1] ?? sum) - sum))[0];
}

/** Champ de force universel : couvre les éléments que MMFF94 ignore (B, Li, Mg, Se, Sn, métaux…). Énergies en kcal/mol. */
export class Uff {
  readonly x: Float64Array;
  private readonly n: number;
  private readonly f: Float64Array;
  private readonly stretch: [number, number, number, number][] = [];
  private readonly pairs: [number, number, number, number][] = [];
  /** Termes à trois ou quatre atomes, avec leur énergie ; la force est dérivée numériquement, terme par terme. */
  private readonly terms: { readonly ids: readonly number[]; readonly e: (p: Float64Array) => number }[] = [];

  constructor(atoms: readonly UffAtom[], bonds: readonly UffBond[]) {
    this.n = atoms.length;
    this.x = Float64Array.from(atoms.flatMap((a) => [a.x, a.y, a.z]));
    this.f = new Float64Array(3 * this.n);
    const near: { to: number; order: number }[][] = atoms.map(() => []);
    for (const b of bonds) { near[b.a].push({ to: b.b, order: b.order }); near[b.b].push({ to: b.a, order: b.order }); }
    const unsaturated = near.map((l) => l.some((b) => b.order > 1));
    const names = atoms.map((a, i) => typeOf(a.el, near[i].reduce((s, b) => s + b.order, 0), near[i].map((b) => b.order), (a.el === 'N' || a.el === 'O') && !unsaturated[i] && near[i].some((b) => unsaturated[b.to] && atoms[b.to].el !== 'P' && atoms[b.to].el !== 'S')));
    const p = names.map((t): Row => UFF[t]);
    const hybrid = names.map((t) => t[2] === 'R' ? 'R' : (/^.[_a-z]?_?(\d)/.exec(t)?.[1] ?? '0'));
    const flat = names.map((t) => /^[CNO]_[2R]$|^S_[2R]$|^B_2$/.test(t));
    const sp3 = names.map((_, i) => hybrid[i] === '3');
    const rest = new Map<string, number>();
    const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
    const orderOf = (o: number, i: number, j: number) => ((names[i] === 'C_R' || names[i] === 'C_2') && names[j] === 'N_R' && o === 1 && near[i].some((b) => b.order === 2 && atoms[b.to].el === 'O') ? 1.41 : o);
    const length = (i: number, j: number, o: number) => {
      const [a, b] = [p[i], p[j]];
      return a[0] + b[0] - 0.1332 * (a[0] + b[0]) * Math.log(o) - (a[0] * b[0] * (Math.sqrt(a[7]) - Math.sqrt(b[7])) ** 2) / (a[7] * a[0] + b[7] * b[0]);
    };
    const close = new Set<string>();
    for (const b of bonds) {
      const o = Math.max(orderOf(b.order, b.a, b.b), orderOf(b.order, b.b, b.a));
      const r = length(b.a, b.b, o);
      rest.set(key(b.a, b.b), r);
      close.add(key(b.a, b.b));
      this.stretch.push([b.a, b.b, r, (664.12 * p[b.a][4] * p[b.b][4]) / r ** 3]);
    }
    near.forEach((l, j) => {
      for (let u = 0; u < l.length; u++) for (let v = u + 1; v < l.length; v++) {
        const [i, k] = [l[u].to, l[v].to];
        close.add(key(i, k));
        this.bend(i, j, k, rest.get(key(i, j))!, rest.get(key(j, k))!, p, names[j], l.length === 2 && LINEAR.has(atoms[j].el));
      }
      if (l.length === 3 && /^[CNO]_[2R]$/.test(names[j])) {
        const K = (atoms[j].el === 'C' && l.some((b) => names[b.to] === 'O_2') ? 50 : 6) / 3;
        for (let t = 0; t < 3; t++) { const [i, k, m] = [l[t].to, l[(t + 1) % 3].to, l[(t + 2) % 3].to]; this.terms.push({ ids: [i, j, k, m], e: (q) => K * (1 - wilson(q, i, j, k, m)) }); }
      }
    });
    for (const b of bonds) {
      const [j, k] = [b.a, b.b];
      const [left, right] = [near[j].filter((x) => x.to !== k), near[k].filter((x) => x.to !== j)];
      const count = left.length * right.length;
      if (!count) continue;
      for (const { to: i } of left) for (const { to: l } of right) {
        if (i === l) continue;
        let [V, n, c0] = [0, 0, 0];
        if (sp3[j] && sp3[k]) {
          [V, n, c0] = [Math.sqrt(p[j][5] * p[k][5]), 3, -1];
          if (b.order === 1 && CHALCOGENS.has(atoms[j].el) && CHALCOGENS.has(atoms[k].el)) [V, n, c0] = [Math.sqrt((atoms[j].el === 'O' ? 2 : 6.8) * (atoms[k].el === 'O' ? 2 : 6.8)), 2, -1];
        } else if (flat[j] && flat[k]) [V, n, c0] = [5 * Math.sqrt(p[j][6] * p[k][6]) * (1 + 4.18 * Math.log(b.order)), 2, 1];
        else if ((flat[j] && sp3[k]) || (sp3[j] && flat[k])) {
          [V, n, c0] = [1, 6, 1];
          const [s, t] = sp3[j] ? [j, k] : [k, j];
          if (b.order === 1 && CHALCOGENS.has(atoms[s].el) && !CHALCOGENS.has(atoms[t].el)) [V, n, c0] = [5 * Math.sqrt(p[j][6] * p[k][6]) * (1 + 4.18 * Math.log(b.order)), 2, -1];
          else if (flat[i] || flat[l]) [V, n, c0] = [2, 3, -1];
        } else continue;
        const h = V / 2 / count;
        this.terms.push({ ids: [i, j, k, l], e: (q) => h * (1 - c0 * multiple(cosTorsion(q, i, j, k, l), n)) });
      }
    }
    for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) if (!close.has(key(i, j))) this.pairs.push([i, j, Math.sqrt(p[i][2] * p[j][2]), Math.sqrt(p[i][3] * p[j][3])]);
  }

  private bend(i: number, j: number, k: number, a: number, b: number, p: readonly Row[], name: string, straight: boolean): void {
    const natural = straight ? 180 : p[j][1];
    const t0 = (natural * Math.PI) / 180;
    const c = Math.cos(t0);
    const r2 = a * a + b * b - 2 * a * b * c;
    const K = ((664.12 * p[i][4] * p[k][4]) / r2 ** 2.5) * (3 * a * b * (1 - c * c) - r2 * c);
    // Angle naturel de 180, 120 ou 90° : un seul terme périodique ; sinon un développement en cosinus.
    const n = natural === 180 ? 1 : natural === 120 || /^[CNO]_[2R]$/.test(name) ? 3 : natural === 90 && !/_3/.test(name) ? 4 : 0;
    if (n === 1) this.terms.push({ ids: [i, j, k], e: (q) => K * (1 + cosAngle(q, i, j, k)) });
    else if (n) this.terms.push({ ids: [i, j, k], e: (q) => { const x = cosAngle(q, i, j, k); return (K / (n * n)) * (1 - multiple(x, n)); } });
    else {
      const c2 = 1 / (4 * Math.sin(t0) ** 2);
      const [c1, c0] = [-4 * c2 * c, c2 * (2 * c * c + 1)];
      this.terms.push({ ids: [i, j, k], e: (q) => { const x = cosAngle(q, i, j, k); return K * (c0 + c1 * x + c2 * (2 * x * x - 1)); } });
    }
  }

  private pairwise(forces: boolean): number {
    const { x, f } = this;
    let e = 0;
    const push = (i: number, j: number, dEdr: number, r: number) => { for (let k = 0; k < 3; k++) { const g = (dEdr * (x[3 * i + k] - x[3 * j + k])) / r; f[3 * i + k] -= g; f[3 * j + k] += g; } };
    const dist = (i: number, j: number) => Math.max(0.1, Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]));
    for (const [i, j, r0, k] of this.stretch) { const r = dist(i, j); e += 0.5 * k * (r - r0) ** 2; if (forces) push(i, j, k * (r - r0), r); }
    for (const [i, j, x0, d] of this.pairs) { const r = Math.max(dist(i, j), x0 * 0.35); const s = (x0 / r) ** 6; e += d * (s * s - 2 * s); if (forces) push(i, j, (12 * d * (s - s * s)) / r, r); }
    return e;
  }

  energy(): number {
    return this.pairwise(false) + this.terms.reduce((s, t) => s + t.e(this.x), 0);
  }

  /** Descente amortie, arrêtée quand plus aucune force ne dépasse `tolerance` ou après `steps` pas. */
  minimise(steps = 1500, tolerance = 0.05): void {
    const { x, f } = this;
    const v = new Float64Array(x.length);
    const H = 1e-5;
    let [dt, alpha, good] = [0.01, 0.1, 0];
    for (let s = 0; s < steps; s++) {
      f.fill(0);
      this.pairwise(true);
      for (const t of this.terms) for (const i of t.ids) for (let k = 3 * i; k < 3 * i + 3; k++) {
        const keep = x[k];
        x[k] = keep + H; const up = t.e(x);
        x[k] = keep - H; f[k] -= (up - t.e(x)) / (2 * H);
        x[k] = keep;
      }
      let [p, ff, vv, worst] = [0, 0, 0, 0];
      for (let i = 0; i < x.length; i++) { p += f[i] * v[i]; ff += f[i] * f[i]; vv += v[i] * v[i]; worst = Math.max(worst, Math.abs(f[i])); }
      if (worst < tolerance) return;
      if (p > 0) { const mix = alpha * Math.sqrt(vv / ff); for (let i = 0; i < v.length; i++) v[i] = (1 - alpha) * v[i] + mix * f[i]; if (++good > 5) { dt = Math.min(dt * 1.1, 0.07); alpha *= 0.99; } } else { v.fill(0); dt *= 0.5; alpha = 0.1; good = 0; }
      for (let i = 0; i < x.length; i++) { v[i] += dt * f[i]; x[i] += Math.max(-0.1, Math.min(0.1, dt * v[i])); }
    }
  }
}

/** cos(n·θ) à partir de cos θ. */
const multiple = (c: number, n: number): number => { let [a, b] = [1, c]; for (let i = 1; i < n; i++) [a, b] = [b, 2 * c * b - a]; return b; };
function cosAngle(q: Float64Array, i: number, j: number, k: number): number {
  const [I, J, K] = [3 * i, 3 * j, 3 * k];
  const [ax, ay, az, bx, by, bz] = [q[I] - q[J], q[I + 1] - q[J + 1], q[I + 2] - q[J + 2], q[K] - q[J], q[K + 1] - q[J + 1], q[K + 2] - q[J + 2]];
  return Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1e-9)));
}
function cosTorsion(q: Float64Array, i: number, j: number, k: number, l: number): number {
  const [I, J, K, L] = [3 * i, 3 * j, 3 * k, 3 * l];
  const [ax, ay, az] = [q[I] - q[J], q[I + 1] - q[J + 1], q[I + 2] - q[J + 2]];
  const [bx, by, bz] = [q[K] - q[J], q[K + 1] - q[J + 1], q[K + 2] - q[J + 2]];
  const [cx, cy, cz] = [q[L] - q[K], q[L + 1] - q[K + 1], q[L + 2] - q[K + 2]];
  const [ux, uy, uz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const [vx, vy, vz] = [cy * bz - cz * by, cz * bx - cx * bz, cx * by - cy * bx];
  const n = Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz));
  return n < 1e-8 ? 1 : Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / n));
}
/** Cosinus de l'angle entre la liaison j–m et le plan i, j, k. */
function wilson(q: Float64Array, i: number, j: number, k: number, m: number): number {
  const at = (a: number) => [q[3 * a] - q[3 * j], q[3 * a + 1] - q[3 * j + 1], q[3 * a + 2] - q[3 * j + 2]];
  const [a, b, c] = [at(i), at(k), at(m)];
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const s = (n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) / (Math.hypot(...n) * Math.hypot(...c) || 1e-9);
  return Math.sqrt(Math.max(0, 1 - s * s));
}
