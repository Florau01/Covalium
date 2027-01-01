// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import raw from '../../src/data/bibliotheque.json';
import { assignCip } from '../../src/core/cip';
import { chiralityOf, compareMolecules, mirrored, type Relation, sameMolecule } from '../../src/core/compare';
import { type RawCard, readLibrary } from '../../src/core/library';
import { graphOf, type Molecule } from '../../src/core/molecule';
import { invertCentre } from '../../src/core/projection';
import { chem, MOLECULES } from './helpers';

const rel = (a: string, b: string) => compareMolecules(chem.fromSmiles(a), chem.fromSmiles(b)).relation;

describe('relation entre deux molécules', () => {
  it.each<[string, string, Relation]>([
    ['C[C@@H](O)C(=O)O', 'OC(=O)[C@H](O)C', 'identical'], ['C[C@@H](O)C(=O)O', 'C[C@H](O)C(=O)O', 'enantiomers'], ['CCO', 'COC', 'constitutional'], ['CCO', 'CCN', 'different'],
    ['OC(=O)[C@H](O)[C@@H](O)C(=O)O', 'OC(=O)[C@@H](O)[C@H](O)C(=O)O', 'enantiomers'], ['OC(=O)[C@H](O)[C@H](O)C(=O)O', 'OC(=O)[C@@H](O)[C@@H](O)C(=O)O', 'identical'], ['OC(=O)[C@H](O)[C@@H](O)C(=O)O', 'OC(=O)[C@H](O)[C@H](O)C(=O)O', 'diastereomers'],
    ['C/C=C/C', 'C/C=C\\C', 'diastereomers'], ['C/C=C/C', 'C\\C=C\\C', 'identical'], ['CC(O)C(=O)O', 'C[C@H](O)C(=O)O', 'undetermined'],
    ['CC1=CC=CC=C1C', 'CC1=C(C)C=CC=C1', 'identical'], ['CC1=CC=CC=C1C', 'Cc1cccc(C)c1', 'constitutional'], ['C1=CC=CC2=CC=CC=C12', 'C1=CC2=CC=CC=C2C=C1', 'identical'],
    // Deux formes de Kekulé de l'azulène, puis azulène et naphtalène.
    ['C1=CC=C2C=CC=C2C=C1', 'C1=CC=C2C=CC=CC=C12', 'identical'], ['C1=CC=C2C=CC=C2C=C1', 'c1ccc2ccccc2c1', 'constitutional'],
    ['C[C@H]1CC[C@@H](C)CC1', 'C[C@H]1CC[C@H](C)CC1', 'diastereomers'], ['C[C@H]1CCCC[C@H]1C', 'C[C@H]1CCCC[C@@H]1C', 'diastereomers'],
    ['CC=[C@]=CC', 'CC=[C@@]=CC', 'enantiomers'], ['CC=[C@]=CC', 'C(C)=[C@@]=CC', 'identical'], ['C[C@H]([13CH3])O', 'C[C@@H]([13CH3])O', 'enantiomers'],
    ['C[C@H](O)/C=C/C', 'C[C@@H](O)/C=C\\C', 'diastereomers'], ['C[C@H](O)/C=C/C', 'C[C@@H](O)/C=C/C', 'enantiomers'],
    ['[H]C(C)(C)O', 'CC(C)O', 'identical'],
  ])('%s et %s : %s', (a, b, want) => { expect(rel(a, b)).toBe(want); expect(rel(b, a)).toBe(want); });
});

/** Retour n° 9 de la 1.0.0 : un nom ne ment pas après des inversions, et revient quand tout est remis. */
describe('molécule retouchée, puis remise', () => {
  const testosterone = readLibrary(raw as unknown as RawCard[]).find((c) => c.name.toLowerCase() === 'testostérone')!.molecule;
  const flip = (m: Molecule, list: readonly number[]) => list.reduce(invertCentre, m);
  const centres = (m: Molecule) => assignCip(m).labels.flatMap((l) => (l.unit.kind === 'TH' ? [l.unit.focus] : []));
  it('testostérone : six centres inversés un à un, puis remis dans un autre ordre', () => {
    const c = centres(testosterone);
    expect(c).toHaveLength(6);
    let m = testosterone;
    for (const [i, x] of c.entries()) { m = invertCentre(m, x); expect(sameMolecule(m, testosterone), `${i + 1} centres`).toBe(false); }
    // Les six à la fois : c'est l'énantiomère, donc le miroir, mais pas la testostérone.
    expect(sameMolecule(m, mirrored(testosterone))).toBe(true);
    for (const [i, x] of [c[3], c[0], c[5], c[1], c[4], c[2]].entries()) { m = invertCentre(m, x); expect(sameMolecule(m, testosterone), `${i + 1} remis`).toBe(i === 5); }
  });
  it('composé méso : inverser les deux centres rend la même molécule, un seul non', () => {
    const m = chem.fromSmiles('OC(=O)[C@H](O)[C@H](O)C(=O)O');
    const [a, b] = centres(m);
    expect(sameMolecule(m, mirrored(m))).toBe(true);
    expect(sameMolecule(flip(m, [a]), m)).toBe(false);
    expect(sameMolecule(flip(m, [a, b]), m)).toBe(true);
  });
  it('axe chiral et double liaison E/Z', () => {
    const [allene, other] = ['CC=[C@]=CC', 'CC=[C@@]=CC'].map((x) => chem.fromSmiles(x));
    expect(sameMolecule(mirrored(allene), allene)).toBe(false);
    expect(sameMolecule(mirrored(allene), other)).toBe(true);
    expect(sameMolecule(mirrored(mirrored(allene)), allene)).toBe(true);
    const [e, z] = ['C[C@H](O)/C=C/C', 'C[C@H](O)/C=C\\C'].map((x) => chem.fromSmiles(x));
    const [c] = centres(e);
    expect(sameMolecule(e, z)).toBe(false);
    expect(sameMolecule(flip(e, [c]), mirrored(e))).toBe(true);
    expect(sameMolecule(flip(e, [c]), z)).toBe(false);
    expect(sameMolecule(flip(e, [c, c]), e)).toBe(true);
  });
  it('un relief non dessiné n’empêche pas de reconnaître le même dessin', () => {
    const m = chem.fromSmiles('CC(O)[C@H](N)C');
    const c = m.atoms.findIndex((_, i) => m.bonds.some((b) => b.a === m.atoms[i].id && b.stereo !== 'none' && b.stereo !== 'either'));
    expect(sameMolecule(flip(m, [c]), m)).toBe(false);
    expect(sameMolecule(flip(m, [c, c]), m)).toBe(true);
  });
});

describe('chiralité', () => {
  it.each([
    ['OC(=O)[C@H](O)[C@H](O)C(=O)O', 'meso'], ['OC(=O)[C@H](O)[C@@H](O)C(=O)O', 'chiral'], ['C[C@H](O)[C@@H](O)[C@@H](C)O', 'meso'], ['C[C@H]1CC[C@@H](C)CC1', 'achiral'], ['CCO', 'achiral'], ['CC(O)CC', null], ['CC=[C@]=CC', 'chiral'], ['C/C=C/C', 'achiral'],
  ])('%s : %s', (s, want) => expect(chiralityOf(chem.fromSmiles(s))).toBe(want));
});

/** L'empreinte d'OpenChemLib est un second avis, obtenu par un tout autre algorithme. */
describe('accord avec OpenChemLib', () => {
  const cards = readLibrary(raw as unknown as RawCard[]);
  const pool: [string, Molecule][] = [...Object.entries(MOLECULES).map(([k, s]) => [k, chem.fromSmiles(s)] as [string, Molecule]), ...cards.map((c) => [c.name, c.molecule] as [string, Molecule])];
  it('chaque molécule est identique à son dessin refait, et à son miroir quand elle est achirale', () => {
    for (const [name, m] of pool) {
      if (assignCip(m).undefinedSites.length || m.atoms.length > 60) continue;
      expect(compareMolecules(m, chem.clean(m)).relation, name).toBe('identical');
      const mir = mirrored(m);
      expect(compareMolecules(m, mir).relation === 'identical', `${name}, miroir`).toBe(chem.identity(m) === chem.identity(mir));
    }
  });
  it('inverser un seul centre donne le même verdict que les empreintes', () => {
    let n = 0;
    for (const [name, m] of pool) {
      const r = assignCip(m);
      if (r.undefinedSites.length) continue;
      const g = graphOf(m);
      for (const l of r.labels.filter((x) => x.unit.kind === 'TH').slice(0, 3)) {
        if (l.unit.kind !== 'TH') continue;
        const x = invertCentre(m, l.unit.focus);
        if (g.mol === x || assignCip(x).undefinedSites.length) continue;
        const [ia, ib, ic] = [chem.identity(m), chem.identity(x), chem.identity(mirrored(x))];
        const want: Relation = ia === ib ? 'identical' : ia === ic ? 'enantiomers' : 'diastereomers';
        expect(compareMolecules(m, x).relation, name).toBe(want);
        n++;
      }
    }
    expect(n).toBeGreaterThan(150);
  });
  it('deux fiches différentes de la bibliothèque ne sont jamais dites identiques', () => {
    const groups = new Map<string, Molecule[]>();
    for (const c of cards) { const k = c.formula.parts.map((p) => p.el + p.count).join(); (groups.get(k) ?? groups.set(k, []).get(k)!).push(c.molecule); }
    for (const list of groups.values()) list.forEach((a, i) => list.slice(i + 1).forEach((b) => expect(compareMolecules(a, b).relation).not.toBe('identical')));
  });
});
