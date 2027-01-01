// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Un test par retour d'usage de la 0.9.0 ; le numéro est celui de sa liste. */
import { afterEach, describe, expect, it } from 'vitest';
import { type ElementData, LINES, seriesOf } from '../../src/core/atoms';
import { PAIRS, stepsOf } from '../../src/core/acidity';
import { arenes, partialCharges, TRAITS } from '../../src/core/arene';
import { CYCLES, ELEMENTARY, formsOf, STEPS, tally } from '../../src/core/catalysis';
import { balanceOf, type GroupKey, GROUPS as CHAIR_GROUPS, registerGroup } from '../../src/core/chair';
import { PERIODIC } from '../../src/core/periodic';
import { frameFor } from '../../src/core/represent';
import { SHAPES } from '../../src/core/shapes';
import { dot } from '../../src/core/space';
import { groupNamed } from '../../src/core/symmetry';
import { readRing, treeOf } from '../../src/draw/chair';
import { PRESETS } from '../../src/bench/presets';
import { place } from '../../src/bench/scheme';
import { elementData } from '../../src/app/atoms';
import { cellLines, lineText, massText } from '../../src/app/fields';
import { lang } from '../../src/app/i18n';
import { halfWidth, labelWidth } from '../../src/app/label';
import { SOURCES } from '../../src/app/links';
import raw from '../../src/data/elements.json';
import { formulaOf, formulaText, graphOf, type Molecule, parseMolecule } from '../../src/core/molecule';
import { applyArrows } from '../../src/core/mechanism';
import { faultOf, separateCharges } from '../../src/core/repair';
import { chem } from './helpers';

/** Nitrométhane, avec les charges voulues sur N et sur l'oxygène à liaison simple. */
const nitro = (n: number, o: number, order: 1 | 2 = 1): Molecule => parseMolecule({
  atoms: [['C', 0, 0, 0], ['N', 1, 0, n], ['O', 1.5, 0.87, 0], ['O', 1.5, -0.87, o]].map(([el, x, y, charge], i) => ({ id: i + 1, el, x, y, charge, isotope: 0, hydrogens: null })),
  bonds: [[1, 2, 1], [2, 3, 2], [2, 4, order]].map(([a, b, k], i) => ({ id: 10 + i, a, b, order: k, stereo: 'none' })),
});
const resonance = [{ id: 1, from: [4], to: [2, 4], half: false, bend: null }, { id: 2, from: [2, 3], to: [3], half: false, bend: null }];

describe('n° 5 : l’azote n’a jamais plus de quatre liaisons', () => {
  it('un nitro sans charge sur N ne reçoit pas d’hydrogène et se corrige en un geste', () => {
    const m = nitro(0, -1);
    expect(graphOf(m).implicitH[1]).toBe(0);
    expect(formulaText(formulaOf(m))).toBe('CH3NO2 −');
    const fault = faultOf(m)!;
    expect([fault.el, fault.links, fault.remedy]).toEqual(['N', 4, 'N⁺']);
    expect(formulaText(formulaOf(fault.fixed!))).toBe('CH3NO2');
    expect(faultOf(fault.fixed!)).toBe(null);
  });
  it('les flèches de résonance : le défaut de départ est nommé, le nitro bien écrit les accepte', () => {
    const wrong = applyArrows({ mol: nitro(0, -1), arrows: resonance });
    expect(wrong.ok).toBe(false);
    expect(wrong.ok || [wrong.problems[0].text.startsWith('{el} a déjà {n} liaisons au départ'), wrong.problems[0].vars]).toEqual([true, { el: 'N', n: 4, ion: 'N⁺' }]);
    const right = applyArrows({ mol: nitro(1, -1), arrows: resonance });
    expect(right.ok && right.mol.atoms.map((a) => a.charge)).toEqual([0, 1, -1, 0]);
    expect(right.ok && right.mol.bonds.map((b) => b.order)).toEqual([1, 1, 2]);
  });
  it('un azote écrit avec cinq liaisons est lu comme N⁺ et X⁻', () => {
    const m = separateCharges(nitro(0, 0, 2));
    expect(m.atoms.map((a) => a.charge).sort()).toEqual([-1, 0, 0, 1]);
    expect(faultOf(m)).toBe(null);
    const kept = nitro(1, -1);
    expect(separateCharges(kept)).toBe(kept);
  });
  it.each([
    ['nitrométhane', 'CN(=O)=O', 'CH3NO2'], ['nitrobenzène', 'O=N(=O)c1ccccc1', 'C6H5NO2'], ['N-oxyde', 'CN(C)(C)=O', 'C3H9NO'], ['nitrone', 'CC=N(=O)C', 'C3H7NO'],
    ['azoture', 'CN=N#N', 'CH3N3'], ['diazométhane', 'C=N#N', 'CH2N2'], ['acide nitrique', 'ON(=O)=O', 'HNO3'], ['nitro bien écrit', 'C[N+](=O)[O-]', 'CH3NO2'], ['pyridine N-oxyde', '[O-][n+]1ccccc1', 'C5H5NO'],
  ])('%s : %s', (_, smiles, formula) => {
    const m = chem.fromSmiles(smiles);
    expect(formulaText(formulaOf(m))).toBe(formula);
    expect(graphOf(m).valenceError.some(Boolean)).toBe(false);
    expect(m.atoms.reduce((s, a) => s + a.charge, 0)).toBe(0);
  });
  it('les autres atomes de la deuxième période', () => {
    const star = (el: string, n: number, charge = 0) => parseMolecule({ atoms: [{ id: 1, el, x: 0, y: 0, charge }, ...Array.from({ length: n }, (_, i) => ({ id: i + 2, el: 'C', x: Math.cos(i), y: Math.sin(i) }))], bonds: Array.from({ length: n }, (_, i) => ({ id: 20 + i, a: 1, b: i + 2, order: 1 })) });
    expect([faultOf(star('O', 3))?.remedy, faultOf(star('B', 4))?.remedy, faultOf(star('C', 5))?.remedy, faultOf(star('F', 2))?.remedy]).toEqual(['O⁺', 'B⁻', '', '']);
    for (const m of [star('O', 3, 1), star('B', 4, -1), star('N', 4, 1), star('P', 5), star('S', 6), star('N', 3)]) expect(faultOf(m)).toBe(null);
  });
});

const data = raw as unknown as ElementData;
elementData.value = data;
const cell = (symbol: string) => PERIODIC.find((c) => c.symbol === symbol)!;
const sheet = (symbol: string) => data.fiches.find((s) => s.s === symbol)!;
afterEach(() => { lang.value = 'fr'; });

it('n° 1 : le cadre des projections s’élargit avec le plus long groupe', () => {
  expect(halfWidth(150, 100, ['H', 'CH3'])).toBe(150);
  for (const t of ['N(OH)OH', 'CH(CH3)N(OH)OH', 'CH2CH2CH2CH2CH2CH3']) expect(halfWidth(150, 100, ['H', t])).toBeGreaterThanOrEqual(100 + labelWidth(t));
});

describe('n° 3 : carbone lié au noyau et portant un atome électronégatif', () => {
  const family = (smiles: string) => arenes(chem.fromSmiles(smiles))[0].groups[0].family;
  it('CH2Cl désactive un peu et reste ortho/para ; O ou N : effet dit incertain', () => {
    expect([family('ClCc1ccccc1'), family('OCc1ccccc1'), family('COCc1ccccc1'), family('NCc1ccccc1'), family('ClC(Cl)c1ccccc1'), family('CC(N(O)O)c1ccccc1')]).toEqual(['halide', 'benzylic', 'benzylic', 'benzylic', 'benzylic', 'benzylic']);
    expect([TRAITS.halide, TRAITS.benzylic].map((t) => [t.directs, t.effect])).toEqual([['op', 'off-weak'], ['op', 'unsure']]);
  });
  it('les alkyles et les attracteurs ne changent pas', () => expect([family('Cc1ccccc1'), family('CC(C)c1ccccc1'), family('FC(F)(F)c1ccccc1'), family('O=Cc1ccccc1')]).toEqual(['alkyl', 'alkyl', 'acceptor', 'acceptor']));
});

describe('n° 4 et B : acides et bases', () => {
  const of = (name: string) => PAIRS.find((p) => p.name === name)!;
  it('organique ou inorganique, et l’atome qui porte le H, sont deux informations', () => {
    for (const n of ['Acide triflique', 'Acide arylsulfonique (APTS)', 'Acide éthanoïque']) expect(of(n).origin, n).toBe('organic');
    for (const n of ['Acide phosphorique', 'Acide carbonique', 'Ion hydrogénocarbonate', 'Ion oxonium', 'Eau', 'Ion ammonium', 'Ammoniac', 'Cyanure d’hydrogène', 'Fluorure d’hydrogène', 'Dihydrogène', 'Acide sulfurique']) expect(of(n).origin, n).toBe('mineral');
    expect([of('Acide triflique').carrier, of('Ion ammonium').carrier, of('Cyanure d’hydrogène').carrier, of('Sulfure d’hydrogène').carrier, of('Chlorure d’hydrogène').carrier]).toEqual(['O', 'N', 'C', 'S', 'X']);
  });
  it('les acidités d’un polyacide se suivent : la base de l’une est l’acide de la suivante', () => {
    const chains = [...new Set(PAIRS.flatMap((p) => p.chain ?? []))];
    expect(chains.length).toBeGreaterThan(10);
    for (const c of chains) { const l = PAIRS.filter((p) => p.chain === c); expect(l.length, c).toBeGreaterThan(1); l.slice(1).forEach((p, i) => expect(p.acid, c).toBe(l[i].base)); }
    expect(stepsOf(of('Acide phosphorique')).map((p) => p.pKa)).toEqual([2.12, 7.21, 12.32]);
    expect(stepsOf(of('Phénol'))).toEqual([]);
  });
  it('chaque couple cite sa source, et aucune donnée réservée à un usage non commercial ne reste', () => {
    for (const p of PAIRS) expect(SOURCES[p.from], p.name).toBeDefined();
    expect(JSON.stringify(SOURCES)).not.toMatch(/zenodo/);
  });
});

it('n° 6 : un nom d’élément seul prend la majuscule', () => {
  for (const l of ['fr', 'en'] as const) { lang.value = l; for (const c of PERIODIC) { const n = lineText(c, 'name'); expect(n[0], n).toBe(n[0].toUpperCase()); } }
});

it('n° 7 : le zéro final d’une masse est gardé', () => {
  expect(['H', 'Ne', 'Na', 'Ge', 'Te', 'I', 'Dy', 'O', 'Pb', 'Tc'].map((s) => massText(sheet(s)))).toEqual(['1,0080', '20,180', '22,990', '72,630', '127,60', '126,90', '162,50', '15,999', '207,2', '[97]']);
});

describe('n° 8 : tout groupe du cyclohexane est accepté', () => {
  const named = new Map(Object.entries(CHAIR_GROUPS).map(([k, g]): [string, GroupKey] => [g.label, k as GroupKey]));
  const read = (smiles: string) => readRing(chem.fromSmiles(smiles), (l, g, start, from) => named.get(l) ?? registerGroup(l, treeOf(g, start, from), g.mol.atoms[start].el === 'C'))!;
  it('propyle : connu, avec un pourcentage', () => { const r = read('CCCC1CCCCC1'); expect(r.unknown).toEqual([]); expect(r.ring).toHaveLength(1); expect(balanceOf(r.ring).share).not.toBeNull(); });
  it('un groupe hors liste : les chaises sont là, sans pourcentage', () => { const r = read('CCS(=O)(=O)C1CCCCC1'); expect(r.ring).toHaveLength(1); expect(r.unknown).toHaveLength(1); expect(balanceOf(r.ring).share).toBeNull(); });
});

it('n° 17 : la distillation sous vide a de quoi éviter les à-coups, un piège et un manomètre', () => {
  const list = PRESETS.filter((p) => p.name.startsWith('Distillation sous pression réduite'));
  expect(list).toHaveLength(3);
  for (const p of list) {
    const s = p.build((t) => t);
    const has = (k: string) => s.pieces.some((x) => x.kind === k);
    expect(['trap', 'gauge', 'vacuumPump', 'hose'].map(has), p.name).toEqual([true, true, true, true]);
    expect(has('bleed') || s.pieces.some((x) => x.inside === 'bar'), p.name).toBe(true);
    // Les pierres ponces ne servent à rien sous vide.
    expect(s.pieces.some((x) => x.inside === 'stones'), p.name).toBe(false);
  }
  const s = list[0].build((t) => t);
  const bleed = s.pieces.find((x) => x.kind === 'bleed')!; const flask = s.pieces.find((x) => x.kind === 'flask1')!;
  const tip = place(bleed, { x: 0, y: bleed.size }).y; const bottom = place(flask, { x: 0, y: 38 }).y;
  expect(bottom - tip).toBeGreaterThan(0); expect(bottom - tip).toBeLessThan(14);
});

describe('A : charges partielles', () => {
  const signs = (smiles: string) => { const m = chem.fromSmiles(smiles); const a = arenes(m)[0]; const p = partialCharges(m, a); return [a.ring.map((i) => p.signs.get(i) ?? '').join('|').split('|').filter(Boolean), p.mixed] as const; };
  it('donneur : δ− en ortho et para ; attracteur mésomère : δ+ ; CF3 : rien ; effets opposés : dit', () => {
    expect(signs('COc1ccccc1')).toEqual([['δ−', 'δ−', 'δ−'], false]);
    expect(signs('O=[N+]([O-])c1ccccc1')).toEqual([['δ+', 'δ+', 'δ+'], false]);
    expect(signs('FC(F)(F)c1ccccc1')).toEqual([[], false]);
    expect(signs('COc1cccc(C=O)c1')[1]).toBe(true);
  });
});

it('H : pnictogènes et chalcogènes sont des colonnes, et rien n’est affirmé pour les superlourds', () => {
  const name = (s: string) => seriesOf(cell(s))?.[0] ?? null;
  expect(['N', 'As', 'Bi', 'O', 'Po', 'H', 'Na', 'Lv', 'Og', 'La'].map(name)).toEqual(['pnictogènes', 'pnictogènes', 'pnictogènes', 'chalcogènes', 'chalcogènes', null, 'métaux alcalins', null, null, null]);
});

it('I : repère de la table de caractères', () => {
  const frame = (formula: string) => { const s = SHAPES.find((x) => x.formula === formula)!; return { s, f: frameFor(s.atoms, groupNamed(s.group)!, 0.1)! }; };
  const water = frame('H2O');
  // L'eau est dans le plan yz : aucun atome hors de ce plan.
  for (const a of water.s.atoms) expect(Math.abs(dot(a, water.f.x) - dot(water.f.center, water.f.x))).toBeLessThan(0.02);
  for (const s of SHAPES) { const g = groupNamed(s.group); if (g) expect(frameFor(s.atoms, g, 0.1), s.name).not.toBeNull(); }
});

it('J : configuration dans chaque case, exceptions comprises, sur deux lignes au plus', () => {
  expect(LINES).toContain('config');
  expect(['Cr', 'Cu', 'Pd', 'Au'].map((s) => lineText(cell(s), 'config'))).toEqual(['[Ar] 3d⁵ 4s¹', '[Ar] 3d¹⁰ 4s¹', '[Kr] 4d¹⁰', '[Xe] 4f¹⁴ 5d¹⁰ 6s¹']);
  for (const c of PERIODIC) expect(cellLines(c, 'config').length).toBeLessThanOrEqual(2);
});

describe('K, L, M : cycles catalytiques', () => {
  const all = [...ELEMENTARY, ...CYCLES];
  it('aucune insertion sans 1,1 ou 1,2 ni sans atomes numérotés', () => {
    let [one, two] = [0, 0];
    for (const p of all) for (const f of formsOf(p)) for (const m of f.moves) {
      if (/insertion/i.test(STEPS[m.kind][0])) { expect(STEPS[m.kind][0]).toMatch(/1,[12]$/); expect(m.atoms, p.key).toBeDefined(); expect(!!m.atoms!.two, p.key).toBe(m.kind === 'insertion12'); if (m.kind === 'insertion11') one++; else two++; } else expect(m.atoms).toBeUndefined();
    }
    expect(one).toBeGreaterThanOrEqual(4); expect(two).toBeGreaterThanOrEqual(14);
  });
  it('l’orientation minoritaire est suivie jusqu’au produit, sans toucher aux cycles qui n’en ont pas', () => {
    const of = (k: string) => all.find((p) => p.key === k)!;
    expect(of('oxo').choice!.minor.moves.at(-1)!.out).toEqual(['RCH(CH3)CHO']);
    expect(of('cyanide').choice!.minor.moves.at(-1)!.out).toEqual(['RCH(CH3)CN']);
    expect(['co', 'monsanto', 'wacker'].map((k) => of(k).choice)).toEqual([undefined, undefined, undefined]);
  });
  it('Heck : voie neutre sans charge, voie cationique chargée +1, produits linéaire et ramifié', () => {
    const [neutral, , cationic] = formsOf(all.find((p) => p.key === 'heck')!);
    expect(neutral.species.map((s) => s.charge)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(cationic.species.map((s) => s.charge)).toEqual([0, 0, 1, 1, 1, 1, 1]);
    expect(cationic.species.map((s) => { const n = tally(s); return `${n.state} ${n.total}`; })).toEqual(['0 14', '2 16', '2 14', '2 16', '2 14', '2 16', '2 14']);
    expect([neutral.equation, cationic.equation].map((e) => e.split(' → ')[1])).toEqual(['RCH=CHR′ + HX', 'CH2=C(R)R′ + HX']);
  });
  it('couplages : le cas général vient en premier', () => expect(all.find((p) => p.key === 'coupling')!.variants![0]).toMatchObject({ rm: 'R′–M', mx: 'M–X' }));
});
