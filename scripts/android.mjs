// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Adapte le projet Android que « npx tauri android init » vient de créer : node scripts/android.mjs
 * Retire l'accès à Internet et tout ce qui ne sert pas, pose les icônes, les couleurs et la signature.
 * Chaque remplacement est vérifié : si le modèle de Tauri change, la fabrication s'arrête au lieu de sauter une protection.
 */
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const at = (p) => join(root, p);
const gen = (p) => at(`src-tauri/gen/android/${p}`);
const brand = JSON.parse(readFileSync(at('marque/marque.json'), 'utf8'));
const edit = (file, ...changes) => {
  let t = readFileSync(gen(file), 'utf8');
  for (const [from, to] of changes) {
    const next = t.replace(from, to);
    if (next === t) throw new Error(`${file} : introuvable, ${from}`);
    t = next;
  }
  writeFileSync(gen(file), t);
};

// L'application n'a besoin d'aucune permission. « remove » l'emporte aussi sur ce qu'une bibliothèque demanderait.
edit('app/src/main/AndroidManifest.xml',
  ['<manifest xmlns:android="http://schemas.android.com/apk/res/android">', '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">'],
  ['<uses-permission android:name="android.permission.INTERNET" />', '<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" tools:node="remove" />'],
  [/\s*<!-- AndroidTV support -->\s*<uses-feature[^>]*>/, ''],
  [/\s*<!-- AndroidTV support -->\s*<category[^>]*>/, ''],
  [/\s*<provider[\s\S]*?<\/provider>/, ''],
  ['android:icon="@mipmap/ic_launcher"', 'android:icon="@mipmap/ic_launcher"\n        android:roundIcon="@mipmap/ic_launcher_round"'],
  // « Ouvrir avec » : l'extension quand le gestionnaire de fichiers la montre dans l'adresse, sinon le type « inconnu » qu'Android donne à nos documents.
  [/(<category android:name="android\.intent\.category\.LAUNCHER" \/>\s*<\/intent-filter>)/, `$1
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="content" android:host="*" android:mimeType="*/*" />
${[brand.extension, brand.former.extension].flatMap((e) => ['', '\\\\..*', '\\\\..*\\\\..*'].map((dots) => `                <data android:pathPattern=".*${dots}\\\\.${e}" />`)).join('\n')}
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="content" android:mimeType="application/octet-stream" />
                <data android:mimeType="application/x-${brand.extension}" />
            </intent-filter>`]);
rmSync(gen('app/src/main/res/xml/file_paths.xml'));

for (const [folder, color] of [['values', '#f0f4f3'], ['values-night', '#1a2a32']]) {
  edit(`app/src/main/res/${folder}/themes.xml`, [/<!-- Customize your theme here. -->/, `<item name="android:windowBackground">${color}</item>`]);
}
const code = `app/src/main/java/${brand.id.replaceAll('.', '/')}`;
readFileSync(gen(`${code}/MainActivity.kt`));
for (const f of ['MainActivity.kt', 'Fichiers.kt']) writeFileSync(gen(`${code}/${f}`), readFileSync(at(`packaging/android/${f}`), 'utf8').replace('IDENTIFIANT', brand.id));
for (const f of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) rmSync(gen(`app/src/main/res/${f}`));
cpSync(at('src-tauri/icons/android'), gen('app/src/main/res'), { recursive: true });

// Signature : seulement si keystore.properties existe. Sans lui, l'APK sort non signé et se signe ensuite.
edit('app/build.gradle.kts',
  ['    buildTypes {', `    signingConfigs {
        create("release") {
            val file = rootProject.file("keystore.properties")
            if (file.exists()) {
                val key = Properties().apply { file.inputStream().use { load(it) } }
                keyAlias = key.getProperty("keyAlias")
                keyPassword = key.getProperty("password")
                storeFile = file(key.getProperty("storeFile"))
                storePassword = key.getProperty("password")
            }
        }
    }
    buildTypes {`],
  ['        getByName("release") {', `        getByName("release") {
            if (rootProject.file("keystore.properties").exists()) signingConfig = signingConfigs.getByName("release")`]);
console.log('Projet Android prêt');
