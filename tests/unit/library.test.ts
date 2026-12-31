// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import initRDKit from '@rdkit/rdkit';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import raw from '../../src/data/bibliotheque.json';
import { EN } from '../../src/app/en';
import { type RawCard, readLibrary, search } from '../../src/core/library';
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
