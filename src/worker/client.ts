// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { OpName, Ops, Response } from './protocol';

interface Pending { readonly request: { readonly id: number; readonly op: OpName; readonly input: unknown }; again: boolean; partial?(v: unknown): void; resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }

/** Un worker relancé automatiquement s'il dépasse le temps imparti : l'interface ne se fige jamais. */
export class ChemWorker {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private next = 1;

  constructor(private readonly timeout: number) {}

  /** `partial` reçoit les résultats provisoires, s'il y en a. */
  call<K extends OpName>(op: K, input: Ops[K]['in'], partial?: (v: Ops[K]['out']) => void): Promise<Ops[K]['out']> {
    const worker = (this.worker ??= this.spawn());
    const id = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.restart(new Error('Calcul trop long, abandonné')), this.timeout);
      const request = { id, op, input };
      this.pending.set(id, { request, again: false, ...(partial && { partial: partial as (v: unknown) => void }), resolve: resolve as (v: unknown) => void, reject, timer });
      worker.postMessage(request);
    });
  }

  /** Abandonne ce qui est en cours : le résultat n'intéresse plus personne. */
  cancel(): void {
    if (this.pending.size) this.restart(new Error('Calcul remplacé'));
  }

  private spawn(): Worker {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Response>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      if ('partial' in e.data) { p.partial?.(e.data.output); return; }
      // Un fichier manqué sur une connexion fragile : un module neuf réessaie une fois, sans rien dire.
      if (!e.data.ok && e.data.missing && !p.again) { this.renew(); return; }
      clearTimeout(p.timer);
      this.pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.output);
      else p.reject(new Error(e.data.error));
    };
    w.onerror = () => this.restart(new Error('Le module de calcul s’est arrêté'));
    return w;
  }

  private renew(): void {
    this.worker?.terminate();
    this.worker = null;
    const lost = [...this.pending.values()];
    for (const p of lost) p.again = true;
    setTimeout(() => {
      for (const p of lost) if (this.pending.has(p.request.id)) (this.worker ??= this.spawn()).postMessage(p.request);
    }, 600);
  }

  private restart(reason: Error): void {
    this.worker?.terminate();
    this.worker = null;
    const all = [...this.pending.values()];
    this.pending.clear();
    for (const p of all) { clearTimeout(p.timer); p.reject(reason); }
  }
}
