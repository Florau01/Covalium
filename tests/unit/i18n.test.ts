// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { EN } from '../../src/app/en';
import { lang, num, tr, trMessage } from '../../src/app/i18n';
import { PERIODIC } from '../../src/core/periodic';
import { GROUP_FAMILIES, REAGENT_FAMILIES, SOLVENT_FAMILIES } from '../../src/draw/groups';
import { PRESET_KINDS, PRESETS } from '../../src/bench/presets';
import { KINDS } from '../../src/bench/pieces';
import { LIGANDS } from '../../src/core/ligands';
import { PAIRS } from '../../src/core/acidity';
import { AGENTS, FUNCTIONS } from '../../src/core/redox';
import { SHAPES } from '../../src/core/shapes';
import { ORG_EXAMPLES, ORG_LIGANDS } from '../../src/core/electrons';
import { STEPS } from '../../src/core/catalysis';
import { REFERENCES } from '../../src/core/lab';
import brand from '../../marque/marque.json';
import examples from '../../src/data/exemples.json';

const src = new URL('../../src', import.meta.url).pathname;
const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
const code = files(src).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('en.ts')).map((f) => [f, readFileSync(f, 'utf8')] as const);
afterEach(() => { lang.value = 'fr'; });

it('chaque texte passé à tr() a sa traduction', () => {
  for (const [f, t] of code) for (const [, k] of t.matchAll(/\btr\('((?:[^'\\]|\\.)+)'/g)) expect(EN[k], `${f} : ${k}`).toBeTypeOf('string');
  for (const f of [...GROUP_FAMILIES, ...SOLVENT_FAMILIES, ...REAGENT_FAMILIES]) for (const n of [f.kind, ...f.list.map((x) => x.name)]) expect(n.split('|'), n).toHaveLength(2);
  for (const k of [...PRESET_KINDS, ...PRESETS.map((p) => p.name)]) expect(EN[k], k).toBeTypeOf('string');
  for (const p of PRESETS) { const said: string[] = []; p.build((t) => { said.push(t); return t; }); for (const t of said) if (/[a-zà-ÿ]{4}/.test(t)) expect(EN[t], `${p.name} : ${t}`).toBeTypeOf('string'); }
  for (const x of LIGANDS) expect(EN[x.name], x.name).toBeTypeOf('string');
  for (const x of SHAPES) expect(EN[x.name], x.name).toBeTypeOf('string');
  for (const p of PAIRS) for (const k of [p.name, p.reagent]) if (k) expect(EN[k], k).toBeTypeOf('string');
  for (const [, k] of Object.values(FUNCTIONS)) expect(EN[k], k).toBeTypeOf('string');
  for (const a of AGENTS) for (const k of [a.name, a.conditions, a.note]) if (k) expect(EN[k], k).toBeTypeOf('string');
  for (const l of ORG_LIGANDS) for (const k of [l.name, l.note]) if (k) expect(EN[k], k).toBeTypeOf('string');
  for (const e of ORG_EXAMPLES) expect(EN[e.name], e.name).toBeTypeOf('string');
  for (const [k] of Object.values(STEPS)) expect(EN[k], k).toBeTypeOf('string');
  for (const r of REFERENCES) expect(EN[r.long], r.long).toBeTypeOf('string');
  // Libellés passés en propriété aux champs et aux tableaux de points.
  for (const [f, t] of code) if (/components/.test(f)) for (const [, k] of t.matchAll(/(?:NumberField|Data|SubNav) label="([^"]+)"/g)) if (/[a-zà-ÿ]{3}/.test(k)) expect(EN[k], `${f} : ${k}`).toBeTypeOf('string');
  for (const e of examples) for (const k of [e.name, e.why]) expect(EN[k], k).toBeTypeOf('string');
});
it('l’anglais n’a ni la ponctuation ni l’orthographe des nombres du français, et inversement', () => {
  // Les virgules des noms chimiques (1,2-diméthyl…) sont les mêmes partout.
  const locants = /\d+[′″]?(?:,\d+[′″]?)+(?=[-:])/g;
  for (const [fr, raw] of Object.entries(EN)) {
    const en = raw.replace(locants, '');
    expect(en, fr).not.toMatch(/[\s\u00a0\u202f][:;!?](\s|$)|\d[\s\u00a0]%|[«»]|\d,\d(?!\d\d)|’/);
    expect(fr, en).not.toMatch(/[a-zà-ÿ]{2}[:;!?](\s|$)|\d\.\d|\d%|"/i);
  }
});
it('chaque texte de départ d’une pièce de montage est traduit', () => {
  for (const [k, d] of Object.entries(KINDS)) {
    expect(EN[d.name], k).toBeTypeOf('string');
    const t = (d as { text?: { label: string; start: string } }).text;
    if (!t) continue;
    expect(EN[t.label], k).toBeTypeOf('string');
    if (/[éèàê]|\d,\d|[a-z]{3}/.test(t.start)) expect(EN[t.start], `${k} : ${t.start}`).toBeTypeOf('string');
  }
});
it('une clé piégée ne sort pas du dictionnaire', () => {
  lang.value = 'en';
  for (const k of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) { expect(tr(k)).toBe(k); expect(trMessage(k)).toBe(k); }
});
it('les variables sont les mêmes dans les deux langues', () => {
  const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [fr, en] of Object.entries(EN)) expect(vars(en), fr).toEqual(vars(fr));
});
it('chaque message d’erreur ou d’information est traduit', () => {
  lang.value = 'en';
  let n = 0;
  for (const [f, t] of code) {
    const found = [
      ...t.matchAll(/(?:Error|notify)\((['`])((?:(?!\1).)+)\1/g),
      ...(f.endsWith('smiles.ts') ? t.matchAll(/return (['`])([A-ZÉ](?:(?!\1).)+)\1/g) : []),
      ...t.matchAll(/super\((['`])((?:(?!\1).)+)\1/g),
    ].map((m) => m[2]);
    for (const raw of found) {
      // Garde-fous internes, jamais montrés : les montages de départ sont tous construits dans les tests.
      if (/^(Pinces non alignées|Groupe inconnu|Emboîtement impossible|Métal inconnu|Ligand inconnu|Étiquette inconnue|Aucun paramètre pour)/.test(raw)) continue;
      const text = raw.replaceAll('${NAME}', brand.name).replace('${where}', '(caractère 3)').replace('${error}', 'Molfile incomplet').replace(/\$\{[^}]*(?:\{[^}]*\})?[^}]*\}/g, '7');
      expect(trMessage(text), `${f} : ${raw}`).not.toBe(text);
      n++;
    }
  }
  expect(n).toBeGreaterThan(45);
});
it('formats et éléments', () => {
  expect(num(90.078, 2)).toBe('90,08');
  lang.value = 'en';
  expect(num(90.078, 2)).toBe('90.08');
  expect(tr('Cycle à {n} atomes', { n: 6 })).toBe('6-membered ring');
  expect(trMessage('Le presse-papiers ne contient ni SMILES ni Molfile. Parenthèses vides (caractère 4)')).toBe('The clipboard holds neither SMILES nor a Molfile. Empty parentheses (character 4)');
  expect([1, 6, 13, 26, 55, 74, 117].map((z) => PERIODIC[z - 1].english)).toEqual(['hydrogen', 'carbon', 'aluminium', 'iron', 'caesium', 'tungsten', 'tennessine']);
});

it('chaque mécanisme, chaque thème et chaque étape existe dans les deux langues', async () => {
  const kinds = (await import('../../src/data/mecanismes.json')).default as unknown as { kind: string[]; list: { name: string[]; steps: { title: string[] }[] }[] }[];
  const names = kinds.flatMap((k) => k.list.map((x) => x.name[0]));
  for (const a of AGENTS) for (const n of Object.values(a.shows ?? {})) expect(names, n).toContain(n);
  for (const n of ['Modèle de Felkin-Anh', 'Felkin-Anh polaire', 'Modèle de Cram chélaté']) expect(names).toContain(n);
  expect(names.length).toBeGreaterThan(75); expect(new Set(names).size).toBe(names.length);
  for (const t of kinds.flatMap((k) => [k.kind, ...k.list.flatMap((x) => [x.name, ...x.steps.map((s) => s.title)])])) { expect(t).toHaveLength(2); expect(t[0].trim() && t[1].trim()).toBeTruthy(); expect(t[1].replace('Kekulé', ''), t[1]).not.toMatch(/[éèêàçù]|’|«/); }
  const { applyArrows } = await import('../../src/core/mechanism');
  const { readFileSync: read } = await import('node:fs');
  expect(applyArrows).toBeTypeOf('function');
  // Les phrases du moteur sont écrites une seule fois, sous la clé « text ».
  for (const [, , k] of read('src/core/mechanism.ts', 'utf8').matchAll(/(text:|\?|:) '([^'\n]{12,})'/g)) expect(EN[k], k).toBeTypeOf('string');
});
