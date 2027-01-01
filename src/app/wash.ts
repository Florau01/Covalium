// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { engine } from './wheel';

/** Dessins qui bougent : projections, chaises, courbes, mécanismes. Les icônes et la grande feuille n'en ont pas besoin. */
const DRAWINGS = 'svg[role="img"], svg[role="group"]';
/** Deux fonds invisibles : passer de l'un à l'autre oblige à redessiner. Un simple fond transparent ne suffirait pas : WebKit se limite alors au contenu actuel. */
const CLEAR = ['linear-gradient(rgb(0 0 0 / 0), rgb(0 0 0 / 0))', 'linear-gradient(rgb(255 255 255 / 0), rgb(255 255 255 / 0))'] as const;
/** Images redessinées en entier après un changement : autant que de tampons d'affichage en rotation. */
const FRAMES = 3;

const due = new Map<SVGSVGElement, number>();
let frame = 0;
function wash(): void {
  frame = 0;
  for (const [svg, left] of due) {
    svg.style.backgroundImage = CLEAR[left % 2];
    if (left > 1 && svg.isConnected) due.set(svg, left - 1); else due.delete(svg);
  }
  if (due.size) frame = requestAnimationFrame(wash);
}
function ask(svg: Element | null | undefined): void {
  if (!(svg instanceof SVGSVGElement) || !svg.matches(DRAWINGS) || svg.closest('.canvas')) return;
  due.set(svg, FRAMES);
  if (!frame) frame = requestAnimationFrame(wash);
}

/**
 * Quand un dessin change, WebKitGTK ne redessine que la boîte de son nouveau contenu : un ancien « OH » placé plus haut
 * peut rester, coupé au bord de cette boîte. Ici, chaque mouvement et chaque changement de taille redessine le cadre entier.
 */
export function washDrawings(root: HTMLElement): void {
  if (engine !== 'exact' || !/AppleWebKit/.test(navigator.userAgent)) return;
  const sizes = new ResizeObserver((list) => { for (const { target } of list) if (target.isConnected) ask(target); else sizes.unobserve(target); });
  const watch = (n: Element) => { for (const s of n.matches(DRAWINGS) ? [n] : n.querySelectorAll(DRAWINGS)) if (!s.closest('.canvas')) { (s as SVGSVGElement).style.backgroundImage = CLEAR[0]; sizes.observe(s); } };
  new MutationObserver((list) => {
    const seen = new Set<Element>();
    for (const m of list) {
      if (m.type === 'childList') for (const n of m.addedNodes) if (n instanceof Element) watch(n);
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      const svg = t instanceof SVGElement ? t.ownerSVGElement ?? t : null;
      if (svg && !seen.has(svg)) { seen.add(svg); ask(svg); }
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'd', 'points', 'transform', 'viewBox', 'text-anchor', 'class'] });
  watch(root);
}
