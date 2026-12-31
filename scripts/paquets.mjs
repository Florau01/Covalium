// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Écrit la recette d'un paquet Linux à partir du .deb : node scripts/paquets.mjs arch|flatpak fichier.deb dossier
 * Tout vient de `marque/marque.json` et de `package.json` ; rien n'est à changer ici pour une nouvelle version.
 */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [kind, deb, out] = process.argv.slice(2);
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const brand = read('marque/marque.json');
const { version } = read('package.json');
const conf = read('src-tauri/tauri.conf.json');
const bin = brand.extension;
mkdirSync(out, { recursive: true });
cpSync(deb, join(out, 'application.deb'));

if (kind === 'arch') {
  const sum = createHash('sha256').update(readFileSync(deb)).digest('hex');
  writeFileSync(join(out, 'PKGBUILD'), `pkgname=${bin}
pkgver=${version}
pkgrel=1
pkgdesc="${conf.bundle.shortDescription}"
arch=('x86_64' 'aarch64')
license=('GPL-3.0-only')
depends=('webkit2gtk-4.1' 'gtk3')
options=('!strip' '!debug')
source=('application.deb')
noextract=('application.deb')
sha256sums=('${sum}')
package() {
  bsdtar -xf application.deb
  bsdtar -xf data.tar.* -C "$pkgdir"
  chmod -R u=rwX,go=rX "$pkgdir"
}
`);
} else if (kind === 'flatpak') {
  // Aucun accès au réseau ni aux dossiers : l'enregistrement et les liens passent par les portails du système.
  writeFileSync(join(out, `${brand.id}.json`), JSON.stringify({
    id: brand.id,
    runtime: 'org.gnome.Platform',
    'runtime-version': process.env.GNOME ?? '50',
    sdk: 'org.gnome.Sdk',
    command: bin,
    'finish-args': ['--socket=wayland', '--socket=fallback-x11', '--share=ipc', '--device=dri', `--own-name=org.${brand.id.replace(/[.-]/g, '_')}.SingleInstance`],
    modules: [{
      name: bin,
      buildsystem: 'simple',
      sources: [{ type: 'file', path: 'application.deb' }],
      'build-commands': [
        'ar -x application.deb && tar -xf data.tar.*',
        `install -Dm755 usr/bin/${bin} /app/bin/${bin}`,
        `install -Dm644 "usr/share/applications/${brand.name}.desktop" /app/share/applications/${brand.id}.desktop`,
        `sed -i 's/^Icon=.*/Icon=${brand.id}/' /app/share/applications/${brand.id}.desktop`,
        `mkdir -p /app/share/mime/packages && sed 's/<icon name="[^"]*"/<icon name="${brand.id}"/' usr/share/mime/packages/${bin}.xml > /app/share/mime/packages/${brand.id}.xml`,
        `for s in 32x32 48x48 64x64 128x128 256x256@2; do install -Dm644 usr/share/icons/hicolor/$s/apps/${bin}.png /app/share/icons/hicolor/$s/apps/${brand.id}.png; done`,
      ],
    }],
  }, null, 2));
} else throw new Error('arch ou flatpak ?');
