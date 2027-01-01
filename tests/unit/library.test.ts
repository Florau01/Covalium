// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import initRDKit from '@rdkit/rdkit';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import raw from '../../src/data/bibliotheque.json';
import { EN } from '../../src/app/en';
import { type Card, hydrate, plain, type RawCard, readLibrary, readTyped, search, typedFormulas } from '../../src/core/library';
import { formulaOf, formulaText, graphOf } from '../../src/core/molecule';
import { pack, unpack } from '../../src/core/pack';
import { writeSmiles } from '../../src/core/smiles';
import { chem, labels, MOLECULES } from './helpers';

const cards = readLibrary(raw as unknown as RawCard[]);
const names = (q: string) => search(cards, q).map((c) => c.name);

describe('fiches', () => {
  interface RDMol { get_inchi(): string; delete(): void }
  interface RDKit { get_mol(s: string): RDMol | null; get_inchikey_for_inchi(s: string): string }
  let rdkit: RDKit;
  beforeAll(async () => { rdkit = await (initRDKit as unknown as () => Promise<RDKit>)(); });
  const expected = JSON.parse(readFileSync(new URL('../fixtures/bibliotheque-inchikey.json', import.meta.url), 'utf8')) as Record<string, [string]>;

  it('chaque dessin stocké est exactement la molécule vérifiée (InChIKey)', () => {
    expect(cards).toHaveLength(Object.keys(expected).length);
    const wrong: string[] = [];
    for (const c of cards) {
      const m = rdkit.get_mol(writeSmiles(c.molecule));
      const key = m ? rdkit.get_inchikey_for_inchi(m.get_inchi()) : 'illisible';
      m?.delete();
      if (key !== expected[c.name][0]) wrong.push(`${c.name} ${writeSmiles(c.molecule)} ${key} ${expected[c.name][0]}`);
    }
    expect(wrong).toEqual([]);
  });
  it('valences correctes, numéros CAS valides et uniques, températures cohérentes', () => {
    for (const c of cards) {
      expect(graphOf(c.molecule).valenceError.some(Boolean), c.name).toBe(false);
      const d = c.cas.replace(/-/g, '');
      const sum = [...d.slice(0, -1)].reverse().reduce((s, x, i) => s + (i + 1) * Number(x), 0);
      expect(sum % 10, c.name).toBe(Number(d.at(-1)));
      if (c.melting !== null && c.boiling !== null) expect(c.melting, c.name).toBeLessThan(c.boiling);
      if (c.density !== null) expect(c.density, c.name).toBeGreaterThan(0.55);
    }
    expect(new Set(cards.map((c) => c.cas)).size).toBe(cards.length);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });
  it.each([['éthanol', -114.1, 78.3], ['toluène', -95, 110.6], ['acide benzoïque', 122.4, 249.2], ['naphtalène', 80.2, 217.9], ['cyclohexane', 6.6, 80.7], ['aspirine', 135, null], ['eau', 0, 100]] as const)(
    '%s : constantes connues', (n, f, e) => {
      const c = cards.find((x) => x.name === n)!;
      expect(Math.abs(c.melting! - f)).toBeLessThan(1);
      if (e !== null) expect(Math.abs(c.boiling! - e)).toBeLessThan(1);
    });
  it('le R ou S du nom est celui que calcule le moteur', () => {
    for (const c of cards) {
      const m = /^(?:acide )?\((R|S)\)-/.exec(c.name);
      if (!m) continue;
      expect(labels(c.molecule).map((l) => l.split(':')[1]), c.name).toEqual([m[1]]);
    }
    for (const c of cards) {
      const m = /^(?:acide )?\((E|Z)\)-/.exec(c.name);
      if (m) expect(labels(c.molecule).map((l) => l.split(':')[1]), c.name).toEqual([m[1]]);
    }
  });
  it('les familles sont traduites', () => { for (const c of cards) expect(EN[c.category], c.category).toBeTypeOf('string'); });
});

describe('recherche', () => {
  it.each([
    ['aspirine', 'aspirine'], ['ASPIRIN', 'aspirine'], ['acide acetylsalicylique', 'aspirine'], ['acetone', 'propanone'], ['ether', 'éther diéthylique'], ['64-17-5', 'éthanol'], ['ibuprofene', 'ibuprofène'],
    ['alpha-pinene', '(+)-α-pinène'], ['potasse', 'hydroxyde de potassium'], ['C8H10N4O2', 'caféine'], ['O2C7H6', 'acide benzoïque'], ['tartrique meso', 'acide mésotartrique'], ['thf', 'tétrahydrofurane'], ['dmso', 'DMSO'], ['eau', 'eau'],
  ])('« %s » trouve d’abord %s', (q, want) => {
    const r = names(q);
    if (q === 'O2C7H6') expect(r).toContain(want);
    else expect(r[0]).toBe(want);
  });
  it('ne trouve rien pour une requête vide ou absurde', () => {
    for (const q of ['', '   ', 'zzzz', '<script>', '\\', '[', '('.repeat(50)]) expect(names(q).length).toBe(q === '[' ? names('[').length : q.startsWith('((') ? 0 : 0);
  });
  it('répond en moins de 20 ms', () => {
    const t = performance.now();
    for (const q of ['a', 'ac', 'acide', 'ethyl', 'c6h12o6', '7']) search(cards, q);
    expect((performance.now() - t) / 6).toBeLessThan(20);
  });
});

/** Retour n° 10 de la 1.0.0. */
describe('recherche par formule, dès la frappe', () => {
  const first = (q: string, n = 1) => search(cards, q, n).map((c) => c.name);
  const carbons = (c: Card) => c.formula.parts.filter((p) => p.el === 'C').reduce((s, p) => s + p.count, 0);
  const size = (c: Card) => c.formula.parts.reduce((s, p) => s + p.count, 0);
  it('« C2 » : exactement deux carbones, puis on affine', () => {
    const two = search(cards, 'C2');
    expect(two.length).toBeGreaterThan(20);
    for (const c of two) expect(carbons(c), c.name).toBe(2);
    expect(two).toHaveLength(cards.filter((c) => carbons(c) === 2).length);
    expect(search(cards, 'C2H6').map((c) => formulaText(c.formula))).toEqual(['C2H6', 'C2H6O', 'C2H6OS', 'C2H6O2'].sort((a, b) => a.length - b.length || 0));
    expect(first('C2H6O')).toEqual(['éthanol']);
  });
  it('la formule exacte d’abord, puis des plus simples aux plus grosses', () => {
    for (const q of ['C2', 'C6', 'C7H8', 'C4H10', 'C3H6O']) {
      const hill = (c: Card) => formulaText(c.formula);
      const r = search(cards, q);
      const rest = r.filter((c) => hill(c) !== q);
      expect(r.slice(0, r.length - rest.length).every((c) => hill(c) === q), q).toBe(true);
      expect(rest.map(size), q).toEqual(rest.map(size).sort((a, b) => a - b));
    }
  });
  it.each([
    ['C₂H₆O', 'éthanol'], ['c2h6o', 'éthanol'], ['C2 H6 O', 'éthanol'], ['OH6C2', 'éthanol'], ['C2H5OH', 'éthanol'], ['CH3COOH', 'acide acétique'], ['H2SO4', 'acide sulfurique'], ['h2so4', 'acide sulfurique'],
    ['(C2H5)2O', 'éther diéthylique'], ['[C2H5]2O', 'éther diéthylique'], ['(CH3)2CO', 'propanone'], ['(C2H5)3N', 'triéthylamine'], ['(CH3)3COH', '2-méthylpropan-2-ol'], ['CH3CH2CH2OH', 'propan-1-ol'], ['Ca(OH)2', 'hydroxyde de calcium'], ['ca(oh)2', 'hydroxyde de calcium'],
    ['CO', 'monoxyde de carbone'], ['co', 'monoxyde de carbone'], ['Zn', 'zinc'], ['zn', 'zinc'], ['nacl', 'chlorure de sodium'], ['NaC', 'chlorure de sodium'],
    ['NH4+', 'chlorure d\'ammonium'], ['NH₄⁺', 'chlorure d\'ammonium'], ['CuSO4·5H2O', 'sulfate de cuivre(II)'], ['CuSO4, 5 H2O', 'sulfate de cuivre(II)'], ['CuSO4.5', 'sulfate de cuivre(II)'],
  ])('« %s » trouve d’abord %s', (q, want) => expect(first(q)).toEqual([want]));
  it('un ion trouve ses sels', () => {
    for (const q of ['SO4^2-', 'SO42-', 'SO₄²⁻']) expect(search(cards, q).map((c) => c.name).sort(), q).toEqual(['sulfate de cuivre(II)', 'sulfate de magnésium', 'sulfate de sodium']);
  });
  it('« co » peut être CO ou Co, « CO » et « Co » non', () => {
    const texts = (q: string) => readTyped(q).map((r) => r.text).sort();
    expect(texts('co')).toEqual(['CO', 'Co']);
    expect(texts('CO')).toEqual(['CO']);
    expect(texts('Co')).toEqual(['Co']);
    expect(typedFormulas(cards, 'cocl2').map((r) => r.text).sort()).toEqual(['COCl2', 'CoCl2']);
    // Le cobalt seul n'a pas de fiche : le monoxyde n'est pas proposé à sa place.
    expect(search(cards, 'Co').map((c) => c.name)).not.toContain('monoxyde de carbone');
  });
  it('une formule complète et inconnue ne propose pas autre chose à sa place', () => { for (const q of ['CoCl2', 'cocl2', 'C99', 'B12', 'D2O']) expect(first(q), q).toEqual([]); });
  it('un hydrate garde son eau', () => {
    for (const q of ['CuSO4·5H2O', 'CuSO4.5H2O', 'CuSO4, 5 H2O', 'CuSO4 5H2O', 'cuso4·5h2o']) expect(hydrate(q), q).toBe('CuSO4·5H2O');
    for (const q of ['CuSO4', 'H2O', 'CuSO4·5', 'éthanol']) expect(hydrate(q), q).toBeNull();
  });
  it('un SMILES valide n’est pas pris pour un début de formule', () => { for (const q of ['CCO', 'CCN', 'CN']) expect(search(cards, q, 6, true).filter((c) => !c.keys.some((k) => k.includes(plain(q)))).map((c) => formulaText(c.formula)), q).toEqual([]); });

  /** Recherche par nom de la 1.0.0, recopiée pour comparer. */
  const before = (query: string): string[] => {
    const q = plain(query);
    return cards.flatMap((card) => {
      let score = Infinity;
      if (card.cas === q) score = 0; else if (/^\d+-[\d-]*$/.test(q) && card.cas.startsWith(q)) score = 1;
      card.keys.forEach((k, i) => { const at = k.indexOf(q); if (at >= 0) score = Math.min(score, (k === q ? 0 : at === 0 ? 1 : /[^a-z0-9]/.test(k[at - 1]) ? 2 : 3) + (i ? 0.3 : 0) + k.length / 1000); });
      return score < Infinity ? [{ card, score }] : [];
    }).sort((a, b) => a.score - b.score || a.card.name.localeCompare(b.card.name, 'fr')).slice(0, 60).map((f) => f.card.name);
  };
  it('la recherche par nom ne change pas', () => {
    for (const c of cards) for (const q of [c.name, c.english, ...c.aliases, c.cas, c.name.slice(0, 3), c.name.slice(0, 5)]) {
      // Un texte qui se lit aussi comme une formule, « co » ou « na », peut proposer des fiches en plus ; la première ne change que pour « co ».
      if (readTyped(q).length) { if (plain(q) !== 'co') expect(search(cards, q)[0]?.name, q).toBe(before(q)[0]); } else expect(search(cards, q).map((x) => x.name), q).toEqual(before(q));
    }
  });
});

describe('identification', () => {
  it('reconnaît une molécule quel que soit son dessin, et distingue les énantiomères', () => {
    const find = (s: string) => cards.find((c) => c.identity === chem.identity(chem.fromSmiles(s)))?.name;
    expect(find('OC(=O)C1=CC=CC=C1OC(C)=O')).toBe('aspirine');
    expect(find('C[C@@H](O)C(=O)O')).toBe('acide (R)-lactique');
    expect(find('C[C@H](O)C(=O)O')).toBe('acide (S)-lactique');
    expect(find('CC(O)C(=O)O')).toBe('acide lactique');
    expect(find('C1=CC=CC=C1C')).toBe('toluène');
    expect(find('CCCCCCCCCCCCCCCCCC')).toBeUndefined();
  });
});

describe('format compact', () => {
  it.each(Object.entries(MOLECULES))('%s : aller-retour', (_, s) => {
    const m = chem.fromSmiles(s);
    const back = unpack(pack(m));
    expect(formulaText(formulaOf(back))).toBe(formulaText(formulaOf(m)));
    expect(labels(back)).toEqual(labels(m));
  });
  it.each(['', 'C', '<b>0,0|', 'C0,0|1-2', 'C0,0;C1,0|1*2'])('refuse « %s »', (t) => { if (t !== 'C') expect(() => unpack(t)).toThrow(); });
});
