// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Attack, handed, type Target } from '../core/attack';
import { type BondOrder, bondBetween, graphOf, type Molecule, updateAtom, updateBond } from '../core/molecule';
import { perceiveStereo } from '../core/stereo';
import { attachTree } from './edit';

type Tree = readonly [string, BondOrder, number, ...Tree[]];
/** Nucléophiles usuels : réactif, et groupe apporté (null pour un phényle, `undefined` pour un hydrure). */
export const NUCLEOPHILES = {
  me: { label: 'CH3', reagent: 'CH3Li', tree: ['C', 1, 0] },
  et: { label: 'C2H5', reagent: 'C2H5MgBr', tree: ['C', 1, 0, ['C', 1, 0]] },
  bu: { label: 'C4H9', reagent: 'n-BuLi', tree: ['C', 1, 0, ['C', 1, 0, ['C', 1, 0, ['C', 1, 0]]]] },
  ph: { label: 'C6H5', reagent: 'PhMgBr', tree: null },
  allyl: { label: 'CH2CH=CH2', reagent: 'CH2=CHCH2MgBr', tree: ['C', 1, 0, ['C', 1, 0, ['C', 2, 0]]] },
  cn: { label: 'CN', reagent: 'KCN', tree: ['C', 1, 0, ['N', 3, 0]] },
  h: { label: 'H', reagent: 'NaBH4', tree: undefined },
} as const satisfies Record<string, { label: string; reagent: string; tree: Tree | null | undefined }>;
export type NucleophileKey = keyof typeof NUCLEOPHILES;

/** Alcool majoritaire, dessiné avec le relief que donne le modèle ; `minor` donne l'autre diastéréomère. */
export function adduct(mol: Molecule, t: Target, a: Attack, nu: NucleophileKey, minor = false): Molecule {
  const c = mol.atoms[t.carbonyl].id;
  const o = mol.atoms[t.oxygen].id;
  const bond = bondBetween(mol, c, o)!.id;
  let m = updateBond(mol, bond, { order: 1 });
  m = updateAtom(m, c, { hydrogens: null });
  m = updateAtom(m, o, { hydrogens: null, charge: 0 });
  let added: number | null = null;
  const { tree } = NUCLEOPHILES[nu];
  if (tree !== undefined) [m, added] = attachTree(m, c, tree as Tree | null);
  const names = new Map<number, 'oxygen' | 'rest' | 'nucleophile' | 'alpha'>([[o, 'oxygen'], [mol.atoms[t.alpha].id, 'alpha'], ...(t.rest === null ? [] : [[mol.atoms[t.rest].id, 'rest'] as const]), ...(added === null ? [] : [[added, 'nucleophile'] as const])]);
  // Un hydrogène implicite tient la place du groupe qui manque.
  const missing = t.rest === null ? 'rest' : 'nucleophile';
  for (const stereo of ['up', 'down'] as const) {
    const x = updateBond(m, bond, { a: c, b: o, stereo });
    const g = graphOf(x);
    const i = g.atomIndex.get(c)!;
    const u = perceiveStereo(x).units.find((y) => y.kind === 'TH' && y.focus === i);
    if (!u) return m;
    const order = u.carriers.map((k) => (k === i ? missing : names.get(x.atoms[k].id) ?? missing));
    if ((handed(a, order) === u.config) !== minor) return x;
  }
  return m;
}
