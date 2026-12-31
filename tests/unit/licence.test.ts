// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = new URL('../..', import.meta.url).pathname;
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const files = (d: string): string[] => readdirSync(join(root, d)).filter((f) => !/^(node_modules|dist.*|target|gen|\.git)$/.test(f)).flatMap((f) => { const p = join(d, f); return statSync(join(root, p)).isDirectory() ? files(p) : [p]; });

it('le texte de la GPL v3 est complet et non modifié', () => {
  expect(createHash('sha256').update(readFileSync(join(root, 'LICENSE'))).digest('hex')).toBe('3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986');
});
it('chaque fichier source rappelle la licence, l’auteur et l’adresse du projet', () => {
  const list = files('.').filter((f) => /\.(tsx?|mjs|rs|kt|css|py)$/.test(f));
  expect(list.length).toBeGreaterThan(150);
  for (const f of list) expect(read(f).slice(0, 400), f).toMatch(/SPDX-License-Identifier: GPL-3\.0-only\n.*Florentin RAUTU.*github\.com\/Florau01\/Covalium/);
});
it('la mention à garder et la licence sont les mêmes partout', () => {
  for (const f of ['MENTIONS.md', 'README.md']) { expect(read(f), f).toContain('Basé sur Covalium, créé par Florentin RAUTU'); expect(read(f), f).toContain('https://github.com/Florau01/Covalium'); }
  expect(read('README.md')).toContain('Conçu et testé par Florentin RAUTU, développé avec l\'aide d\'une IA. L\'application, elle, n\'utilise aucune IA.');
  expect([JSON.parse(read('package.json')).license, JSON.parse(read('src-tauri/tauri.conf.json')).bundle.license]).toEqual(['GPL-3.0-only', 'GPL-3.0-only']);
  expect(read('src-tauri/Cargo.toml')).toContain('license = "GPL-3.0-only"');
  expect(read('scripts/paquets.mjs')).toContain("license=('GPL-3.0-only')");
  expect(read('CITATION.cff')).toContain(`version: ${JSON.parse(read('package.json')).version}`);
});
it('les fichiers ajoutés aux paquets Linux ont un chemin absolu : le format rpm refuse les autres', () => {
  const { linux } = JSON.parse(read('src-tauri/tauri.conf.json')).bundle as { linux: Record<string, { files: Record<string, string> }> };
  for (const [kind, { files: list }] of Object.entries(linux)) for (const path of Object.keys(list)) expect(path, kind).toMatch(/^\/usr\/share\//);
});
