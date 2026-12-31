// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Applique `marque/` à toute l'application : npm run marque
 * Nom, identifiant, type de fichier et couleur vont dans la configuration native, avec le numéro de version de `package.json`.
 * Les icônes de `marque/logo/` sont le dessin définitif : elles sont copiées telles quelles, jamais redessinées, étirées ni recolorées.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const at = (p) => join(root, p);
const brand = JSON.parse(readFileSync(at('marque/marque.json'), 'utf8'));
const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
const slug = brand.extension;
if (!/^[a-z][a-z0-9]*$/.test(slug) || !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(brand.id) || !/^#[0-9a-f]{6}$/i.test(brand.background)) throw new Error('marque.json : extension, identifiant ou couleur invalide');

// ---------------------------------------------------------------- configuration
const MIME = `application/x-${slug}`;
const DOCUMENT_ICONS = [48, 128, 256];
const edit = (file, change) => { const old = readFileSync(at(file), 'utf8'); const next = change(old); if (next !== old) writeFileSync(at(file), next); };
edit('src-tauri/tauri.conf.json', (t) => {
  const c = JSON.parse(t);
  c.productName = brand.name;
  c.identifier = brand.id;
  c.version = version;
  c.app.windows[0].title = brand.name;
  // Double-clic sur un document : sous Windows et Mac, cette liste suffit ; sous Linux, le type est décrit dans `packaging/linux`.
  c.bundle.fileAssociations = [{
    ext: [slug, brand.former.extension], name: `Document ${brand.name}`, description: `Document ${brand.name}`, role: 'Editor', mimeType: MIME, rank: 'Owner',
    exportedType: { identifier: `${brand.id}.document`, conformsTo: ['public.data', 'public.content'] },
  }];
  const linux = Object.fromEntries([[`/usr/share/mime/packages/${slug}.xml`, `../packaging/linux/${slug}.xml`], ...DOCUMENT_ICONS.map((n) => [`/usr/share/icons/hicolor/${n}x${n}/mimetypes/${MIME.replace('/', '-')}.png`, `icons/${n}x${n}.png`])]);
  c.bundle.linux = { deb: { files: linux }, rpm: { files: linux }, appimage: { files: linux } };
  return `${JSON.stringify(c, null, 2)}\n`;
});
const cargo = readFileSync(at('src-tauri/Cargo.toml'), 'utf8').match(/^name = "([^"]+)"/m)[1];
edit('src-tauri/Cargo.toml', (t) => t.replace(/^name = "[^"]+"\nversion = "[^"]+"/m, `name = "${slug}"\nversion = "${version}"`));
edit('src-tauri/Cargo.lock', (t) => t.replace(new RegExp(`name = "${cargo}"\\nversion = "[^"]+"`), `name = "${slug}"\nversion = "${version}"`));
edit('package.json', (t) => t.replace(/"name": "[^"]+"/, `"name": "${slug}"`));
edit('package-lock.json', (t) => { const l = JSON.parse(t); l.name = slug; l.packages[''].name = slug; l.version = version; l.packages[''].version = version; return `${JSON.stringify(l, null, 2)}\n`; });

// Type de fichier pour les bureaux Linux. Le contenu est du JSON ; l'extension et le début du fichier le distinguent.
mkdirSync(at('packaging/linux'), { recursive: true });
writeFileSync(at(`packaging/linux/${slug}.xml`), `<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="${MIME}">
    <comment>Document ${brand.name}</comment>
    <comment xml:lang="en">${brand.name} document</comment>
    <sub-class-of type="application/json"/>
    <icon name="${MIME.replace('/', '-')}"/>
    <magic priority="60">
      <match type="string" offset="0" value='{"format":"${slug}"'/>
      <match type="string" offset="0" value='{"format":"${brand.former.extension}"'/>
    </magic>
    <glob pattern="*.${slug}" weight="60"/>
    <glob pattern="*.${brand.former.extension}" weight="60"/>
  </mime-type>
</mime-info>
`);

// ---------------------------------------------------------------- icônes
const logo = (p) => at(`marque/logo/${p}`);
/** Images d'un fichier .ico, par largeur : les tailles de 16 et 24 px y ont leur propre dessin, sans la formule. */
const ico = (file) => {
  const d = readFileSync(logo(file));
  return new Map(Array.from({ length: d.readUInt16LE(4) }, (_, i) => {
    const o = 6 + 16 * i;
    const data = d.subarray(d.readUInt32LE(o + 12), d.readUInt32LE(o + 12) + d.readUInt32LE(o + 8));
    if (data.readUInt32BE(0) !== 0x89504e47) throw new Error(`${file} : les images doivent être des PNG`);
    return [d[o] || 256, data];
  }));
};
const sizes = ico('icones/ordinateur/covalium.ico');
rmSync(at('src-tauri/icons'), { recursive: true, force: true });
mkdirSync(at('src-tauri/icons'), { recursive: true });
for (const n of [16, 24, 32, 48, 64, 128, 256]) writeFileSync(at(`src-tauri/icons/${n}x${n}.png`), sizes.get(n));
writeFileSync(at('src-tauri/icons/128x128@2x.png'), sizes.get(256));
cpSync(logo('icones/web/icon-512.png'), at('src-tauri/icons/icon.png'));
cpSync(logo('icones/ordinateur/covalium.ico'), at('src-tauri/icons/icon.ico'));
cpSync(logo('icones/ordinateur/covalium.icns'), at('src-tauri/icons/icon.icns'));
cpSync(logo('icones/android/res'), at('src-tauri/icons/android'), { recursive: true });
for (const [from, to] of [
  ['icones/web/favicon.svg', 'icon.svg'], ['icones/web/favicon.ico', 'favicon.ico'], ['icones/web/apple-touch-icon.png', 'icon-180.png'], ['icones/web/icon-192.png', 'icon-192.png'], ['icones/web/icon-512.png', 'icon-512.png'],
  ['icones/web/icon-maskable-192.png', 'icon-maskable-192.png'], ['icones/web/icon-maskable-512.png', 'icon-maskable.png'],
  ['covalium-transparent-pour-fond-clair.svg', 'logo-clair.svg'], ['covalium-transparent-pour-fond-fonce.svg', 'logo-fonce.svg'],
]) cpSync(logo(from), at(`public/${to}`));
console.log(`${brand.name} : configuration et icônes à jour`);
