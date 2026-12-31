// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Graph, graphOf, type Molecule } from './molecule';

const HALOGENS = new Set(['F', 'Cl', 'Br', 'I']);
const LINK = ['', '-', '=', '≡'] as const;
const times = (s: string, n: number) => (n > 1 ? `${s}${n}` : s);

/** Oxygène porté par une double liaison et rien d'autre. */
const isOxo = (g: Graph, i: number, bond: number) =>
  g.mol.atoms[i].el === 'O' && g.mol.bonds[bond].order === 2 && g.neighbors[i].length === 1;

/**
 * Formule semi-développée sur une ligne, comme CH3-CH(OH)-COOH, ou null si elle
 * n'aurait pas de sens (cycle, ion, isotope, plusieurs molécules).
 */
export function condensedFormula(mol: Molecule): string | null {
  const g = graphOf(mol);
  const n = mol.atoms.length;
  if (n === 0 || n > 60 || mol.bonds.length !== n - 1) return null;
  // Un cycle posé à côté d'une autre molécule a aussi n − 1 liaisons : ce n'est pas une chaîne pour autant.
  if (g.ringBond.some(Boolean)) return null;
  if (g.valenceError.some(Boolean) || !mol.atoms.some((a) => a.el === 'C')) return null;
  const nitro = nitroGroups(g);
  if (mol.atoms.some((a, i) => a.isotope || (a.charge && !nitro.has(i)))) return null;
  if (mol.atoms.some((a) => !['C', 'N', 'O', 'S', 'H', ...HALOGENS].includes(a.el))) return null;
  const { longest, pick, steps } = writer(g, nitro);

  const starts = mol.atoms.map((_, i) => i).filter((i) => {
    if (mol.atoms[i].el === 'H' || (nitro.has(i) && mol.atoms[i].el === 'O')) return false;
    if (g.neighbors[i].some((x) => isOxo(g, i, x.bond))) return false;
    if (HALOGENS.has(mol.atoms[i].el) && g.neighbors[i].some((x) => !steps(x.atom, -1).some((y) => y.atom === i))) return false;
    return steps(i, -1).length <= 1;
  });
  const all = starts.flatMap((i) => longest(i, -1));
  const size = Math.max(0, ...all.map((p) => p.length));
  const text = pick(all.filter((p) => p.length === size), -1).replace(/^HO-CO(?=-|$)/, 'HOOC');
  return text === 'CH2O' ? 'HCHO' : text || null;
}

/** Nom court d'un groupe rattaché à `from` : COOH, CH2OH, C6H5… Formule brute s'il est trop compliqué. */
export function condensedGroup(g: Graph, start: number, from: number): string {
  const { mol } = g;
  const seen = new Set([start]);
  const todo = [start];
  let rings = false;
  while (todo.length) for (const x of g.neighbors[todo.pop()!]) {
    if (x.atom === from) continue;
    if (g.ringBond[x.bond]) rings = true;
    if (!seen.has(x.atom)) { seen.add(x.atom); todo.push(x.atom); }
  }
  const link = g.neighbors[from]?.find((x) => x.atom === start);
  if (link && g.ringBond[link.bond]) {
    // Le groupe fait partie d'un cycle qui repasse par `from` : on nomme son premier atome seulement.
    const h = g.implicitH[start] + g.neighbors[start].filter((x) => mol.atoms[x.atom].el === 'H').length;
    return `${mol.atoms[start].el}${h ? times('H', h) : ''}…`;
  }
  const ids = [...seen];
  const charge = ids.reduce((s, i) => s + mol.atoms[i].charge, 0);
  const a = mol.atoms[start];
  if (ids.length === 1) {
    const h = g.implicitH[start];
    const el = a.isotope ? (a.el === 'H' && a.isotope === 2 ? 'D' : a.el === 'H' && a.isotope === 3 ? 'T' : a.el) : a.el;
    return el + (h ? times('H', h) : '') + (a.charge ? (a.charge > 0 ? '⁺' : '⁻') : '');
  }
  const nitro = nitroGroups(g);
  if (!rings && !charge && ids.length <= 14 && !ids.some((i) => mol.atoms[i].isotope || (mol.atoms[i].charge && !nitro.has(i)) || !['C', 'N', 'O', 'S', 'H', ...HALOGENS].includes(mol.atoms[i].el))) {
    const { longest, pick } = writer(g, nitro);
    const text = pick(longest(start, from), from).replace(/-/g, '');
    if (text.length <= 16) return text;
  }
  const count = new Map<string, number>();
  for (const i of ids) {
    count.set(mol.atoms[i].el, (count.get(mol.atoms[i].el) ?? 0) + 1);
    if (g.implicitH[i]) count.set('H', (count.get('H') ?? 0) + g.implicitH[i]);
  }
  const order = [...count.keys()].sort((x, y) => (x === 'C' ? -2 : x === 'H' ? -1 : 0) - (y === 'C' ? -2 : y === 'H' ? -1 : 0) || (x < y ? -1 : 1));
  return order.map((el) => times(el, count.get(el)!)).join('') + (charge ? (charge > 0 ? '⁺' : '⁻') : '');
}

function nitroGroups(g: Graph): Set<number> {
  const { mol } = g;
  const nitro = new Set<number>();
  mol.atoms.forEach((a, i) => {
    if (a.el !== 'N' || a.charge !== 1 || g.neighbors[i].length !== 3) return;
    const o = g.neighbors[i].filter((x) => mol.atoms[x.atom].el === 'O' && g.neighbors[x.atom].length === 1);
    if (o.length === 2 && o.some((x) => mol.atoms[x.atom].charge === -1)) [i, ...o.map((x) => x.atom)].forEach((k) => nitro.add(k));
  });
  return nitro;
}

function writer(g: Graph, nitro: ReadonlySet<number>) {
  const { mol } = g;
  const hydrogens = (i: number) => g.implicitH[i] + g.neighbors[i].filter((x) => mol.atoms[x.atom].el === 'H').length;
  /** Voisins qui peuvent prolonger une chaîne depuis i. */
  const steps = (i: number, from: number) => {
    const halogens = g.neighbors[i].filter((x) => HALOGENS.has(mol.atoms[x.atom].el)).length;
    return g.neighbors[i].filter((x) => {
      const el = mol.atoms[x.atom].el;
      if (x.atom === from || el === 'H' || isOxo(g, x.atom, x.bond)) return false;
      if (nitro.has(i) && nitro.has(x.atom)) return false;
      return !(HALOGENS.has(el) && halogens > 1);
    });
  };

  /** Écrit l'atome i avec ce qu'il porte en dehors des voisins `skip`. */
  const token = (i: number, skip: readonly number[]): string => {
    const a = mol.atoms[i];
    if (nitro.has(i) && a.el === 'N') return 'NO2';
    let oxo = 0;
    const halogens = new Map<string, number>();
    const branches = new Map<string, number>();
    for (const x of g.neighbors[i]) {
      const el = mol.atoms[x.atom].el;
      if (skip.includes(x.atom) || el === 'H') continue;
      if (isOxo(g, x.atom, x.bond)) oxo++;
      else if (HALOGENS.has(el)) halogens.set(el, (halogens.get(el) ?? 0) + 1);
      else {
        const order = mol.bonds[x.bond].order;
        const s = (order > 1 ? LINK[order] : '') + chain(x.atom, i);
        branches.set(s, (branches.get(s) ?? 0) + 1);
      }
    }
    const h = hydrogens(i);
    return a.el + (h ? times('H', h) : '') + (oxo ? times('O', oxo) : '') + [...halogens].map(([el, k]) => times(el, k)).join('')
      + [...branches].map(([s, k]) => times(`(${s})`, k)).join('');
  };

  /** Suites d'atomes les plus longues depuis i. */
  const longest = (i: number, from: number): number[][] => {
    const next = steps(i, from).flatMap((x) => longest(x.atom, i));
    const size = Math.max(0, ...next.map((p) => p.length));
    return size ? next.filter((p) => p.length === size).map((p) => [i, ...p]) : [[i]];
  };
  const carbons = (p: readonly number[]) => p.filter((k) => mol.atoms[k].el === 'C').length;
  /** À longueur égale : le moins de parenthèses, puis le plus de carbones. */
  const pick = (paths: readonly number[][], from: number): string => {
    let best = '';
    let score = Infinity;
    for (const p of paths.slice(0, 64)) {
      const text = write(p, from);
      const s = text.split('(').length * 1000 - carbons(p) * 10 - (text.startsWith('CH3') ? 5 : 0) + text.length / 1000;
      if (s < score) [score, best] = [s, text];
    }
    return best;
  };

  const write = (path: readonly number[], from: number): string => {
    const parts = path.map((i, k) => token(i, [path[k - 1] ?? from, path[k + 1] ?? -1]));
    const links = path.slice(1).map((i, k) => mol.bonds[g.neighbors[i].find((x) => x.atom === path[k])!.bond].order);
    // En tête de formule, le groupe s'écrit à l'envers pour que la liaison parte du bon atome.
    let out = from < 0 && parts.length > 1 ? ({ OH: 'HO', NH2: 'H2N', NO2: 'O2N', SH: 'HS' } as Record<string, string>)[parts[0]] ?? parts[0] : parts[0];
    for (let k = 1; k < parts.length; k++) {
      const [prev, now] = [parts[k - 1], parts[k]];
      const end = k === parts.length - 1;
      // Groupes usuels écrits d'un seul tenant.
      if (end && links[k - 1] === 1 && now === 'OH' && prev === 'CO') out += 'OH';
      else if (end && links[k - 1] === 1 && now === 'OH' && prev === 'CHO') out = `${out.slice(0, -3)}HCOOH`;
      else if (end && links[k - 1] === 1 && now === 'OH' && prev === 'SO2') out = `${out.slice(0, -3)}SO3H`;
      else if (end && links[k - 1] === 1 && now === 'NH2' && prev === 'CO') out += 'NH2';
      else out += LINK[links[k - 1]] + now;
    }
    return out;
  };
  const chain = (i: number, from: number): string => pick(longest(i, from), from);

  return { longest, pick, steps };
}
