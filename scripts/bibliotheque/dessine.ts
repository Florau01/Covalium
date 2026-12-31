// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Dessine chaque fiche de fiches.json et écrit src/data/bibliotheque.json : npx tsx scripts/bibliotheque/dessine.ts */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type * as Ocl from 'openchemlib';
import { pack } from '../../src/core/pack';
import { createChemistry } from '../../src/worker/chemistry';

const OCL = createRequire(import.meta.url)('openchemlib') as typeof Ocl;
const chem = createChemistry(OCL, async () => '');
interface Fiche { n: string; x: string; t: string; s: string; a?: string[]; c: string; f?: number; e?: number; d?: number }
const list = JSON.parse(readFileSync(new URL('./fiches.json', import.meta.url), 'utf8')) as Fiche[];
const out = list.map(({ s, ...rest }) => {
  const mol = chem.fromSmiles(s);
  return { ...rest, m: pack(mol), i: chem.identity(mol) };
});
const ids = new Set(out.map((o) => o.i));
if (ids.size !== out.length) throw new Error('Deux fiches ont la même structure');
writeFileSync(new URL('../../src/data/bibliotheque.json', import.meta.url), `[\n${out.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
console.log(`${out.length} fiches dessinées`);
