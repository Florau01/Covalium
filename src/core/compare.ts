// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { assignCip, type Descriptor, type Label } from './cip';
import { formulaOf, formulaText, type Graph, graphOf, type Molecule } from './molecule';

/** Relation entre deux molécules dessinées. */
export type Relation = 'different' | 'constitutional' | 'identical' | 'enantiomers' | 'diastereomers' | 'undetermined';

export interface SitePair {
  readonly kind: 'TH' | 'CT' | 'AX';
  /** Identifiants d'atomes du site : le centre, ou les deux extrémités. */
  readonly a: readonly number[];
  readonly b: readonly number[];
  readonly descriptorA: Descriptor;
  readonly descriptorB: Descriptor;
  /** Même arrangement dans l'espace, quels que soient les descripteurs. */
  readonly same: boolean;
}
export interface Verdict {
  readonly relation: Relation;
  readonly pairs: readonly SitePair[];
  /** Une des deux a un site stéréogénique dont le relief n'est pas dessiné. */
  readonly open: boolean;
}

/** Liaisons dont la place de la double dépend de la forme de Kekulé dessinée. */
export function delocalised(g: Graph): boolean[] {
  const { mol } = g;
  const out = mol.bonds.map(() => false);
  const partner = mol.atoms.map((_, i) => {
    const d = g.neighbors[i].filter((n) => mol.bonds[n.bond].order === 2);
    return d.length === 1 ? d[0] : null;
  });
  mol.bonds.forEach((b, start) => {
    if (b.order !== 2) return;
    const [u, v] = g.ends[start];
    if (partner[u]?.atom !== v || partner[v]?.atom !== u) return;
    let budget = 4000;
    const walk = (at: number, seen: ReadonlySet<number>, path: readonly number[]): void => {
      if (--budget < 0 || path.length > 21) return;
      for (const n of g.neighbors[at]) {
        if (mol.bonds[n.bond].order !== 1) continue;
        if (n.atom === u) { [...path, n.bond].forEach((k) => (out[k] = true)); continue; }
        const next = partner[n.atom];
        if (!next || seen.has(n.atom) || seen.has(next.atom)) continue;
        walk(next.atom, new Set([...seen, n.atom, next.atom]), [...path, n.bond, next.bond]);
      }
    };
    walk(v, new Set([u, v]), [start]);
  });
  return out;
}

interface Skeleton { readonly g: Graph; readonly heavy: readonly number[]; readonly links: ReadonlyMap<number, ReadonlyMap<number, string>>; readonly color: ReadonlyMap<number, string> }

/** Squelette sans hydrogènes explicites, chaque atome portant une couleur qui résume son voisinage. */
function skeleton(mol: Molecule): Skeleton {
  const g = graphOf(mol);
  const loose = delocalised(g);
  const plainH = (i: number) => mol.atoms[i].el === 'H' && !mol.atoms[i].isotope && !mol.atoms[i].charge && g.neighbors[i].length === 1 && mol.atoms[g.neighbors[i][0].atom].el !== 'H';
  const heavy = mol.atoms.map((_, i) => i).filter((i) => !plainH(i));
  const links = new Map(heavy.map((i) => [i, new Map(g.neighbors[i].filter((n) => !plainH(n.atom)).map((n) => [n.atom, loose[n.bond] ? 'a' : String(mol.bonds[n.bond].order)] as const))] as const));
  let color = new Map<number, string>(heavy.map((i) => {
    const a = mol.atoms[i];
    return [i, `${a.el}${a.charge}${a.isotope}H${g.implicitH[i] + g.neighbors[i].filter((n) => plainH(n.atom)).length}`] as const;
  }));
  // Raffinement : la couleur absorbe celles des voisins jusqu'à ne plus rien séparer de nouveau.
  for (let round = 0, kinds = 0; round < heavy.length; round++) {
    const next = new Map(heavy.map((i) => [i, `${color.get(i)}(${[...links.get(i)!].map(([j, o]) => o + color.get(j)).sort().join()})`] as const));
    const names = new Map([...new Set(next.values())].sort().map((s, k) => [s, k] as const));
    if (names.size === kinds) break;
    kinds = names.size;
    // Couleurs raccourcies, mais comparables d'une molécule à l'autre.
    color = new Map(heavy.map((i) => [i, digest(next.get(i)!)] as const));
  }
  return { g, heavy, links, color };
}
/** Empreinte courte et stable d'un texte (deux FNV-1a de graines différentes). */
function digest(s: string): string {
  let [a, b] = [0x811c9dc5, 0x1000193];
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) + i; }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

/** Correspondances atome à atome entre deux squelettes. S'arrête dès que `each` renvoie vrai, ou après `limit` essais. */
function match(p: Skeleton, q: Skeleton, each: (m: ReadonlyMap<number, number>) => boolean, limit = 20_000): void {
  if (p.heavy.length !== q.heavy.length) return;
  const count = (s: Skeleton) => { const c = new Map<string, number>(); for (const i of s.heavy) c.set(s.color.get(i)!, (c.get(s.color.get(i)!) ?? 0) + 1); return c; };
  const [cp, cq] = [count(p), count(q)];
  if (cp.size !== cq.size || [...cp].some(([k, n]) => cq.get(k) !== n)) return;
  // On part des atomes les plus rares et on avance de proche en proche.
  const order: number[] = [];
  const left = new Set(p.heavy);
  while (left.size) {
    const near = [...left].filter((i) => [...p.links.get(i)!.keys()].some((j) => !left.has(j)));
    const next = (near.length ? near : [...left]).reduce((x, y) => (cp.get(p.color.get(y)!)! < cp.get(p.color.get(x)!)! ? y : x));
    order.push(next);
    left.delete(next);
  }
  const map = new Map<number, number>();
  const used = new Set<number>();
  let found = 0;
  let steps = 0;
  const go = (k: number): boolean => {
    if (++steps > limit * 20) return true;
    if (k === order.length) return each(map) || ++found >= limit;
    const i = order[k];
    const mine = p.links.get(i)!;
    const anchor = [...mine.keys()].find((j) => map.has(j));
    for (const c of anchor === undefined ? q.heavy : q.links.get(map.get(anchor)!)!.keys()) {
      if (used.has(c) || q.color.get(c) !== p.color.get(i)) continue;
      const theirs = q.links.get(c)!;
      if (mine.size !== theirs.size || [...mine].some(([j, o]) => map.has(j) && theirs.get(map.get(j)!) !== o)) continue;
      map.set(i, c);
      used.add(c);
      if (go(k + 1)) return true;
      map.delete(i);
      used.delete(c);
    }
    return false;
  };
  go(0);
}

const key = (l: Label, m: ReadonlyMap<number, number> | null): string => {
  const at = (i: number) => (m ? m.get(i) : i);
  return l.unit.kind === 'TH' ? `TH${at(l.unit.focus)}` : `${l.unit.kind}${l.unit.foci.map(at).sort((x, y) => x! - y!).join('-')}`;
};

/** Les deux sites, mis en correspondance par `m`, ont-ils le même arrangement ? */
function agree(a: Label, b: Label, m: ReadonlyMap<number, number>): boolean {
  const [u, v] = [a.unit, b.unit];
  if (u.kind === 'CT' && v.kind === 'CT') {
    const straight = m.get(u.foci[0]) === v.foci[0];
    const theirs = straight ? v.carriers : [v.carriers[1], v.carriers[0]];
    let same = u.config === v.config;
    // Un repère pris sur l'autre substituant du même carbone inverse le côté.
    u.carriers.forEach((c, k) => { if (m.get(c) !== (m.has(c) ? theirs[k] : undefined)) same = !same; });
    return same;
  }
  if (u.kind === 'CT' || v.kind === 'CT') return false;
  const token = (l: typeof u | typeof v, slot: number, via: ReadonlyMap<number, number> | null, known: (i: number) => boolean): string => {
    const c = l.carriers[slot];
    const end = l.kind === 'TH' ? l.focus : l.foci[slot >> 1];
    if (c === end || !known(c)) return `H${via ? via.get(end) : end}`;
    return String(via ? via.get(c) : c);
  };
  const heavyB = new Set(m.values());
  const [p, q] = [u.carriers.map((_, k) => token(u, k, m, (i) => m.has(i))), v.carriers.map((_, k) => token(v, k, null, (i) => heavyB.has(i)))];
  const order = p.map((x) => q.indexOf(x));
  if (order.includes(-1)) return false;
  let odd = false;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (order[i] > order[j]) odd = !odd;
  return (u.config === v.config) !== odd;
}

export function compareMolecules(a: Molecule, b: Molecule): Verdict {
  if (formulaText(formulaOf(a)) !== formulaText(formulaOf(b))) return { relation: 'different', pairs: [], open: false };
  const [p, q] = [skeleton(a), skeleton(b)];
  const [ca, cb] = [assignCip(a), assignCip(b)];
  const open = ca.undefinedSites.length + cb.undefinedSites.length > 0;
  const theirs = new Map(cb.labels.map((l) => [key(l, null), l]));
  let best: { score: number; pairs: SitePair[]; relation: Relation } | null = null;
  match(p, q, (m) => {
    let [same, flipped, missing] = [true, true, ca.labels.length !== cb.labels.length];
    let [score, chiral] = [0, 0];
    const pairs = ca.labels.flatMap((l): SitePair[] => {
      const other = theirs.get(key(l, m));
      if (!other) { missing = true; return []; }
      const ok = agree(l, other, m);
      if (ok) score++;
      if (l.unit.kind !== 'CT') { chiral++; if (ok) flipped = false; else same = false; } else if (!ok) { same = false; flipped = false; }
      const ids = (g: Molecule, x: Label) => (x.unit.kind === 'TH' ? [x.unit.focus] : x.unit.foci).map((i) => g.atoms[i].id);
      return [{ kind: l.unit.kind, a: ids(a, l), b: ids(b, other), descriptorA: l.descriptor, descriptorB: other.descriptor, same: ok }];
    });
    const relation: Relation = missing ? 'diastereomers' : same ? 'identical' : flipped && chiral ? 'enantiomers' : 'diastereomers';
    const rank = score + (relation === 'identical' ? 2e6 : relation === 'enantiomers' ? 1e6 : 0) - (missing ? 1e3 : 0);
    if (!best || rank > best.score) best = { score: rank, pairs, relation };
    return relation === 'identical';
  });
  const result = best as { pairs: SitePair[]; relation: Relation } | null;
  if (!result) return { relation: 'constitutional', pairs: [], open };
  return { relation: open ? 'undetermined' : result.relation, pairs: result.pairs, open };
}

/** Image de la molécule dans un miroir placé derrière la feuille : les coins s'échangent. */
export function mirrored(mol: Molecule): Molecule {
  const flip = { up: 'down', down: 'up', none: 'none', either: 'either' } as const;
  return { ...mol, bonds: mol.bonds.map((x) => ({ ...x, stereo: flip[x.stereo] })) };
}

/** `meso` : achirale malgré des centres R et S ; `achiral` et `chiral` ; null si un relief manque. */
export function chiralityOf(mol: Molecule): 'chiral' | 'achiral' | 'meso' | null {
  const { labels, undefinedSites } = assignCip(mol);
  if (undefinedSites.some((s) => s.kind !== 'CT')) return null;
  const chiral = labels.filter((l) => l.unit.kind !== 'CT');
  if (!chiral.length) return 'achiral';
  if (compareMolecules(mol, mirrored(mol)).relation !== 'identical') return 'chiral';
  return chiral.some((l) => /[RS]$/.test(l.descriptor)) ? 'meso' : 'achiral';
}

/** Même molécule ? Deux dessins identiques trait pour trait le sont, même si un relief « ? » empêche de comparer. */
export function sameMolecule(a: Molecule, b: Molecule): boolean {
  if (a === b) return true;
  // Les places des atomes comptent : ce sont elles qui disent Z ou E.
  const plain = (m: Molecule) => JSON.stringify([m.atoms, m.bonds]);
  if (plain(a) === plain(b)) return true;
  if (formulaText(formulaOf(a)) !== formulaText(formulaOf(b))) return false;
  try { return compareMolecules(a, b).relation === 'identical'; } catch { return false; }
}
