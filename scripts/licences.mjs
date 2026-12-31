// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Rassemble les licences de tout ce que l'application contient : npm run licences
 * `public/licences.txt` : ce que contient la page. `packaging/licences-natif.txt` : ce que l'application installée ajoute.
 * Une licence inconnue ou incompatible arrête la commande.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const FINE = /^(MIT|MIT-0|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|Zlib|OFL-1\.1|Unicode-3\.0|Unicode-DFS-2016|MPL-2\.0|CC0-1\.0|Unlicense|BSL-1\.0|0BSD|CDLA-Permissive-2\.0|LLVM-exception)$/;
const allowed = (l) => l.replace(/\//g, ' OR ').split(/\s+OR\s+/).some((part) => part.replace(/[()]/g, ' ').split(/\s+(?:AND|WITH)\s+/).every((x) => FINE.test(x.trim())));
/** Entre plusieurs licences au choix, la MIT est retenue : elle suffit et elle est courte. */
const chosen = (list) => { const mit = list.filter((f) => /mit/i.test(f)); return mit.length ? [...mit, ...list.filter((f) => /^(notice|copyright)/i.test(f))] : list; };
const texts = (dir) => chosen((existsSync(dir) ? readdirSync(dir) : []).filter((f) => /^(licen[cs]e|copying|notice|copyright|ofl)/i.test(f) && !/\.(rs|js|json|html)$/.test(f)).sort()).map((f) => { try { return readFileSync(join(dir, f), 'utf8'); } catch { return ''; } }).filter((t) => t.length > 40);
/** Les textes identiques, à la mise en page près, ne sont écrits qu'une fois. */
function write(file, title, list) {
  const groups = new Map();
  for (const x of list) {
    if (!allowed(x.license)) throw new Error(`${x.name} : licence à vérifier, ${x.license}`);
    const text = x.texts.map((t) => t.replace(/\r/g, '').trim()).join('\n\n') || `Licence : ${x.license}. Le paquet ne contient pas le texte ; il est celui publié par spdx.org.`;
    const key = text.replace(/\s+/g, ' ');
    if (!groups.has(key)) groups.set(key, { names: [], text });
    groups.get(key).names.push(`${x.name} ${x.version} (${x.license})`);
  }
  const body = [...groups.values()].sort((a, b) => b.names.length - a.names.length || (a.names[0] < b.names[0] ? -1 : 1)).map((g) => `${'='.repeat(78)}\n${g.names.join('\n')}\n${'-'.repeat(78)}\n${g.text}\n`).join('\n');
  writeFileSync(join(root, file), `${title}\n\n${body}`);
  console.log(file, list.length, 'composants,', groups.size, 'textes,', Math.round(body.length / 1024), 'Ko');
}

const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages;
const npm = [];
const walk = (name) => {
  const at = `node_modules/${name}`;
  if (npm.some((x) => x.name === name)) return;
  const p = JSON.parse(readFileSync(join(root, at, 'package.json'), 'utf8'));
  npm.push({ name, version: p.version, license: lock[at].license ?? p.license, texts: texts(join(root, at)) });
  for (const d of Object.keys(p.dependencies ?? {})) walk(d);
};
for (const d of Object.keys(lock[''].dependencies)) walk(d);
const own = (name, version, license, file) => npm.push({ name, version, license, texts: [readFileSync(join(root, 'packaging/licences', file), 'utf8')] });
own('Pictogrammes Lucide', '', 'ISC', 'lucide.txt');
own('Liberation Sans (quelques signes des PDF)', '', 'OFL-1.1', 'liberation.txt');
write('public/licences.txt', 'Bibliothèques, polices et pictogrammes contenus dans la page\nLibraries, fonts and icons included in the page', npm);

const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--manifest-path', join(root, 'src-tauri/Cargo.toml')], { maxBuffer: 2e8 }));
const byId = new Map(meta.packages.map((p) => [p.id, p]));
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const seen = new Set();
const visit = (id) => {
  if (seen.has(id)) return;
  seen.add(id);
  // Les outils de compilation et de test ne sont pas dans le programme.
  for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) visit(d.pkg);
};
visit(meta.resolve.root);
const crates = [...seen].map((id) => byId.get(id)).filter((p) => p.source).map((p) => ({ name: p.name, version: p.version, license: p.license ?? '?', texts: texts(dirname(p.manifest_path)) }));
write('packaging/licences-natif.txt', 'Bibliothèques Rust contenues dans l’application installée\nRust libraries included in the installed app', crates.sort((a, b) => (a.name < b.name ? -1 : 1)));
