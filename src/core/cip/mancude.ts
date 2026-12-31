// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { atomicNumber } from '../elements';
import type { Graph } from '../molecule';

export interface Fraction { readonly num: number; readonly den: number }

const enum T { Other, C, N2, N3p, Nm, Cm, Op }

/**
 * Numéros atomiques moyens des atomes dupliqués dans les cycles mancudes
 * (P-92.1.4.4) : ils évitent que le résultat dépende de la forme de Kekulé dessinée.
 */
export function fractionalNumbers(g: Graph): Fraction[] {
  const { mol, neighbors } = g;
  const z = mol.atoms.map((a) => atomicNumber(a.el));
  const result: { num: number; den: number }[] = z.map((num) => ({ num, den: 1 }));
  let seeded = false;
  const types = mol.atoms.map((atom, i): T => {
    let single = g.implicitH[i];
    let double = 0;
    let other = 0;
    let ring = false;
    for (const n of neighbors[i]) {
      const o = mol.bonds[n.bond].order;
      if (o === 1) single++;
      else if (o === 2) double++;
      else other++;
      ring ||= g.ringBond[n.bond];
    }
    if (!ring || other) return T.Other;
    const q = atom.charge;
    const is = (s: number, d: number, charge: number) => single === s && double === d && q === charge;
    let t = T.Other;
    switch (atom.el) {
      case 'C': case 'Si': case 'Ge':
        if (is(2, 1, 0)) return T.C;
        if (is(3, 0, -1)) t = T.Cm;
        break;
      case 'N': case 'P': case 'As':
        if (is(1, 1, 0)) t = T.N2;
        else if (is(2, 0, -1)) t = T.Nm;
        else if (is(2, 1, 1)) t = T.N3p;
        break;
      case 'O': case 'S': case 'Se':
        if (is(1, 1, 1)) t = T.Op;
        break;
    }
    if (t !== T.Other) seeded = true;
    return t;
  });
  if (!seeded) return result;

  // Élague les atomes qui n'ont qu'un voisin conjugué : ils ne ferment aucun cycle.
  const count = neighbors.map((nb) => nb.filter((n) => types[n.atom] !== T.Other).length);
  const queue = count.flatMap((c, i) => (c === 1 ? [i] : []));
  while (queue.length) {
    const i = queue.pop()!;
    if (types[i] === T.Other) continue;
    types[i] = T.Other;
    for (const n of neighbors[i]) if (--count[n.atom] === 1) queue.push(n.atom);
  }

  const part = new Array<number>(z.length).fill(0);
  let parts = 0;
  for (let i = 0; i < z.length; i++) {
    if (part[i] || types[i] === T.Other) continue;
    part[i] = ++parts;
    const stack = [i];
    while (stack.length) {
      const u = stack.pop()!;
      for (const n of neighbors[u]) {
        if (!g.ringBond[n.bond] || part[n.atom] || types[n.atom] === T.Other) continue;
        part[n.atom] = parts;
        stack.push(n.atom);
      }
    }
  }
  const charged = new Set<number>();
  for (let i = 0; i < z.length; i++) {
    if (!part[i]) continue;
    if (types[i] === T.Cm || types[i] === T.Nm) charged.add(part[i]);
    const inside = neighbors[i].filter((n) => g.ringBond[n.bond] && part[n.atom] === part[i]);
    result[i] = { num: inside.reduce((s, n) => s + z[n.atom], 0), den: inside.length };
  }
  for (const p of charged) {
    // Charge délocalisée : la moyenne porte sur tout le système.
    const frac = { num: 0, den: 0 };
    for (let i = 0; i < z.length; i++) {
      if (part[i] !== p) continue;
      result[i] = frac;
      frac.den++;
      for (const n of neighbors[i]) {
        const o = mol.bonds[n.bond].order;
        if (o > 1 && part[n.atom] === p) frac.num += (o - 1) * z[n.atom];
      }
    }
  }
  return result;
}
