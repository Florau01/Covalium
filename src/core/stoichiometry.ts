// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Composition, molarMass, parseFormula } from './formula';

export type Role = 'reactant' | 'product' | 'catalyst' | 'solvent';
export const ROLES: readonly Role[] = ['reactant', 'product', 'catalyst', 'solvent'];
/** Grandeur saisie par la personne ; les autres en découlent. */
export type Given = 'mass' | 'volume' | 'amount';

export interface Reagent {
  readonly id: number;
  readonly name: string;
  readonly role: Role;
  /** Coefficient stœchiométrique (réactifs et produits). */
  readonly coefficient: number;
  readonly formula: string;
  /** Masse molaire saisie à la main, en g/mol ; sinon déduite de la formule. */
  readonly customMass: number | null;
  readonly given: Given;
  /** Valeur saisie : g, mL ou mmol selon `given`. Pour un produit : ce qui a été obtenu. */
  readonly value: number | null;
  /** Concentration en mol/L pour une solution, sinon null. */
  readonly concentration: number | null;
  /** Masse volumique en g/mL pour un liquide pur. */
  readonly density: number | null;
  /** Pureté en pourcentage massique. */
  readonly purity: number;
}

export const newReagent = (id: number, patch: Partial<Reagent> = {}): Reagent => ({
  id, name: '', role: 'reactant', coefficient: 1, formula: '', customMass: null, given: 'mass', value: null, concentration: null, density: null, purity: 100, ...patch,
});

export interface Quantities {
  readonly molarMass: number | null;
  /** Masse pesée, impuretés comprises, en g. */
  readonly mass: number | null;
  /** Volume prélevé en mL. */
  readonly volume: number | null;
  /** Quantité de matière en mmol. */
  readonly amount: number | null;
}

const ok = (x: number | null): x is number => x !== null && Number.isFinite(x) && x > 0;

export function quantities(r: Reagent): Quantities {
  const c = parseFormula(r.formula);
  const M = ok(r.customMass) ? r.customMass : c ? molarMass(c) : null;
  const p = ok(r.purity) ? Math.min(r.purity, 100) / 100 : 1;
  const none = { molarMass: M, mass: null, volume: null, amount: null };
  if (!ok(r.value)) return none;
  if (ok(r.concentration)) {
    // Solution : le volume et la concentration fixent la quantité ; la masse est celle du soluté.
    const amount = r.given === 'amount' ? r.value : r.given === 'volume' ? r.value * r.concentration : M ? (r.value / M) * 1000 : null;
    return { molarMass: M, amount, volume: amount === null ? null : amount / r.concentration, mass: amount !== null && M ? (amount * M) / 1000 : r.given === 'mass' ? r.value : null };
  }
  const mass = r.given === 'mass' ? r.value : r.given === 'volume' ? (ok(r.density) ? r.value * r.density : null) : M ? (r.value * M) / 1000 / p : null;
  const amount = r.given === 'amount' ? r.value : mass !== null && M ? ((mass * p) / M) * 1000 : null;
  const volume = r.given === 'volume' ? r.value : mass !== null && ok(r.density) ? mass / r.density : null;
  return { molarMass: M, mass, volume, amount };
}

export interface Line extends Quantities {
  readonly reagent: Reagent;
  /** Équivalents par rapport au réactif limitant. */
  readonly equivalents: number | null;
  readonly limiting: boolean;
  /** Produit : quantité (mmol) et masse (g) attendues, rendement en %. */
  readonly expected: { readonly amount: number; readonly mass: number | null } | null;
  readonly yield: number | null;
}

export type Balance = 'balanced' | 'unbalanced' | 'unknown';

export interface Report {
  readonly lines: readonly Line[];
  /** Avancement maximal en mmol, ou null s'il manque une quantité. */
  readonly extent: number | null;
  /** Réactifs dont la quantité est inconnue : l'avancement n'est sûr que s'il n'y en a pas. */
  readonly missing: number;
  readonly balance: Balance;
}

export function report(list: readonly Reagent[]): Report {
  const base = list.map((r) => ({ r, q: quantities(r) }));
  const reactants = base.filter((x) => x.r.role === 'reactant');
  const known = reactants.filter((x) => ok(x.q.amount) && x.r.coefficient > 0);
  const missing = reactants.length - known.length;
  const ratios = known.map((x) => x.q.amount! / x.r.coefficient);
  const extent = known.length && !missing ? Math.min(...ratios) : null;
  const lines = base.map(({ r, q }): Line => {
    const ratio = ok(q.amount) && r.coefficient > 0 ? q.amount! / r.coefficient : null;
    const expected = r.role === 'product' && extent !== null
      ? { amount: extent * r.coefficient, mass: q.molarMass ? (extent * r.coefficient * q.molarMass) / 1000 : null } : null;
    return {
      ...q, reagent: r, expected,
      equivalents: extent === null || q.amount === null ? null : r.role === 'reactant' ? ratio! / extent : r.role === 'catalyst' ? q.amount / extent : null,
      limiting: r.role === 'reactant' && extent !== null && ratio !== null && ratio <= extent * (1 + 1e-9),
      yield: expected && ok(q.amount) ? (q.amount! / expected.amount) * 100 : null,
    };
  });
  return { lines, extent, missing, balance: checkBalance(list) };
}

const sides = (list: readonly Reagent[]) => list.filter((r) => r.role === 'reactant' || r.role === 'product');

export function checkBalance(list: readonly Reagent[]): Balance {
  const eq = sides(list);
  if (!eq.some((r) => r.role === 'reactant') || !eq.some((r) => r.role === 'product')) return 'unknown';
  const total = new Map<string, number>();
  let charge = 0;
  for (const r of eq) {
    const c = parseFormula(r.formula);
    if (!c) return 'unknown';
    const k = r.coefficient * (r.role === 'reactant' ? 1 : -1);
    c.atoms.forEach((n, el) => total.set(el, (total.get(el) ?? 0) + n * k));
    charge += c.charge * k;
  }
  return [...total.values(), charge].every((v) => Math.abs(v) < 1e-9) ? 'balanced' : 'unbalanced';
}

/**
 * Coefficients entiers qui équilibrent la réaction, ou null s'il n'y en a pas,
 * ou s'il y en a plusieurs jeux indépendants. Calcul exact en fractions.
 */
export function balance(list: readonly Reagent[]): ReadonlyMap<number, number> | null {
  const eq = sides(list);
  const comps = eq.map((r) => parseFormula(r.formula));
  if (eq.length < 2 || eq.length > 12 || comps.some((c) => !c)) return null;
  const all = comps as Composition[];
  const elements = [...new Set(all.flatMap((c) => [...c.atoms.keys()]))];
  const rows: Fraction[][] = [
    ...elements.map((el) => all.map((c, j) => frac((c.atoms.get(el) ?? 0) * (eq[j].role === 'reactant' ? 1 : -1)))),
    all.map((c, j) => frac(c.charge * (eq[j].role === 'reactant' ? 1 : -1))),
  ];
  const n = eq.length;
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < n && row < rows.length; col++) {
    const p = rows.findIndex((r, i) => i >= row && r[col].n !== 0n);
    if (p < 0) continue;
    [rows[row], rows[p]] = [rows[p], rows[row]];
    const inv = frac(rows[row][col].d, rows[row][col].n);
    rows[row] = rows[row].map((x) => mul(x, inv));
    rows.forEach((r, i) => {
      if (i === row || r[col].n === 0n) return;
      const k = r[col];
      rows[i] = r.map((x, j) => minus(x, mul(k, rows[row][j])));
    });
    pivots.push(col);
    row++;
  }
  if (pivots.length !== n - 1) return null;
  const free = [...Array(n).keys()].find((c) => !pivots.includes(c))!;
  const solution = Array.from({ length: n }, (_, c) => (c === free ? frac(1) : minus(frac(0), rows[pivots.indexOf(c)][free])));
  if (solution.some((x) => x.n <= 0n)) return null;
  const lcm = solution.reduce((m, x) => (m / gcd(m, x.d)) * x.d, 1n);
  const ints = solution.map((x) => (x.n * lcm) / x.d);
  const g = ints.reduce(gcd);
  const out = ints.map((x) => Number(x / g));
  return out.some((x) => x > 200) ? null : new Map(eq.map((r, j) => [r.id, out[j]]));
}

interface Fraction { readonly n: bigint; readonly d: bigint }
const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y) [x, y] = [y, x % y];
  return x || 1n;
};
function frac(n: number | bigint, d: number | bigint = 1n): Fraction {
  let [p, q] = [BigInt(n), BigInt(d)];
  if (q < 0n) [p, q] = [-p, -q];
  const g = gcd(p, q);
  return { n: p / g, d: q / g };
}
const mul = (a: Fraction, b: Fraction) => frac(a.n * b.n, a.d * b.d);
const minus = (a: Fraction, b: Fraction) => frac(a.n * b.d - b.n * a.d, a.d * b.d);

/** Éléments (et charge) dont le compte diffère d'un côté à l'autre. */
export function imbalance(list: readonly Reagent[]): { what: string; left: number; right: number }[] {
  const count = (role: Role) => {
    const t = new Map<string, number>();
    for (const r of list) {
      const c = r.role === role ? parseFormula(r.formula) : null;
      if (!c) continue;
      c.atoms.forEach((n, el) => t.set(el, (t.get(el) ?? 0) + n * r.coefficient));
      if (c.charge) t.set('charge', (t.get('charge') ?? 0) + c.charge * r.coefficient);
    }
    return t;
  };
  const [l, r] = [count('reactant'), count('product')];
  return [...new Set([...l.keys(), ...r.keys()])].map((what) => ({ what, left: l.get(what) ?? 0, right: r.get(what) ?? 0 })).filter((d) => Math.abs(d.left - d.right) > 1e-9);
}

export const MAX_ROWS = 60;
/** Tableau lu dans un fichier : tout est vérifié et borné. */
export function parseReagents(raw: unknown): readonly Reagent[] {
  if (raw === undefined || raw === null) return [];
  const bad = (): never => { throw new Error('Le tableau de réactifs de ce fichier est abîmé'); };
  if (!Array.isArray(raw) || raw.length > MAX_ROWS) return bad();
  const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, max) : bad());
  const amount = (v: unknown): number | null => (v === null || v === undefined ? null : typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9 ? v : bad());
  const ids = new Set<number>();
  return (raw as Record<string, unknown>[]).map((r) => {
    if (!r || typeof r !== 'object' || !Number.isInteger(r.id) || (r.id as number) < 1 || (r.id as number) > 1e9 || ids.has(r.id as number)) return bad();
    ids.add(r.id as number);
    if (!ROLES.includes(r.role as Role) || !['mass', 'volume', 'amount'].includes(r.given as string)) return bad();
    return {
      id: r.id as number, name: text(r.name, 120), role: r.role as Role, coefficient: amount(r.coefficient) ?? bad(), formula: text(r.formula, 200), customMass: amount(r.customMass), given: r.given as Given,
      value: amount(r.value), concentration: amount(r.concentration), density: amount(r.density), purity: Math.min(100, amount(r.purity) ?? bad()),
    };
  });
}
