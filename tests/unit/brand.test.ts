// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import brand from '../../marque/marque.json';
import { migrate } from '../../src/app/brand';

const root = new URL('../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');

/** Stockage du navigateur imité, avec une taille maximale. */
function box(start: Record<string, string>, limit = Infinity) {
  const m = new Map(Object.entries(start));
  return { map: m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k); },
    setItem: (k: string, v: string) => { if ([...m].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), k.length + v.length) > limit) throw new Error('plein'); m.set(k, v); } };
}

it('les dessins gardés sous l’ancien nom changent de clé sans se perdre', () => {
  const s = box({ 'paillasse.onglets': 'a', 'paillasse.reglages': 'b', autre: 'c' });
  migrate(s);
  expect(Object.fromEntries(s.map)).toEqual({ 'covalium.onglets': 'a', 'covalium.reglages': 'b', autre: 'c' });
  migrate(s);
  expect(s.map.size).toBe(3);
});
it('une donnée déjà écrite sous le nouveau nom n’est pas écrasée', () => {
  const s = box({ 'paillasse.onglets': 'ancien', 'covalium.onglets': 'nouveau' });
  migrate(s);
  expect(s.getItem('covalium.onglets')).toBe('nouveau');
  expect(s.getItem('paillasse.onglets')).toBe('ancien');
});
it('un stockage presque plein ne perd rien', () => {
  const s = box({ 'paillasse.onglets': 'x'.repeat(50) }, 67);
  migrate(s);
  expect([...s.map.values()]).toEqual(['x'.repeat(50)]);
  const refuses = box({ 'paillasse.onglets': 'travail' });
  const set = refuses.setItem;
  refuses.setItem = (k, v) => { if (k.startsWith('covalium.')) throw new Error('refusé'); set(k, v); };
  migrate(refuses);
  expect(refuses.getItem('paillasse.onglets')).toBe('travail');
});

it('le nom, l’identifiant et la version sont les mêmes partout (sinon : npm run marque)', () => {
  const { version, name } = JSON.parse(read('package.json'));
  const conf = JSON.parse(read('src-tauri/tauri.conf.json'));
  const lock = JSON.parse(read('package-lock.json'));
  expect([conf.productName, conf.identifier, conf.version, conf.app.windows[0].title]).toEqual([brand.name, brand.id, version, brand.name]);
  expect([name, lock.name, lock.version, lock.packages[''].version]).toEqual([brand.extension, brand.extension, version, version]);
  expect(read('src-tauri/Cargo.toml')).toMatch(`name = "${brand.extension}"\nversion = "${version}"`);
  expect(read('src-tauri/Cargo.lock')).toMatch(`name = "${brand.extension}"\nversion = "${version}"`);
  expect(read('README.md')).toMatch(version);
});
/** Le fichier sans son rappel de licence, seul endroit où le nom et l'adresse du projet sont écrits. */
const bare = (t: string) => t.replace(/^.*github\.com\/Florau01\/.*$/m, '');
it('le nom n’est écrit en dur nulle part dans le code', () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  const code = [...files(join(root, 'src')), ...files(join(root, 'src-tauri/src')), join(root, 'index.html'), join(root, 'vite.config.ts')].filter((f) => /\.(tsx?|css|rs|html)$/.test(f));
  for (const f of code) for (const n of [brand.name, brand.former.name, brand.former.id]) expect(bare(readFileSync(f, 'utf8')).includes(n), `${f} : ${n}`).toBe(false);
});
