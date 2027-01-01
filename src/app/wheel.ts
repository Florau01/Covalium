// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Reconnaît la molette d'une souris et le pavé tactile, geste par geste. */
type Wheel = Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'timeStamp'> & { readonly wheelDeltaX?: number; readonly wheelDeltaY?: number };

export type Engine = 'chromium' | 'mac' | 'exact';
/** Moteur de la page. `exact` : WebKitGTK et Firefox hors Mac, qui disent eux-mêmes d'où vient le geste. */
export const engineOf = (agent: string): Engine => (/Macintosh/.test(agent) ? 'mac' : /Chrom(e|ium)\//.test(agent) ? 'chromium' : 'exact');
export const engine = engineOf(globalThis.navigator?.userAgent ?? '');

/** Plus petit pas d'une molette ordinaire sur un Mac : un dixième de cran de 40 pixels, en virgule fixe. */
const MAC_STEP = 40 * Math.round(65536 / 10) / 65536;
/**
 * Souris ou pavé tactile ? `null` : ce signal seul ne suffit pas.
 * Mesuré dans WebKitGTK 2.52, sous X11 et Wayland : un pavé donne toujours wheelDelta = −3 × delta, une souris jamais.
 * Un cran y vaut 120 sous X11, mais 180 sous Wayland (COSMIC), et bien moins avec une molette fine.
 */
export function deviceOf(e: Wheel, on: Engine): 'mouse' | 'pad' | null {
  if (e.deltaMode !== 0) return 'mouse';
  const [d, w] = e.deltaY ? [e.deltaY, e.wheelDeltaY] : [e.deltaX, e.wheelDeltaX];
  if (!d || w === undefined) return null;
  if (on === 'exact') return Math.abs(w + 3 * d) <= 1 ? 'pad' : 'mouse';
  if (on === 'mac' && d % MAC_STEP === 0) return 'mouse';
  // Ailleurs, une souris avance par crans d'un seul axe ; un pavé glisse par petites touches, souvent en biais.
  const notch = Math.abs(w);
  return e.deltaX === 0 && notch >= 120 && notch % 60 === 0 ? 'mouse' : null;
}

let last = { at: -Infinity, mouse: false };
/** Sans certitude, le premier signal d'un geste décide pour toute sa durée : un glissement rapide ne passe pas pour une souris en route. */
export function fromMouse(e: Wheel, on: Engine): boolean {
  const same = e.timeStamp - last.at < 220;
  const device = deviceOf(e, on);
  const mouse = same && (on !== 'exact' || !device) ? last.mouse : device === 'mouse';
  last = { at: e.timeStamp, mouse };
  return mouse;
}
