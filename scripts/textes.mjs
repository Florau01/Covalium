// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Liste les textes français des composants qui n'ont pas encore de traduction. */
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('../src/app/', import.meta.url).pathname;
const en = readFileSync(`${dir}en.ts`, 'utf8');
const known = new Set([...en.matchAll(/'((?:[^'\\]|\\.)+)':\s*'/g)].map((m) => m[1]));
const files = [...readdirSync(`${dir}components`).map((f) => `${dir}components/${f}`), `${dir}App.tsx`, `${dir}state.ts`, `${dir}fields.ts`, `${dir}atoms.ts`, `${dir}../core/atoms.ts`];
for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/'((?:[^'\\\n]|\\.)+)'/g)) {
  const t = m[1];
  if (!known.has(t) && (/[éèêàçùœîôÉÀ’]/.test(t) || /^[A-Z][a-z]+( [a-zé]|$)/.test(t))) console.log(`${f.split('/').pop()} : ${t}`);
}
