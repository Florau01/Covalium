// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { CipResult } from '../core/cip';
import type { chiralityOf, Verdict } from '../core/compare';
import type { Molecule } from '../core/molecule';
import type { Prochiral } from '../core/prochiral';

export interface Atom3D {
  readonly el: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Atome correspondant du dessin ; null pour un hydrogène ajouté. */
  readonly id: number | null;
  /** Rayon (Å) et couleur imposés, pour un cristal. */
  readonly r?: number;
  readonly tint?: number;
}

export interface Model3D {
  readonly atoms: readonly Atom3D[];
  readonly bonds: ReadonlyArray<{ readonly a: number; readonly b: number; readonly order: 1 | 2 | 3 }>;
  /** Énergie MMFF94s en kJ/mol, ou null si le champ de force ne s'applique pas. */
  readonly energy: number | null;
}

export interface ScanInput {
  readonly mol: Molecule;
  /** Identifiants des deux atomes de la liaison, puis des substituants dont l'angle est mesuré. */
  readonly a: number;
  readonly b: number;
  readonly front: number | null;
  readonly back: number | null;
  readonly step: number;
  /** Un seul sens de parcours : les énergies rendues sont alors absolues, à combiner avec l'autre sens. */
  readonly way?: 1 | -1;
}
export interface ScanPoint { readonly angle: number; readonly energy: number }

export interface Ops {
  /** Prépare OpenChemLib et ses données avant le premier calcul. */
  warm: { in: null; out: null };
  cip: { in: Molecule; out: CipResult };
  fromSmiles: { in: string; out: Molecule };
  toSmiles: { in: Molecule; out: string };
  fromMolfile: { in: string; out: Molecule };
  clean: { in: Molecule; out: Molecule };
  identity: { in: Molecule; out: string };
  model3d: { in: Molecule; out: Model3D };
  scan: { in: ScanInput; out: ScanPoint[] };
  prochiral: { in: Molecule; out: Prochiral[] };
  compare: { in: readonly [Molecule, Molecule]; out: { readonly verdict: Verdict; readonly chirality: readonly [ReturnType<typeof chiralityOf>, ReturnType<typeof chiralityOf>] } };
}
export type OpName = keyof Ops;

export interface Request<K extends OpName = OpName> { id: number; op: K; input: Ops[K]['in'] }
/** `partial` : résultat provisoire d'un calcul qui continue. */
export type Response = { id: number; partial: true; output: unknown } | { id: number; ok: true; output: unknown } | { id: number; ok: false; error: string; missing?: boolean };
