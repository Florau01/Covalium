// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import brand from './marque/marque.json' with { type: 'json' };
import pkg from './package.json' with { type: 'json' };
import site from './marque/site.json' with { type: 'json' };
import { headers, policy } from './scripts/entetes.ts';
import { offline } from './scripts/offline.ts';

const csp = (native: boolean): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy(native) }, injectTo: 'head-prepend' }],
  },
});

export default defineConfig(({ mode }) => {
  const native = mode === 'native';
  // Page intégrée ailleurs : l'hébergeur impose sa propre politique et interdit les service workers.
  const hosted = mode === 'hosted';
  // Mise en ligne publique : la loi demande au moins le nom et l'adresse de l'hébergeur.
  if (mode === 'public' && !(site.hebergeur.nom && site.hebergeur.adresse)) throw new Error('marque/site.json : indique d’abord l’hébergeur du site');
  return {
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    { name: 'marque', transformIndexHtml: { order: 'pre' as const, handler: (html: string) => html.replaceAll('%NAME%', brand.name) } },
    ...(hosted ? [] : [csp(native)]),
    ...(native || hosted ? [] : [headers()]),
    ...(native ? [{ name: 'licences', generateBundle() { this.emitFile({ type: 'asset', fileName: 'licences-natif.txt', source: readFileSync('packaging/licences-natif.txt', 'utf8') }); } } satisfies Plugin] : []),
    ...(native || hosted ? [] : [offline(brand.extension, brand.former.extension, {
      name: brand.name, short_name: brand.name, lang: 'fr', id: './', start_url: './', scope: './', display: 'standalone',
      description: 'Dessin moléculaire, 3D et stéréochimie, même hors ligne.',
      background_color: '#ffffff', theme_color: '#ffffff', categories: ['education', 'productivity'],
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }, ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'icon-maskable-192.png', 'favicon.ico', 'logo-clair.svg', 'logo-fonce.svg', 'licences.txt'])]),
  ],
  worker: { format: 'es' },
  build: { outDir: hosted ? 'dist-hosted' : 'dist', target: 'es2022', sourcemap: false, assetsInlineLimit: 0, chunkSizeWarningLimit: 1600 },
  test: { include: ['tests/unit/**/*.test.ts'], setupFiles: ['tests/unit/setup.ts'], testTimeout: 30_000 },
  };
});
