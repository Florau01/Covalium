// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import type { Space } from './state';

export interface ExportOptions { readonly color: boolean; readonly transparent: boolean; readonly plain: boolean; readonly titles: boolean }
/** Ce qu'un espace, chargé seulement quand on l'ouvre, apporte au reste de l'application. */
export interface Extras {
  /** Raccourci clavier ; vrai si la touche est prise en charge. */
  key?(e: KeyboardEvent): boolean;
  /** Dessin à exporter, ou rien si la vue ouverte n'en a pas. */
  draw?(o: ExportOptions): { readonly svg: string; readonly width: number; readonly height: number } | null;
  /** Y a-t-il un dessin à exporter dans la vue ouverte ? */
  ready?(): boolean;
}
export const extras: { [K in Space]?: Extras } = {};

/** Sous-onglet ou fiche affichés dans chaque espace déjà ouvert, pour la touche Retour. */
export interface View { get(): string; set(view: string): void }
export const views = signal<{ readonly [K in Space]?: View }>({});
export const remember = (space: Space, view: View): void => { views.value = { ...views.peek(), [space]: view }; };
