// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Symboles génériques : ils tiennent la place d'un groupe ou d'une espèce quelconque dans un dessin ou un mécanisme.
 * Ce ne sont pas des atomes : tout calcul qui a besoin d'un élément précis est refusé, jamais deviné.
 */
export interface Generic {
  /** Code gardé dans les fichiers, distinct de tout élément : « Aryl » et non « Ar », qui est l'argon. */
  readonly el: string;
  readonly label: string;
  /** « français|anglais ». */
  readonly name: string;
  /** Électrons apportés par le symbole neutre et seul ; null s'ils ne se comptent pas. */
  readonly valence: number | null;
  /** Liaisons au plus pour le symbole neutre, et électrons au plus autour de lui. */
  readonly most: number;
  readonly room: number;
}
export const GENERICS: readonly Generic[] = [
  { el: 'R', label: 'R', name: 'groupe carboné quelconque|any carbon group', valence: 1, most: 1, room: 2 },
  { el: 'R1', label: 'R′', name: 'deuxième groupe quelconque|second carbon group', valence: 1, most: 1, room: 2 },
  { el: 'R2', label: 'R″', name: 'troisième groupe quelconque|third carbon group', valence: 1, most: 1, room: 2 },
  { el: 'Aryl', label: 'Ar', name: 'groupe aromatique quelconque|any aryl group', valence: 1, most: 1, room: 2 },
  { el: 'X', label: 'X', name: 'halogène ou groupe partant|halogen or leaving group', valence: 7, most: 1, room: 8 },
  { el: 'Nu', label: 'Nu', name: 'nucléophile|nucleophile', valence: 3, most: 1, room: 4 },
  { el: 'E', label: 'E', name: 'électrophile|electrophile', valence: 1, most: 1, room: 2 },
  { el: 'M', label: 'M', name: 'métal quelconque|any metal', valence: null, most: Infinity, room: Infinity },
];
const BY_CODE = new Map(GENERICS.map((x) => [x.el, x]));
export const genericOf = (el: string): Generic | undefined => BY_CODE.get(el);
export const isGeneric = (el: string): boolean => BY_CODE.has(el);
/** Ce qui s'écrit pour un atome : son symbole, ou celui du générique. */
export const written = (el: string): string => BY_CODE.get(el)?.label ?? el;

interface Drawn { readonly atoms: readonly { readonly el: string }[] }
/** Symboles génériques d'un dessin, chacun une fois : « R, X ». Vide s'il n'y en a pas. */
export const genericsIn = (mol: Drawn): string => GENERICS.filter((x) => mol.atoms.some((a) => a.el === x.el)).map((x) => x.label).join(', ');

/** Pourquoi chaque calcul est impossible, dit pour l'utilisateur. */
export const REASONS = {
  model: (s: string) => `3D impossible : le dessin contient ${s}. Un symbole générique n’a ni taille ni géométrie.`,
  cip: (s: string) => `R/S et Z/E impossibles : le dessin contient ${s}. On ignore quels atomes s’y cachent, donc les priorités ne se classent pas.`,
  smiles: (s: string) => `SMILES impossible : le dessin contient ${s}, sans équivalent dans cette écriture.`,
  compare: (s: string) => `Comparaison impossible : le dessin contient ${s}, qui se remplace par n’importe quel groupe.`,
} as const;
export type Reason = keyof typeof REASONS;
/** Arrête un calcul sur un dessin qui contient un symbole générique. */
export function refuseGenerics(mol: Drawn, why: Reason): void {
  const s = genericsIn(mol);
  if (s) throw new Error(REASONS[why](s));
}
