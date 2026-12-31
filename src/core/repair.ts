// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { bondBetween, graphOf, type Molecule } from './molecule';

/** Atome qui a trop de liaisons, et la correction possible en un geste. */
export interface Fault {
  readonly el: string;
  readonly links: number;
  readonly atom: number;
  /** « N⁺ », « N⁺–O⁻ »… ; vide quand seule la personne peut décider. */
  readonly remedy: string;
  readonly fixed: Molecule | null;
}

/** Un atome de la deuxième période a quatre paires au plus : cette charge explique une liaison de trop. */
const ONIUM: Readonly<Record<string, readonly [links: number, charge: 1 | -1]>> = { N: [4, 1], O: [3, 1], B: [4, -1] };
/** Atomes qui prennent la charge négative, du plus au moins volontiers. */
const TAKERS = ['O', 'S', 'Se', 'N'];

/**
 * Azote écrit avec cinq liaisons, N(=O)=O ou C=N#N : une liaison multiple devient une liaison plus faible entre N⁺ et X⁻.
 * Beaucoup de fichiers et de SMILES l'écrivent ainsi ; la molécule est la même. Renvoie l'objet reçu s'il n'y a rien à changer.
 */
export function separateCharges(mol: Molecule): Molecule {
  let out = mol;
  for (const atom of mol.atoms) {
    if (atom.el !== 'N' || atom.charge !== 0) continue;
    const g = graphOf(out);
    const i = g.atomIndex.get(atom.id)!;
    const used = g.neighbors[i].reduce((s, n) => s + out.bonds[n.bond].order, 0) + (atom.hydrogens ?? 0);
    if (used !== 5) continue;
    const ends = g.neighbors[i].filter((n) => { const b = out.atoms[n.atom]; return out.bonds[n.bond].order > 1 && b.charge === 0 && TAKERS.includes(b.el); })
      // D'abord un atome terminal, puis le plus électronégatif, puis la liaison la plus forte.
      .sort((p, q) => g.neighbors[p.atom].length - g.neighbors[q.atom].length || TAKERS.indexOf(out.atoms[p.atom].el) - TAKERS.indexOf(out.atoms[q.atom].el) || out.bonds[q.bond].order - out.bonds[p.bond].order);
    if (!ends.length) continue;
    const { atom: other, bond } = ends[0];
    out = {
      ...out,
      atoms: out.atoms.map((a, k) => (k === i ? { ...a, charge: 1 } : k === other ? { ...a, charge: -1 } : a)),
      bonds: out.bonds.map((b, k) => (k === bond ? { ...b, order: (b.order - 1) as 1 | 2 } : b)),
    };
  }
  return out;
}

/** Atome fautif du dessin : le premier, ou celui de rang `i`. La correction vaut pour tous ceux qui ont le même défaut. */
export function faultOf(mol: Molecule, i = graphOf(mol).valenceError.indexOf(true)): Fault | null {
  const g = graphOf(mol);
  const links = (i: number) => g.neighbors[i].reduce((s, n) => s + mol.bonds[n.bond].order, 0) + g.implicitH[i];
  if (!g.valenceError[i]) return null;
  const { el, id, charge } = mol.atoms[i];
  const base = { el, atom: id, links: links(i) };
  const split = separateCharges(mol);
  if (split !== mol && split.atoms[i].charge !== charge) {
    const other = split.atoms.find((a, k) => a.charge < mol.atoms[k].charge && bondBetween(split, a.id, id));
    return { ...base, remedy: `N⁺${bondBetween(split, id, other!.id)!.order === 2 ? '=' : '–'}${other!.el}⁻`, fixed: split };
  }
  const known = ONIUM[el];
  if (charge !== 0 || !known || base.links !== known[0]) return { ...base, remedy: '', fixed: null };
  const fixed = { ...mol, atoms: mol.atoms.map((a, k) => (a.el === el && a.charge === 0 && g.valenceError[k] && links(k) === known[0] ? { ...a, charge: known[1] } : a)) };
  return { ...base, remedy: `${el}${known[1] > 0 ? '⁺' : '⁻'}`, fixed };
}
