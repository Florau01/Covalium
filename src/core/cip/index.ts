// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { genericsIn } from '../generic';
import { graphOf, type Molecule } from '../molecule';
import { type OpenSite, perceiveStereo, type StereoUnit } from '../stereo';
import { type Aux, CipContext, type Descriptor, Digraph, DigraphTooLarge, type Edge, type Node } from './digraph';
import { complete, constitutional, type RuleName, type Sorter, type Step } from './rules';

export type { Descriptor } from './digraph';
export type { RuleName } from './rules';

/** Atome cité dans une explication. `atom` vaut null pour un hydrogène implicite. */
export interface Ref {
  /** Identifiant du nœud dans le digraphe, commun à toutes les étapes d'un classement. */
  readonly node: number;
  readonly atom: number | null;
  readonly el: string;
  readonly isotope: number;
  readonly duplicate: boolean;
  /** Numéro atomique moyen, s'il est fractionnaire. */
  readonly z: number;
}

export interface ExplainedStep {
  readonly rule: RuleName;
  readonly sphere: number;
  readonly from: readonly [Ref, Ref] | null;
  readonly a: readonly Ref[];
  readonly b: readonly Ref[];
  readonly result: -1 | 0 | 1;
}

/** Pourquoi le substituant `high` passe avant `low`. */
export interface Comparison {
  readonly high: Ref;
  readonly low: Ref;
  readonly rule: RuleName;
  readonly steps: readonly ExplainedStep[];
}

export interface Ranking {
  /** Substituants du plus prioritaire au moins prioritaire. */
  readonly order: readonly Ref[];
  readonly comparisons: readonly Comparison[];
}

export interface Label {
  readonly unit: StereoUnit;
  readonly descriptor: Descriptor;
  /** Un classement par atome étudié : un seul pour R/S, deux pour Z/E. */
  readonly rankings: readonly Ranking[];
}

export interface CipResult {
  readonly labels: readonly Label[];
  /** Positions stéréogéniques dont le relief n'est pas précisé. */
  readonly undefinedSites: readonly OpenSite[];
  /** Positions dessinées en relief mais qui ne sont pas stéréogéniques. */
  readonly notStereogenic: readonly StereoUnit[];
  readonly tooComplex: boolean;
}

/** Signature d'une permutation : +1 paire, -1 impaire. */
function parity(a: readonly number[], b: readonly number[]): number {
  const p = a.map((x) => b.indexOf(x));
  if (p.includes(-1)) throw new Error('Substituants incohérents');
  let s = 1;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) s = -s;
  return s;
}

type Outcome = { descriptor: Descriptor; ranked: { node: Node; edges: Edge[] }[] } | null;

function labelTetrahedral(unit: StereoUnit & { kind: 'TH' }, node: Node, graph: Digraph, sorter: Sorter): Outcome {
  graph.changeRoot(node);
  const edges = node.edges();
  if (edges.length < 3) return null;
  let pr = sorter.sort(node, edges);
  if (!pr.unique && edges.length === 4 && sorter.rules.at(-1)!.name === '6') {
    const groups = sorter.groups(node, edges);
    if (groups.length === 2) {
      graph.rule6Ref = edges[1].end.atom;
      pr = sorter.sort(node, edges);
    } else if (groups.length === 1) {
      graph.rule6Ref = edges[0].end.atom;
      sorter.sort(node, edges);
      const first = edges.map((e) => e.end.atom);
      graph.rule6Ref = edges[1].end.atom;
      pr = sorter.sort(node, edges);
      if (pr.unique && parity(first, edges.map((e) => e.end.atom)) < 0) pr = { unique: false, pseudo: false };
    }
    graph.rule6Ref = -1;
  }
  if (!pr.unique) return null;
  const atoms = edges.filter((e) => e.end.atom >= 0 && e.end.duplicate !== 'bond').map((e) => e.end.atom);
  if (atoms.length < 4) atoms.push(unit.focus);
  if (atoms.length !== 4) return null;
  const clockwise = (unit.config === 2) === parity(atoms, unit.carriers) > 0;
  const descriptor = pr.pseudo ? (clockwise ? 'r' : 's') : clockwise ? 'R' : 'S';
  return { descriptor, ranked: [{ node, edges: [...edges] }] };
}

/** Suit l'axe d'une unité jusqu'à son autre extrémité. */
function walk(from: Node, path: readonly number[]): Node | null {
  let n = from;
  for (const atom of path.slice(1)) {
    const e = n.edges().find((x) => x.other(n).atom === atom && !x.other(n).duplicate);
    if (!e) return null;
    n = e.other(n);
  }
  return n;
}

/** Double liaison (Z/E) ou axe (aR/aS) : on classe les substituants à chaque extrémité. */
function labelEnds(unit: StereoUnit & { kind: 'CT' | 'AX' }, near: Node, graph: Digraph, sorter: Sorter): Outcome {
  const out = rankEnds(unit, near, graph, sorter);
  if (out || unit.kind === 'CT' || sorter.rules.at(-1)!.name !== '6') return out;
  // Règle 6 : un voisin pris comme référence ; le résultat ne doit pas dépendre de celui choisi.
  const pair = unit.carriers.slice(0, 2).map((ref) => {
    graph.rule6Ref = ref;
    return rankEnds(unit, near, graph, sorter);
  });
  graph.rule6Ref = -1;
  return pair[0] && pair[1] && pair[0].descriptor === pair[1].descriptor ? pair[1] : null;
}

function rankEnds(unit: StereoUnit & { kind: 'CT' | 'AX' }, near: Node, graph: Digraph, sorter: Sorter): Outcome {
  const swap = near.atom === unit.foci[1];
  const path = swap ? [...unit.path].reverse() : unit.path;
  const far = walk(near, path);
  if (!far) return null;
  const ranked: { node: Node; edges: Edge[] }[] = [];
  let pseudo = false;
  for (const [node, next] of [[near, path[1]], [far, path[path.length - 2]]] as const) {
    graph.changeRoot(node);
    // Les atomes dupliqués par une double liaison de cycle ne sont pas des substituants de l'axe.
    const edges = node.edges().filter((e) => e.end.atom !== next && e.end.duplicate !== 'bond');
    if (!edges.length) return null;
    const pr = sorter.sort(node, edges);
    if (!pr.unique) return null;
    if (pr.pseudo) pseudo = !pseudo;
    ranked.push({ node, edges });
  }
  if (swap) ranked.reverse();
  if (unit.kind === 'CT') {
    let same = unit.config === 2;
    ranked.forEach((r, k) => { if (r.edges[0].end.atom !== unit.carriers[k]) same = !same; });
    return { descriptor: same ? (pseudo ? 'z' : 'Z') : pseudo ? 'e' : 'E', ranked };
  }
  // Un hydrogène implicite, ou un doublet, est représenté par l'extrémité elle-même.
  const order = ranked.flatMap((r, k) => {
    const ids = r.edges.map((e) => (e.end.atom < 0 ? unit.foci[k] : e.end.atom));
    return ids.length === 1 ? [ids[0], unit.foci[k]] : ids;
  });
  const clockwise = (unit.config === 2) === parity(order, unit.carriers) > 0;
  return { descriptor: clockwise ? (pseudo ? 'ar' : 'aR') : pseudo ? 'as' : 'aS', ranked };
}

const labelAt = (unit: StereoUnit, node: Node, graph: Digraph, sorter: Sorter): Outcome =>
  unit.kind === 'TH' ? labelTetrahedral(unit, node, graph, sorter) : labelEnds(unit, node, graph, sorter);

/** Descripteurs auxiliaires (P-92.1.4.3) : des feuilles vers la racine. */
function labelAuxiliaries(units: readonly StereoUnit[], center: StereoUnit, graph: Digraph, sorter: Sorter): void {
  graph.changeRoot(graph.originalRoot);
  const nodes = graph.nodesByAtom();
  const todo: { node: Node; unit: StereoUnit; far: Node | null }[] = [];
  for (const unit of units) {
    if (unit === center) continue;
    for (const node of nodes.get(unit.kind === 'TH' ? unit.focus : unit.foci[0]) ?? []) {
      if (unit.kind === 'TH') {
        todo.push({ node, unit, far: null });
        continue;
      }
      const other = walk(node, unit.path);
      if (!other) continue;
      todo.push(other.distance < node.distance ? { node: other, unit, far: node } : { node, unit, far: other });
    }
  }
  todo.sort((a, b) => b.node.distance - a.node.distance);
  let pending: (() => void)[] = [];
  let sphere = Infinity;
  for (const { node, unit, far } of todo) {
    if (node.distance < sphere) {
      pending.forEach((f) => f());
      pending = [];
      sphere = node.distance;
    }
    const d = labelAt(unit, node, graph, sorter)?.descriptor;
    if (!d) continue;
    pending.push(() => {
      const aux = (d.startsWith('a') ? d.slice(1) : d) as Aux;
      node.aux = aux;
      // La règle 3 lit les doubles liaisons sur l'arête elle-même.
      if (far && unit.kind === 'CT') (node.edges().find((e) => e.other(node) === far) ?? node.edges()[0]).aux = aux;
    });
  }
  pending.forEach((f) => f());
}

// ---------------------------------------------------------------- explication

function explain(mol: Molecule, node: Node, edges: readonly Edge[], graph: Digraph, sorter: Sorter): Ranking {
  graph.changeRoot(node);
  const numbers = new Map<Node, number>();
  const ref = (n: Node): Ref => {
    if (!numbers.has(n)) numbers.set(n, numbers.size);
    const atom = n.atom >= 0 ? mol.atoms[n.atom] : null;
    return {
      node: numbers.get(n)!, atom: atom?.id ?? null, el: atom?.el ?? 'H', isotope: n.duplicate ? 0 : (atom?.isotope ?? 0),
      duplicate: n.duplicate !== null, z: n.z.num / n.z.den,
    };
  };
  /** Nombre de liaisons depuis l'atome étudié : la racine d'origine peut être l'autre bout d'une double liaison. */
  const depth = (n: Node): number => {
    let d = 0;
    for (let up = n.edges().find((e) => e.end === n); up; up = up.beg.edges().find((e) => e.end === up!.beg)) d++;
    return d;
  };
  const comparisons: Comparison[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    let found: Comparison | null = null;
    for (const rule of sorter.rules) {
      const trace: Step[] = [];
      rule.trace = trace;
      const c = rule.explore(edges[i], edges[i + 1]);
      rule.trace = null;
      if (!c) continue;
      found = {
        high: ref(edges[i].end), low: ref(edges[i + 1].end), rule: rule.name,
        steps: trace.map((s) => ({
          rule: s.rule, result: Math.sign(s.result) as -1 | 0 | 1,
          sphere: s.from ? depth(s.from[0]) + 1 : 1,
          from: s.from ? [ref(s.from[0]), ref(s.from[1])] : null,
          a: s.a.map(ref), b: s.b.map(ref),
        })),
      };
      break;
    }
    comparisons.push(found ?? { high: ref(edges[i].end), low: ref(edges[i + 1].end), rule: '6', steps: [] });
  }
  return { order: edges.map((e) => ref(e.end)), comparisons };
}

// ---------------------------------------------------------------- point d'entrée

const cache = new WeakMap<Molecule, CipResult>();

/** Descripteurs CIP de la molécule dessinée, avec leur justification. */
export function assignCip(mol: Molecule): CipResult {
  // Avec un symbole générique, aucune priorité n'est sûre : aucun descripteur, plutôt qu'un faux.
  if (genericsIn(mol)) return { labels: [], undefinedSites: [], notStereogenic: [], tooComplex: false };
  let r = cache.get(mol);
  if (!r) {
    r = compute(mol);
    cache.set(mol, r);
  }
  return r;
}

function compute(mol: Molecule): CipResult {
  const g = graphOf(mol);
  const { units, open } = perceiveStereo(mol);
  const ctx = new CipContext(g);
  const basic = constitutional();
  const full = complete();
  const labels: Label[] = [];
  const notStereogenic: StereoUnit[] = [];
  let tooComplex = false;

  const solve = (unit: StereoUnit, all: readonly StereoUnit[]): Omit<Label, 'unit'> | null => {
    const graph = new Digraph(ctx, unit.kind === 'TH' ? unit.focus : unit.foci[0]);
    let sorter = basic;
    let out = labelAt(unit, graph.originalRoot, graph, sorter);
    if (!out) {
      sorter = full;
      labelAuxiliaries(all, unit, graph, sorter);
      out = labelAt(unit, graph.originalRoot, graph, sorter);
    }
    if (!out) return null;
    return { descriptor: out.descriptor, rankings: out.ranked.map((r) => explain(mol, r.node, r.edges, graph, sorter)) };
  };
  const guarded = <T>(fn: () => T, fallback: T): T => {
    try {
      return fn();
    } catch (e) {
      if (!(e instanceof DigraphTooLarge)) throw e;
      tooComplex = true;
      return fallback;
    }
  };

  for (const unit of units) {
    const solved = guarded(() => solve(unit, units), undefined);
    if (solved) labels.push({ unit, ...solved });
    else if (solved === null) notStereogenic.push(unit);
  }

  // Un site non dessiné est signalé si une configuration arbitraire y serait stéréogénique.
  const undefinedSites = open.filter((site) =>
    guarded(() => {
      let unit: StereoUnit;
      if (site.kind === 'TH') {
        const carriers = g.neighbors[site.focus].map((n) => n.atom);
        if (carriers.length === 3) carriers.push(site.focus);
        unit = { kind: 'TH', focus: site.focus, carriers, config: 1 };
      } else {
        const { foci, path, bond } = site;
        const others = (i: number, next: number) => { const o = g.neighbors[i].filter((n) => n.atom !== next).map((n) => n.atom); return o.length === 1 ? [o[0], i] : o; };
        const [near, far] = [others(foci[0], path[1]), others(foci[1], path[path.length - 2])];
        unit = site.kind === 'CT'
          ? { kind: 'CT', bond, foci, path, carriers: [near[0], far[0]], config: 1 }
          : { kind: 'AX', type: 'allene', bond, foci, path, carriers: [...near, ...far], config: 1 };
      }
      return solve(unit, units) !== null;
    }, false),
  );
  return { labels, undefinedSites, notStereogenic, tooComplex };
}

/**
 * Classe les voisins d'un atome quelconque, sans rien supposer de sa stéréochimie : sert aux faces Re et Si d'un atome plan.
 * Renvoie null si deux voisins sont équivalents.
 */
export function rankAround(mol: Molecule, focus: number): Ranking | null {
  const g = graphOf(mol);
  const { units } = perceiveStereo(mol);
  const ctx = new CipContext(g);
  try {
    for (const sorter of [constitutional(), complete()]) {
      const graph = new Digraph(ctx, focus);
      const node = graph.originalRoot;
      const self: StereoUnit = { kind: 'TH', focus, carriers: [], config: 1 };
      if (sorter.rules.length > constitutional().rules.length) labelAuxiliaries([...units, self], self, graph, sorter);
      graph.changeRoot(node);
      const edges = node.edges().filter((e) => e.end.duplicate !== 'bond');
      if (sorter.sort(node, edges).unique) return explain(mol, node, edges, graph, sorter);
    }
  } catch (e) {
    if (!(e instanceof DigraphTooLarge)) throw e;
  }
  return null;
}

/** Étapes utiles pour comprendre une comparaison : le chemin qui mène à la différence. */
export function decisivePath(c: Comparison): { steps: readonly ExplainedStep[]; ties: number } {
  const last = c.steps.at(-1);
  if (!last) return { steps: [], ties: 0 };
  const path: ExplainedStep[] = [last];
  let from = last.from;
  while (from) {
    const [a, b] = from;
    const parent = c.steps.find((s) => s.a.some((x) => x.node === a.node) && s.b.some((x) => x.node === b.node));
    if (!parent || path.includes(parent)) break;
    path.unshift(parent);
    from = parent.from;
  }
  return { steps: path, ties: c.steps.length - path.length };
}
