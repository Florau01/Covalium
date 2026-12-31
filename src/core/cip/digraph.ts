// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { atomicMass, atomicNumber } from '../elements';
import type { Graph } from '../molecule';
import { type Fraction, fractionalNumbers } from './mancude';

/** Descripteurs ; 'e' et 'z' désignent les doubles liaisons énantiomorphes, aR et aS les axes (M et P). */
export type Descriptor = 'R' | 'S' | 'r' | 's' | 'E' | 'Z' | 'e' | 'z' | 'aR' | 'aS' | 'ar' | 'as';
/** Descripteur auxiliaire : un axe y compte comme un centre, M avec R et P avec S. */
export type Aux = 'R' | 'S' | 'r' | 's' | 'E' | 'Z' | 'e' | 'z' | null;

export class DigraphTooLarge extends Error {
  constructor() {
    super('Molécule trop complexe pour une analyse CIP complète');
  }
}

export const NODE_LIMIT = 100_000;

export class Edge {
  aux: Aux = null;
  constructor(public beg: Node, public end: Node, readonly bond: number) {}
  other(n: Node): Node {
    return n === this.beg ? this.end : this.beg;
  }
}

export class Node {
  aux: Aux = null;
  private readonly links: Edge[] = [];
  private expanded: boolean;

  constructor(
    readonly graph: Digraph,
    /** Indice de l'atome, ou -1 pour un hydrogène implicite. */
    readonly atom: number,
    readonly z: Fraction,
    /** Masse, ou 0 pour un atome dupliqué. */
    readonly mass: number,
    /** Sphère d'origine ; pour un atome dupliqué, celle de l'atome qu'il recopie. */
    readonly distance: number,
    readonly duplicate: 'ring' | 'bond' | null,
    private readonly path: PathLink | null,
  ) {
    this.expanded = path === null;
  }

  get terminal(): boolean {
    return this.path === null;
  }

  /** Attache une arête sans développer le nœud. */
  link(e: Edge): void {
    this.links.push(e);
  }

  edges(): Edge[] {
    if (!this.expanded) {
      this.expanded = true;
      this.graph.expand(this, this.links, this.path!);
    }
    return this.links;
  }
}

/** Chaîne des atomes déjà rencontrés entre la racine et le nœud. */
export interface PathLink {
  readonly atom: number;
  readonly distance: number;
  readonly prev: PathLink | null;
}

function visited(path: PathLink | null, atom: number): number {
  for (let p = path; p; p = p.prev) if (p.atom === atom) return p.distance;
  return 0;
}

const H: Fraction = { num: 1, den: 1 };
const H_MASS = atomicMass('H');

/** Digraphe hiérarchique d'un centre (P-92.1.4), développé à la demande. */
export class Digraph {
  private readonly origin: Node;
  private current: Node;
  private count = 0;
  /** Atome choisi arbitrairement comme prioritaire par la règle 6, ou -1. */
  rule6Ref = -1;

  constructor(private readonly ctx: CipContext, root: number) {
    const path = { atom: root, distance: 1, prev: null };
    this.origin = this.current = new Node(this, root, { num: ctx.z[root], den: 1 }, ctx.mass[root], 1, null, path);
  }

  get originalRoot(): Node {
    return this.origin;
  }
  get root(): Node {
    return this.current;
  }

  /** Oriente toutes les arêtes à partir de `node`. */
  changeRoot(node: Node): void {
    if (node === this.current) return;
    const flips: Edge[] = [];
    for (let n = node; ; ) {
      const up = n.edges().find((e) => e.end === n);
      if (!up) break;
      flips.push(up);
      n = up.beg;
    }
    for (const e of flips) [e.beg, e.end] = [e.end, e.beg];
    this.current = node;
  }

  /** Tous les nœuds, regroupés par atome (développe entièrement le digraphe). */
  nodesByAtom(): Map<number, Node[]> {
    const out = new Map<number, Node[]>();
    const queue: Node[] = [this.current];
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q];
      if (n.atom >= 0 && !n.duplicate) {
        const list = out.get(n.atom);
        if (list) list.push(n);
        else out.set(n.atom, [n]);
      }
      for (const e of n.edges()) if (e.beg === n) queue.push(e.end);
    }
    return out;
  }

  private add(beg: Node, bond: number, atom: number, dup: 'ring' | 'bond' | null, path: PathLink): void {
    if (++this.count > NODE_LIMIT) throw new DigraphTooLarge();
    const { ctx } = this;
    let node: Node;
    if (atom < 0) {
      node = new Node(this, -1, H, H_MASS, path.distance + 1, null, null);
    } else if (dup) {
      const frac = ctx.fraction[beg.atom];
      const z = dup === 'bond' && frac.den > 1 ? frac : { num: ctx.z[atom], den: 1 };
      node = new Node(this, atom, z, 0, visited(path, atom) || path.distance + 1, dup, null);
    } else {
      const distance = path.distance + 1;
      node = new Node(this, atom, { num: ctx.z[atom], den: 1 }, ctx.mass[atom], distance, null, { atom, distance, prev: path });
    }
    const e = new Edge(beg, node, bond);
    beg.link(e);
    node.link(e);
  }

  expand(beg: Node, links: Edge[], path: PathLink): void {
    const { g, fraction } = this.ctx;
    const { atom } = beg;
    const up = links[0]?.end === beg ? links[0].bond : -1;
    const averaged = g.mol.atoms[atom].charge < 0 && fraction[atom].den > 1;
    for (const { atom: nbr, bond } of g.neighbors[atom]) {
      const extra = averaged ? 1 : g.mol.bonds[bond].order - 1;
      if (bond === up) {
        // Le retour vers la racine n'est pas dupliqué : >S=O compte pour un seul O.
        if (this.origin.atom !== nbr) for (let k = 0; k < extra; k++) this.add(beg, bond, nbr, 'bond', path);
        continue;
      }
      const seen = visited(path, nbr) > 0;
      this.add(beg, bond, nbr, seen ? 'ring' : null, path);
      if (beg !== this.origin || seen) for (let k = 0; k < extra; k++) this.add(beg, bond, nbr, 'bond', path);
    }
    for (let k = 0; k < g.implicitH[atom]; k++) this.add(beg, -1, -1, null, path);
  }
}

/** Données partagées par tous les digraphes d'une même molécule. */
export class CipContext {
  readonly z: readonly number[];
  readonly mass: readonly number[];
  readonly fraction: readonly Fraction[];
  constructor(readonly g: Graph) {
    this.z = g.mol.atoms.map((a) => atomicNumber(a.el));
    this.mass = g.mol.atoms.map((a) => atomicMass(a.el, a.isotope));
    this.fraction = fractionalNumbers(g);
  }
}
