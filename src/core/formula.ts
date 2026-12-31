// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { atomicMass, isElement } from './elements';

/** Composition d'une formule : nombre d'atomes par élément, et charge. */
export interface Composition { readonly atoms: ReadonlyMap<string, number>; readonly charge: number }

const SUB: Readonly<Record<string, string>> = Object.fromEntries([...'₀₁₂₃₄₅₆₇₈₉'].map((c, i) => [c, String(i)]));

/** Lit une formule brute : C7H6O3, Ca(OH)2, CuSO4·5H2O, SO4^2-, Na+. Renvoie null si elle est mal écrite. */
export function parseFormula(input: string): Composition | null {
  let s = input.replace(/[₀-₉]/g, (c) => SUB[c]).replace(/[−–]/g, '-').replace(/\s+/g, '');
  if (!s || s.length > 200) return null;
  let charge = 0;
  const q = /(?:\^(\d*)([+-])|([+-]+))$/.exec(s);
  if (q) {
    charge = q[2] ? Number(q[1] || 1) * (q[2] === '+' ? 1 : -1) : q[3].length * (q[3][0] === '+' ? 1 : -1);
    s = s.slice(0, q.index);
  }
  const atoms = new Map<string, number>();
  for (const part of s.split(/[·•*.]/)) {
    const lead = /^(\d*)(.+)$/.exec(part);
    if (!lead) return null;
    const group = readGroup(lead[2], 0, 0);
    if (!group || group.end !== lead[2].length) return null;
    const factor = Number(lead[1] || 1);
    group.atoms.forEach((n, el) => atoms.set(el, (atoms.get(el) ?? 0) + n * factor));
  }
  return atoms.size ? { atoms, charge } : null;
}

function readGroup(s: string, start: number, depth: number): { atoms: Map<string, number>; end: number } | null {
  if (depth > 5) return null;
  const atoms = new Map<string, number>();
  let i = start;
  const count = () => {
    const m = /^\d{1,4}/.exec(s.slice(i));
    if (!m) return 1;
    i += m[0].length;
    return Number(m[0]);
  };
  while (i < s.length) {
    if (s[i] === '(' || s[i] === '[') {
      const close = s[i] === '(' ? ')' : ']';
      const inner = readGroup(s, i + 1, depth + 1);
      if (!inner || s[inner.end] !== close) return null;
      i = inner.end + 1;
      const n = count();
      inner.atoms.forEach((k, el) => atoms.set(el, (atoms.get(el) ?? 0) + k * n));
    } else if (s[i] === ')' || s[i] === ']') {
      return depth ? { atoms, end: i } : null;
    } else {
      const m = /^[A-Z][a-z]?/.exec(s.slice(i));
      if (!m) return null;
      // « Co » est le cobalt, « CO » le monoxyde : la casse décide.
      const el = isElement(m[0]) ? m[0] : m[0][0];
      if (!isElement(el)) return null;
      i += el.length;
      const n = count();
      if (!n) return null;
      atoms.set(el, (atoms.get(el) ?? 0) + n);
    }
  }
  return depth ? null : { atoms, end: i };
}

export function molarMass(c: Composition): number {
  let m = 0;
  c.atoms.forEach((n, el) => { m += atomicMass(el) * n; });
  return m;
}

/** Écriture d'usage des espèces minérales, que l'ordre alphabétique de Hill rend méconnaissables. */
const USUAL: Readonly<Record<string, string>> = {
  C6H5BrMg: 'C6H5MgBr', C2H5BrMg: 'C2H5MgBr', C2H5NaO: 'C2H5ONa', CH3NaO: 'CH3ONa', C4H9KO: 'C4H9OK', C2H3NaO2: 'CH3COONa', C7H5NaO2: 'C6H5COONa',
  BH4Na: 'NaBH4', AlH4Li: 'LiAlH4', HNa: 'NaH', ClH: 'HCl', BrH: 'HBr', H2O4S: 'H2SO4', H3O4P: 'H3PO4', BH3O3: 'B(OH)3', H3N: 'NH3', HNaO: 'NaOH', HKO: 'KOH', HLiO: 'LiOH', CaH2O2: 'Ca(OH)2',
  CNa2O3: 'Na2CO3', CK2O3: 'K2CO3', CCaO3: 'CaCO3', CHNaO3: 'NaHCO3', ClNa: 'NaCl', ClK: 'KCl', ClH4N: 'NH4Cl', BrNa: 'NaBr', BrK: 'KBr', INa: 'NaI', IK: 'KI', Na2O4S: 'Na2SO4', MgO4S: 'MgSO4', CuO4S: 'CuSO4', NNaO2: 'NaNO2',
  Na2O3S2: 'Na2S2O3', HNaO3S: 'NaHSO3', C8H5KO4: 'KHC8H4O4', CNNa: 'NaCN', N3Na: 'NaN3', Cl3Fe: 'FeCl3', Cl2Zn: 'ZnCl2', Cl2OS: 'SOCl2', Cl5P: 'PCl5', Cl3P: 'PCl3', Br3P: 'PBr3', Cr2K2O7: 'K2Cr2O7', ClNaO: 'NaClO', O4Os: 'OsO4', INaO4: 'NaIO4',
};
export const usualFormula = (hill: string): string => (Object.hasOwn(USUAL, hill) ? USUAL[hill] : hill);
export const usualFormulas = Object.entries(USUAL);
