// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { computed, type Signal, signal } from '@preact/signals';
import { EMPTY, type Molecule } from '../core/molecule';
import { chemWorker, mol, notify, openOnce, shapeKey, title } from './state';

interface Studied { readonly molecule: Molecule; readonly name: string }

/**
 * Molécule étudiée dans un outil. Au départ, c'est le dessin ; choisir un exemple ou un produit la change sur place,
 * sans ouvrir d'onglet ni toucher au dessin. Si le dessin change, ou si l'on passe à un autre onglet, l'étude repart de lui.
 */
export class Study {
  private readonly trail = signal<{ readonly from: Molecule; readonly steps: readonly Studied[] }>({ from: EMPTY, steps: [] });
  private readonly steps = computed(() => { const { from, steps } = this.trail.value; return steps.length && (from === mol.value || shapeKey(from) === shapeKey(mol.value)) ? steps : []; });
  /** L'étude porte-t-elle sur le dessin lui-même ? */
  readonly own = computed(() => !this.steps.value.length);
  readonly molecule = computed(() => this.steps.value.at(-1)?.molecule ?? mol.value);
  readonly name = computed(() => this.steps.value.at(-1)?.name ?? title.value);

  go(molecule: Molecule, name: string): void {
    this.trail.value = { from: mol.value, steps: [...this.steps.value, { molecule, name }].slice(-60) };
  }
  /** Remplace la molécule étudiée sans ajouter de pas, comme pour retourner un relief. */
  adjust(molecule: Molecule): void {
    this.trail.value = { from: mol.value, steps: [...this.steps.value.slice(0, -1), { molecule, name: this.name.value }] };
  }
  async example(smiles: string, name: string): Promise<void> {
    try { this.go(await chemWorker.call('fromSmiles', smiles), name); } catch (e) { notify((e as Error).message, 'error'); }
  }
  back(): void { this.trail.value = { from: mol.value, steps: this.steps.value.slice(0, -1) }; }
  reset(): void { this.trail.value = { from: EMPTY, steps: [] }; }
  open(): void { openOnce(this.molecule.value, this.name.value); }
}

/** Retient les choix faits dans un outil, pour revenir d'un pas ou au départ. */
export class Trail<T> {
  private readonly first: T;
  private readonly past = signal<readonly T[]>([]);
  private last: T;
  private quiet = false;
  readonly moved = computed(() => this.past.value.length > 0);

  constructor(choice: Signal<T>, private readonly set: (v: T) => void = (v) => { choice.value = v; }) {
    this.first = this.last = choice.peek();
    choice.subscribe((v) => {
      if (v === this.last) return;
      if (!this.quiet) this.past.value = [...this.past.peek().slice(-99), this.last];
      this.last = v;
    });
  }
  private silently(v: T): void { this.quiet = true; this.set(v); this.quiet = false; }
  back(): void { const v = this.past.peek().at(-1); if (v === undefined) return; this.silently(v); this.past.value = this.past.peek().slice(0, -1); }
  reset(): void { this.silently(this.first); this.past.value = []; }
}
