// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Plugin } from 'vite';

/** Politique de sécurité : aucun script, style ou appel réseau extérieur à l'application. */
export const policy = (native: boolean): string => [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' blob: data:",
  `connect-src 'self'${native ? ' ipc: http://ipc.localhost' : ''}`, "worker-src 'self'", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ');

/** En-têtes de toutes les pages. `frame-ancestors` n'existe que là : une balise ne suffit pas. */
export const HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': `${policy(false)}; frame-ancestors 'none'`,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), microphone=(), midi=(), payment=(), usb=(), clipboard-write=(self), web-share=(self)',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000',
};
const FOREVER = 'public, max-age=31536000, immutable';
const FRESH = 'no-cache';

/** Les mêmes règles pour chaque hébergeur : Netlify et Cloudflare Pages (`_headers`), Apache (`.htaccess`), Vercel et nginx. */
export function headers(): Plugin {
  const list = Object.entries(HEADERS);
  return {
    name: 'entetes', apply: 'build',
    generateBundle() {
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      emit('_headers', `/*\n${list.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n\n${['/', '/index.html', '/sw.js', '/manifest.webmanifest'].map((p) => `${p}\n  Cache-Control: ${FRESH}\n`).join('\n')}\n/assets/*\n  Cache-Control: ${FOREVER}\n`);
      emit('.htaccess', `<IfModule mod_headers.c>\n${list.map(([k, v]) => `  Header always set ${k} "${v}"`).join('\n')}\n  Header set Cache-Control "${FRESH}"\n  <FilesMatch "-[A-Za-z0-9_-]{8}\\.(js|css|json|woff2)$">\n    Header set Cache-Control "${FOREVER}"\n  </FilesMatch>\n</IfModule>\n<IfModule mod_deflate.c>\n  AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript application/json application/manifest+json image/svg+xml text/plain\n</IfModule>\nAddType application/manifest+json .webmanifest\nAddType font/woff2 .woff2\n`);
      emit('vercel.json', JSON.stringify({ headers: [{ source: '/(.*)', headers: [...list, ['Cache-Control', FRESH]].map(([key, value]) => ({ key, value })) }, { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: FOREVER }] }] }, null, 2));
      emit('nginx.conf.txt', `# À placer dans le bloc « server » du site.\n${list.map(([k, v]) => `add_header ${k} "${v}" always;`).join('\n')}\nadd_header Cache-Control "$cache" always;\n# Et dans le bloc « http » :\n# map $uri $cache { default "${FRESH}"; ~^.*/assets/ "${FOREVER}"; }\ngzip on;\ngzip_types text/css text/javascript application/javascript application/json application/manifest+json image/svg+xml text/plain;\n`);
    },
  };
}
