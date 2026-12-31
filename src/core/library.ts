// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Formula, formulaOf, formulaText, type Molecule } from './molecule';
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

/** Compte des éléments d'une formule brute tapée, dans n'importe quel ordre, ou null. */
function elements(text: string): string | null {
  const parts = [...text.matchAll(/([A-Z][a-z]?)(\d*)/g)];
  if (!parts.length || parts.map((p) => p[0]).join('') !== text || (parts.length < 2 && !/\d/.test(text))) return null;
  const count = new Map<string, number>();
  for (const [, el, n] of parts) count.set(el, (count.get(el) ?? 0) + Number(n || 1));
  return [...count].map(([el, n]) => `${el}${n}`).sort().join('');
}

/** Cherche par nom français ou anglais, synonyme, formule brute ou numéro CAS. */
export function search(cards: readonly Card[], query: string, limit = 60): Card[] {
  const q = plain(query);
  if (!q) return [];
  const formula = elements(query.trim());
  const found: { card: Card; score: number }[] = [];
  for (const card of cards) {
    let score = Infinity;
    if (card.cas === q) score = 0;
    else if (/^\d+-[\d-]*$/.test(q) && card.cas.startsWith(q)) score = 1;
    if (formula && elements(formulaText(card.formula).replace(/ .*$/, '')) === formula) score = Math.min(score, 0.5);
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
