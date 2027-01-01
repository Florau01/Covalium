// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { condensedFormula } from './condensed';
import { isElement } from './elements';
import { parseFormula, usualFormula } from './formula';
import { type Formula, formulaOf, formulaText, graphOf, type Molecule, subset } from './molecule';
import { unpack } from './pack';

/** Fiche telle qu'elle est stockée ; les clés courtes allègent le fichier. */
export interface RawCard {
  readonly n: string; readonly x: string; readonly t: string; readonly a?: readonly string[]; readonly c: string;
  readonly f?: number; readonly e?: number; readonly d?: number; readonly m: string; readonly i: string;
}

export interface Card {
  readonly name: string;
  readonly english: string;
  readonly category: string;
  readonly aliases: readonly string[];
  readonly cas: string;
  /** Températures en °C et masse volumique à 20 °C en g/mL, ou null si les sources ne concordent pas. */
  readonly melting: number | null;
  readonly boiling: number | null;
  readonly density: number | null;
  readonly molecule: Molecule;
  readonly formula: Formula;
  /** Empreinte de la structure, stéréochimie comprise. */
  readonly identity: string;
  readonly keys: readonly string[];
}

const GREEK: Readonly<Record<string, string>> = { α: 'alpha', β: 'beta', γ: 'gamma', ε: 'epsilon' };

/** Texte comparable : sans accents, sans majuscules, lettres grecques en toutes lettres. */
export const plain = (s: string): string =>
  s.replace(/[αβγε]/g, (c) => GREEK[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’`]/g, "'").replace(/[−–]/g, '-').replace(/œ/g, 'oe').trim();

export function readLibrary(raw: readonly RawCard[]): Card[] {
  return raw.map((r) => {
    const molecule = unpack(r.m);
    const aliases = r.a ?? [];
    return {
      name: r.n, english: r.x, category: r.t, aliases, cas: r.c, melting: r.f ?? null, boiling: r.e ?? null, density: r.d ?? null,
      molecule, formula: formulaOf(molecule), identity: r.i, keys: [r.n, ...aliases, r.x].map(plain),
    };
  });
}

// ---------------------------------------------------------------- recherche par formule

/** Une façon de lire une formule tapée, complète ou en cours de frappe. */
export interface Reading {
  /** Formule écrite proprement : « c2h6o » devient « C2H6O ». */
  readonly text: string;
  readonly atoms: ReadonlyMap<string, number>;
  readonly charge: number;
  /** Dernier élément, encore sans nombre : il peut en recevoir un, ou devenir une autre lettre (C puis Cl). */
  readonly last: string | null;
  /** Parenthèse ouverte ou à peine fermée : les nombres peuvent encore grandir. */
  readonly open: boolean;
  /** Formule sans son eau, si la fin est « ·5H2O » ou commence à l'être. */
  readonly dry: string | null;
}

const RAISED: Readonly<Record<string, string>> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-' };
/** Chiffres en indice, exposants, espaces et points d'hydrate ramenés à une seule écriture. */
const flat = (s: string): string => s.trim()
  .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/[⁰¹²³⁴-⁹⁺⁻]+$/, (t) => `^${[...t].map((c) => RAISED[c]).join('')}`)
  .replace(/[−–]/g, '-').replace(/([\s·•∙*.,]\d+)\s+(?=[Hh]2[Oo]$)/, '$1').replace(/\s*[·•∙*.]\s*|[\s,]+(?=\d*[Hh]2[Oo]$)/g, '·').replace(/\s+/g, '');

/** Toutes les façons de couper des minuscules en symboles d'éléments : « co » est CO ou Co. */
function capitals(s: string): string[] {
  const at: string[][] = [[''], ...Array.from({ length: s.length }, () => [] as string[])];
  for (let i = 0; i < s.length; i++) {
    if (!at[i].length) continue;
    const push = (j: number, t: string) => { for (const a of at[i]) if (at[j].length < 24) at[j].push(a + t); };
    if (!/[a-z]/.test(s[i])) { push(i + 1, s[i]); continue; }
    const one = s[i].toUpperCase();
    if (isElement(one)) push(i + 1, one);
    if (/[a-z]/.test(s[i + 1] ?? '') && isElement(one + s[i + 1])) push(i + 2, one + s[i + 1]);
  }
  return at[s.length];
}

/** Lit une formule déjà bien écrite, même inachevée. */
function reading(text: string): Reading | null {
  const [head, ...water] = text.split('·');
  const dry = water.length ? head : null;
  let whole = parseFormula(text);
  let open = false;
  if (!whole) {
    // « (C2H5 » : on referme pour lire le début. « CuSO4·5 » : l'eau n'est pas finie, on lit le sel seul.
    const closers: string[] = [];
    for (const c of head) if (c === '(') closers.push(')'); else if (c === '[') closers.push(']'); else if (closers.at(-1) === c) closers.pop();
    whole = parseFormula(head.replace(/[([]+$/, '') + closers.join('').slice(/[([]+$/.exec(head)?.[0].length ?? 0));
    open = closers.length > 0;
    if (!whole) return null;
  } else open = /[)\]]$/.test(text);
  return { text, atoms: whole.atoms, charge: whole.charge, last: open ? null : /([A-Z][a-z]?)$/.exec(text)?.[1] ?? null, open, dry };
}

/** Lectures d'un texte tapé, ou rien si ce n'est pas une formule. */
export function readTyped(query: string): readonly Reading[] {
  const s = flat(query);
  if (s.length > 60 || !/^[A-Za-z([][A-Za-z0-9()[\]·^+-]*$/.test(s)) return [];
  // « SO42- » : le dernier chiffre peut être celui de la charge.
  const signs = (t: string) => { const m = /^(.*[A-Za-z0-9)\]])(\d)([+-])$/.exec(t); return m && !t.includes('^') ? [`${m[1]}^${m[2]}${m[3]}`, t] : [t]; };
  const cased = /[A-Z]/.test(s) ? signs(s).flatMap((t) => reading(t) ?? []) : [];
  return cased.length ? cased : signs(s.toLowerCase()).flatMap(capitals).flatMap((t) => reading(t) ?? []);
}

interface Facts { readonly atoms: ReadonlyMap<string, number>; readonly total: number; readonly texts: readonly string[]; readonly ions: ReadonlySet<string>; /** La formule développée tapée, « (C2H5)2O », décrit-elle bien cette molécule ? */ readonly shape: (text: string) => boolean }
const same = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) => a.size === b.size && [...a].every(([el, n]) => b.get(el) === n);
const ionKey = (atoms: ReadonlyMap<string, number>, charge: number) => `${[...atoms].map(([el, n]) => `${el}${n}`).sort().join('')}|${charge}`;
const count = (f: Formula) => { const m = new Map<string, number>(); for (const p of f.parts) m.set(p.el, (m.get(p.el) ?? 0) + p.count); return m; };
const facts = new WeakMap<Card, Facts>();
function factsOf(c: Card): Facts {
  let f = facts.get(c);
  if (!f) {
    const atoms = count(c.formula);
    const hill = formulaText(c.formula).replace(/ .*$/, '');
    const ions = new Set<string>();
    if (c.molecule.atoms.some((a) => a.charge)) for (const m of pieces(c.molecule)) { const g = formulaOf(m); if (g.charge) ions.add(ionKey(count(g), g.charge)); }
    facts.set(c, (f = { atoms, total: [...atoms.values()].reduce((a, b) => a + b, 0), texts: [usualFormula(hill), hill], ions, shape: (text) => shaped(c.molecule, text) }));
  }
  return f;
}
/** Chaque « (groupe)n » de la formule se retrouve-t-il n fois autour d'un même atome ? Sépare l'éther (C2H5)2O de ses isomères. */
function shaped(m: Molecule, text: string): boolean {
  const groups = [...text.matchAll(/[([]([A-Za-z0-9]+)[)\]](\d+)/g)].map(([, g, n]) => ({ atoms: parseFormula(g)?.atoms, n: Number(n) }));
  if (!groups.length) return condensedFormula(m)?.replaceAll('-', '') === text;
  const g = graphOf(m);
  /** Composition de la branche qui part de `start`, sans repasser par `from` ; null si elle se referme en cycle. */
  const branch = (start: number, from: number): ReadonlyMap<string, number> | null => {
    const list = [start];
    const add = new Map<string, number>();
    const put = (el: string, n: number) => { if (n) add.set(el, (add.get(el) ?? 0) + n); };
    for (const i of list) {
      put(m.atoms[i].el, 1); put('H', g.implicitH[i]);
      for (const x of g.neighbors[i]) { if (x.atom === from) { if (i !== start) return null; } else if (!list.includes(x.atom)) list.push(x.atom); }
    }
    return add;
  };
  return groups.every((k) => k.atoms && m.atoms.some((_, i) => g.neighbors[i].filter((x) => { const b = branch(x.atom, i); return b && same(b, k.atoms!); }).length >= k.n));
}
/** Morceaux séparés d'une fiche : les ions d'un sel. */
function pieces(m: Molecule): Molecule[] {
  const g = graphOf(m);
  const of = m.atoms.map(() => -1);
  let n = 0;
  m.atoms.forEach((_, start) => {
    if (of[start] >= 0) return;
    const list = [start];
    of[start] = n;
    for (const i of list) for (const x of g.neighbors[i]) if (of[x.atom] < 0) { of[x.atom] = n; list.push(x.atom); }
    n++;
  });
  return Array.from({ length: n }, (_, k) => subset(m, new Set(m.atoms.filter((_, i) => of[i] === k).map((a) => a.id))));
}

/** « CH3C » : une formule développée, où le même élément revient. Ses nombres peuvent encore grandir. */
const repeats = (text: string): boolean => { const list = text.match(/[A-Z][a-z]?/g) ?? []; return new Set(list).size < list.length; };
/** Rang d'une fiche pour cette lecture : la formule exacte, puis celles qui commencent ainsi, des plus simples aux plus grosses. */
function rank(r: Reading, f: Facts, strict: boolean): number {
  if (r.charge && strict) return f.ions.has(ionKey(r.atoms, r.charge)) ? 0.55 + f.total / 2000 : Infinity;
  if (same(r.atoms, f.atoms)) return f.shape(r.text) ? 0.49 : 0.5;
  const base = r.dry === null ? null : parseFormula(r.dry);
  if (base && same(base.atoms, f.atoms)) return 0.52;
  if (r.dry !== null) return Infinity;
  if (strict ? r.open : !r.open && !r.charge && !repeats(r.text)) return Infinity;
  for (const [el, n] of r.atoms) {
    if (el === r.last && strict) { if (![...f.atoms].some(([x, k]) => (x === el && k >= n) || (n === 1 && x.startsWith(el)))) return Infinity; } else if (strict ? f.atoms.get(el) !== n : (f.atoms.get(el) ?? 0) < n) return Infinity;
  }
  if (!strict) return 0.95 + f.total / 8000;
  const starts = f.texts.some((t) => t.startsWith(r.text) && !(/\d$/.test(r.text) && /\d/.test(t[r.text.length] ?? '')));
  return (starts ? 0.6 : 0.8) + f.total / 2000;
}

/**
 * Cherche par nom français ou anglais, synonyme, formule brute ou numéro CAS.
 * Une formule est comprise dès la frappe : « C2 » donne les molécules à deux carbones exactement. `whole` s'en tient aux formules entières.
 */
export function search(cards: readonly Card[], query: string, limit = 60, whole = false): Card[] {
  const q = plain(query);
  if (!q) return [];
  const typed = readTyped(query);
  // Un chiffre, une charge ou une majuscule après une minuscule (« NaC ») : c'est bien une formule. « (S)- » est le début d'un nom.
  const numbered = /[\d₀-₉⁺⁻]|[a-z][A-Z]|^[^(]*\+$|^[A-Z][A-Za-z]+-$/.test(query.trim());
  const small = !numbered && !/[A-Z]/.test(query);
  // Sans chiffre, des minuscules peuvent être le début d'un nom : seule la formule entière compte.
  const partial = !whole && (numbered || (/[A-Z]/.test(query) && typed.some((r) => r.atoms.size > 1)));
  const formulas = new Map<Card, number>();
  const collect = (strict: boolean) => { for (const card of cards) { const best = Math.min(...typed.map((r) => rank(r, factsOf(card), strict))); if (best < Infinity && (best < 0.6 || partial)) formulas.set(card, best < 0.6 || numbered ? best : best + 4); } };
  if (typed.length) { collect(true); if (!formulas.size && partial) collect(false); }
  // « na » peut commencer « naphtalène », et « oc » n'est pas une façon d'écrire CO : les noms passent alors devant.
  if (small) for (const [card] of formulas) if (typed.every((r) => r.atoms.size < 2) || !factsOf(card).texts.some((t) => typed.some((r) => r.text === t))) formulas.set(card, 1.95);
  const found: { card: Card; score: number }[] = [];
  for (const card of cards) {
    let score = formulas.get(card) ?? Infinity;
    if (card.cas === q) score = 0;
    else if (/^\d+-[\d-]*$/.test(q) && card.cas.startsWith(q)) score = Math.min(score, 1);
    card.keys.forEach((k, i) => {
      const at = k.indexOf(q);
      if (at < 0) return;
      const base = k === q ? 0 : at === 0 ? 1 : /[^a-z0-9]/.test(k[at - 1]) ? 2 : 3;
      score = Math.min(score, base + (i ? 0.3 : 0) + k.length / 1000);
    });
    if (score < Infinity) found.push({ card, score });
  }
  return found.sort((a, b) => a.score - b.score || a.card.name.localeCompare(b.card.name, 'fr')).slice(0, limit).map((f) => f.card);
}

/** Formule d'un hydrate tapée en entier, comme « CuSO4·5H2O », ou null. */
export const hydrate = (query: string): string | null => { const r = readTyped(query).find((x) => x.dry !== null && /H2O$/.test(x.text) && parseFormula(x.text)); return r?.text ?? null; };

/** Écritures à montrer dans la case : au plus deux, celles que la bibliothèque connaît d'abord. */
export function typedFormulas(cards: readonly Card[], query: string): readonly Reading[] {
  if (!/[\d₀-₉()[\]⁺⁻+]/.test(query)) return [];
  const all = readTyped(query);
  const known = all.filter((r) => cards.some((c) => rank(r, factsOf(c), true) < Infinity));
  return (known.length ? known : all).slice(0, 2);
}
