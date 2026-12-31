// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, effect } from '@preact/signals';
import { views } from './spaces';
import { notify, space, type Space, tab } from './state';

/** Lieu de l'application : un espace, son sous-onglet ou sa fiche, et le volet affiché sur un petit écran. */
interface Place { readonly space: Space; readonly view: string; readonly tab: typeof tab.value }
const HOME: Place = { space: 'molecule', view: '', tab: 'draw' };
const small = matchMedia('(max-width: 860px), (max-height: 520px) and (orientation: landscape)');
/** Seuls Molécule et Montage ont des volets ; ailleurs, le volet choisi ne se voit pas. */
const here = (): Place => {
  // Tout est lu à chaque fois : un écran que l'on tourne change ce qui compte, sans prévenir.
  const pane = tab.value;
  return { space: space.value, view: views.value[space.value]?.get() ?? '', tab: small.matches && (space.value === 'molecule' || space.value === 'bench') ? pane : 'draw' };
};
const same = (a: Place, b: Place) => a.space === b.space && a.view === b.view && a.tab === b.tab;

/** Lieux d'où l'on vient, sans doublon : on ne tourne jamais en rond, et la sortie n'est jamais loin. */
let trail: Place[] = [];
const MOST = 12;
let now: Place = HOME;
let asked = -Infinity;

export function watchPlaces(): void {
  now = here();
  let due = false;
  // Un même geste change souvent l'espace, puis le volet : seul l'état final compte.
  effect(() => { here(); if (!due) { due = true; queueMicrotask(() => { due = false; arrive(here()); }); } });
}
function arrive(next: Place): void {
  if (same(next, now)) return;
  const seen = trail.findIndex((p) => same(p, next));
  if (seen >= 0) trail = trail.slice(0, seen);
  // Un espace qui vient d'arriver annonce sa vue de départ : ce n'est pas un déplacement.
  else if (!(next.space === now.space && now.view === '' && next.tab === now.tab)) trail = [...trail, now].slice(-MOST);
  now = next;
}

/** Revient au lieu précédent. Faux s'il faut laisser l'application passer derrière. */
export function back(): boolean {
  const to = trail.at(-1) ?? (same(now, HOME) ? null : HOME);
  if (!to) {
    if (performance.now() - asked < 2500) { asked = -Infinity; return false; }
    asked = performance.now();
    notify('Appuie encore pour quitter');
    return true;
  }
  asked = -Infinity;
  // Revenir n'ajoute jamais un lieu : la sortie se rapproche à chaque appui.
  trail = trail.slice(0, -1);
  now = to;
  batch(() => {
    space.value = to.space;
    tab.value = to.tab;
    if (to.view) views.value[to.space]?.set(to.view);
  });
  return true;
}
