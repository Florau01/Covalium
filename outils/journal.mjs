// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Écrit des images dans le journal de GitHub, relisibles avec outils/journal-lire.mjs : node outils/journal.mjs dossier [largeur=900] */
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const [folder, width = '900'] = process.argv.slice(2);
let list = []; try { list = readdirSync(folder).filter((f) => /\.(png|jpe?g)$/.test(f)); } catch { /* Rien n'a été photographié. */ }
// La réduction se fait dans le navigateur déjà installé pour les tests, ou dans celui du système.
const browser = await chromium.launch(process.env.NAVIGATEUR ? { channel: process.env.NAVIGATEUR } : {});
const page = await browser.newPage();
for (const f of list) {
  const url = `data:image/${extname(f) === '.png' ? 'png' : 'jpeg'};base64,${readFileSync(join(folder, f)).toString('base64')}`;
  const small = await page.evaluate(async ([u, w]) => {
    const i = new Image(); i.src = u; await i.decode();
    const k = Math.min(1, w / Math.max(i.width, i.height)); const c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k;
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.72).split(',')[1];
  }, [url, Number(width)]).catch(() => null);
  if (!small) { console.log(`IMAGE ILLISIBLE ${f}`); continue; }
  console.log(`IMAGE ${f}`); for (let i = 0; i < small.length; i += 4000) console.log(`| ${small.slice(i, i + 4000)}`);
}
await browser.close();
