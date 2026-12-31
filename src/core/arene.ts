// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Graph, graphOf, type Molecule } from './molecule';
import { isKekule, sixRings } from './prochiral';

/**
 * Orientation de la substitution électrophile aromatique sur un benzène déjà substitué.
 * Classement usuel des substituants, du plus activant au plus désactivant ; règles des cours : le plus activant l'emporte,
 * deux effets de même force donnent un mélange, et la place entre deux groupes est défavorisée.
 */
export type Family = 'oxide' | 'amine' | 'hydroxyl' | 'amide' | 'alkyl' | 'benzylic' | 'halide' | 'halogen' | 'acceptor' | 'cation' | 'unknown';
export interface Traits {
  /** Où ce groupe envoie l'électrophile. */
  readonly directs: 'op' | 'm' | null;
  readonly effect: 'strong' | 'medium' | 'weak' | 'unsure' | 'off-weak' | 'off';
  /** Force relative pour départager deux groupes ortho-para directeurs. */
  readonly force: number;
  /** Cède un doublet au noyau : une quatrième forme mésomère stabilise l'attaque en ortho ou en para. */
  readonly gives: boolean;
}
export const TRAITS: Readonly<Record<Family, Traits>> = {
  oxide: { directs: 'op', effect: 'strong', force: 7, gives: true },
  amine: { directs: 'op', effect: 'strong', force: 6, gives: true },
  hydroxyl: { directs: 'op', effect: 'strong', force: 5, gives: true },
  amide: { directs: 'op', effect: 'medium', force: 4, gives: true },
  alkyl: { directs: 'op', effect: 'weak', force: 2, gives: false },
  // Carbone lié au noyau et portant O, N ou deux halogènes : l'attraction de cet atome compense plus ou moins l'effet du carbone.
  benzylic: { directs: 'op', effect: 'unsure', force: 1.7, gives: false },
  // CH2Cl : nitré 0,71 fois plus vite que le benzène, donc un peu moins vite, et toujours en ortho et para.
  halide: { directs: 'op', effect: 'off-weak', force: 1.6, gives: false },
  halogen: { directs: 'op', effect: 'off-weak', force: 1.5, gives: true },
  acceptor: { directs: 'm', effect: 'off', force: 0, gives: false },
  cation: { directs: 'm', effect: 'off', force: 0, gives: false },
  unknown: { directs: null, effect: 'weak', force: 0, gives: false },
};

/** Famille d'un substituant, d'après l'atome attaché au noyau et ses voisins. */
export function familyOf(g: Graph, atom: number, from: number): Family {
  const { mol } = g;
  const a = mol.atoms[atom];
  const next = g.neighbors[atom].filter((n) => n.atom !== from);
  const pulls = (i: number) => { const x = mol.atoms[i]; return (x.el === 'C' || x.el === 'S' || x.el === 'P') && g.neighbors[i].some((n) => mol.bonds[n.bond].order > 1 && ['O', 'S', 'N'].includes(mol.atoms[n.atom].el)); };
  if (a.charge > 0) return a.el === 'N' && next.some((n) => mol.bonds[n.bond].order === 2) ? 'acceptor' : 'cation';
  if (['F', 'Cl', 'Br', 'I'].includes(a.el)) return next.length ? 'unknown' : 'halogen';
  if (a.el === 'O') return a.charge < 0 ? 'oxide' : next.some((n) => pulls(n.atom)) ? 'amide' : 'hydroxyl';
  if (a.el === 'N') return next.some((n) => mol.bonds[n.bond].order > 1) ? 'unknown' : next.some((n) => pulls(n.atom)) ? 'amide' : 'amine';
  if (a.el === 'S') return next.some((n) => mol.bonds[n.bond].order > 1) ? 'acceptor' : 'amide';
  if (a.el === 'C') {
    if (next.some((n) => mol.bonds[n.bond].order > 1 && mol.atoms[n.atom].el !== 'C')) return 'acceptor';
    const halogens = next.filter((n) => ['F', 'Cl', 'Br', 'I'].includes(mol.atoms[n.atom].el)).length;
    if (halogens === 3) return 'acceptor';
    if (a.charge) return 'unknown';
    // Une seule liaison C–X fait la différence : le reste du carbone ne change pas l'orientation.
    const holds = next.some((n) => ['O', 'N', 'S'].includes(mol.atoms[n.atom].el));
    if (next.some((n) => mol.atoms[n.atom].charge > 0)) return 'unknown';
    return halogens === 1 && !holds ? 'halide' : halogens || holds ? 'benzylic' : 'alkyl';
  }
  return 'unknown';
}

export interface Group { readonly atom: number; readonly spot: number; readonly family: Family; readonly bulky: boolean; readonly basic: boolean }
export type Verdict = 'major' | 'minor' | 'poor';
export type Reason = 'governed' | 'ungoverned' | 'between' | 'bulky' | 'meta';
export interface Spot { /** Rang dans le cycle, de 0 à 5. */ readonly k: number; readonly atom: number; readonly verdict: Verdict; readonly reason: Reason }
export interface Arene {
  readonly ring: readonly number[];
  readonly groups: readonly Group[];
  readonly spots: readonly Spot[];
  /** Groupes qui décident ; plusieurs s'ils ont une force voisine. */
  readonly leaders: readonly Group[];
  /** Les groupes qui comptent envoient-ils aux mêmes places ? */
  readonly agree: boolean;
  readonly mixture: boolean;
  /** Noyau appauvri : la réaction est lente, celle de Friedel-Crafts échoue. */
  readonly poor: boolean;
  readonly fused: boolean;
}
const relation = (a: number, b: number): 'o' | 'm' | 'p' => (['', 'o', 'm', 'p', 'm', 'o'] as const)[(b - a + 6) % 6] as 'o' | 'm' | 'p';
const aims = (x: Group, k: number) => (TRAITS[x.family].directs === 'op') === (relation(x.spot, k) !== 'm');

export function arenes(mol: Molecule): Arene[] {
  const g = graphOf(mol);
  return sixRings(g).filter((r) => r.every((i) => mol.atoms[i].el === 'C' && !mol.atoms[i].charge) && isKekule(g, r)).map((ring) => read(g, ring));
}

function read(g: Graph, ring: readonly number[]): Arene {
  const { mol } = g;
  const groups: Group[] = [];
  const free: number[] = [];
  let fused = false;
  ring.forEach((i, k) => {
    const out = g.neighbors[i].filter((n) => !ring.includes(n.atom) && mol.atoms[n.atom].el !== 'H');
    if (!out.length) { free.push(k); return; }
    if (out.some((n) => g.ringBond[n.bond])) fused = true;
    const n = out[0];
    const a = mol.atoms[n.atom];
    const heavy = g.neighbors[n.atom].filter((x) => x.atom !== i && mol.atoms[x.atom].el !== 'H').length;
    const family = familyOf(g, n.atom, i);
    groups.push({ atom: n.atom, spot: k, family, bulky: a.el === 'C' && ['alkyl', 'halide', 'benzylic'].includes(family) && heavy >= 2, basic: family === 'amine' });
  });
  const known = groups.filter((x) => x.family !== 'unknown');
  const op = known.filter((x) => TRAITS[x.family].directs === 'op');
  const top = Math.max(0, ...op.map((x) => TRAITS[x.family].force));
  // Deux forces voisines ne se départagent pas : il se forme un mélange.
  const leaders = op.length ? op.filter((x) => top - TRAITS[x.family].force < 1.2) : known;
  const count = (k: number) => leaders.filter((x) => aims(x, k)).length;
  const best = Math.max(0, ...free.map(count));
  const agree = known.length < 2 || free.some((k) => known.every((x) => aims(x, k)));
  // Sans groupe ortho-para directeur, on va là où le plus de groupes méta-directeurs envoient.
  const governed = (k: number) => (!leaders.length ? true : op.length ? count(k) > 0 : count(k) === best);
  const taken = new Set(groups.map((x) => x.spot));
  const bulkyNext = (k: number) => groups.some((x) => x.bulky && relation(x.spot, k) === 'o');
  const spots = free.map((k): Spot => {
    const base = { k, atom: ring[k] };
    if (!governed(k)) return { ...base, verdict: 'poor', reason: 'ungoverned' };
    if (taken.has((k + 1) % 6) && taken.has((k + 5) % 6)) return { ...base, verdict: 'minor', reason: 'between' };
    if (bulkyNext(k)) return { ...base, verdict: 'minor', reason: 'bulky' };
    return { ...base, verdict: 'major', reason: op.length || !leaders.length ? 'governed' : 'meta' };
  });
  // Toutes les places gouvernées sont gênées : elles redeviennent les moins mauvaises.
  const fair = spots.some((s) => s.verdict === 'major') ? spots : spots.map((s) => (s.verdict === 'minor' ? { ...s, verdict: 'major' as const } : s));
  const off = known.some((x) => TRAITS[x.family].effect === 'off') && !known.some((x) => ['strong', 'medium'].includes(TRAITS[x.family].effect));
  return { ring, groups, spots: fair, leaders, agree, mixture: leaders.length > 1 && fair.filter((s) => s.verdict === 'major').length > 1 && !fair.filter((s) => s.verdict === 'major').every((s) => leaders.every((x) => aims(x, s.k))), poor: off, fused };
}

export interface Wheland { readonly molecule: Molecule; readonly charge: number; readonly note: 'plain' | 'donor' | 'alkyl' | 'held' | 'bad' | 'fourth' }
/** Formes mésomères du complexe σ quand l'électrophile E (dessiné en brome) arrive à la place `k`. */
export function wheland(mol: Molecule, arene: Arene, k: number, attach: (m: Molecule, atom: number) => Molecule): Wheland[] {
  const g = graphOf(mol);
  const ids = arene.ring.map((i) => mol.atoms[i].id);
  const at = (j: number) => ids[(k + j + 6) % 6];
  const link = (j: number) => g.neighbors[arene.ring[(k + j + 6) % 6]].find((n) => n.atom === arene.ring[(k + j + 7) % 6])!.bond;
  const base = attach(mol, at(0));
  /** Doubles liaisons (rang du premier atome) et atome chargé, comptés depuis le carbone attaqué. */
  const form = (doubles: readonly number[], plus: number | null): Molecule => ({
    ...base,
    atoms: base.atoms.map((a) => { const j = ids.indexOf(a.id); return j < 0 ? a : { ...a, hydrogens: null, charge: plus !== null && a.id === at(plus) ? 1 : 0 }; }),
    bonds: base.bonds.map((b) => { for (let j = 0; j < 6; j++) if (b.id === mol.bonds[link(j)].id) return { ...b, order: doubles.includes(j) ? 2 as const : 1 as const }; return b; }),
  });
  const holder = (j: number) => arene.groups.find((x) => x.spot === (k + j + 6) % 6);
  const note = (j: number): Wheland['note'] => { const x = holder(j); if (!x) return 'plain'; const t = TRAITS[x.family]; return t.gives ? 'donor' : t.directs === 'm' ? 'bad' : x.family === 'alkyl' ? 'alkyl' : x.family === 'halide' || x.family === 'benzylic' ? 'held' : 'plain'; };
  const out: Wheland[] = ([[1, [2, 4]], [3, [1, 4]], [5, [1, 3]]] as const).map(([plus, doubles]) => ({ molecule: form(doubles, plus), charge: at(plus), note: note(plus) }));
  for (const [plus, doubles] of [[1, [2, 4]], [3, [1, 4]], [5, [1, 3]]] as const) {
    const x = holder(plus);
    if (!x || !TRAITS[x.family].gives) continue;
    // Le doublet du substituant ferme une double liaison vers le noyau.
    const m = form(doubles, null);
    const outer = mol.atoms[x.atom];
    out.push({
      molecule: { ...m, atoms: m.atoms.map((a) => (a.id === outer.id ? { ...a, charge: outer.charge + 1, hydrogens: g.implicitH[x.atom] } : a)), bonds: m.bonds.map((b) => ((b.a === outer.id && b.b === at(plus)) || (b.b === outer.id && b.a === at(plus)) ? { ...b, order: 2 as const, stereo: 'none' as const } : b)) },
      charge: outer.id, note: 'fourth',
    });
  }
  return out;
}

export type Delta = 'δ+' | 'δ−';
/** L'atome attaché au noyau attire-t-il le système π (C=O, C≡N, NO2, SO2…), et pas seulement par effet inductif (CF3, NR3⁺) ? */
const pullsByResonance = (g: Graph, x: Group): boolean => x.family === 'acceptor' && g.neighbors[x.atom].some((n) => g.mol.bonds[n.bond].order > 1 && g.mol.atoms[n.atom].el !== 'C');
/**
 * Signes des charges partielles du noyau de départ : δ− en ortho et para d'un donneur, δ+ en ortho et para d'un attracteur mésomère.
 * Deux groupes de sens contraire au même carbone : aucun signe, `mixed` le dit. Des signes seulement, jamais une valeur.
 */
export function partialCharges(mol: Molecule, arene: Arene): { readonly signs: ReadonlyMap<number, Delta>; readonly mixed: boolean } {
  const g = graphOf(mol);
  const signs = new Map<number, Delta>();
  let mixed = false;
  arene.ring.forEach((atom, k) => {
    if (arene.groups.some((x) => x.spot === k)) return;
    const said = new Set(arene.groups.filter((x) => relation(x.spot, k) !== 'm').flatMap((x): Delta[] => (TRAITS[x.family].gives || x.family === 'alkyl' ? ['δ−'] : pullsByResonance(g, x) ? ['δ+'] : [])));
    if (said.size === 2) mixed = true;
    else if (said.size) signs.set(atom, [...said][0]);
  });
  return { signs, mixed };
}
/** Signe de l'atome attaché au carbone qui porte la charge + du complexe σ : δ− la stabilise, δ+ la déstabilise. */
export function neighbourSign(mol: Molecule, arene: Arene, w: Wheland): readonly [number, Delta] | null {
  const x = arene.groups.find((y) => mol.atoms[arene.ring[y.spot]].id === w.charge);
  if (!x || w.note === 'fourth') return null;
  const at = w.molecule.atoms.findIndex((a) => a.id === mol.atoms[x.atom].id);
  if (w.molecule.atoms[at].charge) return null;
  if (TRAITS[x.family].gives) return [at, 'δ−'];
  return x.family === 'acceptor' ? [at, 'δ+'] : null;
}
