// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Aux, Edge, Node } from './digraph';

export type RuleName = '1a' | '1b' | '2' | '3' | '4a' | '4b' | '4c' | '5' | '6';

/** Une comparaison menée pendant le classement, pour l'expliquer ensuite. */
export interface Step {
  rule: RuleName;
  /** Atomes dont on compare les voisins ; null pour la comparaison directe des substituants. */
  from: readonly [Node, Node] | null;
  a: readonly Node[];
  b: readonly Node[];
  result: number;
}

export interface Priority {
  readonly unique: boolean;
  /** Vrai si une réflexion inverse l'ordre des substituants un nombre impair de fois (r, s). */
  readonly pseudo: boolean;
}

const cmp = (a: number, b: number) => (a > b ? 1 : a < b ? -1 : 0);
/** R, M et seqcis d'un côté ; S, P et seqtrans de l'autre. */
const side = (d: Aux): 'R' | 'S' | null => (d === 'R' || d === 'z' ? 'R' : d === 'S' || d === 'e' ? 'S' : null);

export class Sorter {
  constructor(readonly rules: readonly Rule[]) {}

  /** Compare deux arêtes issues de `node`. |résultat| = 2 si elles sont énantiomorphes. */
  compare(node: Node, a: Edge, b: Edge, deep = true): number {
    if (a.beg !== node && b.beg === node) return 1;
    if (a.beg === node && b.beg !== node) return -1;
    for (const rule of this.rules) {
      const c = deep ? rule.explore(a, b) : rule.compare(a, b);
      if (c) return c;
    }
    return 0;
  }

  sort(node: Node, edges: Edge[], deep = true): Priority {
    let unique = true;
    let enantiomorphic = false;
    for (let i = 0; i < edges.length; i++) {
      for (let j = i; j > 0; j--) {
        const c = this.compare(node, edges[j - 1], edges[j], deep);
        if (Math.abs(c) > 1) enantiomorphic = true;
        if (c === 0) unique = false;
        // À égalité, les doublons de cycle passent avant ceux de liaison : sans cet ordre fixe,
        // la règle 1b comparerait des doublons mal appariés selon la forme de Kekulé dessinée.
        const swap = c < 0 || (c === 0 && edges[j - 1].end.duplicate === 'bond' && edges[j].end.duplicate === 'ring');
        if (!swap) break;
        [edges[j - 1], edges[j]] = [edges[j], edges[j - 1]];
      }
    }
    if (!enantiomorphic) return { unique, pseudo: false };
    // Une réflexion échange exactement les couples que seule la règle 5 départage.
    let swaps = 0;
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) if (Math.abs(this.compare(node, edges[i], edges[j], deep)) > 1) swaps++;
    }
    return { unique, pseudo: swaps % 2 === 1 };
  }

  /** Regroupe des arêtes déjà triées par rang égal. */
  groups(node: Node, sorted: readonly Edge[]): Edge[][] {
    const out: Edge[][] = [];
    sorted.forEach((e, i) => {
      if (i && this.compare(node, sorted[i - 1], e) === 0) out[out.length - 1].push(e);
      else out.push([e]);
    });
    return out;
  }
}

export abstract class Rule {
  abstract readonly name: RuleName;
  /** Trie avec cette règle et toutes les précédentes. */
  sorter!: Sorter;
  trace: Step[] | null = null;

  /** Comparaison locale de deux nœuds ; > 0 si `a` est prioritaire. */
  abstract compare(a: Edge, b: Edge): number;

  /** Comparaison exhaustive, sphère après sphère. */
  explore(a: Edge, b: Edge): number {
    const first = this.compare(a, b);
    this.record(null, [a.end], [b.end], first);
    if (first) return first;
    const qa = [a];
    const qb = [b];
    for (let i = 0; i < qa.length && i < qb.length; i++) {
      const na = qa[i].end;
      const nb = qb[i].end;
      const ea = na.edges();
      const eb = nb.edges();
      this.quiet(() => {
        this.sorter.sort(na, ea, false);
        this.sorter.sort(nb, eb, false);
      });
      let c = this.lockstep(na, nb, ea, eb);
      if (!c) c = cmp(ea.length, eb.length);
      this.record([na, nb], this.children(na, ea), this.children(nb, eb), c);
      if (c) return c;
      this.quiet(() => {
        this.sorter.sort(na, ea);
        this.sorter.sort(nb, eb);
      });
      c = this.lockstep(na, nb, ea, eb);
      if (c) {
        this.record([na, nb], this.children(na, ea), this.children(nb, eb), c);
        return c;
      }
      for (let k = 0; k < ea.length; k++) {
        if (ea[k].end === na) continue;
        qa.push(ea[k]);
        qb.push(eb[k]);
      }
    }
    return 0;
  }

  private lockstep(na: Node, nb: Node, ea: readonly Edge[], eb: readonly Edge[]): number {
    for (let k = 0; k < ea.length && k < eb.length; k++) {
      if (ea[k].end === na || eb[k].end === nb) continue;
      const c = this.compare(ea[k], eb[k]);
      if (c) return c;
    }
    return 0;
  }

  private children(n: Node, edges: readonly Edge[]): Node[] {
    return edges.filter((e) => e.end !== n).map((e) => e.end);
  }

  private record(from: readonly [Node, Node] | null, a: readonly Node[], b: readonly Node[], result: number): void {
    if (this.trace && (a.length || b.length)) this.trace.push({ rule: this.name, from, a, b, result });
  }

  private quiet(fn: () => void): void {
    const { trace } = this;
    this.trace = null;
    fn();
    this.trace = trace;
  }
}

/** 1a : numéro atomique le plus élevé d'abord. */
class Rule1a extends Rule {
  readonly name = '1a';
  compare(a: Edge, b: Edge): number {
    return cmp(a.end.z.num * b.end.z.den, b.end.z.num * a.end.z.den);
  }
}

/** 1b : un atome dupliqué de cycle dont l'original est plus proche de la racine l'emporte. */
class Rule1b extends Rule {
  readonly name = '1b';
  compare(a: Edge, b: Edge): number {
    return a.end.duplicate === 'ring' && b.end.duplicate === 'ring' ? cmp(b.end.distance, a.end.distance) : 0;
  }
}

/** 2 : masse la plus élevée d'abord. */
class Rule2 extends Rule {
  readonly name = '2';
  compare(a: Edge, b: Edge): number {
    return cmp(a.end.mass, b.end.mass);
  }
}

/** 3 : seqcis avant seqtrans ; les doubles liaisons énantiomorphes (e, z) relèvent de la règle 4. */
class Rule3 extends Rule {
  readonly name = '3';
  private static rank(d: Aux): number {
    return d === 'Z' ? 2 : d === 'E' ? 1 : 0;
  }
  compare(a: Edge, b: Edge): number {
    return cmp(Rule3.rank(a.aux), Rule3.rank(b.aux));
  }
}

/** 4a : unité chirale, puis pseudo-asymétrique, puis non stéréogénique. */
class Rule4a extends Rule {
  readonly name = '4a';
  private static rank(d: Aux): number {
    return !d ? 0 : side(d) ? 2 : 1;
  }
  compare(a: Edge, b: Edge): number {
    return cmp(Rule4a.rank(a.aux), Rule4a.rank(b.aux)) || cmp(Rule4a.rank(a.end.aux), Rule4a.rank(b.end.aux));
  }
}

/** 4c : r avant s. */
class Rule4c extends Rule {
  readonly name = '4c';
  private static rank(d: Aux): number {
    return d === 'r' ? 2 : d === 's' ? 1 : 0;
  }
  compare(a: Edge, b: Edge): number {
    return cmp(Rule4c.rank(a.aux), Rule4c.rank(b.aux)) || cmp(Rule4c.rank(a.end.aux), Rule4c.rank(b.end.aux));
  }
}

type Ref = 'R' | 'S';

/** Partie commune aux règles 4b et 5, qui comparent des suites de paires de descripteurs. */
abstract class PairRule extends Rule {
  constructor(protected readonly ref: Ref | null = null) {
    super();
  }
  protected abstract withRef(ref: Ref): PairRule;

  protected local(a: Edge, b: Edge): number {
    if (!this.ref) return 0;
    const x = side(a.end.aux);
    const y = side(b.end.aux);
    return x && y ? cmp(+(x === this.ref), +(y === this.ref)) : 0;
  }

  private readonly refSorters = new Map<Ref, Sorter>();
  protected refSorter(ref: Ref): Sorter {
    let s = this.refSorters.get(ref);
    if (!s) {
      const rule = this.withRef(ref);
      s = new Sorter([...this.sorter.rules.filter((r) => r !== this), rule]);
      rule.sorter = s;
      this.refSorters.set(ref, s);
    }
    return s;
  }

  protected atRoot(a: Edge, b: Edge): boolean {
    const { root } = a.beg.graph;
    return a.beg === root && b.beg === root;
  }

  /** Suite semblable (1) / dissemblable (0) par rapport à `ref`, en ordre hiérarchique. */
  protected pairs(start: Node, ref: Ref): number[] {
    const sorter = this.refSorter(ref);
    const out: number[] = [];
    const queue = [start];
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q];
      const d = side(n.aux);
      if (d) out.push(+(d === ref));
      const edges = n.edges();
      sorter.sort(n, edges);
      for (const e of edges) if (e.beg === n && !e.end.terminal) queue.push(e.end);
    }
    return out;
  }
}

const cmpList = (a: readonly number[], b: readonly number[]): number => {
  for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return cmp(a[i], b[i]);
  return cmp(a.length, b.length);
};

/** 4b : paires semblables avant paires dissemblables. */
class Rule4b extends PairRule {
  readonly name = '4b';
  protected withRef(ref: Ref): PairRule {
    return new Rule4b(ref);
  }

  /** Descripteur(s) de référence : le plus fréquent dans le premier groupe de rang le plus élevé. */
  private references(start: Node): Ref[] {
    let level: Node[][] = [[start]];
    while (level.length) {
      for (const nodes of level) {
        let r = 0;
        let s = 0;
        for (const n of nodes) {
          const d = side(n.aux);
          if (d === 'R') r++;
          else if (d === 'S') s++;
        }
        if (r + s) return r > s ? ['R'] : r < s ? ['S'] : ['R', 'S'];
      }
      const next: Node[][] = [];
      for (const nodes of level) {
        const ranked = nodes.map((n) => {
          const out = n.edges().filter((e) => e.beg === n && !e.end.terminal);
          this.sorter.sort(n, out);
          return this.sorter.groups(n, out);
        });
        const depth = Math.max(0, ...ranked.map((x) => x.length));
        for (let k = 0; k < depth; k++) next.push(ranked.flatMap((x) => x[k]?.map((e) => e.end) ?? []));
      }
      level = next;
    }
    return [];
  }

  compare(a: Edge, b: Edge): number {
    if (!this.atRoot(a, b) || this.ref) return this.local(a, b);
    const ra = this.references(a.end);
    const rb = this.references(b.end);
    if (!ra.length || !rb.length) return cmp(ra.length, rb.length);
    if (ra.length === 1 && rb.length === 1) return cmpList(this.pairs(a.end, ra[0]), this.pairs(b.end, rb[0]));
    const best = (n: Node, refs: Ref[]) => refs.map((r) => this.pairs(n, r)).sort((x, y) => cmpList(y, x));
    const la = best(a.end, ra);
    const lb = best(b.end, rb);
    for (let i = 0; i < la.length && i < lb.length; i++) {
      const c = cmpList(la[i], lb[i]);
      if (c) return c;
    }
    return 0;
  }
}

/** 5 : R avant S. Renvoie ±2 quand les deux ligands sont énantiomorphes. */
class Rule5 extends PairRule {
  readonly name = '5';
  protected withRef(ref: Ref): PairRule {
    return new Rule5(ref);
  }
  compare(a: Edge, b: Edge): number {
    if (!this.atRoot(a, b) || this.ref) return this.local(a, b);
    const r = cmpList(this.pairs(a.end, 'R'), this.pairs(b.end, 'R'));
    if (!r) return 0;
    const s = cmpList(this.pairs(a.end, 'S'), this.pairs(b.end, 'S'));
    return r < 0 ? (s < 0 ? -1 : -2) : s > 0 ? 1 : 2;
  }
}

/** 6 : départage des ligands identiques par un choix arbitraire de référence. */
class Rule6 extends Rule {
  readonly name = '6';
  compare(a: Edge, b: Edge): number {
    const ref = a.beg.graph.rule6Ref;
    return ref < 0 ? 0 : cmp(+(a.end.atom === ref), +(b.end.atom === ref));
  }
}

function chain(rules: Rule[]): Sorter {
  rules.forEach((r, i) => (r.sorter = new Sorter(rules.slice(0, i + 1))));
  return rules[rules.length - 1].sorter;
}

export const constitutional = (): Sorter => chain([new Rule1a(), new Rule1b(), new Rule2()]);
export const complete = (): Sorter =>
  chain([
    new Rule1a(), new Rule1b(), new Rule2(), new Rule3(), new Rule4a(), new Rule4b(), new Rule4c(), new Rule5(), new Rule6(),
  ]);
