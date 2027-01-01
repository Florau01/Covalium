// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { settings } from './state';
import { type Engine, engine, fromMouse } from './wheel';

/** Ce que la feuille doit faire d'un cran de molette ou d'un glissement à deux doigts sur un pavé tactile. */
export type Scroll = { readonly kind: 'pan'; readonly dx: number; readonly dy: number } | { readonly kind: 'zoom'; readonly factor: number };
export function readScroll(e: WheelEvent, on: Engine = engine): Scroll {
  const step = e.deltaMode === 1 ? 20 : 1;
  const zoom = (rate: number): Scroll => ({ kind: 'zoom', factor: Math.exp(-Math.max(-120, Math.min(120, e.deltaY * step)) * rate) });
  const mouse = fromMouse(e, on);
  // Le pincement d'un pavé tactile arrive comme une molette avec Ctrl.
  if (e.ctrlKey || e.metaKey) return zoom(mouse ? 0.0022 : 0.01);
  if (e.shiftKey) return { kind: 'pan', dx: -(e.deltaX || e.deltaY) * step, dy: 0 };
  // Une molette qui penche sur le côté ne zoome pas.
  const zooms = (mouse ? settings.value.wheel : settings.value.pad) === 'zoom' && (e.deltaY !== 0 || !mouse);
  return zooms ? zoom(0.0022) : { kind: 'pan', dx: -e.deltaX * step, dy: -e.deltaY * step };
}

/** Rectangle ou tracé libre ? Décidé geste par geste, d'après ce qui touche la feuille. */
export const boxSelection = (e: Pick<PointerEvent, 'pointerType'>): boolean => (settings.value.select === 'auto' ? e.pointerType === 'mouse' : settings.value.select === 'box');

/**
 * Appui qui déplace au lieu de dessiner : molette enfoncée, clic droit, bouton latéral d'un stylet, ou Ctrl et clic sur un Mac.
 * Le menu du navigateur attend que ce geste soit fini, même s'il se termine hors de la feuille.
 */
export function grabs(e: Pick<PointerEvent, 'button' | 'ctrlKey' | 'pointerType'>, onMac = engine === 'mac'): boolean {
  const right = e.button === 2 || (onMac && e.button === 0 && e.ctrlKey && e.pointerType === 'mouse');
  if (right) quiet = true;
  return right || e.button === 1;
}

/** Champ où l'on écrit : la molette et le clic droit y gardent leur sens habituel. */
export const writing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
/** Feuilles et vues où un appui long déplace ce qu'on regarde. */
export const MOVABLE = '.canvas, .stage, .step-draw';

let quiet = false;
/** Dernier appui sur la molette, hors d'un champ où l'on écrit. */
let middle = -Infinity;
if (typeof addEventListener === 'function') {
  const press = (e: MouseEvent) => {
    if (e.button !== 1) return;
    // Sur un onglet, ce clic ferme, même au-dessus de son nom : le collage arriverait après, dans la feuille.
    if (writing(e.target) && !(e.target as HTMLElement).closest('.docs')) { middle = -Infinity; return; }
    middle = e.timeStamp;
    // Relâcher la molette colle, sous Linux ; l'enfoncer fait défiler la page toute seule, sous Windows.
    if (e.type === 'mouseup' || (e.target instanceof Element && e.target.closest(MOVABLE))) e.preventDefault();
  };
  addEventListener('mousedown', press, true);
  addEventListener('mouseup', press, true);
  addEventListener('keydown', (x) => { const e = x as KeyboardEvent; if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') || e.key === 'Insert') middle = -Infinity; }, true);
  // Ce collage peut arriver en retard sur une machine lente. Dans un champ, il est voulu ; partout ailleurs, non.
  addEventListener('paste', (e) => { if (e.timeStamp - middle < 6000) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('pointerdown', () => { quiet = false; }, true);
  addEventListener('contextmenu', (e) => { if (quiet && !writing(e.target)) e.preventDefault(); }, true);
}
