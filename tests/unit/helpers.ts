// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { existsSync, readFileSync } from 'node:fs';
import * as OCL from 'openchemlib';
import { assignCip } from '../../src/core/cip';
import type { Molecule } from '../../src/core/molecule';
import { createChemistry } from '../../src/worker/chemistry';

export const chem = createChemistry(OCL as never, async () =>
  readFileSync(new URL('../../node_modules/openchemlib/dist/resources.json', import.meta.url), 'utf8'));

/** Descripteurs sous la forme « indice:descripteur » (indices à partir de 0). */
export function labels(mol: Molecule): string[] {
  return assignCip(mol).labels
    .flatMap((l) => (l.unit.kind === 'TH' ? [`${l.unit.focus}:${l.descriptor}`] : [`${[...l.unit.foci].sort((a, b) => a - b).join('=')}:${l.descriptor}`]))
    .sort();
}

/** Molécules variées, dont des produits naturels à nombreux centres. */
export const MOLECULES: Readonly<Record<string, string>> = {
  'acide (R)-lactique': 'C[C@@H](O)C(=O)O',
  'L-alanine': 'C[C@H](N)C(=O)O',
  'L-cystéine': 'N[C@@H](CS)C(=O)O',
  'L-thréonine': 'C[C@@H](O)[C@H](N)C(=O)O',
  'acide tartrique méso': 'O[C@H](C(=O)O)[C@@H](O)C(=O)O',
  'acide tartrique': 'O[C@H](C(=O)O)[C@H](O)C(=O)O',
  'D-glucose': 'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O',
  'β-D-glucose': 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O',
  'saccharose': 'O1[C@H](CO)[C@@H](O)[C@H](O)[C@@H](O)[C@H]1O[C@@]2(O[C@@H]([C@@H](O)[C@@H]2O)CO)CO',
  'limonène': 'CC1=CC[C@@H](CC1)C(C)=C',
  'menthol': 'CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O',
  'camphre': 'CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2',
  'α-pinène': 'CC1=CC[C@H]2C[C@@H]1C2(C)C',
  'carvone': 'CC(=C)[C@@H]1CC=C(C)C(=O)C1',
  'testostérone': 'C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C',
  'cholestérol': 'C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C',
  'morphine': 'CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O',
  'quinine': 'COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O',
  'pénicilline G': 'CC1([C@@H](N2[C@H](S1)[C@@H](C2=O)NC(=O)CC3=CC=CC=C3)C(=O)O)C',
  'naproxène': 'C[C@@H](C1=CC2=C(C=C1)C=C(C=C2)OC)C(=O)O',
  'ibuprofène': 'CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O',
  'thalidomide': 'O=C1CC[C@H](N2C(=O)c3ccccc3C2=O)C(=O)N1',
  'éphédrine': 'C[C@@H]([C@@H](C1=CC=CC=C1)O)NC',
  'strychnine': 'C1CN2CC3=CCO[C@H]4CC(=O)N5[C@H]6[C@H]4[C@H]3C[C@H]2[C@@]61C7=CC=CC=C75',
  '(E)-but-2-ène': 'C/C=C/C',
  '(Z)-but-2-ène': 'C/C=C\\C',
  'acide maléique': 'OC(=O)/C=C\\C(=O)O',
  'acide oléique': 'CCCCCCCC/C=C\\CCCCCCCC(=O)O',
  'rétinal': 'CC1=C(C(CCC1)(C)C)/C=C/C(=C/C=C/C(=C/C=O)/C)/C',
  'oxime': 'C/C(CC)=N/O',
  'diène Z,E': 'C/C=C/C=C\\C',
  'sulfoxyde': 'C[S@](=O)CC',
  'oméprazole (S)': 'CC1=CN=C(C(=C1OC)C)C[S@](=O)C2=NC3=C(N2)C=C(C=C3)OC',
  'phosphine oxyde': 'C[P@](=O)(CC)c1ccccc1',
  'ammonium': 'C[N@+](CC)(CCC)Cc1ccccc1',
  'isotope 13C': 'C[C@H]([13CH3])O',
  'deutérium': '[2H][C@H](C)O',
  'pentane-2,3,4-triol': 'C[C@H](O)[C@@H](O)[C@@H](C)O',
  '1,4-diméthylcyclohexane cis': 'C[C@H]1CC[C@@H](C)CC1',
  '1,4-diméthylcyclohexane trans': 'C[C@H]1CC[C@H](C)CC1',
  '1,2-diméthylcyclohexane': 'C[C@H]1CCCC[C@H]1C',
  'décaline trans': 'C1CC[C@@H]2CCCC[C@H]2C1',
  'époxyde': 'C[C@H]1O[C@@H]1C',
  'caféine': 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C',
  'aspirine': 'CC(=O)Oc1ccccc1C(=O)O',
  'indole': 'c1ccc2[nH]ccc2c1',
  'nitrobenzène': 'O=[N+]([O-])c1ccccc1',
  'acétate de sodium': 'CC(=O)[O-].[Na+]',
  'azote de chaîne': 'CC#CCN(C)C',
  'biotine': 'O=C1N[C@H]2CS[C@@H](CCCCC(=O)O)[C@H]2N1',
  'acide shikimique': 'O[C@@H]1CC(=C[C@@H](O)[C@H]1O)C(=O)O',
  'cocaïne': 'CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC',
  'artémisinine': 'C[C@@H]1CC[C@H]2[C@H](C(=O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C',
  'taxol (noyau)': 'CC1=C2[C@@H](O)C(=O)[C@]3(C)[C@@H](O)C[C@H]4OC[C@@]4(O)[C@H]3[C@H](O)[C@](O)(C[C@@H]1O)C2(C)C',
};

/** Suite de validation publiée : Hanson et al., J. Chem. Inf. Model. 2018, 58, 1755. */
const suite = new URL('../fixtures/compounds_2d.sdf', import.meta.url);
/** Ses fichiers ne sont pas distribués avec le code : sans eux, les tests qui les lisent sont passés. */
export const hasSuite = existsSync(suite);
const sdf = hasSuite ? readFileSync(suite, 'utf8') : '';
const tag = (rec: string, name: string) => rec.match(new RegExp(`> <${name}>\\r?\\n([^\\r\\n]*)`))?.[1]?.trim() ?? '';

export const entries = sdf.split('$$$$').map((r) => r.replace(/^\s*\n/, '')).filter((r) => r.includes('V2000')).map((r) => ({
  id: tag(r, 'STRUCTURE_ID'), units: tag(r, 'STEREOGENIC_UNITS').split(/,\s*/), rules: tag(r, 'SEQUENCE_RULES'),
  expected: tag(r, 'CIP_LABELS').split(/\s+/).filter(Boolean), mol: r,
}));
