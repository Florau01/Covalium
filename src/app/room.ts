// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
const SIDES = ['top', 'right', 'bottom', 'left'] as const;

/**
 * En plein écran, un volet garde sa propre place : `pane` reçoit la largeur ou la hauteur qu'il occupe
 * (`--room-…`), et la 3D se loge dans ce qui reste. Rend de quoi arrêter la mesure.
 */
export function makeRoom(pane: HTMLElement, panel: HTMLElement): () => void {
  const measure = () => {
    const r = panel.getBoundingClientRect();
    const open = !(panel instanceof HTMLDetailsElement) || panel.open;
    const band = r.width > innerWidth * 0.6;
    const side = !open ? null : band ? (r.top + r.bottom < innerHeight ? 'top' : 'bottom') : r.left + r.right < innerWidth ? 'left' : 'right';
    const taken = { top: r.bottom, right: innerWidth - r.left, bottom: innerHeight - r.top, left: r.right };
    for (const s of SIDES) pane.style.setProperty(`--room-${s}`, `${s === side ? Math.max(0, Math.round(taken[s])) : 0}px`);
  };
  // La place donnée à la 3D change sa taille : mesurée à l'image suivante, elle ne relance pas la mesure en cours.
  let due = 0;
  const watch = new ResizeObserver(() => { due ||= requestAnimationFrame(() => { due = 0; measure(); }); });
  watch.observe(panel);
  addEventListener('resize', measure);
  measure();
  return () => { watch.disconnect(); cancelAnimationFrame(due); removeEventListener('resize', measure); for (const s of SIDES) pane.style.removeProperty(`--room-${s}`); };
}
