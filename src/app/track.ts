// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, computed, signal } from '@preact/signals';

export interface Tape<T> { readonly value: T; readonly past: readonly T[]; readonly future: readonly T[] }
const LIMIT = 300;

/** Valeur avec son historique. Des modifications rapprochées portant la même clé ne font qu'une étape. */
export class Track<T> {
  readonly value;
  private readonly past = signal<readonly T[]>([]);
  private readonly future = signal<readonly T[]>([]);
  readonly canUndo = computed(() => this.past.value.length > 0);
  readonly canRedo = computed(() => this.future.value.length > 0);
  private last = { key: '', at: 0 };

  constructor(start: T) { this.value = signal(start); }

  commit(next: T, key = ''): void {
    if (next === this.value.peek()) return;
    const now = Date.now();
    const same = key !== '' && key === this.last.key && now - this.last.at < 1500;
    this.last = { key, at: now };
    batch(() => {
      if (!same) this.past.value = [...this.past.value.slice(-LIMIT + 1), this.value.value];
      this.future.value = [];
      this.value.value = next;
    });
  }
  private go(from: typeof this.past, to: typeof this.past): void {
    const v = from.value.at(-1);
    if (v === undefined) return;
    this.last = { key: '', at: 0 };
    batch(() => {
      from.value = from.value.slice(0, -1);
      to.value = [...to.value, this.value.value];
      this.value.value = v;
    });
  }
  undo(): void { this.go(this.past, this.future); }
  redo(): void { this.go(this.future, this.past); }
  save(): Tape<T> { return { value: this.value.value, past: this.past.value, future: this.future.value }; }
  restore(t: Tape<T>): void {
    this.last = { key: '', at: 0 };
    batch(() => { this.value.value = t.value; this.past.value = t.past; this.future.value = t.future; });
  }
}
export const tape = <T>(value: T): Tape<T> => ({ value, past: [], future: [] });
