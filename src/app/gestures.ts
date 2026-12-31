// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { settings } from './state';

/** Ce que la feuille doit faire d'un cran de molette ou d'un glissement à deux doigts sur un pavé tactile. */
export type Scroll = { readonly kind: 'pan'; readonly dx: number; readonly dy: number } | { readonly kind: 'zoom'; readonly factor: number };

let last = { at: -Infinity, mouse: false };
/**
 * Une souris avance par crans entiers et sur un seul axe ; un pavé tactile glisse par petites touches, souvent en biais.
 * Le premier signal d'un geste décide pour toute sa durée : un glissement rapide ne passe pas pour une souris en route.
 */
function fromMouse(e: WheelEvent): boolean {
  const same = e.timeStamp - last.at < 220;
  const notch = Math.abs((e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0);
  const mouse = same ? last.mouse : e.deltaMode !== 0 || (e.deltaX === 0 && notch >= 120 && notch % 120 === 0);
  last = { at: e.timeStamp, mouse };
  return mouse;
}

export function readScroll(e: WheelEvent): Scroll {
  const step = e.deltaMode === 1 ? 20 : 1;
  const zoom = (rate: number): Scroll => ({ kind: 'zoom', factor: Math.exp(-Math.max(-120, Math.min(120, e.deltaY * step)) * rate) });
  const mouse = fromMouse(e);
  // Le pincement d'un pavé tactile arrive comme une molette avec Ctrl.
  if (e.ctrlKey || e.metaKey) return zoom(mouse ? 0.0022 : 0.01);
  if (e.shiftKey) return { kind: 'pan', dx: -(e.deltaX || e.deltaY) * step, dy: 0 };
  const how = settings.value.scroll;
  return how === 'zoom' || (how === 'auto' && mouse) ? zoom(0.0022) : { kind: 'pan', dx: -e.deltaX * step, dy: -e.deltaY * step };
}

/** Rectangle ou tracé libre ? Décidé geste par geste, d'après ce qui touche la feuille. */
export const boxSelection = (e: Pick<PointerEvent, 'pointerType'>): boolean => (settings.value.select === 'auto' ? e.pointerType === 'mouse' : settings.value.select === 'box');
