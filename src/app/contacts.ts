// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';

/** Un stylet a servi depuis l'ouverture : Molécule propose alors de laisser aussi le doigt dessiner. */
export const penUsed = signal(false);

/** Bout gomme d'un stylet retourné, ou bouton que certains stylets signalent de la même façon. */
export const eraserEnd = (e: Pick<PointerEvent, 'pointerType' | 'button' | 'buttons'>): boolean => e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);

type Touch = Pick<PointerEvent, 'pointerId' | 'pointerType'>;
/**
 * Contacts posés sur une feuille. Le stylet l'emporte sur les doigts : la main posée avant lui perd son geste,
 * celle qui se pose pendant le tracé n'existe pas.
 */
export class Contacts<P> {
  private readonly at = new Map<number, P>();
  private pen: number | null = null;

  /** `ignore` : une main posée pendant le tracé ; `replace` : le stylet arrive, le geste commencé au doigt est à annuler. */
  down(e: Touch, p: P): 'add' | 'replace' | 'ignore' {
    const answer = this.enter(e, p);
    if (answer !== 'ignore') this.forget(e);
    return answer;
  }
  /** Un contact relâché hors de la feuille est oublié aussi : la fenêtre voit tout, après la feuille. */
  private forget(e: Touch): void {
    const end = (x: Event) => {
      if ((x as PointerEvent).pointerId !== e.pointerId) return;
      this.up(e);
      for (const k of ['pointerup', 'pointercancel']) globalThis.removeEventListener?.(k, end);
    };
    for (const k of ['pointerup', 'pointercancel']) globalThis.addEventListener?.(k, end);
  }
  private enter(e: Touch, p: P): 'add' | 'replace' | 'ignore' {
    if (e.pointerType === 'pen') {
      penUsed.value = true;
      const others = this.at.size > 0;
      this.at.clear();
      this.pen = e.pointerId;
      this.at.set(e.pointerId, p);
      return others ? 'replace' : 'add';
    }
    if (this.pen !== null) return 'ignore';
    this.at.set(e.pointerId, p);
    return 'add';
  }
  has(e: Touch): boolean { return this.at.has(e.pointerId); }
  move(e: Touch, p: P): boolean { const known = this.has(e); if (known) this.at.set(e.pointerId, p); return known; }
  /** Vrai si ce contact comptait. */
  up(e: Touch): boolean { if (this.pen === e.pointerId) this.pen = null; return this.at.delete(e.pointerId); }
  get size(): number { return this.at.size; }
  /** Est-ce le premier posé ? Dans les dessins où un seul contact agit, c'est lui. */
  first(e: Touch): boolean { return this.at.keys().next().value === e.pointerId; }
  /** Les deux premiers contacts, pour un pincement. */
  pair(): readonly [P, P] { const [a, b] = this.at.values(); return [a, b]; }
}
