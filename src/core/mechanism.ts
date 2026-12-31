// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { addBond, bondBetween, type BondOrder, graphOf, type Molecule, parseMolecule, withOrbitals } from './molecule';
import { genericOf, written } from './generic';
import { faultOf, separateCharges } from './repair';
import { PERIODIC } from './periodic';

/**
 * Mécanismes réactionnels. Une flèche déplace un doublet (ou un seul électron) d'un atome ou d'une liaison
 * vers un atome ou une liaison. Appliquer les flèches est un simple décompte d'électrons : rien n'est deviné.
 */
export interface Arrow {
  readonly id: number;
  /** Un atome (doublet non liant) ou les deux atomes d'une liaison. */
  readonly from: readonly number[];
  /** Un atome, ou deux atomes entre lesquels une liaison se forme ou se renforce. */
  readonly to: readonly number[];
  /** Hameçon : un seul électron. */
  readonly half: boolean;
  /** Courbure choisie à la main, ou null pour la plus dégagée. */
  readonly bend: number | null;
}
export const LINKS = ['forward', 'equilibrium', 'resonance'] as const;
export type LinkKind = (typeof LINKS)[number];
export interface Step {
  readonly mol: Molecule;
  readonly arrows: readonly Arrow[];
  readonly title: string;
  /** Flèche de réaction vers l'étape suivante, et ce qui s'écrit dessus. */
  readonly link: LinkKind;
  readonly over: string;
}
export interface Mechanism { readonly steps: readonly Step[] }
export const EMPTY_MECHANISM: Mechanism = Object.freeze({ steps: [] });
export const MAX_STEPS = 16;
export const MAX_ARROWS = 24;
/** Au-delà, une étape ne se lirait plus. */
export const MAX_STEP_ATOMS = 200;
export const stepOf = (mol: Molecule, more: Partial<Step> = {}): Step => ({ mol, arrows: [], title: '', link: 'forward', over: '', ...more });

// ---------------------------------------------------------------- électrons

/** Électrons de valence d'un élément des blocs s et p ; null pour les métaux de transition. */
export function valenceOf(el: string): number | null {
  const generic = genericOf(el);
  if (generic) return generic.valence;
  const c = PERIODIC.find((x) => x.symbol === el);
  if (!c?.group || c.block === 'd' || c.block === 'f') return null;
  return el === 'He' ? 2 : c.group > 10 ? c.group - 10 : c.group;
}
/** Électrons non liants de chaque atome ; null quand ils ne se comptent pas simplement. */
export function freeElectrons(mol: Molecule): (number | null)[] {
  const g = graphOf(mol);
  return mol.atoms.map((a, i) => {
    const v = valenceOf(a.el);
    if (v === null) return null;
    const n = v - a.charge - g.implicitH[i] - g.neighbors[i].reduce((s, x) => s + mol.bonds[x.bond].order, 0);
    // « Nu » montre le doublet qui attaque, pas les autres : on ne sait pas combien il en a.
    return n < 0 ? null : a.el === 'Nu' ? Math.min(2, n) : n;
  });
}

// ---------------------------------------------------------------- application des flèches

/** Message en français avec ses variables, traduit à l'affichage. */
export interface Remark { readonly text: string; readonly vars: Readonly<Record<string, string | number>>; readonly arrow?: number }
export type Outcome =
  | { readonly ok: true; readonly mol: Molecule; /** Atomes dont les liaisons ont changé. */ readonly touched: ReadonlySet<number>; /** Un relief a été retiré. */ readonly flattened: boolean }
  | { readonly ok: false; readonly problems: readonly Remark[] };

const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Éléments au moins aussi électronégatifs que l'hydrogène ou le phosphore : face à eux, un métal, B ou Si cède le doublet. */
const NONMETALS: ReadonlySet<string> = new Set(['H', 'C', 'N', 'O', 'F', 'P', 'S', 'Cl', 'As', 'Se', 'Br', 'I', 'R', 'R1', 'R2', 'Aryl', 'X', 'Nu']);

/** Arrivée d'une flèche : un atome qui garde le doublet, ou une liaison à créer ou renforcer. */
export type Landing = { readonly atom: number } | { readonly pair: readonly [number, number] };
export function landing(mol: Molecule, a: Pick<Arrow, 'from' | 'to'>): Landing | null {
  const [p, q] = a.from;
  if (a.to.length === 2) {
    const [u, v] = a.to;
    // Les électrons ne quittent pas leur atome : la nouvelle liaison contient l'un des atomes de départ.
    if (u === v || !a.from.some((x) => x === u || x === v)) return null;
    return a.from.length === 2 && key(p, q) === key(u, v) ? null : { pair: [u, v] };
  }
  const t = a.to[0];
  if (a.from.length === 1) return t === p ? null : { pair: [p, t] };
  if (t === p || t === q) return { atom: t };
  // Vers un troisième atome : l'extrémité riche en électrons (C de C–Mg, H de B–H) attaque ; sinon, la plus proche.
  const at = (id: number) => mol.atoms.find((x) => x.id === id);
  const [A, B, T] = [at(p), at(q), at(t)];
  if (!A || !B || !T) return null;
  const d = (x: typeof A) => Math.hypot(x.x - T.x, x.y - T.y);
  const rich = NONMETALS.has(A.el) === NONMETALS.has(B.el) ? null : NONMETALS.has(A.el) ? p : q;
  const side = bondBetween(mol, p, t) ? p : bondBetween(mol, q, t) ? q : rich ?? (d(A) <= d(B) ? p : q);
  return { pair: [side, t] };
}

/** Électrons au plus autour d'un atome : 2 pour H, 8 pour la deuxième période, 12 au-delà. */
const roomOf = (el: string) => { const generic = genericOf(el); if (generic) return generic.room; const z = PERIODIC.find((c) => c.symbol === el)?.z ?? 99; return z <= 2 ? 2 : z <= 10 ? 8 : 12; };

export function applyArrows(step: Pick<Step, 'mol' | 'arrows'>): Outcome {
  const { mol, arrows } = step;
  const problems: Remark[] = [];
  const g = graphOf(mol);
  const el = (id: number) => written(mol.atoms[g.atomIndex.get(id)!].el);
  // Un atome qui déborde avant toute flèche : le dire, au lieu d'accuser les flèches.
  const start = g.valenceError.findIndex((wrong, i) => wrong && arrows.some((w) => [...w.from, ...w.to].includes(mol.atoms[i].id)));
  if (start >= 0) {
    const { links: n, remedy: ion } = faultOf(mol, start)!;
    return { ok: false, problems: [{ text: ion ? '{el} a déjà {n} liaisons au départ, avant les flèches. Corrige d’abord le dessin : écris {ion}.' : '{el} a déjà {n} liaisons au départ, avant les flèches. Corrige d’abord le dessin.', vars: { el: el(mol.atoms[start].id), n, ion } }] };
  }
  if (!arrows.length) return { ok: false, problems: [{ text: 'Trace une flèche : touche un doublet ou une liaison, puis sa cible.', vars: {} }] };
  const free = freeElectrons(mol);
  const spare = new Map(mol.atoms.map((a, i) => [a.id, free[i]]));
  /** Électrons apportés à chaque liaison et à chaque atome (négatif : retirés). */
  const bonds = new Map<string, { a: number; b: number; e: number }>();
  const lone = new Map<number, number>();
  const toBond = (a: number, b: number, e: number) => { const k = key(a, b); const x = bonds.get(k) ?? { a, b, e: 0 }; x.e += e; bonds.set(k, x); };
  const toAtom = (a: number, e: number) => lone.set(a, (lone.get(a) ?? 0) + e);
  for (const w of arrows) {
    if ([...w.from, ...w.to].some((id) => !g.atomIndex.has(id))) { problems.push({ text: 'Une flèche pointe vers un atome effacé.', vars: {}, arrow: w.id }); continue; }
    const e = w.half ? 1 : 2;
    const end = landing(mol, w);
    if (!end) { problems.push({ text: 'Cette flèche ne relie pas des atomes voisins : son arrivée doit toucher son départ.', vars: {}, arrow: w.id }); continue; }
    if (w.from.length === 1) {
      const n = spare.get(w.from[0]);
      if (n !== null && n !== undefined && n + (lone.get(w.from[0]) ?? 0) < e) { problems.push({ text: w.half ? '{el} n’a pas d’électron libre à donner.' : '{el} n’a pas de doublet non liant à donner.', vars: { el: el(w.from[0]) }, arrow: w.id }); continue; }
      toAtom(w.from[0], -e);
    } else {
      if (!bondBetween(mol, w.from[0], w.from[1])) { problems.push({ text: 'Cette flèche part d’une liaison qui n’existe pas.', vars: {}, arrow: w.id }); continue; }
      toBond(w.from[0], w.from[1], -e);
    }
    if ('atom' in end) toAtom(end.atom, e); else toBond(end.pair[0], end.pair[1], e);
  }
  if (problems.length) return { ok: false, problems };

  // Les orbitales montrent l'étape de départ : elles ne suivent pas les électrons.
  let next = withOrbitals(mol, []);
  const charge = new Map<number, number>();
  const shift = (id: number, d: number) => charge.set(id, (charge.get(id) ?? 0) + d);
  const touched = new Set<number>();
  for (const [id, e] of lone) if (e) { shift(id, -e); touched.add(id); }
  for (const { a, b, e } of bonds.values()) {
    if (!e) continue;
    if (e % 2) { problems.push({ text: 'La liaison {a}–{b} aurait un nombre impair d’électrons : il manque une flèche à un électron.', vars: { a: el(a), b: el(b) } }); continue; }
    const old = bondBetween(next, a, b);
    const order = (old?.order ?? 0) + e / 2;
    if (order < 0) { problems.push({ text: 'Trop de flèches partent de la liaison {a}–{b}.', vars: { a: el(a), b: el(b) } }); continue; }
    if (order > 3) { problems.push({ text: 'La liaison {a}–{b} deviendrait quadruple.', vars: { a: el(a), b: el(b) } }); continue; }
    shift(a, -e / 2); shift(b, -e / 2); touched.add(a); touched.add(b);
    if (!old) next = addBond(next, a, b, order as BondOrder);
    else if (!order) next = { ...next, bonds: next.bonds.filter((x) => x.id !== old.id) };
    else next = { ...next, bonds: next.bonds.map((x) => (x.id === old.id ? { ...x, order: order as BondOrder, stereo: 'none' as const } : x)) };
  }
  if (problems.length) return { ok: false, problems };

  // Les hydrogènes ne bougent pas sans flèche : leur nombre est figé là où la valence en donnerait un autre.
  next = { ...next, atoms: next.atoms.map((a) => { const d = charge.get(a.id); return d ? { ...a, charge: a.charge + d } : a; }) };
  const keep = (m: Molecule): Molecule => {
    const h = graphOf({ ...m, atoms: m.atoms.map((a) => (touched.has(a.id) ? { ...a, hydrogens: null } : a)) }).implicitH;
    return { ...m, atoms: m.atoms.map((a, i) => { if (!touched.has(a.id)) return a; const was = g.implicitH[i]; return { ...a, hydrogens: h[i] === was ? null : was }; }) };
  };
  next = keep(next);
  // Un relief autour d'un atome modifié ne veut plus rien dire.
  let flattened = false;
  next = { ...next, bonds: next.bonds.map((b) => { if (b.stereo === 'none' || !(touched.has(b.a) || (b.order === 2 && touched.has(b.b)))) return b; flattened = true; return { ...b, stereo: 'none' as const }; }) };

  const after = graphOf(next);
  const left = freeElectrons(next);
  next.atoms.forEach((a, i) => {
    if (!touched.has(a.id)) return;
    const links = after.neighbors[i].reduce((s, x) => s + next.bonds[x.bond].order, 0) + after.implicitH[i];
    const total = left[i] === null ? 0 : left[i]! + 2 * links;
    if (total > roomOf(a.el)) problems.push({ text: total <= 2 * links && links > 1 ? '{el} aurait {n} liaisons : une liaison ou un doublet doit partir.' : '{el} aurait {e} électrons autour de lui : une liaison ou un doublet doit partir.', vars: { el: written(a.el), n: links, e: total } });
    if (Math.abs(a.charge) > 8) problems.push({ text: 'La charge de {el} sort des limites.', vars: { el: written(a.el) } });
  });
  return problems.length ? { ok: false, problems } : { ok: true, mol: next, touched, flattened };
}

/** Ce que fait une flèche, en une phrase. */
export function describe(mol: Molecule, a: Arrow): Remark | null {
  const el = (id: number) => written(mol.atoms.find((x) => x.id === id)?.el ?? '?');
  const end = landing(mol, a);
  if (!end || [...a.from, ...a.to].some((id) => !mol.atoms.some((x) => x.id === id))) return null;
  const [p, q] = a.from;
  const vars = { a: el(p), b: q === undefined ? '' : el(q) };
  if (a.from.length === 1) {
    const [u, v] = (end as { pair: readonly [number, number] }).pair;
    const o = u === p ? v : u;
    const known = !!bondBetween(mol, u, v);
    return { text: a.half ? 'Un électron de {a} va vers {c}.' : known ? 'Un doublet de {a} renforce la liaison {a}–{c}.' : 'Un doublet de {a} attaque {c} : la liaison {a}–{c} se forme.', vars: { ...vars, c: el(o) }, arrow: a.id };
  }
  const single = bondBetween(mol, p, q)?.order === 1;
  if ('atom' in end) return { text: a.half ? 'Un électron de la liaison {a}–{b} part sur {c}.' : single ? 'La liaison {a}–{b} se rompt : le doublet part sur {c}.' : 'Un doublet de la liaison {a}–{b} passe sur {c}.', vars: { ...vars, c: el(end.atom) }, arrow: a.id };
  const [u, v] = end.pair;
  return { text: a.half ? 'Un électron de la liaison {a}–{b} sert à former la liaison {c}–{d}.' : bondBetween(mol, u, v) ? 'Le doublet de {a}–{b} se déplace entre {c} et {d}.' : 'Le doublet de {a}–{b} forme la liaison {c}–{d}.', vars: { ...vars, c: el(u), d: el(v) }, arrow: a.id };
}

/** L'étape suivante correspond-elle aux flèches ? null si elle a été redessinée et ne se compare pas. */
export function follows(outcome: Outcome, next: Molecule): boolean | null {
  if (!outcome.ok) return null;
  const m = outcome.mol;
  const g = graphOf(m); const h = graphOf(next);
  const here = (id: number) => h.atomIndex.has(id);
  if (!m.atoms.some((a) => here(a.id))) return null;
  // Une espèce spectatrice peut être omise, mais en entier : une liaison ne se coupe pas toute seule.
  if (m.bonds.some((b) => here(b.a) !== here(b.b))) return false;
  if (m.atoms.some((a, i) => { if (!here(a.id)) return false; const j = h.atomIndex.get(a.id)!; const b = next.atoms[j]; return a.el !== b.el || a.charge !== b.charge || a.isotope !== b.isotope || g.implicitH[i] !== h.implicitH[j]; })) return false;
  const pairs = (x: Molecule) => new Map(x.bonds.filter((b) => [b.a, b.b].every((id) => here(id) && g.atomIndex.has(id))).map((b) => [key(b.a, b.b), b.order]));
  const [p, q] = [pairs(m), pairs(next)];
  return p.size === q.size && [...p].every(([k, o]) => q.get(k) === o);
}

/** Fait apparaître un hydrogène implicite comme un vrai atome, pour qu'une flèche puisse le toucher. */
export function exposeH(mol: Molecule, id: number, at: { readonly x: number; readonly y: number }): Molecule {
  const g = graphOf(mol);
  const i = g.atomIndex.get(id);
  if (i === undefined || !g.implicitH[i]) return mol;
  const h = mol.nextId;
  const left = g.implicitH[i] - 1;
  const next: Molecule = {
    ...mol, atoms: [...mol.atoms, { id: h, el: 'H', x: at.x, y: at.y, charge: 0, isotope: 0, hydrogens: null }],
    bonds: [...mol.bonds, { id: h + 1, a: id, b: h, order: 1, stereo: 'none' }], nextId: h + 2,
  };
  return graphOf(next).implicitH[i] === left ? next : { ...next, atoms: next.atoms.map((a) => (a.id === id ? { ...a, hydrogens: left } : a)) };
}

// ---------------------------------------------------------------- lecture de fichiers

export function parseMechanism(value: unknown): Mechanism {
  if (value === undefined || value === null) return EMPTY_MECHANISM;
  const fail = (): never => { throw new Error('Le mécanisme de ce fichier est abîmé'); };
  const { steps } = value as { steps?: unknown };
  if (!Array.isArray(steps) || steps.length > MAX_STEPS) return fail();
  const text = (v: unknown, max: number): string => (v === undefined ? '' : typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, max) : fail());
  return {
    steps: steps.map((raw): Step => {
      const s = (raw && typeof raw === 'object' ? raw : fail()) as Record<string, unknown>;
      const mol = separateCharges(parseMolecule(s.mol));
      const ids = new Set(mol.atoms.map((a) => a.id));
      if (mol.atoms.length > MAX_STEP_ATOMS) fail();
      if (!Array.isArray(s.arrows) || s.arrows.length > MAX_ARROWS) return fail();
      const seen = new Set<number>();
      const ends = (v: unknown): number[] => {
        if (!Array.isArray(v) || v.length < 1 || v.length > 2 || new Set(v).size !== v.length || v.some((x) => !ids.has(x as number))) return fail();
        return [...(v as number[])];
      };
      const arrows = s.arrows.map((r): Arrow => {
        const a = (r && typeof r === 'object' ? r : fail()) as Record<string, unknown>;
        if (!Number.isInteger(a.id) || (a.id as number) < 1 || (a.id as number) > 1e9 || seen.has(a.id as number)) fail();
        seen.add(a.id as number);
        const bend = a.bend === null || a.bend === undefined ? null : typeof a.bend === 'number' && Math.abs(a.bend) <= 4 ? a.bend : fail();
        return { id: a.id as number, from: ends(a.from), to: ends(a.to), half: a.half === true, bend };
      });
      return { mol, arrows, title: text(s.title, 120), over: text(s.over, 120), link: LINKS.includes(s.link as LinkKind) ? (s.link as LinkKind) : 'forward' };
    }),
  };
}
