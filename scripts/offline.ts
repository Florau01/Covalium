// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/** Fichiers lus par l'hébergeur, jamais par la page. */
const SERVER = /^(_headers|\.htaccess|vercel\.json|nginx\.conf\.txt)$/;

/**
 * Produit `sw.js` : il met en cache tous les fichiers de l'application à l'installation,
 * puis les sert sans réseau. Une nouvelle version attend la fermeture des onglets ouverts,
 * pour ne jamais mélanger deux versions.
 */
export function offline(prefix: string, former: string, manifest: object, extra: readonly string[]): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest) });
      const hash = createHash('sha256');
      for (const f of Object.values(bundle).sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) {
        hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
      }
      const files = ['./', 'manifest.webmanifest', ...extra, ...Object.keys(bundle).filter((f) => f !== 'index.html' && !SERVER.test(f))];
      const cache = `${prefix}-${hash.digest('hex').slice(0, 16)}`;
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify([...new Set(files)])};
// Le nom d'un fichier d'assets/ dépend de son contenu : la copie déjà téléchargée par la page est la bonne.
addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: f.startsWith('assets/') ? 'default' : 'reload' })))));
});
addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => /^(${prefix}|${former})-/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => clients.claim()));
});
addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === 'navigate' ? './' : request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreVary: true })).then((r) => r ?? fetch(request)));
});
`,
      });
    },
    transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' }],
  };
}
