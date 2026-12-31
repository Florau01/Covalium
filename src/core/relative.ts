// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { rankAround } from './cip';
import { condensedGroup } from './condensed';
import { type Graph, graphOf, type Molecule } from './molecule';
import { perceiveStereo, signedVolume, type StereoUnit } from './stereo';

/** Un carbone de la chaîne dessinée en zigzag. */
export interface Link {
  readonly atom: number;
  /** Substituant hors de la chaîne, et côté de la feuille où il se trouve ; null pour un CH2 ou un carbone plan. */
  readonly label: string | null;
  readonly side: 'up' | 'down' | null;
  /** Oxygène d'un C=O de la chaîne. */
  readonly oxo: boolean;
}
export interface Zigzag {
  readonly chain: readonly number[];
  readonly links: readonly Link[];
  readonly ends: readonly [string, string];
  readonly pairs: readonly { readonly a: number; readonly b: number; readonly apart: number; readonly relation: 'syn' | 'anti' }[];
}
type Centre = StereoUnit & { kind: 'TH' };

/** Plus longs chemins de carbones, à partir d'un bout. Un cycle peut terminer la chaîne, pas en former le milieu. */
function paths(g: Graph): number[][] {
  const carbon = (i: number) => g.mol.atoms[i].el === 'C';
  const out: number[][] = [];
  let budget = 40_000;
  const go = (path: number[]): void => {
    if (--budget < 0) return;
    const last = path[path.length - 1];
    let end = true;
    for (const n of g.neighbors[last]) if (carbon(n.atom) && !path.includes(n.atom)) { end = false; go([...path, n.atom]); }
    if (end) out.push(path);
  };
  g.mol.atoms.forEach((_, i) => { if (carbon(i)) go([i]); });
  return out;
}

/** Chaînes possibles pour écrire la molécule en zigzag, la plus longue d'abord. Chacune passe par le plus de centres possible. */
export function zigzags(mol: Molecule): Zigzag[] {
  const g = graphOf(mol);
  if (mol.atoms.length > 120) return [];
  const centres = new Map(perceiveStereo(mol).units.flatMap((u) => (u.kind === 'TH' && mol.atoms[u.focus].el === 'C' && !g.neighbors[u.focus].some((n) => g.ringBond[n.bond]) ? [[u.focus, u] as const] : [])));
  if (centres.size < 2) return [];
  const all = paths(g).map((p) => {
    const at = p.flatMap((a, k) => (centres.has(a) ? [k] : []));
    return { p, at };
  }).filter((x) => x.at.length > 1 && x.at[0] > 0 && x.at[x.at.length - 1] < x.p.length - 1);
  const most = Math.max(0, ...all.map((x) => x.at.length));
  const seen = new Set<string>();
  return all.filter((x) => x.at.length === most).sort((x, y) => y.p.length - x.p.length || x.p[0] - y.p[0]).flatMap(({ p, at }) => {
    const part = p.slice(at[0] - 1, at[at.length - 1] + 2);
    const key = part[0] < part[part.length - 1] ? part.join() : [...part].reverse().join();
    if (seen.has(key) || seen.size >= 8) return [];
    seen.add(key);
    const z = lay(mol, g, centres, part);
    return z ? [z] : [];
  });
}

function lay(mol: Molecule, g: Graph, centres: ReadonlyMap<number, Centre>, part: readonly number[]): Zigzag | null {
  const links: Link[] = part.slice(1, -1).map((atom, k) => {
    const [prev, next] = [part[k], part[k + 2]];
    const others = g.neighbors[atom].filter((n) => n.atom !== prev && n.atom !== next);
    const unit = centres.get(atom);
    const oxo = others.some((n) => mol.bonds[n.bond].order === 2 && mol.atoms[n.atom].el === 'O');
    if (!unit) {
      const first = others.find((n) => mol.atoms[n.atom].el !== 'H');
      return { atom, label: oxo ? 'O' : first ? condensedGroup(g, first.atom, atom) : null, side: null, oxo };
    }
    // S'il y a deux groupes, le prioritaire selon CIP sert de repère.
    const order = rankAround(mol, atom)?.order.map((r) => (r.atom === null ? null : g.atomIndex.get(r.atom)!)) ?? [];
    const heavy = others.filter((n) => mol.atoms[n.atom].el !== 'H').map((n) => n.atom).sort((x, y) => order.indexOf(x) - order.indexOf(y));
    const main = heavy[0] ?? others[0]?.atom;
    if (main === undefined) return { atom, label: null, side: null, oxo };
    const rest = unit.carriers.find((c) => c !== prev && c !== next && c !== main)!;
    // Le sommet est en haut un atome sur deux : le groupe part du côté libre, au-dessus ou au-dessous.
    const s = k % 2 ? 1 : -1;
    const at = new Map<number, readonly [number, number, number]>([[prev, [-0.87, 0.5 * -s, 0]], [next, [0.87, 0.5 * -s, 0]], [main, [0, 0.6 * s, 0.8]], [rest, [0, 0.6 * s, -0.8]]]);
    const seen = signedVolume(unit.carriers.map((c) => at.get(c)!)) > 0 ? 2 : 1;
    return { atom, label: condensedGroup(g, main, atom), side: seen === unit.config ? 'up' : 'down', oxo: false };
  });
  const marked = links.flatMap((l, k) => (l.side ? [{ l, k }] : []));
  if (marked.length < 2) return null;
  const pairs = marked.flatMap((x, i) => marked.slice(i + 1).map((y) => ({ a: x.l.atom, b: y.l.atom, apart: y.k - x.k, relation: x.l.side === y.l.side ? 'syn' as const : 'anti' as const })));
  return { chain: part, links, ends: [condensedGroup(g, part[0], part[1]), condensedGroup(g, part[part.length - 1], part[part.length - 2])], pairs };
}
