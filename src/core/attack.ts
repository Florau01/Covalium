// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Graph, graphOf, type Molecule } from './molecule';
import { centreOf, faithful, spoke, type Sub, substituents, type Vec } from './projection';
import { signedVolume } from './stereo';

/**
 * Addition d'un nucléophile sur un C=O voisin d'un centre stéréogénique.
 * Felkin-Anh : le plus gros groupe L est perpendiculaire au C=O, le nucléophile arrive à l'opposé, au-dessus du plus petit.
 * Felkin-Anh polaire : un groupe électroattracteur tient la place de L. Cram chélaté : un métal tient O et le groupe dans le même plan.
 */
export type Model = 'felkin' | 'polar' | 'chelate';
export interface Target {
  readonly carbonyl: number; readonly alpha: number; readonly oxygen: number;
  /** Autre substituant du carbonyle ; null pour un aldéhyde. */
  readonly rest: number | null;
}
/** Un groupe vu dans l'axe Cα–C=O ; l'angle est compté dans le sens horaire à partir du haut, l'oxygène étant à droite (90°). */
export interface Placed { readonly sub: Sub; readonly angle: number; readonly role: 'L' | 'M' | 'S' | 'X' }
export interface Attack {
  readonly model: Model;
  readonly placed: readonly Placed[];
  readonly nucleophile: number;
  /** Position dans l'espace des quatre groupes du carbone formé : oxygène, autre groupe, nucléophile, Cα. */
  readonly made: readonly Vec[];
}

export function targets(mol: Molecule): Target[] {
  const g = graphOf(mol);
  return mol.atoms.flatMap((c, i): Target[] => {
    const near = g.neighbors[i];
    if (c.el !== 'C' || c.charge || near.length + g.implicitH[i] !== 3) return [];
    const oxygen = near.find((n) => mol.bonds[n.bond].order === 2 && mol.atoms[n.atom].el === 'O');
    if (!oxygen || near.some((n) => n !== oxygen && !['C', 'H'].includes(mol.atoms[n.atom].el))) return [];
    return near.filter((n) => n !== oxygen && !g.ringBond[n.bond]).flatMap((n) => {
      if (!centreOf(mol, n.atom) || mol.atoms[n.atom].el !== 'C' || !substituents(g, n.atom)) return [];
      const rest = near.find((x) => x !== oxygen && x !== n);
      return [{ carbonyl: i, alpha: n.atom, oxygen: oxygen.atom, rest: rest && mol.atoms[rest.atom].el !== 'H' ? rest.atom : null }];
    });
  });
}

/** Encombrement : embranchements au plus près du centre d'abord, puis taille totale. */
export function bulk(g: Graph, s: Sub, from: number): number {
  if (s.atom === null || g.mol.atoms[s.atom].el === 'H') return 0;
  const heavy = (i: number, back: number) => g.neighbors[i].filter((n) => n.atom !== back && g.mol.atoms[n.atom].el !== 'H');
  const seen = new Set([from, s.atom]);
  for (const x of seen) if (x !== from) for (const n of heavy(x, -1)) seen.add(n.atom);
  const next = heavy(s.atom, from);
  const plane = next.length === 2 && next.some((n) => g.mol.bonds[n.bond].order === 2) ? 0.5 : 0;
  return 100 * (next.length + plane) + Math.min(90, seen.size - 1) + (/^(Br|I|S|Si)$/.test(g.mol.atoms[s.atom].el) ? 60 : 1);
}
const PULL: Readonly<Record<string, number>> = { F: 5, O: 4, Cl: 3.5, N: 3, Br: 2.5, S: 1.5, I: 2 };
/** Groupe électroattracteur porté par Cα, le plus électronégatif d'abord. */
export function polarGroup(g: Graph, subs: readonly Sub[]): Sub | null {
  const list = subs.filter((s) => s.atom !== null && PULL[g.mol.atoms[s.atom].el]);
  return list.sort((p, q) => PULL[g.mol.atoms[q.atom!].el] - PULL[g.mol.atoms[p.atom!].el])[0] ?? null;
}
/** Un métal ne s'accroche qu'à un doublet disponible d'O ou de N ; un éther silylé, encombré et appauvri, chélate mal. */
export function chelator(g: Graph, subs: readonly Sub[]): { readonly sub: Sub; readonly weak: boolean } | null {
  const s = subs.filter((x) => x.atom !== null && ['O', 'N'].includes(g.mol.atoms[x.atom].el) && g.mol.atoms[x.atom].charge <= 0).sort((p, q) => PULL[g.mol.atoms[q.atom!].el] - PULL[g.mol.atoms[p.atom!].el])[0];
  return s ? { sub: s, weak: g.neighbors[s.atom!].some((n) => g.mol.atoms[n.atom].el === 'Si') } : null;
}
export const alphaSubs = (mol: Molecule, t: Target): Sub[] => substituents(graphOf(mol), t.alpha)!.filter((s) => s.atom !== t.carbonyl);

/** Modèle qui s'applique d'office. */
export function modelFor(mol: Molecule, t: Target, metal: boolean): Model {
  const g = graphOf(mol);
  const subs = alphaSubs(mol, t);
  const c = chelator(g, subs);
  return metal && c && !c.weak ? 'chelate' : polarGroup(g, subs) ? 'polar' : 'felkin';
}

export function attack(mol: Molecule, t: Target, model: Model, swap = false): Attack | null {
  const g = graphOf(mol);
  const subs = alphaSubs(mol, t);
  const partner = substituents(g, t.alpha)!.find((s) => s.atom === t.carbonyl)!;
  const unit = centreOf(mol, t.alpha);
  if (!unit || subs.length !== 3) return null;
  const key = model === 'chelate' ? chelator(g, subs)?.sub : model === 'polar' ? polarGroup(g, subs) : null;
  if (model !== 'felkin' && !key) return null;
  const bySize = subs.filter((s) => s !== key).sort((p, q) => bulk(g, q, t.alpha) - bulk(g, p, t.alpha));
  // L'utilisateur peut juger que le deuxième groupe est en fait le plus gros.
  if (swap) [bySize[0], bySize[1]] = [bySize[1], bySize[0]];
  const [top, mid, small] = key ? [key, bySize[0], bySize[1]] : bySize;
  const fits = (list: readonly { sub: Sub; angle: number }[]) => faithful(unit, [...list.map((x) => x.sub), partner], [...list.map((x): Vec => { const d = spoke('front', x.angle); return [d.x, d.y, d.z]; }), [1, 0, 0]]);
  let placed: Placed[];
  let nucleophile: number;
  if (model === 'chelate') {
    const at = (up: Sub, down: Sub) => [{ sub: top, angle: 90 }, { sub: down, angle: 210 }, { sub: up, angle: 330 }];
    const list = fits(at(mid, small)) ? at(mid, small) : at(small, mid);
    placed = list.map((x) => ({ ...x, role: x.sub === top ? 'X' : x.sub === mid ? 'M' : 'S' }));
    nucleophile = placed.find((x) => x.role === 'S')!.angle === 210 ? 197 : 343;
  } else {
    // M du côté de l'oxygène, S du côté libre où passe le nucléophile.
    const at = (up: boolean) => [{ sub: top, angle: up ? 0 : 180 }, { sub: mid, angle: up ? 120 : 60 }, { sub: small, angle: up ? 240 : 300 }];
    const up = fits(at(true));
    placed = at(up).map((x, k) => ({ ...x, role: k ? (k === 1 ? 'M' : 'S') : key ? 'X' : 'L' }));
    nucleophile = up ? 197 : 343;
  }
  const dir = (deg: number): Vec => { const d = spoke('back', deg); return [d.x, d.y, d.z]; };
  return { model, placed, nucleophile, made: [dir(90), dir(270), dir(nucleophile === 197 ? 180 : 0), [-1, 0, 0]] };
}

/** Volume signé attendu pour les voisins du carbone formé, dans l'ordre donné. */
export function handed(a: Attack, order: readonly ('oxygen' | 'rest' | 'nucleophile' | 'alpha')[]): 1 | 2 {
  const index = { oxygen: 0, rest: 1, nucleophile: 2, alpha: 3 } as const;
  return signedVolume(order.map((k) => a.made[index[k]])) > 0 ? 2 : 1;
}
