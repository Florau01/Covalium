// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Tests d'interface sur la version compilée : node tests/e2e/run.mjs [dossier de captures]
 * MOTEUR=firefox ou webkit change de navigateur ; BARRES=1 montre les barres de défilement, comme sous Windows ; PART=1/3 n'en lance qu'un tiers ; ONLY="partie du nom" n'en lance qu'un.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const root = new URL('../../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
// Les en-têtes de sécurité prévus pour l'hébergeur s'appliquent aussi pendant les tests.
const HEADERS = Object.fromEntries(readFileSync(join(root, '_headers'), 'utf8').split('\n\n')[0].split('\n').slice(1).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
// Playwright perd parfois la main sur Firefox quand cet en-tête lui fait changer de processus.
if (process.env.MOTEUR === 'firefox') delete HEADERS['Cross-Origin-Opener-Policy'];
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/app\//, '');
  try {
    const file = join(root, path === '' || path === '/' ? 'index.html' : path);
    assert(file.startsWith(root));
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
// Servie depuis un sous-dossier, comme sur GitHub Pages.
const base = `http://127.0.0.1:${server.address().port}/app/`;
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

const engine = process.env.MOTEUR ?? 'chromium';
const env = { ...process.env, LC_ALL: 'C.UTF-8' };
const browser = await (engine === 'firefox' ? firefox.launch({ env, headless: !process.env.DISPLAY, firefoxUserPrefs: { 'webgl.force-enabled': true } }) : engine === 'webkit' ? webkit.launch({ env }) : chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'], env, ...(process.env.BARRES ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}) }));
const folder = process.argv[2];
// Une capture ajoute une feuille de style à la page, ce que WebKit signale comme une faute : ailleurs que dans Chromium, seuls les échecs sont photographiés.
const shots = engine === 'chromium' ? folder : undefined;
// Rechargement pendant un téléchargement : WebKit le note comme une erreur, sans conséquence.
const harmless = engine === 'webkit' ? /due to access control checks/ : /^$/;
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number);
let rank = 0;
let passed = 0;
const failed = [];

async function test(name, options, fn) {
  const only = process.env.ONLY;
  if (only && !name.includes(only)) return;
  if (rank++ % parts !== part - 1) return;
  // Presse-papiers et gestes à plusieurs doigts ne se simulent que dans Chromium.
  const { chromiumOnly, ...rest } = options;
  if (engine !== 'chromium' && (chromiumOnly || rest.permissions)) { console.log(`  – ${name} (Chromium seulement)`); return; }
  const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true, ...rest });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`exception : ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !harmless.test(m.text()) && !(page.shooting && /style-src/.test(m.text()))) problems.push(`console : ${m.text()}`); });
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(base)) problems.push(`requête externe : ${r.url()}`); });
  // Une mesure de taille qui en relance une autre : WebKit seul la signale à Playwright, les autres navigateurs la taisent.
  await page.addInitScript(() => addEventListener('error', (e) => { if (/ResizeObserver/.test(e.message)) console.error(e.message); }));
  try {
    await page.goto(base);
    await page.waitForSelector('.canvas svg');
    await fn(page, context);
    if (!page.expected) assert.deepEqual(problems, []);
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`  × ${name}\n    ${String(e.message).split('\n').slice(0, 12).join('\n    ')}`);
    if (folder) await page.screenshot({ path: `${folder}/echec-${failed.length}.png` });
  }
  await context.close();
}
if (folder) await mkdir(folder, { recursive: true });

// ---------------------------------------------------------------- aides
const formula = (p) => p.locator('.formula').innerText();
const waitFormula = (p, f) => p.waitForFunction((x) => document.querySelector('.formula')?.textContent === x, f, { timeout: 8000 }).catch(async () => assert.equal(await formula(p).catch(() => '(vide)'), f));
const smiles = async (p, s) => {
  if (!(await p.locator('#smiles').isVisible())) await p.click('.tabs >> text=Analyse');
  await p.fill('#smiles', s);
  await p.keyboard.press('Enter');
};
const verdict = (p) => p.locator('.verdict strong').innerText();
const waitVerdict = (p, v) => p.waitForFunction((x) => document.querySelector('.verdict strong')?.textContent === x, v, { timeout: 8000 });
const model = (p) => p.waitForFunction(() => document.querySelector('.stage canvas') && !document.querySelector('.busy') && !document.querySelector('.cover'), null, { timeout: 20000 });
const tool = (p, name) => p.click(`.rail [aria-label="${name}"]`);
const canvas = async (p) => { const b = await p.locator('.canvas').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const inkTexts = (p) => p.locator('.ink text').allTextContents().then((t) => t.join(''));
/** Position à l'écran de l'atome portant ce rang, lue dans le document enregistré. */
const saved = (p) => p.evaluate(() => new Promise((ok) => setTimeout(() => ok(((d) => d.docs[d.active])(JSON.parse(localStorage.getItem('covalium.onglets')))), 500)));
const atomAt = async (p, i) => {
  const doc = await saved(p);
  const t = await p.locator('.canvas > svg > g').getAttribute('transform');
  const [x, y, k] = t.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
  const b = await p.locator('.canvas').boundingBox();
  const a = doc.molecule.atoms[i];
  return { x: b.x + x + a.x * 44 * k, y: b.y + y - a.y * 44 * k };
};
/** Change un réglage, comme s'il avait été choisi à une visite précédente. */
const prefer = async (p, x) => { await p.evaluate((v) => localStorage.setItem('covalium.reglages', JSON.stringify({ ...JSON.parse(localStorage.getItem('covalium.reglages') ?? '{}'), ...v })), x); await p.reload(); await p.waitForSelector('.canvas svg'); };
const openAll = (p) => p.evaluate(() => { for (const d of document.querySelectorAll('.work details')) d.open = true; });
/** Change d'espace ; il n'est téléchargé qu'à sa première ouverture. */
const go = async (p, name) => { await p.click(`.spaces >> text=${name}`); await p.waitForSelector('.app > main:not(.waiting)'); };
/** Ajoute une ligne au tableau de réactifs par la recherche. */
const reagent = async (p, label, text) => {
  await p.fill(`.combo input[placeholder="${label}"]`, text);
  await p.waitForSelector('.combo li');
  await p.waitForTimeout(150);
  await p.keyboard.press('Enter');
  await p.waitForSelector('.combo li', { state: 'detached' });
};
const cell = (p, row, column) => p.locator(`.line[aria-label="${row}"]`).getByLabel(column, { exact: true });
const aspirin = async (p) => {
  await go(p, 'Réactifs');
  await reagent(p, 'Ajouter un réactif', 'acide salicylique');
  await reagent(p, 'Ajouter un réactif', 'anhydride acétique');
  await reagent(p, 'Ajouter un catalyseur', 'acide sulfurique');
  await reagent(p, 'Ajouter un produit', 'aspirine');
  await reagent(p, 'Ajouter un produit', 'acide acétique');
  await cell(p, 'acide salicylique', 'Masse (g)').fill('5,00');
  await cell(p, 'anhydride acétique', 'Volume (mL)').fill('7');
  await cell(p, 'aspirine', 'Masse obtenue (g)').fill('5,2');
};
const setup = async (p, name) => {
  await go(p, 'Montage');
  if (await p.locator('.tabs').isVisible()) await p.click('.tabs >> text=Réglages');
  await p.click(`.setups >> text=${name}`);
  await p.waitForSelector('.bench [data-piece]', { state: 'attached' });
  await p.waitForTimeout(100);
};
const pieceAt = async (p, kind, fy = 0.5, i = 0) => { const b = await p.locator(`.bench [data-kind="${kind}"]`).nth(i).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height * fy }; };
const download = async (p, click) => {
  const [d] = await Promise.all([p.waitForEvent('download'), click()]);
  return { name: d.suggestedFilename(), data: await readFile(await d.path()) };
};

console.log('Interface');
await test('dessine l’éthanol au clic, annule, rétablit', {}, async (p) => {
  const c = await canvas(p);
  await p.mouse.click(c.x, c.y);
  await waitFormula(p, 'C2H6');
  const end = await atomAt(p, 1);
  await p.mouse.click(end.x, end.y);
  await waitFormula(p, 'C3H8');
  await tool(p, 'Atome O');
  const last = await atomAt(p, 2);
  await p.mouse.click(last.x, last.y);
  await waitFormula(p, 'C2H6O');
  await p.keyboard.press('Control+z');
  await waitFormula(p, 'C3H8');
  await p.keyboard.press('Control+Shift+z');
  await waitFormula(p, 'C2H6O');
  assert.equal(await inkTexts(p), 'OH');
});
await test('tire une liaison, l’aimante à 15°, referme un cycle', {}, async (p) => {
  const c = await canvas(p);
  await p.mouse.move(c.x, c.y);
  await p.mouse.down();
  await p.mouse.move(c.x + 60, c.y - 3, { steps: 5 });
  await p.mouse.up();
  const d = await saved(p);
  const [a, b] = d.molecule.atoms;
  assert.ok(Math.abs(b.y - a.y) < 1e-6 && Math.abs(b.x - a.x - 1) < 1e-6);
  await tool(p, 'Benzène');
  await p.mouse.click(c.x + 22, c.y);
  await waitFormula(p, 'C6H6');
});
await test('raccourcis clavier sur l’atome survolé', {}, async (p) => {
  await smiles(p, 'CCC');
  await waitFormula(p, 'C3H8');
  const a = await atomAt(p, 0);
  await p.mouse.move(a.x, a.y);
  await p.keyboard.press('n');
  await waitFormula(p, 'C2H7N');
  await p.keyboard.press('+');
  await waitFormula(p, 'C2H8N+');
  await p.keyboard.press('l');
  await p.mouse.move(5, 5);
  await p.keyboard.press('b');
  assert.equal(await p.locator('.rail [aria-label="Atome Br"]').getAttribute('aria-pressed'), 'true');
});
await test('coin plein : R ; miroir : S ; retourner : inchangé', {}, async (p) => {
  await smiles(p, 'CC(O)C(=O)O');
  await p.waitForSelector('.warn');
  await p.waitForTimeout(100);
  await tool(p, 'Coin plein, vers l’avant');
  const [c, o] = [await atomAt(p, 1), await atomAt(p, 2)];
  await p.mouse.click((c.x + o.x) / 2, (c.y + o.y) / 2);
  await p.waitForSelector('.verdict');
  const first = await verdict(p);
  assert.match(first, /^[RS]$/);
  await p.click('.dock >> text=Miroir');
  await waitVerdict(p, first === 'R' ? 'S' : 'R');
  await p.click('.dock >> text=Retourner');
  await p.waitForTimeout(400);
  assert.equal(await verdict(p), first === 'R' ? 'S' : 'R');
});
await test('cliquer sur « ? » donne un relief, que l’on peut annuler', {}, async (p) => {
  await smiles(p, 'CC([C@H](C[C@@H](Br)C)C)C1=CC=CC=C1');
  await p.waitForSelector('.mark.open.TH');
  assert.equal(await p.locator('.site').count(), 2);
  await p.click('.mark.open.TH');
  await p.waitForFunction(() => document.querySelectorAll('.site').length === 3);
  assert.equal(await p.locator('.mark.open').count(), 0);
  await p.keyboard.press('Control+z');
  await p.waitForSelector('.mark.open.TH');
});
await test('un benzène posé en bout de chaîne fait 120° avec la liaison', {}, async (p) => {
  await smiles(p, 'CCC');
  await waitFormula(p, 'C3H8');
  await tool(p, 'Benzène');
  const e = await atomAt(p, 2);
  await p.mouse.click(e.x, e.y);
  await waitFormula(p, 'C8H10');
  const { atoms, bonds } = (await saved(p)).molecule;
  const c = atoms[2];
  const dir = bonds.filter((b) => b.a === c.id || b.b === c.id).map((b) => atoms.find((a) => a.id === (b.a === c.id ? b.b : b.a))).map((a) => Math.atan2(a.y - c.y, a.x - c.x)).sort((x, y) => x - y);
  assert.equal(dir.length, 3);
  dir.forEach((d, i) => assert.ok(Math.abs(((dir[(i + 1) % 3] - d + 2 * Math.PI) % (2 * Math.PI)) - (2 * Math.PI) / 3) < 0.02));
});
await test('le schéma d’explication suit le couple choisi et s’allume sur le dessin', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await waitVerdict(p, 'R');
  await p.click('.pairs button >> nth=1');
  assert.match(await p.locator('.duel figcaption').innerText(), /sphère 2 : O \(Z = 8\) passe avant H \(Z = 1\)/);
  assert.equal(await p.locator('.duel .atom').count(), 8);
  assert.equal(await p.locator('circle.trail').count(), 4);
});
await test('la flèche 3D tourne dans le sens annoncé par R ou S', {}, async (p) => {
  for (const [s, v] of [['C[C@@H](O)C(=O)O', 'R'], ['C[C@H](O)C(=O)O', 'S'], ['C[S@](=O)CC', 'S'], ['C[C@@]12CCC[C@H]1CCC2=O', null], ['F[C@](Cl)(Br)I', null]]) {
    await smiles(p, s);
    await p.waitForSelector('.verdict');
    if (v) await waitVerdict(p, v);
    await p.waitForTimeout(600);
    await model(p);
    const n = await p.locator('.site').count();
    for (let i = 0; i < n; i++) {
      await p.locator('.site').nth(i).click();
      const sense = () => p.locator('.sense').getAttribute('data-sense');
      let seen = null;
      for (let t = 0; t < 20 && !(seen && seen === (await sense())); t++) {
        seen = await sense();
        await p.waitForTimeout(250);
      }
      const d = await verdict(p);
      assert.equal(seen, d === 'R' ? 'horaire' : 'antihoraire', `${s} centre ${i} (${d})`);
    }
  }
});
await test('viser avant la fin du calcul 3D : la vue s’oriente dès que le modèle est prêt', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await p.waitForSelector('.explain .secondary');
  await p.click('.explain .secondary');
  await p.waitForSelector('.sense[data-sense="horaire"]', { timeout: 15000 });
});
await test('le nom arrive avec l’analyse : « Voir en 3D » ne bouge pas après son apparition', {}, async (p) => {
  await smiles(p, 'CC(=O)O');
  await p.waitForFunction(() => document.querySelector('.analysis h2')?.textContent.includes('acétique'), null, { timeout: 15000 });
  await p.evaluate(() => { const seen = (window.vus = new Set()); const look = () => { const b = document.querySelector('.explain .secondary'); if (b) seen.add(Math.round(b.getBoundingClientRect().top)); requestAnimationFrame(look); }; look(); });
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await p.waitForFunction(() => document.querySelector('.analysis h2')?.textContent.includes('lactique'), null, { timeout: 15000 });
  await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => window.vus.size), 1);
});
await test('survoler le modèle 3D désigne l’atome sur le dessin', {}, async (p) => {
  await smiles(p, 'O');
  await waitFormula(p, 'H2O');
  await p.waitForTimeout(500);
  await model(p);
  const b = await p.locator('.stage').boundingBox();
  let found = false;
  for (let dy = -30; dy <= 30 && !found; dy += 10) {
    for (let dx = -30; dx <= 30 && !found; dx += 10) {
      await p.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy);
      found = (await p.locator('circle.peer').count()) === 1;
    }
  }
  assert.ok(found);
});
await test('sélectionne au lasso, déplace, duplique, efface', {}, async (p) => {
  await prefer(p, { select: 'lasso' });
  await smiles(p, 'c1ccccc1');
  await waitFormula(p, 'C6H6');
  await p.keyboard.press('Escape');
  await p.locator('.canvas').focus().catch(() => {});
  await tool(p, 'Sélectionner et déplacer');
  const c = await canvas(p);
  await p.mouse.move(c.x - 150, c.y - 150);
  await p.mouse.down();
  for (const [x, y] of [[150, -150], [150, 150], [-150, 150], [-150, -140]]) await p.mouse.move(c.x + x, c.y + y, { steps: 6 });
  await p.mouse.up();
  assert.equal(await p.locator('circle.sel').count(), 6);
  await p.keyboard.press('Control+d');
  await waitFormula(p, 'C12H12');
  await p.keyboard.press('Delete');
  await waitFormula(p, 'C6H6');
});
await test('copie et colle entre dessins, et colle un SMILES', { permissions: ['clipboard-read', 'clipboard-write'] }, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.locator('.top h1').click();
  await p.keyboard.press('Control+c');
  await p.keyboard.press('Control+v');
  await waitFormula(p, 'C4H12O2');
  await p.evaluate(() => navigator.clipboard.writeText('c1ccccc1'));
  await p.keyboard.press('Control+v');
  await waitFormula(p, 'C10H18O2');
  await p.evaluate(() => navigator.clipboard.writeText('bonjour <b>'));
  await p.keyboard.press('Control+v');
  await p.waitForSelector('.notices .error');
});
await test('explique une erreur de SMILES sans perdre le dessin', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await smiles(p, 'C1CC(');
  await p.waitForSelector('.notices .error');
  assert.match(await p.locator('.notices').innerText(), /parenthèse/);
  assert.equal(await formula(p), 'C2H6O');
});
await test('signale une valence impossible', {}, async (p) => {
  await smiles(p, 'CC(C)(C)C');
  await waitFormula(p, 'C5H12');
  const a = await atomAt(p, 1);
  await p.mouse.move(a.x, a.y);
  await p.keyboard.press('o');
  await p.waitForSelector('circle.bad');
  await p.waitForFunction(() => /valence/.test(document.querySelector('.cover')?.textContent ?? ''), null, { timeout: 8000 });
});

console.log('Onglets et réglages');
const names = (p) => p.locator('.docu').evaluateAll((l) => l.map((d) => d.querySelector('input')?.value ?? d.querySelector('.name').textContent));
await test('chaque dessin a son onglet, avec son propre historique', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.fill('.doc', 'Éthanol');
  await p.keyboard.press('Enter');
  await p.click('[aria-label="Nouveau dessin"]');
  await p.waitForSelector('.invite');
  await smiles(p, 'c1ccccc1');
  await waitFormula(p, 'C6H6');
  await p.click('[aria-label="Afficher Éthanol"]');
  await waitFormula(p, 'C2H6O');
  await p.locator('.top h1').click();
  await p.keyboard.press('Control+z');
  await p.waitForSelector('.invite');
  await p.keyboard.press('Control+y');
  await waitFormula(p, 'C2H6O');
  assert.deepEqual(await names(p), ['Éthanol', 'Sans titre']);
  await p.waitForTimeout(600);
  await p.reload();
  await waitFormula(p, 'C2H6O');
  assert.deepEqual(await names(p), ['Éthanol', 'Sans titre']);
  await p.click('[aria-label="Afficher Sans titre"]');
  await waitFormula(p, 'C6H6');
});
await test('fermer un onglet non enregistré demande confirmation', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.waitForSelector('.docu .dot');
  await p.click('.docu.on .close');
  await p.click('dialog button:has-text("Garder ouvert")');
  await waitFormula(p, 'C2H6O');
  await p.click('.docu.on .close');
  const f = await download(p, () => p.click('dialog button:has-text("Enregistrer et fermer")'));
  assert.match(f.data.toString(), /"format":"covalium"/);
  await p.waitForSelector('.invite');
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.click('.docu.on .close');
  await p.click('dialog button:has-text("Fermer sans enregistrer")');
  await p.waitForSelector('.invite');
});
await test('quitter la page demande confirmation seulement s’il reste du travail', {}, async (p, ctx) => {
  const asks = async () => {
    let asked = false;
    const on = (d) => { asked = true; void d.accept(); };
    p.on('dialog', on);
    await p.locator('.top h1').click();
    await p.reload();
    await p.waitForSelector('.canvas svg');
    p.off('dialog', on);
    return asked;
  };
  void ctx;
  assert.equal(await asks(), false);
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  assert.equal(await asks(), true);
});
await test('un exemple s’ouvre à côté du dessin en cours', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.click('.switcher >> text=Bibliothèque');
  await p.click('text=Acide (R)-lactique');
  await waitVerdict(p, 'R');
  assert.deepEqual(await names(p), ['Sans titre', 'Acide (R)-lactique']);
});
await test('cherche dans la bibliothèque et identifie un dessin', {}, async (p) => {
  await p.keyboard.press('Control+k');
  await p.waitForFunction(() => document.activeElement?.type === 'search');
  await p.keyboard.type('acetylsalicylique');
  await p.waitForSelector('.examples >> text=aspirine');
  await p.keyboard.press('Enter');
  await waitFormula(p, 'C9H8O4');
  await p.waitForFunction(() => document.querySelector('.identity h2')?.textContent === 'aspirine');
  assert.match(await p.locator('.identity').innerText(), /135 °C[\s\S]*CAS 50-78-2/);
  await p.click('.switcher >> text=Bibliothèque');
  await p.fill('.search input', 'zzzz');
  await p.waitForSelector('text=Aucune fiche');
  await p.fill('.search input', '');
  await p.click('.families >> text=Amines');
  assert.ok((await p.locator('.examples li').count()) > 15);
  await p.click('.switcher >> text=Analyse');
  await smiles(p, 'C1=CC=CC=C1C');
  await p.waitForFunction(() => document.querySelector('.identity h2')?.textContent === 'toluène');
});
await test('passe en semi-développée et développée, à angles droits, et l’exporte', {}, async (p) => {
  await smiles(p, 'CC(O)C(=O)O');
  await waitFormula(p, 'C3H6O3');
  assert.equal(await p.locator('.ink text').count(), 5);
  await p.click('.writing >> text=Semi-développée');
  await p.waitForFunction(() => [...document.querySelectorAll('.ink text')].map((t) => t.textContent).join('').includes('CH3'));
  await p.click('.dock >> text=Angles droits');
  const flat = (await saved(p)).molecule;
  for (const b of flat.bonds) {
    const [a, c] = [b.a, b.b].map((id) => flat.atoms.find((x) => x.id === id));
    assert.ok(Math.min(Math.abs(a.x - c.x), Math.abs(a.y - c.y)) < 1e-6);
  }
  await p.click('.writing >> text=/^Développée$/');
  await p.waitForFunction(() => [...document.querySelectorAll('.ink text')].filter((t) => t.textContent === 'H').length === 6);
  await tool(p, 'Atome N');
  const o = await atomAt(p, 2);
  await p.mouse.click(o.x, o.y);
  await waitFormula(p, 'C3H7NO2');
  await p.click('text=Exporter');
  const svg = await download(p, () => p.click('text=Enregistrer en SVG'));
  assert.equal((svg.data.toString().match(/>H</g) ?? []).length, 7);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  await p.reload();
  await waitFormula(p, 'C3H7NO2');
  assert.equal(await p.locator('.writing [aria-pressed="true"]').innerText(), 'Développée');
});
await test('coller un SMILES dans la barre d’outils ouvre la molécule aussitôt', { permissions: ['clipboard-read', 'clipboard-write'] }, async (p) => {
  await p.evaluate(() => navigator.clipboard.writeText(' CC(=O)Oc1ccccc1C(=O)O\n'));
  await p.focus('#import');
  await p.keyboard.press('Control+v');
  await waitFormula(p, 'C9H8O4');
  assert.equal(await p.inputValue('#import'), '');
  await p.fill('#import', 'C1CC');
  await p.press('#import', 'Enter');
  await p.waitForSelector('.notices .error');
  assert.equal(await p.inputValue('#import'), 'C1CC', 'la saisie fautive reste à corriger');
});
await test('choisit un élément dans le tableau périodique', {}, async (p) => {
  await p.click('.other');
  assert.equal(await p.locator('.periodic button').count(), 118);
  await p.click('.periodic [aria-label="silicium, Si"]');
  const c = await canvas(p);
  await p.mouse.click(c.x, c.y);
  await waitFormula(p, 'H4Si');
  assert.equal(await p.locator('.other').innerText(), 'Si');
});
await test('l’interrupteur masque la stéréochimie du panneau et de la 3D', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await waitVerdict(p, 'R');
  await p.waitForTimeout(500);
  await model(p);
  await p.waitForSelector('.tags3d .rank');
  await p.click('.switch input');
  await p.waitForFunction(() => !document.querySelector('.explain') && !document.querySelector('.tags3d .rank'));
  assert.equal(await p.locator('circle.trail').count(), 0);
  await p.reload();
  await waitFormula(p, 'C3H6O3');
  assert.equal(await p.locator('.explain').count(), 0, 'le choix est gardé');
  await p.click('.bar3d >> text=Stéréo');
  await waitVerdict(p, 'R');
});
console.log('Réactifs et montages');
await test('tableau de réactifs : quantités, limitant, rendement, équation', {}, async (p) => {
  await aspirin(p);
  assert.equal(await cell(p, 'acide salicylique', 'Quantité (mmol)').inputValue(), '36,2');
  assert.equal(await cell(p, 'anhydride acétique', 'Masse (g)').inputValue(), '7,567');
  assert.match(await p.locator('.limiting').getAttribute('aria-label'), /salicylique/);
  assert.equal(await p.locator('.line[aria-label="aspirine"] .yield output').innerText(), '79,7\u00a0%');
  assert.match(await p.locator('.status').innerText(), /Équation équilibrée/);
  assert.equal(await p.locator('.arrow small').innerText(), 'H2SO4');
  // Saisir une autre grandeur inverse le calcul.
  await cell(p, 'acide salicylique', 'Quantité (mmol)').fill('100');
  assert.equal(await cell(p, 'acide salicylique', 'Masse (g)').inputValue(), '13,81');
  assert.match(await p.locator('.limiting').getAttribute('aria-label'), /acétique/);
  // Une valeur illisible est signalée et ne casse pas le calcul.
  await cell(p, 'acide salicylique', 'Quantité (mmol)').fill('12abc');
  assert.equal(await cell(p, 'acide salicylique', 'Quantité (mmol)').getAttribute('aria-invalid'), 'true');
  await p.locator('.top h1').click();
  await p.keyboard.press('Control+z');
  assert.equal(await cell(p, 'acide salicylique', 'Masse (g)').inputValue(), '5');
  await go(p, 'Molécule');
  assert.equal(await p.locator('[aria-label="Annuler"]').isDisabled(), true, 'chaque espace a son historique');
});
await test('équilibre une combustion, signale une espèce manquante', {}, async (p) => {
  await go(p, 'Réactifs');
  await reagent(p, 'Ajouter un réactif', 'propane');
  await reagent(p, 'Ajouter un réactif', 'dioxygène');
  await reagent(p, 'Ajouter un produit', 'dioxyde de carbone');
  assert.match(await p.locator('.status').innerText(), /Pas équilibrée[\s\S]*manque sans doute/);
  await reagent(p, 'Ajouter un produit', 'eau');
  await p.click('.status button');
  assert.match(await p.locator('.status').innerText(), /Équation équilibrée/);
  assert.equal((await p.locator('.equation p').textContent()).replace(/\s+/g, ' ').trim(), 'C3H8 + 5 O23 CO2 + 4 H2O');
});
await test('copie le tableau et l’enregistre en CSV, sans formule exécutable', { permissions: ['clipboard-read', 'clipboard-write'] }, async (p) => {
  await aspirin(p);
  await p.locator('.line[aria-label="aspirine"]').getByLabel('Nom', { exact: true }).fill('=1+1;"x"');
  await p.click('text=Copier le tableau');
  await p.waitForSelector('.notices p');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /acide salicylique\tC7H6O3\t138,12\t1\t5\t\t36,2\t1/);
  const csv = await download(p, () => p.click('text=Enregistrer en CSV'));
  assert.ok(csv.data.toString().includes(`"'=1+1;""x"""`));
  assert.match(csv.data.toString(), /acide salicylique;C7H6O3;138,12;1;5;/);
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /'=1\+1/, 'la copie est neutralisée aussi');
  // En anglais : virgule entre les cases, point décimal.
  await p.click('.lang >> text=EN');
  const en = (await download(p, () => p.click('text=Save as CSV'))).data.toString();
  assert.match(en, /Role,Name,Formula/); assert.match(en, /,C7H6O3,138\.12,1,5,/);
});
await test('le français ne laisse aucun texte anglais', {}, async (p) => {
  const source = readFileSync(new URL('../../src/app/en.ts', import.meta.url), 'utf8');
  const pairs = [...source.matchAll(/(?:^|[\s,{])'((?:[^'\\]|\\.)+)':\s*'((?:[^'\\]|\\.)+)'/g)].map((m) => [m[1], m[2].replace(/\\'/g, "'")]);
  const keys = new Set(pairs.map((m) => m[0]));
  const english = pairs.filter(([f, e]) => f.toLowerCase() !== e.toLowerCase() && e.length > 3 && !keys.has(e)).map((m) => m[1]);
  const bad = [];
  const look = async (w) => bad.push(...(await p.evaluate(([list, where]) => {
    const set = new Set(list), seen = [];
    for (const e of document.querySelectorAll('body *')) { for (const n of e.childNodes) if (n.nodeType === 3) seen.push(n.data.trim()); for (const a of ['title', 'aria-label', 'placeholder']) if (e.hasAttribute(a)) seen.push(e.getAttribute(a)); }
    return seen.filter((t) => set.has(t) || /\d\.\d+ (g|kJ|nm|pm|Å|mL|V|K)\b|\d%/.test(t)).map((t) => `${where} : ${t}`);
  }, [english, w])));
  await smiles(p, 'C[C@@H](O)C(=O)O'); await waitVerdict(p, 'R'); await look('molécule');
  await p.click('.switcher >> text=Bibliothèque'); await look('bibliothèque');
  await p.click('text=Exporter'); await look('export'); await p.keyboard.press('Escape'); await p.waitForSelector('dialog', { state: 'detached' });
  await p.keyboard.press('?'); await p.waitForSelector('dialog'); await look('aide'); await p.keyboard.press('Escape'); await p.waitForSelector('dialog', { state: 'detached' });
  for (const n of ['Stéréochimie', 'Cyclohexane', 'Symétrie', 'Complexes', 'Réactivité', 'Éléments', 'Réactifs', 'Montage']) {
    await go(p, n); await p.waitForTimeout(250); await look(n);
    for (const b of await p.locator('.subnav button').all()) { await b.click(); await p.waitForTimeout(120); await look(n); }
  }
  assert.equal([...new Set(bad)].slice(0, 25).join(' ¦ '), '');
});
await test('ajoute la molécule dessinée au tableau', {}, async (p) => {
  await smiles(p, 'Cc1ccccc1');
  await p.waitForSelector('.identity');
  await go(p, 'Réactifs');
  await p.locator('text=La molécule dessinée').first().click();
  assert.equal(await p.locator('.line:not(.head)').getAttribute('aria-label'), 'toluène');
  assert.notEqual(await cell(p, 'toluène', 'Masse volumique (g/mL)').inputValue(), '');
});
await test('monte un reflux pièce par pièce : chaque clic emboîte', {}, async (p) => {
  await go(p, 'Montage');
  for (const n of ['Ballon', 'Réfrigérant à boules', 'Chauffe-ballon', 'Support élévateur']) { await p.fill('.piece-search input', n); await p.locator(`.palette .piece[aria-label="${n}"]`).click(); }
  await p.fill('.piece-search input', '');
  const [flask, cooler, mantle, jack] = (await saved(p)).bench.pieces;
  assert.ok(Math.abs(cooler.y + 188 - (flask.y - 72)) < 0.01 && Math.abs(cooler.x - flask.x) < 0.01, 'réfrigérant sur le col');
  assert.ok(Math.abs(mantle.y - (flask.y + 36)) < 0.01, 'ballon dans le chauffe-ballon');
  assert.ok(Math.abs(jack.y - (mantle.y + 20)) < 0.01, 'chauffe-ballon sur le support');
});
await test('glisser déplace le montage entier, Alt sort une pièce, la rapprocher la remboîte', {}, async (p) => {
  await setup(p, 'Chauffage à reflux');
  const drag = async (from, dx, dy, alt) => {
    if (alt) await p.keyboard.down('Alt');
    await p.mouse.move(from.x, from.y);
    await p.mouse.down();
    await p.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
    await p.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
    await p.mouse.up();
    if (alt) await p.keyboard.up('Alt');
  };
  const by = (d, k) => d.bench.pieces.find((x) => x.kind === k);
  const a = await saved(p);
  await drag(await pieceAt(p, 'flask1', 0.75), 60, 20);
  const b = await saved(p);
  const move = by(b, 'flask1').x - by(a, 'flask1').x;
  assert.ok(move > 20);
  assert.ok(Math.abs(by(b, 'allihn').x - by(a, 'allihn').x - move) < 0.01, 'le réfrigérant suit');
  assert.ok(Math.abs(b.bench.notes[0].x - a.bench.notes[0].x - move) < 0.01, 'les légendes suivent');
  await drag(await pieceAt(p, 'allihn', 0.12), 120, -20, true);
  const c = await saved(p);
  assert.ok(Math.abs(by(c, 'allihn').x - by(b, 'allihn').x) > 40, 'sorti du montage');
  assert.equal(by(c, 'flask1').x, by(b, 'flask1').x);
  await drag(await pieceAt(p, 'allihn', 0.12), -114, 24);
  const d = await saved(p);
  assert.ok(Math.abs(by(d, 'allihn').x - by(d, 'flask1').x) < 0.01, 'remboîté');
  for (let i = 0; i < 3; i++) await p.keyboard.press('Control+z');
  assert.deepEqual((await saved(p)).bench.pieces, a.bench.pieces);
});
await test('glisse une pièce depuis la palette, écrit une légende, règle le liquide', {}, async (p) => {
  await go(p, 'Montage');
  const from = await p.locator('.palette .piece[aria-label="Bécher"]').boundingBox();
  const c = await canvas(p);
  await p.mouse.move(from.x + 20, from.y + 20);
  await p.mouse.down();
  await p.mouse.move(c.x - 50, c.y, { steps: 6 });
  await p.mouse.move(c.x, c.y);
  await p.mouse.up();
  await p.waitForTimeout(50);
  assert.equal(await p.locator('.bench [data-piece]').count(), 1);
  await p.click('.dock >> text=Légende');
  await p.keyboard.type('Solution\nmère');
  assert.equal(await p.locator('.bench [data-note]').count(), 1, 'les lettres vont dans le texte, pas dans les raccourcis');
  await p.keyboard.press('Escape');
  assert.equal((await saved(p)).bench.notes[0].text, 'Solution\nmère');
  const b = await pieceAt(p, 'beaker', 0.75);
  await p.mouse.click(b.x, b.y);
  await p.locator('.side input[type=range]').first().fill('0.8');
  await p.click('.tints [aria-label="Violet"]');
  const q = (await saved(p)).bench.pieces[0];
  assert.deepEqual([q.level, q.tint], [0.8, 'violet']);
  await p.locator('.top h1').click();
  await p.keyboard.press('Delete');
  assert.equal(await p.locator('.bench [data-item]').count(), 0, 'la légende part avec sa pièce');
});
await test('une légende suit le tableau de réactifs', {}, async (p) => {
  await aspirin(p);
  await setup(p, 'Chauffage à reflux');
  await p.locator('.side >> text=acide salicylique').click();
  const text = () => p.locator('.bench .note text').last().textContent();
  assert.match(await text(), /acide salicyliquem\s=\s5\sg\s;\sn\s=\s36,2\smmol/);
  await go(p, 'Réactifs');
  await cell(p, 'acide salicylique', 'Masse (g)').fill('10');
  await go(p, 'Montage');
  assert.match(await text(), /m\s=\s10\sg\s;\sn\s=\s72,4\smmol/);
});
await test('le fichier garde molécule, tableau et montage ; l’export est propre', {}, async (p) => {
  await smiles(p, 'CC(=O)Oc1ccccc1C(=O)O');
  await waitFormula(p, 'C9H8O4');
  await aspirin(p);
  await setup(p, 'Distillation simple');
  const f = await download(p, () => p.click('[aria-label="Enregistrer"]'));
  await p.click('.docu.on .close');
  await p.waitForSelector('.invite');
  await p.setInputFiles('input[type=file]', { name: f.name, mimeType: 'application/json', buffer: f.data });
  await p.waitForSelector('.bench [data-piece]');
  const [a, b] = [JSON.parse(f.data), await saved(p)];
  assert.deepEqual([b.molecule, b.reagents, b.bench], [a.molecule, a.reagents, a.bench]);
  await p.click('text=Exporter');
  const svg = (await download(p, () => p.click('text=Enregistrer en SVG'))).data.toString();
  assert.match(svg, /eau froide/);
  assert.doesNotMatch(svg, /NaN|undefined|<script/);
  assert.ok((await download(p, () => p.click('text=Enregistrer en PNG'))).data.readUInt32BE(16) > 1000);
  await p.keyboard.press('Escape');
  await p.reload();
  await p.waitForSelector('.bench [data-piece]');
  assert.deepEqual((await saved(p)).bench, a.bench);
});
await test('au doigt : pincer agrandit, glisser le fond déplace, toucher choisit', { chromiumOnly: true, hasTouch: true, viewport: { width: 1180, height: 820 } }, async (p) => {
  await setup(p, 'Titrage');
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const t = async () => (await p.locator('.bench > svg > g').getAttribute('transform')).match(/-?[\d.]+/g).map(Number);
  const c = await canvas(p);
  const a = await t();
  await touch('touchStart', [[c.x - 280, c.y]]);
  await touch('touchMove', [[c.x - 230, c.y + 30]]);
  await touch('touchEnd', []);
  const b = await t();
  assert.ok(Math.abs(b[0] - a[0] - 50) < 1 && b[2] === a[2]);
  await touch('touchStart', [[c.x - 40, c.y]]);
  await touch('touchStart', [[c.x - 40, c.y], [c.x + 40, c.y]]);
  for (let i = 1; i <= 4; i++) await touch('touchMove', [[c.x - 40 - 10 * i, c.y], [c.x + 40 + 10 * i, c.y]]);
  await touch('touchEnd', []);
  assert.ok((await t())[2] > a[2] * 1.5);
  await p.click('.dock [aria-label="Voir tout le dessin"]');
  const e = await pieceAt(p, 'erlenmeyer', 0.7);
  await p.touchscreen.tap(e.x, e.y);
  assert.equal(await p.locator('.side .form h2').innerText(), 'Erlenmeyer');
});

console.log('Stéréochimie');
/** Exemple de mécanisme, dans un thème replié. */
const sample = async (p, name) => { await p.waitForSelector('.mech-start summary'); await p.fill('.catalogue-head input', name); await p.click(`.mech-list >> text=${name}`); };
const react = async (p, view, s) => { if (s) { await go(p, 'Molécule'); await smiles(p, s); await p.waitForTimeout(400); } await go(p, 'Réactivité'); await pick(p, view); };
/** Vue d'un espace, en bouton ou dans le menu « Plus ». */
const pick = async (p, view) => {
  const b = p.locator('.subnav button', { hasText: view }).first();
  if (await b.count()) return b.click();
  await p.click('.more > button');
  await p.locator('.more-list button', { hasText: view }).first().click();
};
const stereo = async (p, view, s) => {
  if (s) { await smiles(p, s); await p.waitForSelector('.facts', { state: 'attached' }); await p.waitForTimeout(250); }
  await go(p, 'Stéréochimie');
  if (view) await pick(p, view);
};
const swaps = (p) => p.locator('.board[aria-label="Fischer"] .swap text').allTextContents();
await test('Cram, Newman et Fischer suivent la même rotation, l’énergie aussi', {}, async (p) => {
  await stereo(p, null, 'CCCC');
  await p.waitForSelector('.energy', { timeout: 20000 });
  assert.match(await p.locator('.conformation').innerText(), /Décalée anti[\s\S]*180°/);
  assert.match(await p.locator('.energy .value').textContent(), /^0/);
  // Tirer l'arrière de Newman d'un demi-tour amène les deux CH3 face à face.
  const b = await p.locator('.newman').boundingBox();
  const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const k = Math.min(b.width / 300, b.height / 264);
  await p.mouse.move(c.x, c.y + 70 * k); await p.mouse.down();
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI; await p.mouse.move(c.x - 70 * k * Math.sin(a), c.y + 70 * k * Math.cos(a)); }
  await p.mouse.up();
  assert.match(await p.locator('.conformation').innerText(), /Éclipsée, les deux groupes principaux/);
  const e = parseFloat((await p.locator('.energy .value').textContent()).replace(',', '.'));
  assert.ok(e > 15 && e < 30, `${e} kJ/mol`);
  await p.click('[aria-label="Tourner de +60°"]');
  await p.waitForTimeout(600);
  assert.match(await p.locator('.conformation').innerText(), /Décalée gauche[\s\S]*60°/);
  await p.click('.rotation .switch');
  assert.equal(await p.locator('.energy').count(), 0);
});
await test('échanger gauche et droite dans Fischer inverse le centre sur le dessin', {}, async (p) => {
  await stereo(p, null, 'C[C@@H](O)[C@H](N)C(=O)O');
  await p.waitForSelector('.board .swap');
  assert.deepEqual(await swaps(p), ['S', 'R']);
  await p.locator('.board[aria-label="Fischer"] .swap').first().click();
  await p.waitForFunction(() => document.querySelector('.board[aria-label="Fischer"] .swap text').textContent === 'R');
  assert.deepEqual(await p.locator('.mini .tag text').allTextContents().then((t) => t.sort()), ['R', 'R']);
  await p.keyboard.press('Control+z');
  assert.deepEqual(await swaps(p), ['S', 'R']);
});
await test('une autre liaison se choisit sur le dessin, au clavier aussi', {}, async (p) => {
  await stereo(p, null, 'CCC(C)CO');
  const bonds = p.locator('.mini .choice');
  await bonds.nth(2).waitFor({ state: 'attached' });
  const n = await bonds.count();
  assert.ok(n >= 3);
  const on = () => p.locator('.mini .choice').evaluateAll((l) => l.findIndex((x) => x.classList.contains('on')));
  const other = (await on()) === 0 ? 1 : 0;
  await bonds.nth(other).focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(100);
  assert.equal(await on(), other);
});
await test('allène : aR, P et M cohérents, l’inversion change le dessin', {}, async (p) => {
  await stereo(p, 'Axes', 'CC=[C@]=CC');
  assert.match(await p.locator('.verdict').innerText(), /aR[\s\S]*horaire[\s\S]*M\./);
  await p.click('text=Inverser l’axe');
  await p.waitForFunction(() => document.querySelector('.verdict strong').textContent === 'aS');
  assert.match(await p.locator('.verdict').innerText(), /antihoraire[\s\S]*P\./);
  await go(p, 'Molécule');
  assert.equal(await p.locator('.canvas .tag text').textContent(), 'aS');
});
await test('biaryle : le blocage est proposé, puis confirmé par la personne', {}, async (p) => {
  await stereo(p, 'Axes');
  await p.click('text=BINOL');
  await p.waitForSelector('text=la rotation est sans doute bloquée');
  await p.click('text=Considérer l’axe comme bloqué');
  await p.waitForSelector('.verdict strong');
  assert.match(await p.locator('.verdict strong').innerText(), /^a[RS]$/);
  await p.waitForSelector('.axes .tags3d .rank-a', { timeout: 20000, state: 'attached' });
});
await test('exercice : montre la sphère où le classement s’écarte, puis accepte le bon', {}, async (p) => {
  await stereo(p, 'Classer', 'C[C@@H](O)C(=O)O');
  assert.equal(await p.locator('.mini .tag').count(), 0, 'le descripteur est caché');
  const rank = async (names) => { for (const n of names) await p.locator('.slots button', { hasText: new RegExp(`^${n}$`) }).click(); };
  await rank(['OH', 'CH3', 'COOH', 'H']);
  await p.locator('.segments.big >> text=R').click();
  await p.click('text=Vérifier');
  assert.match(await p.locator('.feedback').innerText(), /par chance[\s\S]*CH3 avant COOH[\s\S]*sphère 2/);
  await p.click('text=Recommencer');
  await rank(['OH', 'COOH', 'CH3', 'H']);
  await p.locator('.segments.big >> text=R').click();
  await p.click('text=Vérifier');
  assert.match(await p.locator('.feedback').innerText(), /Juste/);
  assert.match(await p.locator('.quiz-head').innerText(), /Ton score : 1 bonne réponse sur 2/);
  await p.click('text=Au hasard');
  await p.waitForFunction(() => !document.querySelector('.feedback'));
});
await test('compare : miroir, méso, isomères, relief manquant', {}, async (p) => {
  await stereo(p, 'Comparer', 'OC(=O)[C@H](O)[C@@H](O)C(=O)O');
  const says = (t) => p.waitForFunction((x) => document.querySelector('.relation')?.textContent === x, t, { timeout: 8000 });
  await p.click('text=Miroir de A');
  await says('Énantiomères');
  await p.locator('.slot').nth(1).locator('.mark.tag').first().click();
  await says('Diastéréomères');
  await p.waitForSelector('text=Méso : achirale malgré ses centres');
  const type = async (t) => { await p.getByLabel('Choisir la molécule B').fill(t); await p.keyboard.press('Enter'); };
  await type('OC(=O)C(O)C(O)C(=O)O');
  await says('Impossible de conclure');
  await type('CCO');
  await says('Molécules différentes');
});

console.log('Cyclohexane');
const lab = async (p, view, example) => {
  await go(p, 'Cyclohexane');
  await p.click(`.subnav >> text=/^${view}/`);
  if (example) await p.locator('.chooser').getByText(example, { exact: true }).click();
  await p.waitForTimeout(100);
};
await test('pose un groupe, compare les chaises, les inverse', {}, async (p) => {
  await lab(p, 'Chaises', 'Méthylcyclohexane');
  assert.deepEqual(await p.locator('.chairs figcaption strong').allTextContents(), ['5\u00a0%', '95\u00a0%']);
  await p.click('.chips >> text=OH');
  await p.locator('.chairs figure').first().locator('[aria-label="Position 4, vers le bas"] circle').click();
  assert.match(await p.locator('.chairs').innerText(), /9,8 kJ\/mol en axial/);
  await p.locator('.chairs figure').first().locator('[aria-label="Position 4, vers le bas"] circle').click();
  assert.doesNotMatch(await p.locator('.chairs').innerText(), /9,8/);
  await p.keyboard.press('Control+z');
  assert.match(await p.locator('.chairs').innerText(), /9,8 kJ\/mol en axial/);
  await p.click('.flip');
  await p.waitForFunction(() => /Chaise A/.test(document.querySelector('.story h2').textContent));
  assert.match(await p.locator('.story').innerText(), /CH3 en 1 est axial[\s\S]*en 3 et 5/);
});
await test('E2 : menthyle et néomenthyle, comme dans les livres', {}, async (p) => {
  await lab(p, 'E2', 'Chlorure de menthyle');
  let t = await p.locator('.story').innerText();
  assert.match(t, /il faut d’abord payer environ 19 kJ\/mol/);
  assert.match(t, /Zaïtsev, ne se forme donc pas[\s\S]*Seul alcène formé/);
  await p.locator('.chooser').getByText('Chlorure de néomenthyle').click();
  t = await p.locator('.story').innerText();
  assert.match(t, /l’alcène le plus substitué domine \(Zaïtsev\)[\s\S]*Alcène majoritaire[\s\S]*Alcène minoritaire/);
  await p.click('text=Base encombrée');
  assert.match(await p.locator('.story').innerText(), /Hofmann/);
  await p.locator('.product-card').first().locator('text=Ouvrir dans Molécule').click();
  await waitFormula(p, 'C10H18');
});
await test('SN2 et époxyde : inversion, trans-diaxial, milieu acide', {}, async (p) => {
  await lab(p, 'SN2', '1-Bromo-1-méthylcyclohexane');
  assert.match(await p.locator('.story').innerText(), /tertiaire, la SN2 est impossible/);
  await p.locator('.chooser').getByText('Bromocyclohexane').click();
  await p.waitForSelector('.product-card');
  await lab(p, 'Époxyde', '4-tert-Butyle, même face que O');
  assert.match(await p.locator('.chairs figure', { hasText: 'voie majoritaire' }).innerText(), /attaque en C2[\s\S]*équatoriaux/);
  await p.locator('.chooser').getByText('1-Méthyle', { exact: true }).click();
  assert.match(await p.locator('.story').innerText(), /le moins encombré, C2/);
  await p.click('text=Milieu acide');
  assert.match(await p.locator('.story').innerText(), /le plus substitué, C1/);
});
await test('aldol : Z donne syn, E donne anti', {}, async (p) => {
  await lab(p, 'Aldol');
  assert.match(await p.locator('.story h2').innerText(), /Énolate Z, aldol syn/);
  await p.locator('[aria-label="Énolate"]').getByText('E', { exact: true }).click();
  assert.match(await p.locator('.story h2').innerText(), /Énolate E, aldol anti/);
  await p.locator('.chairs figure').nth(1).getByText('Voir en 3D').click();
  assert.match(await p.locator('.story h2').innerText(), /aldol syn/);
});
await test('le cyclohexane dessiné passe en chaise', {}, async (p) => {
  await smiles(p, 'CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O');
  await waitFormula(p, 'C10H20O');
  await lab(p, 'Chaises');
  await p.click('text=Prendre la molécule dessinée');
  await p.waitForFunction(() => /Tous les groupes sont équatoriaux/.test(document.querySelector('.story').textContent));
  assert.match(await p.locator('.chairs').innerText(), /19 kJ\/mol/);
});

const symmetry = async (p, view, name) => {
  await go(p, 'Symétrie');
  await p.click(`.subnav >> text=${view}`);
  if (name) await p.locator('.shapes button', { hasText: name }).first().click();
  await p.waitForTimeout(400);
};
await test('symétrie : éléments du benzène, animation qui revient à elle-même', {}, async (p) => {
  await symmetry(p, 'Éléments', 'Benzène');
  assert.equal(await p.textContent('.big-group'), 'D6h');
  assert.deepEqual((await p.locator('.op').allTextContents()).map((t) => t.trim()).sort(), ['C6', '3 C2′', '3 C2′′', '3 σd', 'σh', '3 σv', 'i', 'S6'].map((t) => t.replace('′′', '″')).sort());
  const at = () => p.locator('.atom-number').evaluateAll((l) => l.map((e) => [e.textContent, ...e.style.transform.match(/-?[\d.]+(?=px)/g).map(Number)]));
  const before = await at();
  await p.locator('.op').first().click();
  await p.waitForTimeout(2300);
  const after = await at();
  // Le numéro 1 a pris la place d'un autre carbone, à moins d'un pixel près.
  const one = after.find((a) => a[0] === '1');
  const here = before.filter((b) => Math.hypot(b[1] - one[1], b[2] - one[2]) < 1.5).map((b) => b[0]);
  assert.ok(here.includes('2') || here.includes('6'), JSON.stringify(here));
  await p.waitForTimeout(2300);
  assert.deepEqual(await at(), before);
});
await test('symétrie : le groupe de la molécule dessinée', {}, async (p) => {
  await smiles(p, 'ClC(Cl)Cl');
  await model(p);
  await symmetry(p, 'Éléments', 'Ma molécule');
  await p.waitForSelector('.big-group');
  assert.equal(await p.textContent('.big-group'), 'C3v');
});
await test('arbre de décision : une erreur est expliquée, puis le groupe est atteint', {}, async (p) => {
  await symmetry(p, 'Trouver', 'Ammoniac');
  const say = (t) => p.locator('.big-answers button', { hasText: t }).click();
  await say('Oui');
  await p.waitForSelector('.story .warn');
  await say('Non');
  await say('Oui');
  assert.match(await p.textContent('.story .warn'), /que 1/);
  for (const t of ['Non', 'Oui', 'Non', 'Non', 'Oui']) await say(t);
  assert.equal(await p.textContent('.big-group'), 'C3v');
  assert.equal(await p.textContent('.tree .leaf.now'), 'Cnv');
});
await test('tables : px et py mélangées par C3, matrice et trace', {}, async (p) => {
  await symmetry(p, 'Tables');
  await p.locator('.chips .chip', { hasText: /^C3v$/ }).click();
  await p.locator('.chips .chip', { hasText: /^px$/ }).click();
  await p.locator('.chars thead button').nth(1).click();
  assert.match(await p.textContent('.result'), /px → −1\/2 px \+ √3\/2 py/);
  assert.deepEqual(await p.locator('.matrix td').allTextContents(), ['−1/2', '−√3/2', '√3/2', '−1/2']);
  assert.equal(await p.textContent('.chars .hit'), '−1');
  await p.locator('.chips .chip', { hasText: /^Oh$/ }).click();
  await p.locator('.chips .chip', { hasText: /^dxy$/ }).click();
  assert.match(await p.textContent('.chars .on'), /^T2g/);
});
const complex = async (p, text) => {
  await go(p, 'Complexes');
  if (text) await p.locator('.complexlab .families button').filter({ hasText: text }).first().click();
  await p.waitForTimeout(200);
};
await test('complexes : Δ et Λ lus sur la 3D concordent avec le moteur, pour tous les exemples', {}, async (p) => {
  await complex(p);
  let seen = 0;
  for (const e of await p.locator('.complexlab .families button').all()) {
    await e.click();
    for (const i of await p.locator('.isomers .chip').all()) {
      await i.click();
      const see = p.locator('text=Voir deux arêtes');
      if (!(await see.count())) continue;
      const name = await p.locator('.reading h2 strong').first().textContent();
      await see.click();
      assert.match(await p.locator('.reading').first().textContent(), new RegExp(`donc ${name}\\.`));
      assert.match(await p.locator('.reading').first().textContent(), name === 'Δ' ? /à droite\./ : /à gauche\./);
      seen++;
    }
  }
  assert.ok(seen >= 20, String(seen));
});
await test('complexes : isomères, miroir, plissement', {}, async (p) => {
  await complex(p, '[CoCl2(en)2]');
  assert.deepEqual(await p.locator('.isomers .chip').allTextContents(), ['cisΔ', 'cisΛ', 'trans']);
  await p.click('.bar3d >> text=Miroir');
  assert.match(await p.textContent('.mirror-note'), /Énantiomère\s:\scisΛ/);
  await p.click('.isomers >> text=trans');
  assert.match(await p.textContent('.mirror-note'), /se superpose/);
  await complex(p, '[Co(en)3]');
  assert.match(await p.locator('.reading').nth(1).textContent(), /^λλλ/);
  await p.click('text=cycle 2');
  assert.match(await p.locator('.reading').nth(1).textContent(), /^λδλ/);
  assert.match(await p.textContent('.chirality-line'), /C2/);
});
await test('complexes : composer un complexe à six ligands différents', {}, async (p) => {
  await complex(p);
  await p.click('.complexlab >> text=Composer');
  await p.click('text=Tout retirer');
  await p.waitForSelector('text=Il reste 6 sites');
  for (const l of ['Cl', 'Br', 'I', 'NH3', 'py', 'NO2']) await p.locator('.composer section .chip', { hasText: new RegExp(`^${l}$`) }).click();
  assert.equal(await p.locator('.isomers .chip').count(), 30);
  assert.match(await p.textContent('.story'), /15 paires/);
  await p.click('text=Lire sur la 3D');
  await p.waitForSelector('.tags3d .atom-number');
  assert.equal(await p.locator('.tags3d .atom-number').count(), 6);
});
await test('courbe d’énergie d’un organomagnésien : UFF prend le relais de MMFF94', {}, async (p) => {
  await smiles(p, 'CC(c1ccccc1)[Mg]Br');
  await stereo(p, 'Cram');
  await p.waitForSelector('svg.energy', { timeout: 60000 });
  assert.match(await p.textContent('.rotation'), /Champ de force UFF/);
});
await test('complexes : métal, puis degré d’oxydation, puis géométrie', {}, async (p) => {
  await complex(p);
  await p.click('.complexlab >> text=Composer');
  await p.locator('.metals button', { hasText: /^Au$/ }).click();
  const states = p.getByRole('group', { name: 'Degré d’oxydation', exact: true }).locator('button');
  assert.deepEqual(await states.allTextContents(), ['Au(I)', 'Au(III)']);
  await states.nth(0).click();
  assert.equal(await p.locator('.composer .chip[aria-pressed=true]', { hasText: 'Linéaire' }).count(), 1);
  for (let i = 0; i < 2; i++) await p.locator('.composer section .chip', { hasText: /^CN$/ }).click();
  assert.equal(await p.textContent('.big-formula'), '[Au(CN)2]−');
  await states.nth(1).click();
  assert.equal(await p.locator('.composer .chip[aria-pressed=true]', { hasText: 'Plan carré' }).count(), 1);
  await p.locator('.metals button', { hasText: /^Zn$/ }).click();
  assert.deepEqual(await states.allTextContents(), ['Zn(II)']);
  await p.click('text=Voir les degrés plus rares');
  assert.match(await p.locator('.composer').textContent(), /Zn\(I\)/);
});
await test('montage : cherche une pièce sans accent et la pose à côté', {}, async (p) => {
  await go(p, 'Montage');
  await p.fill('.piece-search input', 'evaporateur');
  await p.locator('.palette .piece').first().click();
  await p.fill('.piece-search input', 'spatule');
  assert.equal(await p.locator('.palette .piece').count(), 3);
  await p.locator('.palette .piece').first().click();
  const boxes = await p.evaluate(() => [...document.querySelectorAll('.canvas.bench g[data-piece]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
  assert.equal(boxes.length, 2);
  assert.ok(boxes[0][1] <= boxes[1][0] + 1 || boxes[1][1] <= boxes[0][0] + 1, JSON.stringify(boxes));
  await p.fill('.piece-search input', 'xyz');
  await p.waitForSelector('text=Aucune pièce de ce nom');
});
await test('l’anglais ne laisse aucun texte français, et le choix est gardé', {}, async (p) => {
  const source = readFileSync(new URL('../../src/app/en.ts', import.meta.url), 'utf8');
  const french = [...source.matchAll(/(?:^|[\s,{])'((?:[^'\\]|\\.)+)':\s*'((?:[^'\\]|\\.)+)'/g)].filter((m) => m[1].toLowerCase() !== m[2].toLowerCase() && m[1] !== 'active').map((m) => m[1]);
  assert.ok(french.length > 200);
  const leftovers = (where) => p.evaluate(([list, w]) => {
    const seen = [];
    for (const e of document.querySelectorAll('body *')) {
      for (const n of e.childNodes) if (n.nodeType === 3) seen.push(n.data.trim());
      for (const a of ['title', 'aria-label', 'placeholder', 'alt']) if (e.hasAttribute(a)) seen.push(e.getAttribute(a));
      if (e.tagName === 'INPUT') seen.push(e.value);
    }
    const set = new Set(list);
    return seen.filter((t) => set.has(t) || /[éèêàçùœ]|’| ?« /.test(t.replace('Français', '')) || /[\s\u00a0][:;!?](\s|$)|\d[\s\u00a0]%|^[\s\u00a0]*[:;]\s/.test(t) && !/^: (of a|emission|\[Ni|it is)/.test(t) || /\d,\d(?!\d\d)/.test(t.replace(/\d+[′″']?(?:,\d+[′″']?)+(?=[-:])/g, ''))).map((t) => `${w} : ${t}`);
  }, [french, where]);
  await p.click('.lang >> text=EN');
  await p.waitForFunction(() => document.documentElement.lang === 'en');
  await p.reload();
  await p.click('.docs [aria-label="New drawing"]');
  const bad = [...(await leftovers('accueil'))];
  await p.click('.other');
  await p.waitForSelector('dialog[open]');
  bad.push(...(await leftovers('éléments')));
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog', { state: 'detached' });
  await p.click('.groups .wide');
  bad.push(...(await leftovers('groupes')));
  await p.click('.groups .wide');
  await p.click('.switcher >> text=Library');
  bad.push(...(await leftovers('exemples')));
  await p.click('text=(R)-Limonene');
  await waitVerdict(p, 'R');
  await p.waitForTimeout(500);
  await model(p);
  for (let i = 0; i < 3; i++) { await p.locator('.pairs button').nth(i).click(); bad.push(...(await leftovers(`couple ${i}`))); }
  await smiles(p, 'CC(Br)C/C=C/C');
  await p.waitForSelector('.mark.open');
  bad.push(...(await leftovers('site ouvert')));
  await p.click('text=Export');
  await p.waitForSelector('dialog[open]');
  bad.push(...(await leftovers('export')));
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog', { state: 'detached' });
  await p.keyboard.press('?');
  await p.waitForSelector('dialog');
  bad.push(...(await leftovers('aide')));
  await p.keyboard.press('Escape');
  await smiles(p, 'C1CC(');
  await p.waitForSelector('.notices .error');
  bad.push(...(await leftovers('erreur')));
  await p.keyboard.press('Escape');
  await p.click('.docu.on .close');
  await p.waitForSelector('dialog');
  bad.push(...(await leftovers('fermeture')));
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog', { state: 'detached' });
  await p.click('.docs [aria-label="New drawing"]');
  await go(p, 'Mechanisms'); await p.waitForSelector('.mech-start summary');
  bad.push(...(await leftovers('mécanismes')));
  await sample(p, 'Radical chlorination');
  await p.locator('.step-text button').first().click(); await p.locator('[aria-label="Add a species"]').first().click();
  bad.push(...(await leftovers('mécanisme radicalaire')));
  await p.keyboard.press('Delete');
  bad.push(...(await leftovers('mécanisme faux')));
  await p.locator('[aria-label="Edit the drawing"]').first().click();
  bad.push(...(await leftovers('étape ouverte')));
  await p.click('.step-bar >> text=Cancel');
  await go(p, 'Stereochemistry');
  for (const v of ['Cram', 'Faces', 'Chiral', 'Rank', 'Enantiomeric', 'Compare']) { await pick(p, v); await p.waitForTimeout(400); bad.push(...(await leftovers(v))); }
  await p.click('.subnav >> text=Chiral');
  await p.click('text=Penta-2,3-diene');
  await p.waitForSelector('.verdict');
  bad.push(...(await leftovers('axe')));
  await p.click('.study-bar >> text=Open in a tab'); await go(p, 'Stereochemistry');
  await p.click('.subnav >> text=Compare');
  await p.click('text=Mirror of A');
  await p.waitForSelector('.relation');
  bad.push(...(await leftovers('comparaison')));
  await p.getByLabel('Choose molecule A').fill('OC(=O)[C@H](O)[C@@H](O)CC');
  await p.keyboard.press('Enter');
  await go(p, 'Molecule');
  await p.click('.docs [aria-label="New drawing"]');
  await smiles(p, 'C[C@@H](O)[C@H](N)CO');
  await go(p, 'Stereochemistry');
  await p.click('.subnav >> text=Cram');
  await p.waitForSelector('.energy', { timeout: 20000 });
  bad.push(...(await leftovers('projections')));
  await pick(p, 'Rank');
  for (let i = 0; i < 4; i++) await p.locator('.slots button').nth(i).click();
  await p.locator('.segments.big >> text=R').click();
  await p.click('.answers >> text=Check');
  bad.push(...(await leftovers('exercice')));
  await go(p, 'Cyclohexane');
  for (const v of ['Chairs', 'E2', 'SN2', 'Epoxide', 'Aldol']) {
    await p.click(`.subnav >> text=/^${v}/`);
    bad.push(...(await leftovers(v)));
    for (const e of await p.locator('.chooser .families button').all()) { await e.click(); bad.push(...(await leftovers(v))); }
    if (v === 'Epoxide') { await p.click('text=Acidic'); bad.push(...(await leftovers(v))); }
  }
  await p.click('text=lithium');
  bad.push(...(await leftovers('lithium')));
  for (const [v, q] of [['Substituted', 'Cc1ccc(N)cc1Cl'], ['Addition', 'O=C[C@H](O[Si](C)(C)C)C'], ['Addition', 'O=C[C@@H](C)c1ccccc1'], ['Acids', ''], ['Oxidants', '']]) {
    if (q) { await go(p, 'Molecule'); await smiles(p, q); }
    await go(p, 'Reactivity'); await pick(p, v); await p.waitForTimeout(150);
    for (const e of await p.locator('.work summary').all()) await e.click();
    for (const e of await p.locator('.work [role=switch]').all()) await e.click();
    bad.push(...(await leftovers(v)));
  }
  for (const b of await p.locator('.from-to select').first().locator('option').all()) { await p.locator('.from-to select').first().selectOption(await b.getAttribute('value')); bad.push(...(await leftovers('redox'))); }
  await go(p, 'Symmetry');
  for (const n of ['Hydrogen peroxide', 'Bromochloro', 'Carbon dioxide', 'My drawn']) { await p.click(`.shapes >> text=${n}`); await p.waitForTimeout(80); bad.push(...(await leftovers(n))); for (const o of await p.locator('.op').all()) { await o.click(); bad.push(...(await leftovers(n))); } }
  await p.click('.subnav >> text=Find');
  await p.click('.shapes >> text=Benzene');
  for (const a of ['Yes', 'No', 'Yes', 'No', 'No', 'Yes', 'No', 'Yes', 'No', 'Yes']) { const b = p.locator('.big-answers button', { hasText: a }); if (await b.count()) await b.click(); bad.push(...(await leftovers('arbre'))); }
  await p.click('.subnav >> text=Tables');
  for (const g of [/^C3$/, /^D∞h$/, /^Oh$/]) { await p.locator('.chips .chip', { hasText: g }).click(); for (const b of await p.locator('.chars thead button').all()) await b.click(); bad.push(...(await leftovers('tables'))); }
  for (const g of [/^S6$/, /^D4d$/, /^Ih$/]) { if (!(await p.locator('.rare[open]').count())) await p.click('.rare summary'); await p.locator('.rare .chip', { hasText: g }).click(); bad.push(...(await leftovers('groupes rares'))); }
  const unfold = () => openAll(p);
  await pick(p, 'Reduce'); await unfold(); await p.click('text=Add a factor'); bad.push(...(await leftovers('réduire'))); await p.locator('.entry input').first().fill('x'); bad.push(...(await leftovers('réduire, faute'))); await p.locator('.entry input').first().fill('4'); bad.push(...(await leftovers('réduire, non entier')));
  await pick(p, 'Vibrations');
  for (const m of ['Vibrations', 'Stretches', 'Orbitals']) { await p.click(`.story .segments >> text=${m}`); for (const n of ['Water', 'Carbon dioxide', 'Benzene', 'M(CO)']) { await openAll(p); await p.locator('.shapes button', { hasText: n }).first().click(); await p.waitForTimeout(60); bad.push(...(await leftovers(`${m} ${n}`))); } }
  await go(p, 'Complexes');
  await pick(p, 'Electron count'); await unfold();
  for (const e of await p.locator('.count-lab .chip:not(.on)').all()) if (await e.isEnabled()) { await e.click(); bad.push(...(await leftovers('décompte'))); }
  await p.click('text=Remove all'); await p.locator('[aria-label="Charge of the complex +"]').click(); bad.push(...(await leftovers('décompte vide')));
  await pick(p, 'Steps and cycles');
  for (const e of await p.locator('.pathlab .chooser button').all()) { await e.evaluate((b) => { b.closest('details').open = true; }); await e.click(); await openAll(p); bad.push(...(await leftovers('étapes'))); for (let i = 0; i < await p.locator('.arc, .move').count(); i++) { await p.locator('.arc, .move').nth(i).focus(); await p.keyboard.press('Enter'); bad.push(...(await leftovers('étape'))); } }
  await p.click('.pathlab [role=switch]'); bad.push(...(await leftovers('étapes cachées'))); await p.click('.pathlab [role=switch]');
  await pick(p, 'Crystal field'); await unfold();
  for (const e of await p.locator('.field-lab .chip').all()) { await e.click(); bad.push(...(await leftovers('champ'))); }
  await pick(p, 'Phosphines'); await unfold();
  for (const e of await p.locator('.dot-pick').all()) { await e.focus(); await p.keyboard.press('Enter'); bad.push(...(await leftovers('phosphines'))); }
  await pick(p, '3D structure');
  for (const e of await p.locator('.complexlab .families button').all()) { await e.click(); for (const t of ['See two edges', 'Read it in 3D', 'Mirror']) { const b = p.locator(`.complexlab >> text=${t}`).first(); if (await b.count()) await b.click(); } bad.push(...(await leftovers('complexes'))); }
  await p.click('.complexlab >> text=Build');
  await p.locator('.metals button', { hasText: /^Fe$/ }).click();
  await p.click('text=Show rarer states');
  bad.push(...(await leftovers('composer')));
  for (const c of await p.locator('.composer [title]').evaluateAll((l) => l.map((e) => e.title))) if (/[éèàçêùûôî]/.test(c)) bad.push(`ligand : ${c}`);
  await p.locator('.composer section .chip').first().click();
  await p.click('text=Remove all');
  bad.push(...(await leftovers('vide')));
  await p.evaluate(() => localStorage.setItem('covalium.tableau', JSON.stringify({ boxes: true, compare: true, map: true, quiz: true, search: true, trend: true })));
  await p.reload();
  await go(p, 'Elements');
  // Les textes des fiches ont leurs propres traductions, contrôlées à part ; ils contiennent des noms propres accentués.
  const sheets = JSON.parse(readFileSync(new URL('../../src/data/elements.json', import.meta.url), 'utf8'));
  const own = new Set(sheets.fiches.flatMap((f) => [f.qui[1], f.texte[1], f.fait[1], f.look[1]]).flatMap((t) => t.split(/[⁰¹²³⁴-⁹⁺⁻ᵐ₀-₉]+/)).map((t) => t.trim()));
  const mine = async (w) => (await leftovers(w)).filter((t) => !own.has(t.slice(w.length + 3)) && !/Néel/.test(t));
  for (const l of await p.locator('.under > .chip').all()) { await l.click(); bad.push(...(await mine('ligne'))); }
  await p.click('.options > button'); bad.push(...(await mine('options'))); await p.locator('.options-list label', { hasText: 'Temperature' }).click(); await p.keyboard.press('Escape'); bad.push(...(await mine('température')));
  for (const z of [1, 2, 6, 9, 15, 16, 17, 26, 34, 43, 50, 61, 64, 82, 92, 118]) { await p.click('.atoms .subnav >> text=Table'); await p.click(`.big-table [data-z="${z}"]`); await p.waitForSelector('.nuclide-table, .strip, #part-nucleus'); bad.push(...(await mine(`fiche ${z}`))); }
  await p.click('.sheet-tabs >> text=Isotopes'); await p.waitForSelector('.nuclide-table'); bad.push(...(await mine('isotopes')));
  for (const v of ['Compare', 'Isotope map', 'Quiz']) { await p.click(`.atoms .subnav >> text=${v}`); await p.waitForTimeout(150); bad.push(...(await mine(v))); }
  for (const k of await p.locator('.el-quiz .segments').first().locator('button').all()) { await k.click(); bad.push(...(await mine('quiz'))); await p.locator('.blind button, .replies button').first().click(); bad.push(...(await mine('réponse'))); }
  await go(p, 'Reagents');
  bad.push(...(await leftovers('tableau vide')));
  await reagent(p, 'Add a reagent', 'salicylic acid');
  await reagent(p, 'Add a reagent', 'acetic anhydride');
  await reagent(p, 'Add a catalyst', 'sulfuric acid');
  await reagent(p, 'Add a product', 'aspirin');
  await p.getByLabel('Mass (g)', { exact: true }).first().fill('5.0');
  bad.push(...(await leftovers('tableau')));
  for (const v of ['Solutions', 'Calibration', 'Kinetics', 'Electrochemistry']) {
    await pick(p, v); await unfold(); bad.push(...(await leftovers(v)));
    for (let i = 0; i < 3 && (await p.locator('text=Fill in an example').count()); i++) await p.locator('text=Fill in an example').first().click();
    bad.push(...(await leftovers(`${v}, exemple`)));
    for (const b of await p.locator('.lab .segments button, .lab .chip').all()) { await b.click(); bad.push(...(await leftovers(v))); }
  }
  await go(p, 'Apparatus');
  bad.push(...(await leftovers('montage vide')));
  for (const n of await p.locator('.setups button span').allTextContents()) { await p.click(`.setups >> text="${n}"`); await p.waitForTimeout(60); bad.push(...(await leftovers(n))); await p.keyboard.press('Control+z'); }
  for (const n of ['Simple distillation', 'Liquid-liquid extraction', 'Vacuum filtration', 'Column chromatography', 'Thin-layer chromatography']) { await p.locator('.setups button').filter({ hasText: n }).first().click(); await p.waitForTimeout(60); }
  for (const k of ['decanter', 'flask1', 'liebig', 'tlc', 'suction', 'clamp', 'bend', 'column', 'jack']) {
    const at = await p.locator(`.bench [data-kind="${k}"] path`).first().boundingBox();
    await p.mouse.click(at.x + at.width / 2, at.y + at.height * 0.6);
    bad.push(...(await leftovers(k)));
  }
  assert.equal([...new Set(bad)].slice(0, 25).join(' ¦ '), '');
});
await test('la 3D passe en plein écran, Échap en sort', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.waitForTimeout(500);
  await model(p);
  await p.click('[aria-label="3D en plein écran"]');
  await p.waitForFunction(() => { const r = document.querySelector('.stage canvas').getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; });
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.querySelector('.stage canvas').getBoundingClientRect().width < innerWidth / 2);
});

console.log('Éléments');
const atom = async (p, z) => { await go(p, 'Éléments'); await p.click('.atoms .subnav >> text=Tableau'); await p.click(`.big-table [data-z="${z}"]`); await p.waitForSelector('.sheet-lab'); };
const extras = async (p, ...names) => {
  await p.click('.options > button');
  for (const n of names) await p.locator('.options-list label', { hasText: n }).click();
  await p.keyboard.press('Escape');
  await p.waitForSelector('.options-list', { state: 'detached' });
};
const extrasOn = (p) => p.evaluate(() => localStorage.setItem('covalium.tableau', JSON.stringify({ boxes: true, compare: true, map: true, quiz: true }))).then(() => p.reload());
const lineOf = (p, z) => p.locator(`.big-table [data-z="${z}"] > span`).innerText();
await test('tableau périodique : 118 cases, ligne du bas au choix, rien d’autre au départ', {}, async (p) => {
  await go(p, 'Éléments');
  await p.waitForSelector('.big-table');
  assert.equal(await p.locator('.big-table [data-z]').count(), 118);
  assert.deepEqual(await p.locator('.atoms .subnav button').allInnerTexts(), ['Tableau', 'Fer']);
  assert.equal(await p.locator('.heat, .finder, .rank-bg').count(), 0);
  const seen = {};
  for (const l of ['Nom', 'Masse molaire', 'Configuration', 'Valence', 'Bloc', 'Rayon', 'Électronégativité', 'Demi-vie', 'Découverte', 'Isotope', 'Densité', 'Fusion', 'Ionisation', 'Affinité', 'Oxydation', 'Prix']) { await p.locator('.under > .chip', { hasText: new RegExp(`^${l}$`) }).click(); seen[l] = (await lineOf(p, 26)).replace(/\s/g, ' '); }
  assert.deepEqual(seen, { Nom: 'Fer', 'Masse molaire': '55,845', Configuration: '[Ar] 3d6 4s2', Valence: '2, 3', Bloc: 'd', Rayon: '140', Électronégativité: '1,83', 'Demi-vie': 'stable', Découverte: 'Préhistoire', Isotope: '56Fe 92 %', Densité: '7,87', Fusion: '1538', Ionisation: '762', 'Affinité': '14,8', Oxydation: '+2 +3', Prix: '0,424' });
  await p.reload();
  assert.equal(await lineOf(p, 26), '0,424', 'le choix est gardé');
  await p.hover('.big-table [data-z="80"]');
  assert.match(await p.locator('.preview').innerText(), /Mercure/);
});
await test('tableau : groupes numérotés, familles, tendances et export PDF', { colorScheme: 'dark' }, async (p) => {
  await go(p, 'Éléments');
  await p.waitForSelector('.big-table [data-z="1"]');
  assert.deepEqual(await p.locator('.group-no').allTextContents(), [...Array(18).keys()].map((i) => String(i + 1)));
  const gap = await p.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); const n = [...document.querySelectorAll('.group-no')][2].getBoundingClientRect(); const c = b('[data-z="21"]'); return [c.top - n.bottom, Math.abs((n.left + n.right) / 2 - (c.left + c.right) / 2)]; });
  assert.ok(gap[0] >= 0 && gap[0] < 8 && gap[1] < 1, `numéro au-dessus du scandium : ${gap}`);
  await p.click('.tint-choice >> text=Familles');
  assert.equal(await p.locator('.fam-noble[data-z]').count(), 6);
  assert.equal(await p.locator('.blocks button').count(), 13, 'onze familles et deux colonnes');
  await p.click('.blocks >> text=/^Halogène$/');
  assert.equal(await p.locator('.big-table [data-z]:not(.off)').count(), 5, 'seule la famille choisie reste nette');
  await p.click('.tint-choice >> text=Blocs');
  assert.equal(await p.locator('.big-table .off').count(), 0);
  await p.click('.blocks >> text=Bloc f');
  assert.equal(await p.locator('.big-table [data-z]:not(.off)').count(), 28);
  await p.click('.blocks >> text=Bloc f');
  assert.equal(await p.locator('.big-table .off').count(), 0);
  await p.click('.under >> text=Oxydation');
  assert.equal(await p.locator('[data-z="17"] > span').textContent(), '±1 +3 +5 +7');
  await p.click('.under >> text=Ionisation');
  assert.equal(await p.locator('[data-z="1"] > span').textContent(), '1312');
  await p.click('.tint-choice >> text=Familles');
  await p.click('.under >> text=Masse molaire');
  for (const height of [560, 700, 780, 860, 1000]) for (const mode of ['Blocs', 'Familles']) {
    await p.setViewportSize({ width: 1091, height });
    await p.click(`.tint-choice >> text=${mode}`);
    const cut = await p.evaluate(() => [...document.querySelectorAll('.big-table [data-z]')].filter((b) => { const [t, r] = [b.lastElementChild, b.getBoundingClientRect()]; const s = document.createRange(); s.selectNodeContents(t); return t.scrollHeight > t.clientHeight + 2 /* Firefox compte la place des jambages, vide sous un chiffre. */ || s.getBoundingClientRect().bottom > r.bottom + 0.5; }).map((b) => { const t = b.lastElementChild; const s = document.createRange(); s.selectNodeContents(t); return `${b.dataset.z} ${t.textContent} ${t.scrollHeight}/${t.clientHeight} ${(s.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom).toFixed(1)} ${getComputedStyle(t).fontSize}`; }));
    const over = await p.evaluate(() => { const [t, l] = ['.big-table', '.table-view .blocks'].map((s) => document.querySelector(s).getBoundingClientRect()); const s = document.querySelector('.table-view .wide-scroll'); return t.bottom > l.top || s.scrollHeight > s.clientHeight; });
    assert.deepEqual([cut, over], [[], false], `chiffres rognés, ${mode}, hauteur ${height}`);
  }
  await p.setViewportSize({ width: 1366, height: 860 });
  await p.click('.options > button'); await p.click('text=Couleurs de tendance'); await p.keyboard.press('Escape');
  const light = (z) => p.evaluate((n) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.querySelector(`.big-table [data-z="${n}"]`)).backgroundColor; c.fillRect(0, 0, 1, 1); const [r, g, b] = c.getImageData(0, 0, 1, 1).data; return r + g + b; }, z);
  for (let i = 0; i < 2; i++) {
    const [h, xe, og] = [await light(1), await light(54), await light(118)];
    assert.ok(h > xe && xe > og, `plus grand, plus foncé : ${h} ${xe} ${og}`);
    const theme = await p.evaluate(() => document.documentElement.dataset.theme);
    await p.click('.top [aria-label="Thème clair"], .top [aria-label="Thème sombre"]');
    await p.waitForFunction((t) => document.documentElement.dataset.theme !== t, theme);
  }
  await p.click('text=Tendance multicolore');
  assert.equal(await p.locator('.heat-bg').count(), 118);
  await p.click('.top .primary');
  await p.waitForSelector('.paper svg text');
  assert.equal(await p.locator('.paper-set [aria-pressed=true]').nth(1).textContent(), 'Tendance multicolore');
  await p.click('.paper-set >> text=Tout choisir');
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('text=Enregistrer en PDF (16 pages)')]);
  assert.equal(file.suggestedFilename(), 'Tableau périodique.pdf');
  const data = await readFile(await file.path());
  assert.equal(data.subarray(0, 8).toString(), '%PDF-1.7');
  assert.equal((data.toString('latin1').match(/\/Type \/Page /g) ?? []).length, 16);
});
await test('fiche en PDF : aperçu, isotopes, enregistrement', {}, async (p) => {
  await atom(p, 26);
  await p.click('.top .primary');
  await p.waitForSelector('.paper svg text');
  assert.match(await p.locator('.pages span').textContent(), /Page 1 sur 2/);
  await p.click('text=Ajouter le tableau de tous les isotopes');
  await p.click('[aria-label="Page suivante"]'); await p.click('[aria-label="Page suivante"]');
  assert.match(await p.locator('.pages span').textContent(), /Page 3 sur 3/);
  assert.match(await p.locator('.paper svg').textContent(), /Isotopes\s:\sFer/);
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('text=Enregistrer en PDF')]);
  assert.equal(file.suggestedFilename(), 'Fer.pdf');
  assert.match((await readFile(await file.path())).toString('latin1'), /^%PDF-1\.7[\s\S]*\/URI \(https:\/\/doi\.org/);
});
await test('tableau : flèches du clavier et ouverture de la fiche', {}, async (p) => {
  await go(p, 'Éléments');
  await p.locator('.big-table [data-z="26"]').focus();
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.z), '45');
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('.id-head h2').innerText(), 'Rhodium');
  await p.click('[aria-label="Élément suivant"]');
  assert.equal(await p.locator('.id-head h2').innerText(), 'Palladium');
});
await test('fiche du fer : catégories, liens, cristal en 3D, isotopes', {}, async (p) => {
  await atom(p, 26);
  assert.deepEqual(await p.locator('.part h2').allInnerTexts(), ['Électrons', 'Réactivité', 'Rayons', 'Matière', 'Cristal', 'Électricité, magnétisme, lumière', 'Spectre d’émission', 'Noyau', 'Abondance', 'Prix', 'Dangers']);
  // Pas de doublon : chaque intitulé n'apparaît qu'une fois.
  const labels = await p.locator('.sheet-lab dt').allInnerTexts();
  assert.equal(new Set(labels).size, labels.length, labels.join());
  assert.equal(await p.locator('.outs a').first().getAttribute('href'), 'https://fr.wikipedia.org/wiki/Fer');
  for (const a of await p.locator('.sheet-lab a').all()) { assert.match(await a.getAttribute('href'), /^https:\/\//); assert.equal(await a.getAttribute('rel'), 'noopener noreferrer'); assert.equal(await a.getAttribute('target'), '_blank'); }
  assert.ok(await p.locator('.part .sources').count() >= 9);
  assert.deepEqual(await p.locator('.oxbar .usual').allInnerTexts(), ['+2', '+3']);
  assert.equal(await p.locator('.shells .e').count(), 26); assert.equal(await p.locator('.shells .valence').count(), 8);
  await p.waitForSelector('.crystal canvas');
  await p.click('.crystal-acts >> text=8 mailles'); await p.click('text=Sphères au contact');
  await p.click('.sheet-tabs >> text=Isotopes');
  assert.equal(await p.locator('.nuclide-table tbody tr').count(), 32); assert.equal(await p.locator('.nuclide-table .steady').count(), 4);
  await p.click('text=Cacher ceux');
  assert.ok(await p.locator('.nuclide-table tbody tr').count() < 32);
});
await test('les 118 fiches s’ouvrent sans erreur ni valeur vide', {}, async (p) => {
  await extrasOn(p);
  await atom(p, 1);
  for (let z = 1; z <= 118; z++) {
    const t = await p.locator('.sheet-lab').innerText();
    assert.doesNotMatch(t, /undefined|NaN|\[object|null|Infinity/, `Z = ${z}`);
    assert.ok(t.length > 900, `Z = ${z} : ${t.length}`);
    if (z < 118) await p.click('[aria-label="Élément suivant"]');
  }
  assert.equal(await p.locator('.id-head h2').innerText(), 'Oganesson');
  assert.ok(await p.locator('.tag-guess').count() > 6);
});
await test('options : tendance, température, recherche, puis tout s’éteint', {}, async (p) => {
  await go(p, 'Éléments');
  await extras(p, 'Couleurs de tendance', 'Recherche');
  await p.click('.under >> text=Électronégativité');
  assert.ok(await p.locator('.rank-bg').count() > 90);
  await p.fill('.find input', 'étain');
  assert.equal(await p.locator('.big-table .off').count(), 117);
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('.id-head h2').innerText(), 'Étain');
  await p.click('.atoms .subnav >> text=Tableau');
  await p.click('.finder >> text=Tout effacer');
  await p.click('.finder >> text=Métalloïdes');
  assert.match(await p.locator('.finder [role=status]').innerText(), /^6 /);
  await extras(p, 'Curseur de température');
  assert.equal(await p.locator('.rank-bg').count(), 0, 'la température remplace la tendance');
  await p.click('.heat >> text=Azote liquide');
  assert.equal(await p.locator('.big-table .phase-g').count(), 3, 'H, He et Ne : l’azote ne bout qu’à 77,4 K');
  await extras(p, 'Recherche', 'Curseur de température');
  assert.equal(await p.locator('.heat, .finder, .off').count(), 0);
});
await test('comparer, carte des isotopes et quiz', {}, async (p) => {
  await extrasOn(p);
  await atom(p, 26);
  assert.ok(await p.locator('.quantum .q').count() === 7);
  await p.click('.acts >> text=Comparer');
  await p.selectOption('.versus select >> nth=1', '79');
  assert.match(await p.locator('.versus-table').innerText(), /19,3\sg\/cm/);
  await p.click('[aria-label="Échanger"]');
  assert.equal(await p.locator('.versus .tile b').first().innerText(), 'Au');
  await p.click('.atoms .subnav >> text=Carte');
  await p.waitForSelector('.map-pane canvas');
  await p.locator('.map-pane canvas').focus();
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowRight');
  assert.match(await p.locator('.nuclide-name').innerText(), /^58Co/);
  for (let i = 0; i < 6; i++) await p.click('[aria-label="Agrandir"]');
  const b = await p.locator('.map-pane canvas').boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + 100, b.y + 100, { steps: 4 }); await p.mouse.up(); await p.mouse.wheel(0, 900);
  await p.click('.map-lab >> text=Ouvrir la fiche');
  await p.waitForSelector('.nuclide-table');
  await p.click('.atoms .subnav >> text=Quiz');
  for (const k of ['Symbole → nom', 'Nom → symbole', 'Configuration', 'Électronégativité', 'Trouver la case']) {
    await p.click(`.el-quiz >> text="${k}"`);
    for (let i = 0; i < 4; i++) {
      await p.locator(k === 'Trouver la case' ? '.blind button' : '.replies button').nth(i % 2).click();
      assert.match(await p.locator('.after p').innerText(), /^(Oui !|Non : c’était .+\.)$/);
      await p.click('text=Question suivante');
    }
    assert.match(await p.locator('.el-quiz > .muted').innerText(), /sur 4/);
  }
});
await test('de la fiche vers Molécule et Complexes ; prix en euros', {}, async (p) => {
  await atom(p, 29);
  await p.click('.acts >> text=Voir un complexe');
  await p.waitForSelector('.complexlab');
  assert.match(await p.locator('.complexlab').innerText(), /Cu/);
  for (const z of [21, 43, 57, 76, 80, 13, 50, 4]) { await atom(p, z); await p.click('.acts >> text=Voir un complexe'); await p.waitForSelector('.complexlab'); }
  await atom(p, 34);
  await p.click('.price ~ .row >> text=Euros');
  assert.match(await p.locator('.price strong').innerText(), /20\s€/);
  await p.fill('.rate input', '2'); await p.keyboard.press('Enter');
  assert.match(await p.locator('.price strong').innerText(), /10,7\s€/);
  await p.fill('.rate input', 'abc'); await p.keyboard.press('Enter');
  assert.match(await p.locator('.price strong').innerText(), /10,7\s€/, 'une saisie fausse est ignorée');
  await p.click('.acts >> text=Dessiner avec Se');
  const c = await canvas(p);
  await p.mouse.click(c.x, c.y);
  await waitFormula(p, 'H2Se');
});

console.log('Fichiers');
await test('enregistre puis rouvre un document à l’identique', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await waitVerdict(p, 'R');
  await p.fill('.doc', 'Acide: lactique/1');
  await p.keyboard.press('Enter');
  await p.locator('.top h1').click();
  const f = await download(p, () => p.click('[aria-label="Enregistrer"]'));
  assert.equal(f.name, 'Acide lactique1.covalium');
  await p.click('.docu.on .close');
  await p.waitForSelector('.invite');
  assert.equal(await p.locator('dialog').count(), 0, 'un dessin enregistré se ferme sans question');
  await p.setInputFiles('input[type=file]', { name: f.name, mimeType: 'application/json', buffer: f.data });
  await waitVerdict(p, 'R');
  assert.deepEqual((await saved(p)).molecule, JSON.parse(f.data).molecule);
});
await test('exporte SVG, PNG et Molfile', {}, async (p) => {
  await smiles(p, 'CC(=O)Oc1ccccc1C(=O)O');
  await waitFormula(p, 'C9H8O4');
  await p.click('text=Exporter');
  const svg = await download(p, () => p.click('text=Enregistrer en SVG'));
  assert.match(svg.data.toString(), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(svg.data.toString(), /NaN|<script/);
  const png = await download(p, () => p.click('text=Enregistrer en PNG'));
  assert.equal(png.data.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.data.readUInt32BE(16) > 600, 'largeur du PNG');
  const mol = await download(p, () => p.click('text=Molfile'));
  assert.match(mol.data.toString(), /V2000[\s\S]*M {2}END/);
  await p.keyboard.press('Escape');
  await p.setInputFiles('input[type=file]', { name: 'relu.mol', mimeType: 'text/plain', buffer: mol.data });
  await p.waitForFunction(() => document.querySelector('.doc').value === 'relu');
  await waitFormula(p, 'C9H8O4');
});
await test('refuse les fichiers piégés sans planter', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  const bad = {
    'a.paillasse': '{"format":"paillasse","version":1,"molecule":{"atoms":[{"id":1,"el":"<img src=x onerror=alert(1)>","x":0,"y":0}],"bonds":[]}}',
    'b.paillasse': '[[[[',
    'c.paillasse': '{"format":"paillasse","version":99}',
    'd.mol': 'x'.repeat(100000),
    'e.mol': `\n\n\n999999  0  0  0  0  0  0  0  0999 V2000\n`,
    'f.smi': 'C'.repeat(4000),
    'g.paillasse': 'x'.repeat(5_100_000),
    'i.paillasse': '{"format":"paillasse","version":2,"molecule":{"atoms":[],"bonds":[]},"bench":{"pieces":[{"id":1,"kind":"constructor"}],"notes":[]}}',
    'j.paillasse': '{"format":"paillasse","version":2,"molecule":{"atoms":[],"bonds":[]},"reagents":[{"id":1,"role":"<b>"}]}',
  };
  for (const [name, text] of Object.entries(bad)) {
    await p.setInputFiles('input[type=file]', { name, mimeType: 'text/plain', buffer: Buffer.from(text) });
    // La première image 3D sans carte graphique bloque la page plusieurs secondes sur une machine lente.
    await p.waitForSelector('.notices .error', { timeout: 20000 });
    assert.equal(await formula(p), 'C2H6O', name);
  }
  const doc = '{"format":"paillasse","version":1,"name":"<img src=x onerror=alert(1)>","molecule":{"atoms":[{"id":1,"el":"C","x":0,"y":0}],"bonds":[]}}';
  await p.setInputFiles('input[type=file]', { name: 'h.paillasse', mimeType: 'text/plain', buffer: Buffer.from(doc) });
  await waitFormula(p, 'CH4');
  assert.equal(await p.locator('img[src="x"]').count(), 0);
});
await test('retrouve le dessin après rechargement, même si la sauvegarde est corrompue', {}, async (p) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.reload();
  await waitFormula(p, 'C2H6O');
  await p.evaluate(() => { const spoil = () => { localStorage.setItem('covalium.onglets', '{"x":'); localStorage.setItem('covalium.reglages', '42'); }; addEventListener('pagehide', spoil); document.addEventListener('visibilitychange', spoil); });
  await p.reload();
  await p.waitForSelector('.invite');
});
await test('les dessins et réglages gardés sous l’ancien nom reviennent, un ancien fichier s’ouvre', {}, async (p) => {
  const molecule = { atoms: [{ id: 1, el: 'C', x: 0, y: 0 }, { id: 2, el: 'O', x: 1, y: 0 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] };
  await p.evaluate((m) => {
    // La page qui se ferme enregistre encore : on n'écrit les anciennes clés qu'après elle.
    const age = () => { localStorage.clear(); localStorage.setItem('paillasse.onglets', JSON.stringify({ version: 1, active: 0, space: 'molecule', docs: [{ name: 'Ancien', mode: 'skeletal', clean: false, molecule: m }] })); localStorage.setItem('paillasse.reglages', JSON.stringify({ theme: 'dark' })); };
    addEventListener('pagehide', age); document.addEventListener('visibilitychange', age);
  }, molecule);
  await p.reload();
  await waitFormula(p, 'CH4O');
  assert.equal(await p.inputValue('.doc'), 'Ancien');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('paillasse'))), []);
  await p.setInputFiles('input[type=file]', { name: 'vieux.paillasse', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'paillasse', version: 1, name: 'Vieux', molecule })) });
  await p.waitForFunction(() => document.querySelectorAll('.docu').length === 2);
  assert.equal(await formula(p), 'CH4O');
});

await test('touche Retour d’Android : ferme ce qui est ouvert, puis rend la main', { viewport: { width: 390, height: 844 } }, async (p) => {
  const back = () => p.evaluate(() => dispatchEvent(new Event('retour', { cancelable: true })));
  await p.click('.tabs >> text=Analyse');
  await p.click('.top [aria-label="Raccourcis et gestes"]');
  await p.waitForSelector('dialog[open]');
  assert.equal(await back(), false); await p.waitForSelector('dialog', { state: 'detached' });
  assert.equal(await back(), false); await p.waitForSelector('.app[data-tab="draw"]');
  // Au départ, un premier appui prévient ; le second laisse l'application passer derrière.
  assert.equal(await back(), false); await p.waitForSelector('text=Appuie encore pour quitter');
  assert.equal(await back(), true, 'rien à fermer');
});
await test('touche Retour : revient à la vue, à la fiche et à l’espace d’avant, sans jamais enfermer', { viewport: { width: 390, height: 844 } }, async (p) => {
  const back = () => p.evaluate(() => dispatchEvent(new Event('retour', { cancelable: true })));
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O');
  await go(p, 'Éléments'); await p.click('.big-table [data-z="33"]'); await p.waitForSelector('h2:has-text("Arsenic")');
  await go(p, 'Stéréochimie'); await p.click('.subnav >> nth=0 >> button >> nth=1');
  assert.equal(await back(), false); assert.equal(await p.locator('.subnav button').first().getAttribute('aria-pressed'), 'true');
  assert.equal(await back(), false); await p.waitForSelector('h2:has-text("Arsenic")');
  assert.equal(await back(), false); await p.waitForSelector('.big-table');
  let n = 0;
  while (!(await back()) && n < 8) { n++; await p.waitForTimeout(60); }
  assert.ok(n < 5, `sortie après ${n} appuis de plus`);
  await p.click('.tabs >> text=Analyse'); await waitFormula(p, 'C2H6O');
});
await test('connexion fragile : le module de calcul se recharge tout seul', { chromiumOnly: true }, async (p, context) => {
  let lost = 0;
  await context.route(/openchemlib-/, (r) => (lost++ < 1 ? r.abort() : r.continue()));
  await p.reload();
  await p.waitForSelector('.canvas svg');
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await model(p);
  assert.ok(lost >= 2, 'le premier essai a bien été coupé');
  p.expected = true;
});
await test('stockage plein : l’application le dit une fois et continue', {}, async (p) => {
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('plein', 'QuotaExceededError'); }; });
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  await p.waitForFunction(() => /n’est plus gardé/.test(document.querySelector('.notices').textContent));
});
await test('deux fenêtres ouvertes : la première prévient', {}, async (p, context) => {
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  const q = await context.newPage();
  await p.evaluate(() => { addEventListener('storage', () => { globalThis.vu = true; }); });
  await q.goto(p.url());
  await q.waitForSelector('.canvas svg');
  await Promise.all([p.waitForFunction(() => /autre fenêtre/.test(document.querySelector('.notices').textContent)), smiles(q, 'CCN')]);
});
await test('carte graphique perdue puis rendue : la 3D revient, éclairée', {}, async (p) => {
  await smiles(p, 'c1ccccc1');
  await model(p);
  await p.waitForTimeout(300);
  /** Luminosité moyenne de la 3D : une scène sans éclairage serait bien plus sombre. */
  const light = () => p.evaluate(async () => { const c = document.querySelector('.stage canvas'); const r = c.getBoundingClientRect(); c.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, clientX: r.x, clientY: r.y })); return new Promise((ok) => requestAnimationFrame(() => { const t = document.createElement('canvas'); t.width = 60; t.height = 40; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 60, 40); const d = g.getImageData(0, 0, 60, 40).data; let s = 0; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { s += d[i] + d[i + 1] + d[i + 2]; n++; } ok([Math.round(s / (n || 1)), n]); })); });
  const [before, size] = await light();
  assert.ok(size > 50, `la molécule est visible, ${size}`);
  await p.evaluate(async () => { const x = document.querySelector('.stage canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise((ok) => setTimeout(ok, 300)); x.restoreContext(); await new Promise((ok) => setTimeout(ok, 1500)); });
  const [after, again] = await light();
  assert.ok(Math.abs(after - before) < 25 && Math.abs(again - size) < 60, `${before} puis ${after}, ${size} puis ${again}`);
  p.expected = true;
});

console.log('Mécanismes');
/** Position à l'écran d'un atome ou du milieu d'une liaison dans une étape. */
const spotOf = async (p, step, name, nth = 0) => {
  const b = await p.locator('.step').nth(step).locator(`.target[aria-label^="${name}"]`).nth(nth).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const tapOn = async (p, ...a) => { const [x, y] = await spotOf(p, ...a); await p.mouse.click(x, y); };
await test('mécanisme écrit depuis un dessin : flèches, étape suivante, produit', {}, async (p) => {
  await smiles(p, '[OH-].CBr');
  await waitFormula(p, 'CH4BrO −').catch(() => {});
  await go(p, 'Mécanismes');
  await p.click('text=Partir de mon dessin');
  await tapOn(p, 0, 'Atome O');
  assert.match(await p.locator('.step-tools').innerText(), /Départ : O/);
  await tapOn(p, 0, 'Atome C');
  assert.match(await p.locator('.step-text').innerText(), /Un doublet de O attaque C/);
  assert.match(await p.locator('.step-next .bad').innerText(), /C aurait 5 liaisons/);
  await tapOn(p, 0, 'Liaison'); await tapOn(p, 0, 'Atome Br');
  await p.click('text=Étape suivante');
  assert.equal(await p.locator('.step').count(), 2);
  assert.match(await p.locator('.step-next .fine').innerText(), /mènent bien à l’étape 2/);
  const doc = await saved(p);
  assert.deepEqual(doc.mechanism.steps[1].mol.atoms.map((a) => [a.el, a.charge]).sort(), [['Br', -1], ['C', 0], ['O', 0]]);
  await p.keyboard.press('Control+z');
  assert.equal(await p.locator('.step').count(), 1);
  await p.keyboard.press('Control+y');
  await p.reload();
  await p.waitForSelector('.step');
  assert.equal(await p.locator('.step').count(), 2, 'le mécanisme est retrouvé après rechargement');
});
await test('mécanisme : glisser, régler, supprimer une flèche ; clavier', {}, async (p) => {
  await go(p, 'Mécanismes');
  await sample(p, 'Substitution nucléophile SN2');
  const count = () => p.locator('.step').first().locator('.curved').count();
  assert.equal(await count(), 2);
  await p.locator('.step-text button').first().click();
  await p.keyboard.press('Delete');
  assert.equal(await count(), 1);
  const [a, b] = [await spotOf(p, 0, 'Atome O'), await spotOf(p, 0, 'Atome C')];
  await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, a[1] - 20, { steps: 4 });
  assert.equal(await p.locator('.ghost').count(), 1);
  await p.mouse.move(...b, { steps: 4 }); await p.mouse.up();
  assert.equal(await count(), 2);
  const shape = () => p.locator('.curved.on path').first().getAttribute('d');
  const before = await shape();
  await p.click('text=Changer de côté');
  assert.notEqual(await shape(), before);
  const h = await p.locator('.handle').boundingBox();
  await p.mouse.move(h.x + 6, h.y + 6); await p.mouse.down(); await p.mouse.move(h.x + 6, h.y - 40, { steps: 5 }); await p.mouse.up();
  await p.click('text=Arc automatique');
  assert.equal(await shape(), before);
  await p.keyboard.press('Escape');
  await p.locator('.step').first().locator('.target[aria-label^="Atome O"]').focus();
  await p.keyboard.press('Enter');
  assert.match(await p.locator('.step-tools').first().innerText(), /Départ : O/);
  await p.keyboard.press('Escape');
  await p.click('.step-tools >> nth=0');
  assert.equal(await p.locator('.target.from').count(), 0);
});
await test('mécanisme : ajouter une espèce, faire sortir un H, modifier une étape', {}, async (p) => {
  await smiles(p, 'CC(=O)O');
  await waitFormula(p, 'C2H4O2');
  await go(p, 'Mécanismes');
  await p.click('text=Partir de mon dessin');
  await p.click('[aria-label="Ajouter une espèce"]');
  await p.click('.species >> text=NH₃');
  await p.waitForSelector('.target[aria-label^="Atome N"]');
  // Annuler alors que l'atome choisi vient d'être ajouté : rien ne doit planter.
  await tapOn(p, 0, 'Atome N');
  await p.keyboard.press('Control+z');
  assert.equal(await p.locator('.target[aria-label^="Atome N"]').count(), 0);
  await p.keyboard.press('Control+y');
  await p.keyboard.press('Escape');
  await p.fill('.species input', 'C1CC('); await p.keyboard.press('Enter');
  await p.waitForSelector('.notices .error');
  // Seul l'oxygène porteur d'un hydrogène propose de le dessiner.
  for (const n of [0, 1]) { await tapOn(p, 0, 'Atome O', n); if (await p.locator('text=Dessiner un H de O').count()) break; await p.keyboard.press('Escape'); }
  await p.click('text=Dessiner un H de O');
  await p.waitForSelector('.target[aria-label^="Atome H"]');
  await tapOn(p, 0, 'Atome N'); await tapOn(p, 0, 'Atome H');
  const oh = await p.locator('.target[aria-label^="Liaison"]').evaluateAll((l) => l.findIndex((x) => /O–H|H–O/.test(x.getAttribute('aria-label'))));
  await tapOn(p, 0, 'Liaison', oh);
  await tapOn(p, 0, 'Atome O', await p.evaluate(() => { const h = document.querySelector('.target[aria-label^="Atome H"]'); const o = [...document.querySelectorAll('.target[aria-label^="Atome O"]')]; const d = (e) => Math.hypot(e.cx.baseVal.value - h.cx.baseVal.value, e.cy.baseVal.value - h.cy.baseVal.value); return o.indexOf(o.reduce((a, b) => (d(b) < d(a) ? b : a))); }));
  await p.click('text=Étape suivante');
  const doc = await saved(p);
  assert.deepEqual(doc.mechanism.steps[1].mol.atoms.filter((a) => a.charge).map((a) => [a.el, a.charge]).sort(), [['N', 1], ['O', -1]]);
  await p.locator('[aria-label="Modifier le dessin"]').nth(1).click();
  await p.waitForSelector('.step-bar');
  await p.keyboard.press('Control+a'); await p.keyboard.press('Delete');
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O');
  await p.click('.step-bar >> text=Terminer');
  const after = await saved(p);
  assert.equal(after.mechanism.steps[1].mol.atoms.length, 3);
  assert.equal(after.molecule.atoms.length, 4, 'le dessin de l’onglet est rendu intact');
});
await test('mécanisme : tout le catalogue s’ouvre, s’exportent et s’enregistrent', {}, async (p) => {
  await go(p, 'Mécanismes');
  await p.fill('.catalogue-head input', 'reduction ester lialh4');
  await p.waitForFunction(() => document.querySelectorAll('.mech-list button').length === 1);
  await p.fill('.catalogue-head input', 'zzz');
  await p.waitForSelector('text=Aucun mécanisme ne correspond.');
  await p.fill('.catalogue-head input', '');
  await sample(p, 'Chloration radicalaire');
  assert.ok(await p.locator('.step-draw .dot').count() >= 2, 'électrons célibataires visibles');
  const find = async (n) => { if (!(await p.locator('.finder-pop .pop').count())) await p.click('.finder-pop > button'); await p.fill('.finder-pop input', n); /* La liste se resserre à l'image suivante : cliquer pendant ce temps viserait à côté. */ await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); const b = p.locator('.finder-pop .mech-list button', { hasText: n }).first(); await b.click(); await p.waitForSelector('.finder-pop .pop', { state: 'detached', timeout: 3000 }).catch(async () => { await b.click(); await p.waitForSelector('.finder-pop .pop', { state: 'detached' }); }); };
  // Échap pressé dans le même instant que l'ouverture ferme bien le menu.
  assert.equal(await p.evaluate(async () => { document.querySelector('.finder-pop > button').click(); await Promise.resolve(); await new Promise((ok) => setTimeout(ok)); if (!document.querySelector('.finder-pop .pop')) return 'pas ouvert'; document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((ok) => setTimeout(ok, 60)); return document.querySelector('.finder-pop .pop') ? 'resté ouvert' : 'fermé'; }), 'fermé');
  await p.click('.finder-pop > button');
  await p.evaluate(() => { for (const d of document.querySelectorAll('.finder-pop details')) d.open = true; });
  const names = await p.locator('.finder-pop .mech-list button').allTextContents();
  assert.ok(names.length > 155);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.finder-pop .pop', { state: 'detached' });
  for (const n of names) {
    await find(n);
    assert.equal(await p.locator('.step-next .bad').count(), 0, n);
    const [ok, arrows] = [await p.locator('.step-next .fine').count(), await p.locator('.step:has(.step-text)').count()];
    assert.equal(ok, arrows, n);
  }
  await find('Estérification de Fischer');
  await p.click('.top .primary');
  const [svg] = await Promise.all([p.waitForEvent('download'), p.click('text=Enregistrer en SVG')]);
  const text = (await readFile(await svg.path())).toString();
  assert.match(text, /Protonation du carbonyle/); assert.doesNotMatch(text, /NaN|undefined/);
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog', { state: 'detached' });
  const [file] = await Promise.all([p.waitForEvent('download'), p.keyboard.press('Control+s')]);
  const body = JSON.parse((await readFile(await file.path())).toString());
  assert.deepEqual([body.version, body.mechanism.steps.length], [3, 7]);
  await p.click('.mech-bar >> text=Nouveau');
  await p.setInputFiles('input[type=file]', await file.path().then(async (x) => ({ name: 'a.paillasse', mimeType: 'application/json', buffer: await readFile(x) })));
  await p.waitForFunction(() => document.querySelectorAll('.step').length === 7);
});

await test('mécanisme : BnMgBr sur l’acétone, déplacer et tourner une molécule', {}, async (p) => {
  await smiles(p, 'Br[Mg]Cc1ccccc1.CC(C)=O');
  await waitFormula(p, 'C10H13BrMgO');
  await go(p, 'Mécanismes');
  await p.click('text=Partir de mon dessin');
  const doc = async () => (await saved(p)).mechanism;
  const start = (await doc()).steps[0].mol;
  const o = start.atoms.find((a) => a.el === 'O').id;
  const co = start.bonds.find((b) => b.order === 2 && [b.a, b.b].includes(o));
  const carbonyl = co.a === o ? co.b : co.a;
  const spots = (id) => start.atoms.findIndex((a) => a.id === id);
  const hit = async (id) => { const b = await p.locator('.step-draw circle.target').nth(spots(id)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  // Déplacer : l'acétone seule bouge ; annuler la remet en place.
  await p.click('.modes >> text=Déplacer');
  const [x, y] = await hit(carbonyl);
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 50, y - 40, { steps: 5 }); await p.mouse.up();
  const moved = (await doc()).steps[0].mol;
  const at = (m, id) => m.atoms.find((a) => a.id === id);
  const gone = start.atoms.filter((a) => Math.hypot(a.x - at(moved, a.id).x, a.y - at(moved, a.id).y) > 0.2).length;
  assert.equal(gone, 4, 'quatre atomes de l’acétone');
  assert.equal(await p.locator('.grab-box').count(), 1);
  const knob = await p.locator('.grab-box circle').boundingBox();
  await p.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2); await p.mouse.down(); await p.mouse.move(knob.x + 90, knob.y + 70, { steps: 6 }); await p.mouse.up();
  const turned = (await doc()).steps[0].mol;
  const bond = (m) => Math.atan2(at(m, o).y - at(m, carbonyl).y, at(m, o).x - at(m, carbonyl).x);
  assert.ok(Math.abs(Math.sin(bond(turned) - bond(moved))) > 0.2, 'l’acétone a tourné');
  assert.ok(Math.abs(Math.hypot(at(turned, o).x - at(turned, carbonyl).x, at(turned, o).y - at(turned, carbonyl).y) - 1) < 0.05, 'sans se déformer');
  await p.click('[aria-label="Tourner de 15° vers la droite"]'); await p.click('[aria-label="Vers le haut"]'); await p.click('.step-tools >> text=Ranger');
  for (let i = 0; i < 5; i++) await p.keyboard.press('Control+z');
  assert.deepEqual((await doc()).steps[0].mol, start);
  // Les flèches : c'est le carbone qui attaque.
  await p.click('.modes >> text=Doublet');
  await p.locator('.target[aria-label="Liaison Mg–C"], .target[aria-label="Liaison C–Mg"]').first().press('Enter');
  await p.locator('.step-draw circle.target').nth(spots(carbonyl)).press('Enter');
  assert.match(await p.locator('.step-text li').first().innerText(), /forme la liaison C–C/);
  await p.locator('.target[aria-label="Liaison C–O"], .target[aria-label="Liaison O–C"]').first().press('Enter');
  await p.locator('.step-draw circle.target').nth(spots(o)).press('Enter');
  await p.click('text=Étape suivante');
  const next = (await doc()).steps[1].mol;
  assert.deepEqual(next.atoms.filter((a) => a.charge).map((a) => [a.el, a.charge]).sort(), [['Mg', 1], ['O', -1]]);
  await p.click('.mech-bar >> text=Points');
  assert.ok(await p.locator('.step-draw .dot').count() >= 10); assert.equal(await p.locator('.step-draw .lone').count(), 0);
});
await test('orbitales : hyperconjugaison dessinée à la main, dans Molécule puis dans un mécanisme', {}, async (p) => {
  await smiles(p, 'C[CH2+]');
  await waitFormula(p, 'C2H5 +').catch(() => {});
  await p.waitForSelector('.ink text');
  const brush = async (k) => { await p.locator('.rail .wide', { hasText: 'Orbitale' }).click(); await p.click(`.pop [aria-label="${k}"]`); };
  const doc = await saved(p);
  const plus = doc.molecule.atoms.findIndex((a) => a.charge === 1);
  await brush('Orbitale p');
  const a = await atomAt(p, plus);
  // Tirer vers le haut oriente l'orbitale.
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x + 2, a.y - 60, { steps: 4 }); await p.mouse.up();
  assert.equal(await p.locator('.canvas .lobe').count(), 2);
  await p.waitForSelector('.orbital-card >> text=p(C)');
  await brush('Orbitale p');
  const b = await atomAt(p, 1 - plus);
  await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x + 2, b.y - 60, { steps: 4 }); await p.mouse.up();
  await p.waitForSelector('.orbital-card >> text=recouvrement liant');
  await p.click('.orbital-card >> text=Inverser la phase');
  await p.waitForSelector('.orbital-card >> text=recouvrement antiliant');
  assert.ok(await p.locator('.canvas .node').count() >= 1);
  await p.keyboard.press('Control+z');
  await p.waitForSelector('.orbital-card >> text=recouvrement liant');
  await p.click('.orbital-card >> text=2 e⁻');
  assert.equal(await p.locator('.canvas .ink .dot').count(), 2);
  assert.match(await p.locator('.overlaps').innerText(), /stabilise/);
  // Le dessin, orbitales comprises, passe dans le mécanisme et dans le fichier.
  await p.click('.top .primary');
  const svg = (await download(p, () => p.click('text=Enregistrer en SVG'))).data.toString();
  assert.match(svg, /stroke-dasharray/); assert.doesNotMatch(svg, /NaN|undefined/);
  await p.keyboard.press('Escape'); await p.waitForSelector('dialog', { state: 'detached' });
  await go(p, 'Mécanismes'); await p.click('text=Partir de mon dessin');
  assert.equal(await p.locator('.step-draw .lobe').count(), 4);
  await p.click('.modes >> text=Orbitales');
  await p.click('.orbital-strip [aria-label="π : liaison double"]');
  await p.locator('.step-draw line.target').first().press('Enter');
  assert.equal(await p.locator('.step-draw .lobe').count(), 6);
  await p.keyboard.press('Delete');
  assert.equal(await p.locator('.step-draw .lobe').count(), 4);
  await p.click('.orbital-strip [aria-label="Orbitale s"]');
  await p.locator('.step-draw line.target').first().press('Enter');
  await p.waitForSelector('text=Cette orbitale se pose sur un atome');
  const file = await saved(p);
  assert.equal(file.mechanism.steps[0].mol.orbitals.length, 2); assert.equal(file.molecule.orbitals.length, 2);
  await p.reload(); await p.waitForSelector('.step-draw .lobe');
  assert.equal(await p.locator('.step-draw .lobe').count(), 4);
});
await test('groupes, solvants, réactifs : recherche, iPr au bout d’une liaison, solvant posé', {}, async (p) => {
  const menu = async (q) => { await p.locator('.rail .wide').nth(1).click(); await p.fill('.shelf input[type=search]', q); };
  const c = await canvas(p);
  await menu('ipr'); await p.locator('.shelf-grid button[title="isopropyle"]').click();
  await p.mouse.click(c.x, c.y);
  await waitFormula(p, 'C4H10');
  // Le bout de la liaison devient OH : isopropanol.
  await menu('hydroxyle'); await p.locator('.shelf-grid button[title="hydroxyle"]').click();
  const end = await atomAt(p, 0);
  await p.mouse.click(end.x, end.y);
  await waitFormula(p, 'C3H8O');
  await menu('THF'); await p.locator('.shelf-grid button[title="tétrahydrofurane"]').click();
  await p.mouse.click(c.x + 220, c.y + 120);
  await waitFormula(p, 'C7H16O2');
  await menu('zzz'); await p.waitForSelector('text=Rien ne correspond.');
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.shelf').count(), 0);
});
await test('symboles génériques : R–MgX, calculs annoncés impossibles, mécanisme général', {}, async (p) => {
  const pickG = async (n) => { await p.locator('.rail .wide').first().click(); await p.locator('.shelf-grid button').filter({ hasText: new RegExp(`^${n}`) }).first().click(); };
  const c = await canvas(p);
  await tool(p, 'Atome C'); await p.mouse.click(c.x, c.y);
  await pickG('X');
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 70, c.y, { steps: 4 }); await p.mouse.up();
  await p.waitForFunction(() => document.querySelector('.formula')?.textContent === 'CH3X');
  await p.waitForSelector('.view3d >> text=3D impossible : le dessin contient X');
  await p.waitForSelector('.facts >> text=Impossible : masse inconnue pour X');
  await p.waitForSelector('.analysis >> text=R/S et Z/E impossibles');
  assert.match(await p.locator('#smiles').getAttribute('placeholder'), /Impossible avec X/);
  await p.click('.dock >> text=Aligner'); await p.waitForTimeout(300);
  assert.equal((await saved(p)).molecule.atoms.filter((a) => a.el === 'X').length, 1);
  await go(p, 'Stéréochimie'); await p.waitForSelector('.impossible >> text=Impossible avec X');
  await go(p, 'Réactivité'); await p.waitForSelector('.impossible'); await pick(p, 'Acides et bases'); assert.equal(await p.locator('.impossible').count(), 0);
  await go(p, 'Symétrie'); await p.click('text=Ma molécule dessinée'); await p.waitForSelector('.solid3d >> text=3D impossible');
  await go(p, 'Réactifs'); assert.ok(await p.locator('button:has-text("La molécule dessinée")').first().isDisabled());
  // Mécanisme général : Nu⁻ + R–X.
  await go(p, 'Mécanismes'); await p.click('text=Partir de mon dessin');
  await p.click('[aria-label="Ajouter une espèce"]'); await p.click('.species >> text=Nu⁻');
  await p.locator('.target[aria-label^="Atome Nu"]').press('Enter'); await p.locator('.target[aria-label^="Atome C"]').press('Enter');
  await p.locator('.target[aria-label="Liaison C–X"]').press('Enter'); await p.locator('.target[aria-label^="Atome X"]').press('Enter');
  await p.click('text=Étape suivante');
  assert.deepEqual((await saved(p)).mechanism.steps[1].mol.atoms.filter((a) => a.charge).map((a) => [a.el, a.charge]), [['X', -1]]);
  // Remplacer le symbole rend tous les calculs.
  await go(p, 'Molécule'); await tool(p, 'Atome Br');
  const at = await atomAt(p, 1); await p.mouse.click(at.x, at.y);
  await waitFormula(p, 'CH3Br'); await p.waitForSelector('text=94,94 g/mol'); await model(p);
  assert.equal(await p.locator('text=3D impossible').count(), 0);
});
await test('montages : recherche et rayons', {}, async (p) => {
  await go(p, 'Montage');
  const list = p.locator('.setups button');
  await list.nth(34).waitFor({ state: 'attached' });
  assert.ok(await list.count() >= 35);
  await p.fill('[aria-label="Chercher un montage"]', 'huile essentielle'); assert.deepEqual(await list.locator('span').allTextContents(), ['Hydrodistillation']);
  await p.fill('[aria-label="Chercher un montage"]', 'BuLi'); assert.deepEqual(await list.locator('span').allTextContents(), ['Addition à −78 °C']);
  await p.fill('[aria-label="Chercher un montage"]', 'zzz'); await p.waitForSelector('text=Aucun montage ne correspond.');
});

console.log('Réactivité');
await test('orientation : pastilles, formes de Wheland, produit dessiné', {}, async (p) => {
  await react(p, 'Benzène');
  await p.click('.empty-state >> text=Nitrobenzène');
  await p.waitForSelector('.forms');
  assert.match(await p.locator('.bench2 .pane').nth(1).innerText(), /NO2 commande : méta/);
  assert.deepEqual([await p.locator('.spot-major').count(), await p.locator('.spot-poor').count()], [2, 3]);
  const poor = p.locator('.choice.atom[aria-label*="Défavorisée"]').first();
  await poor.click();
  await p.waitForSelector('.form-bad');
  await p.locator('.choice.atom[aria-label*="Favorisée"]').first().focus(); await p.keyboard.press('Enter');
  await p.waitForSelector('.form-bad', { state: 'detached' });
  await p.click('.chip[title="Nitration"]');
  await p.click('.study-bar >> text=Ouvrir dans un onglet');
  await p.waitForFunction(() => /C6H4N2O4/.test(document.querySelector('.facts')?.innerText.replace(/\s/g, '') ?? ''));
});
await test('addition sur C=O : les trois cas du cours, et le mécanisme associé', {}, async (p) => {
  const major = (want) => p.waitForFunction((w) => [...(document.querySelectorAll('.bench3 .pane')[2]?.querySelector('.mini')?.querySelectorAll('.tag text') ?? [])].map((e) => e.textContent).sort().join('') === w, want, { timeout: 8000 });
  await react(p, 'Addition', 'O=C[C@@H](C)c1ccccc1');
  await major('SS'); assert.equal(await p.locator('.bench3 .pane').nth(2).locator('.count').first().innerText(), 'syn');
  await react(p, 'Addition', 'O=C[C@H](OC)C');
  await major('RS'); assert.equal(await p.locator('.bench3 .pane').nth(2).locator('.count').first().innerText(), 'anti');
  await p.locator('.switch input').nth(1).check();
  await major('RR');
  await p.locator('.field-line select').selectOption('h');
  await p.waitForSelector('.bench3 .warn');
  await p.click('text=Voir le mécanisme');
  await p.waitForSelector('.step');
  assert.equal(await p.locator('.step').count(), 4);
});
await test('acides et bases : choisir, filtrer, chercher', {}, async (p) => {
  await react(p, 'Acides');
  assert.match(await p.locator('.acids .pane').nth(1).innerText(), /Réaction totale/);
  await p.fill('.acids input', 'soude'); await p.waitForSelector('text=Aucun couple ne correspond.');
  await p.fill('.acids input', 'naoh'); await p.locator('.pk td:last-child button').click();
  assert.match(await p.locator('.acids .pane').nth(1).innerText(), /Équilibre vers la gauche/);
  await p.fill('.acids input', ''); await p.click('.acids .chip >> text=S–H');
  assert.equal(await p.locator('.pk tbody tr').count(), 3);
  await p.click('.acids .chip >> text=Inorganiques');
  assert.deepEqual(await p.locator('.pk tbody small').allInnerTexts(), ['Sulfure d’hydrogène']);
  await p.click('.acids .chip >> text=S–H');
  await p.click('.pk th >> text=Acide');
  const names = await p.locator('.pk tbody td:first-child small').allInnerTexts();
  assert.ok(names.includes('Acide phosphorique') && names.includes('Eau') && !names.some((x) => /triflique|APTS/.test(x)));
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })));
  await p.fill('.acids input', 'phosphorique'); await p.locator('.pk td:first-child button').click();
  assert.deepEqual(await p.locator('.steps-acid .chip').allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, ' '))), ['H3PO4 2,12', 'H2PO4⁻ 7,21', 'HPO4²⁻ 12,32']);
});
await test('oxydants et réducteurs : de l’ester à l’aldéhyde', {}, async (p) => {
  await react(p, 'Oxydants');
  await p.locator('.from-to select').first().selectOption('ester');
  await p.locator('.from-to select').nth(1).selectOption('aldehyde');
  assert.deepEqual(await p.locator('.agent').count(), 1);
  await p.click('.agent >> text=Voir le mécanisme');
  await p.waitForSelector('.step');
  assert.equal(await p.locator('.step-next .bad').count(), 0);
});
await test('faces Re et Si, groupes pro-R et pro-S, syn et anti', {}, async (p) => {
  await stereo(p, 'Faces', 'CC=O'); await p.waitForSelector('text=Faces énantiotopes');
  await go(p, 'Molécule'); await stereo(p, 'Faces', 'OC(=O)CC(O)(CC(=O)O)C(=O)O'); await p.waitForSelector('text=Groupes diastéréotopes');
  await go(p, 'Molécule'); await stereo(p, 'Faces', 'O[C@@H](C(=O)O)[C@H](O)C(=O)O'); await p.waitForSelector('.zigzag');
  assert.match(await p.locator('.stack').innerText(), /anti .*érythro/);
});
await test('excès énantiomérique : pouvoir rotatoire signé, valeurs impossibles', {}, async (p) => {
  await stereo(p, 'Excès');
  const f = p.locator('.fields input');
  await f.nth(0).fill('-1,09'); await f.nth(2).fill('0,01'); await f.nth(3).fill('-123');
  await p.waitForFunction(() => /88,6\s%/.test(document.querySelector('.excess').innerText));
  await f.nth(0).fill('abc'); assert.equal(await f.nth(0).getAttribute('aria-invalid'), 'true');
  await f.nth(0).fill('5'); await p.waitForSelector('.excess .warn');
});

console.log('Organométallique, représentations, calculs de TP');
await test('décompte d’électrons : ferrocène, ajout, amas', {}, async (p) => {
  await go(p, 'Complexes'); await pick(p, 'Décompte');
  assert.match(await p.innerText('.count-lab .total'), /18/);
  await p.click('text=Ligands X'); await p.locator('.count-lab .chip', { hasText: /^Cl$/ }).click();
  assert.match(await p.innerText('.count-lab .total'), /19/);
  assert.match(await p.innerText('.count-lab [role=status]'), /Fe\(III\)/);
  await p.locator('[aria-label="Charge du complexe +"]').click();
  assert.match(await p.innerText('.count-lab .total'), /18/);
  await p.click('text=Amas'); assert.match(await p.innerText('.count-lab details[open] >> nth=-1'), /= 48[\s\S]*= 3[\s\S]*Triangle/);
});
await test('cycle catalytique : clavier, réponses cachées, partenaires', {}, async (p) => {
  await go(p, 'Complexes'); await pick(p, 'Étapes');
  await p.click('.pathlab >> text=Acide acétique');
  assert.equal(await p.locator('.arc').count(), 4);
  await p.locator('.arc').nth(1).focus(); await p.keyboard.press('Enter');
  assert.match(await p.innerText('.pathlab .story'), /Insertion migratoire[\s\S]*18\s+16\s+−2/);
  await p.click('.pathlab [role=switch]');
  assert.doesNotMatch(await p.innerText('.pathlab .story-text'), /Insertion/); assert.equal(await p.locator('.ring-svg .tally').count(), 0);
  await p.click('text=Voir la réponse'); assert.match(await p.innerText('.pathlab .story-text'), /Insertion/);
  await p.click('.pathlab >> text=Couplages croisés'); await p.click('.path-pane >> text=Negishi'); assert.match(await p.textContent('.ring-svg'), /ZnX/);
});
await test('champ cristallin : du complexe à ses orbitales d', {}, async (p) => {
  await complex(p, '[Fe(CN)6]'); await p.click('text=Voir le champ de ces ligands');
  const t = await p.innerText('.field-lab'); assert.match(t, /Fe\(II\)\s*:\s*d6/); assert.match(t, /4, paramagnétique/); assert.match(t, /0, diamagnétique/); assert.match(t, /−2,4 Δo\s*\+ 2 P/);
});
await test('réduire, combiner, vibrations et orbitales adaptées', {}, async (p) => {
  await go(p, 'Symétrie'); await pick(p, 'Réduire');
  assert.match(await p.innerText('.gamma >> nth=0'), /Γ = A1 \+ E/);
  await p.locator('.entry input').first().fill('2'); assert.match(await p.innerText('.reps'), /Ce n’est pas une représentation/);
  await pick(p, 'Vibrations'); assert.match(await p.innerText('.story'), /3 modes\s+2A1 \+ B2/);
  await p.locator('.chooser summary').nth(1).click(); await p.locator('.shapes button', { hasText: 'mer-L' }).click();
  assert.match(await p.innerText('.story'), /2A1 \+ B2[\s\S]*3 en IR/);
  await smiles(p, 'c1ccccc1').catch(() => {});
  await go(p, 'Molécule'); await smiles(p, 'c1ccccc1'); await p.waitForTimeout(1500); await go(p, 'Symétrie'); await pick(p, 'Vibrations'); await p.click('text=Ma molécule dessinée'); await p.click('.story .segments >> text=Orbitales');
  await p.waitForFunction(() => /D6h/.test(document.querySelector('.story')?.textContent ?? ''), null, { timeout: 15000 });
  assert.match(await p.innerText('.story'), /Γ = B2g \+ E1g \+ A2u \+ E2u/);
  await p.locator('.solid3d .atom-number').nth(3).waitFor({ state: 'attached' });
});
await test('calculs de TP : dilution, étalonnage, cinétique, potentiel négatif', {}, async (p) => {
  await go(p, 'Réactifs'); await pick(p, 'Solutions');
  assert.match(await p.innerText('.lab'), /0,5844 g/);
  await p.click('text=Diluer cette solution'); assert.match(await p.innerText('.lab .pane >> nth=1'), /0,08278/);
  await pick(p, 'Étalonnage'); await p.fill('.data-box textarea', 'C;A\n0;0\n1;2\n2;4\nabc'); await p.getByLabel('Mesure de l’inconnue (y)').fill('3');
  assert.match(await p.innerText('.lab'), /3 points lus[\s\S]*Ligne illisible\s*: 5/); assert.match(await p.innerText('.lab'), /Valeur lue \(x\)\s+1,5/);
  await pick(p, 'Cinétique'); await p.click('text=Mettre un exemple'); assert.match(await p.innerText('.lab'), /Meilleur alignement : ordre 2/);
  await pick(p, 'Électrochimie'); await p.getByLabel('Potentiel lu (V)').fill('-0,5'); assert.match(await p.innerText('.lab .pane >> nth=0'), /−0,259\s*V/);
});

console.log('Hors ligne, sécurité, accessibilité');
await test('confidentialité, mentions légales et texte des licences', {}, async (p) => {
  await p.keyboard.press('?');
  await p.click('dialog >> text=Confidentialité, mentions légales et licences');
  await p.click('dialog >> text=Lire le texte des licences');
  await p.waitForFunction(() => /Permission is hereby granted/.test(document.querySelector('.licences')?.textContent ?? ''));
  assert.match(await p.innerText('dialog'), /Covalium \d+\.\d+\.\d+[\s\S]*Confidentialité[\s\S]*Mentions légales[\s\S]*OpenChemLib/);
});
await test('fonctionne hors ligne, 3D comprise', { chromiumOnly: true,}, async (p, ctx) => {
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForTimeout(1500);
  await ctx.setOffline(true);
  await p.reload();
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await waitVerdict(p, 'R');
  await p.waitForTimeout(500);
  await model(p);
});
await test('la politique de sécurité bloque scripts injectés et appels externes', {}, async (p) => {
  const r = await p.evaluate(async (origin) => {
    const s = document.createElement('script');
    s.textContent = 'window.pirate = 1';
    document.body.append(s);
    // Dans un minuteur : l'outil de test est lui-même autorisé à évaluer du code.
    const evaluated = await new Promise((ok) => setTimeout(() => { try { ok(!!Function('return 1')()); } catch { ok(false); } }));
    const leaked = await fetch('https://example.com/').then(() => true, () => false);
    void origin;
    return { injected: 'pirate' in window, evaluated, leaked, csp: document.querySelector('meta[http-equiv]').content };
  }, base);
  p.expected = true;
  assert.deepEqual([r.injected, r.evaluated, r.leaked], [false, false, false]);
  assert.doesNotMatch(r.csp, /unsafe/);
});
for (const [name, options] of [['clair', {}], ['sombre', { colorScheme: 'dark' }]]) {
  await test(`accessibilité, thème ${name}`, options, async (p) => {
    const check = async (where) => {
      // Injecté par le protocole de test, donc hors de la politique de sécurité de la page.
      const r = await p.evaluate(`(() => { const module = undefined; ${axe}; return window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }); })()`);
      assert.deepEqual(r.violations.map((v) => `${where} ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`), []);
    };
    await check('accueil');
    await p.click('.other');
    await check('tableau périodique');
    await p.keyboard.press('Escape');
    await p.click('.switcher >> text=Bibliothèque');
    await check('exemples');
    await p.click('.switcher >> text=Analyse');
    await smiles(p, 'C[C@@H](O)C(=O)O');
    await waitVerdict(p, 'R');
    await p.waitForTimeout(500);
    await model(p);
    await check('analyse');
    await p.click('text=Exporter');
    await check('export');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'detached' });
    await p.keyboard.press('?');
    await p.waitForSelector('dialog');
    await check('aide');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'detached' });
    for (const v of ['Cram', 'Faces', 'Axes', 'Classer', 'Excès', 'Comparer']) { await stereo(p, v); await p.waitForTimeout(400); await check(`stéréo ${v}`); }
    await p.click('.more > button'); await check('menu Plus'); await p.keyboard.press('Escape');
    for (const [v, q] of [['Benzène', 'Cc1ccc(N)cc1'], ['Addition', 'O=C[C@H](OC)C'], ['Acides', ''], ['Oxydants', '']]) { if (q) { await go(p, 'Molécule'); await smiles(p, q); } await go(p, 'Réactivité'); await pick(p, v); await p.waitForTimeout(200); for (const e of await p.locator('.work summary').all()) await e.click(); await check(`réactivité ${v}`); }
    for (const v of ['Chaises', 'E2', 'SN2', 'Époxyde', 'Aldol']) { await lab(p, v); await check(`cyclohexane ${v}`); }
    await symmetry(p, 'Éléments', 'Benzène'); await p.locator('.op').first().click(); await check('éléments');
    await go(p, 'Mécanismes'); await p.waitForSelector('.mech-start summary'); await check('mécanismes, départ'); await sample(p, 'Saponification'); await check('mécanismes'); await p.locator('.step-text button').first().click(); await p.locator('[aria-label="Ajouter une espèce"]').first().click(); await check('mécanismes, réglages');
    await symmetry(p, 'Trouver', 'Ammoniac'); await p.locator('.big-answers button').first().click(); await check('arbre');
    await symmetry(p, 'Tables'); await p.locator('.chars thead button').nth(1).click(); await check('tables');
    for (const v of ['Réduire', 'Vibrations']) { await pick(p, v); await p.waitForTimeout(300); await openAll(p); await check(`symétrie ${v}`); }
    await p.click('.story .segments >> text=Orbitales'); await p.locator('.shapes button', { hasText: 'Benzène' }).click(); await p.waitForTimeout(300); await check('orbitales adaptées');
    await go(p, 'Complexes');
    for (const v of ['Décompte', 'Étapes', 'Champ', 'Phosphines']) { await pick(p, v); await p.waitForTimeout(150); await openAll(p); await check(`complexes ${v}`); }
    await pick(p, 'Structure');
    await complex(p, '[CoCl2(en)2]'); await p.click('text=Voir deux arêtes'); await p.click('.bar3d >> text=Miroir'); await check('complexes');
    await p.click('.complexlab >> text=Composer'); await check('composer');
    await go(p, 'Éléments'); await check('tableau');
    await extras(p, 'Couleurs de tendance', 'Recherche', 'Comparer', 'Carte', 'Quiz', 'Cases');
    for (const l of ['Rayon', 'Électronégativité', 'Demi-vie']) { await p.locator('.under > .chip', { hasText: new RegExp(`^${l}$`) }).click(); await check(`tendance ${l}`); }
    await p.click('.options > button'); await check('options'); await p.keyboard.press('Escape');
    await extras(p, 'Curseur de température'); await p.click('.heat >> text=Fer fondu'); await check('température');
    for (const z of [17, 26, 92, 118]) { await atom(p, z); await p.waitForTimeout(300); await check(`fiche ${z}`); }
    await p.click('.sheet-tabs >> text=Isotopes'); await check('isotopes');
    for (const v of ['Comparer', 'Carte', 'Quiz']) { await p.click(`.atoms .subnav >> text=${v}`); await p.waitForTimeout(200); await check(v); }
    await p.locator('.replies button').first().click(); await check('réponse'); await p.click('.el-quiz >> text=Trouver la case'); await check('case');
    await go(p, 'Réactifs');
    await check('tableau vide');
    await aspirin(p);
    await p.fill('.combo input >> nth=0', 'acide');
    await p.waitForSelector('.combo li');
    await check('tableau');
    for (const v of ['Solutions', 'Étalonnage', 'Cinétique', 'Électrochimie']) { await pick(p, v); await openAll(p); for (const e of await p.locator('text=Mettre un exemple').all()) await e.click().catch(() => {}); await check(`calculs ${v}`); }
    await pick(p, 'Tableau');
    await setup(p, 'Extraction');
    const at = await pieceAt(p, 'decanter', 0.3);
    await p.mouse.click(at.x, at.y);
    await check('montage');
    const n = await p.locator('.bench [data-note]').first().boundingBox();
    await p.mouse.click(n.x + 10, n.y + 6);
    await check('légende');
  });
}

console.log('Tailles d’écran et tactile');
for (const [w, h, touch] of [[1920, 1080], [1366, 768], [1180, 820, true], [820, 1180, true], [390, 844, true]]) {
  await test(`aucun débordement en ${w} × ${h}`, { viewport: { width: w, height: h }, hasTouch: !!touch }, async (p) => {
    await p.click(w <= 860 ? '.tabs >> text=Bibliothèque' : '.switcher >> text=Bibliothèque');
    await p.click('.examples >> text=Testostérone');
    await p.waitForSelector('.verdict', { state: 'attached' });
    await p.waitForTimeout(500);
    if (w > 860) await model(p);
    if (w <= 860) await p.click('.tabs >> text=Dessin');
    const o = await p.evaluate(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('page');
      for (const e of document.querySelectorAll('.top button, .dock button, .toggles button, .tabs button, .bar3d button')) {
        const r = e.getBoundingClientRect();
        if (r.width && (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)) out.push(e.title || e.textContent);
      }
      return out;
    });
    assert.deepEqual(o, []);
    if (shots) await p.screenshot({ path: `${shots}/ecran-${w}.png` });
    for (const [name, run] of [['mécanismes, départ', () => go(p, 'Mécanismes')], ['mécanismes', () => sample(p, 'Estérification de Fischer')], ['projections', async () => { await stereo(p, 'Cram'); await p.waitForSelector('.board'); }], ['classer', () => stereo(p, 'Classer')], ['excès', () => stereo(p, 'Excès')], ['faces', () => stereo(p, 'Faces')], ['benzène', () => react(p, 'Benzène', 'CC(=O)Nc1ccc(C)cc1')], ['addition', () => react(p, 'Addition', 'O=C[C@H](OC)C')], ['acides', () => react(p, 'Acides')], ['redox', async () => { await react(p, 'Oxydants'); await p.click('text=Voir le tableau complet'); }], ['elements', () => symmetry(p, 'Éléments', 'Benzène')], ['arbre', () => symmetry(p, 'Trouver', 'Ammoniac')], ['tables', () => symmetry(p, 'Tables')], ['réduire', () => pick(p, 'Réduire')], ['vibrations', async () => { await pick(p, 'Vibrations'); await p.click('.story .segments >> text=Orbitales'); }], ['décompte', async () => { await go(p, 'Complexes'); await pick(p, 'Décompte'); }], ['cycles', () => pick(p, 'Étapes')], ['champ', () => pick(p, 'Champ')], ['phosphines', () => pick(p, 'Phosphines')], ['complexes', async () => { await pick(p, 'Structure'); await complex(p, '[CoCl2(en)2]'); await p.click('.bar3d >> text=Miroir'); }], ['composer', () => p.click('.complexlab >> text=Composer')], ['comparer', () => stereo(p, 'Comparer')], ['e2', () => lab(p, 'E2', 'Chlorure de néomenthyle')], ['aldol', () => lab(p, 'Aldol')], ['tableau-periodique', async () => { await go(p, 'Éléments'); await p.waitForSelector('.big-table'); }], ['fiche', () => atom(p, 26)], ['isotopes', () => p.click('.sheet-tabs >> text=Isotopes')], ['duel-elements', async () => { await extras(p, 'Comparer', 'Carte', 'Quiz', 'Curseur'); await p.click('.atoms .subnav >> text=Comparer'); }], ['carte', () => p.click('.atoms .subnav >> text=Carte')], ['quiz', () => p.click('.atoms .subnav >> text=Quiz')], ['temperature', () => p.click('.atoms .subnav >> text=Tableau')], ['reactifs', () => aspirin(p)], ['solutions', () => pick(p, 'Solutions')], ['etalonnage', async () => { await pick(p, 'Étalonnage'); await p.click('text=Mettre un exemple'); }], ['cinetique', async () => { await pick(p, 'Cinétique'); await p.click('text=Mettre un exemple'); }], ['electrochimie', () => pick(p, 'Électrochimie')], ['montage', () => setup(p, 'Distillation simple')]]) {
      await run();
      await p.waitForTimeout(100);
      // Une barre de défilement en hauteur ne doit pas en faire naître une autre en largeur.
      const wide = await p.evaluate(() => [...document.querySelectorAll('.app *')].filter((e) => { const c = getComputedStyle(e); return c.overflowX === 'auto' && c.overflowY === 'auto' && e.scrollHeight > e.clientHeight + 1 && e.scrollWidth > e.clientWidth + 1 && e.offsetWidth - e.clientWidth > 5 && e.scrollWidth <= e.offsetWidth; }).map((e) => `${e.tagName} ${e.className}`));
      assert.deepEqual(wide, [], `${name}, barre en trop`);
      const over = await p.evaluate(() => [...document.querySelectorAll('.top button, .dock button, .page input, .page output, .equation, .pane')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5);
      }).map((e) => e.title || e.ariaLabel || e.className).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []));
      assert.deepEqual(over, [], name);
      if (shots) await p.screenshot({ path: `${shots}/${name}-${w}.png` });
    }
  });
}
await test('cyclohexane : groupes serrés avec un phényle, puis les autres espaces', {}, async (p) => {
  await go(p, 'Cyclohexane');
  const put = async (group, at) => { await p.locator('main button').filter({ hasText: new RegExp(`^${group}$`) }).first().click(); await p.locator(`[aria-label^="${at}"]`).first().press('Enter'); };
  for (const n of [1, 2, 3, 6]) for (const f of ['haut', 'bas']) await put(n % 2 ? 'C6H5' : 'COOH', `Position ${n}, vers le ${f}`);
  for (const f of ['haut', 'bas']) await put('C2H5', `Position 1, vers le ${f}`);
  await p.locator('.subnav button', { hasText: 'poxyde' }).click();
  await p.locator('.subnav button', { hasText: 'Chaises' }).click();
  await p.locator('main button', { hasText: 'Ouvrir dans Molécule' }).first().click();
  await p.waitForFunction(() => /C/.test([...document.querySelectorAll('input')].at(-1).value));
  assert.ok(await p.locator('.docu .close').count(), 'l’onglet suit la molécule');
  await go(p, 'Symétrie');
  await p.waitForSelector('.big-group');
  await go(p, 'Molécule');
  assert.ok(await p.locator('.dock').count());
});
await test('une erreur dans un espace n’arrête pas les autres', {}, async (p) => {
  p.expected = true;
  await p.evaluate(() => { const exec = RegExp.prototype.exec; window.__fix = () => { RegExp.prototype.exec = exec; }; RegExp.prototype.exec = function (s) { if (s === 'C3v') throw new Error('panne provoquée'); return exec.call(this, s); }; });
  await go(p, 'Symétrie');
  await p.waitForSelector('.broken');
  await go(p, 'Complexes');
  await p.waitForSelector('.complexlab');
  await go(p, 'Molécule');
  await smiles(p, 'CCO');
  await p.waitForSelector('.dock');
  await go(p, 'Symétrie');
  await p.evaluate(() => window.__fix());
  // L'espace a pu se rouvrir seul entre-temps : c'est voulu.
  await p.click('text=Rouvrir', { timeout: 1500 }).catch(() => {});
  await p.waitForSelector('.big-group', { timeout: 3000 });
  assert.equal(await p.locator('.broken').count(), 0);
});
await test('exercice commencé, puis onglet fermé : la page tient', {}, async (p) => {
  await smiles(p, 'OCC[C@H](O)[C@@H](N)CCC(=O)O');
  await p.click('[aria-label="Nouveau dessin"]');
  await smiles(p, 'C[C@H](O)C(=O)O');
  await p.locator('.docu .name').first().click();
  await stereo(p, 'Classer');
  for (let i = 0; i < 4; i++) await p.locator('.slots button').nth(i).click();
  await p.locator('.docu .name').first().click();
  await p.waitForSelector('.exercise');
  await p.locator('.docu.on .close').click();
  await p.waitForSelector('.exercise');
  await p.waitForFunction(() => document.querySelectorAll('.slots .rank-none').length === 4);
});
await test('un affichage abîmé se reconstruit tout seul, sans perdre le dessin', {}, async (p) => {
  p.expected = true;
  await smiles(p, 'CCO');
  await waitFormula(p, 'C2H6O');
  // Une seule panne au milieu d'un changement d'espace, comme avec une extension qui déplace des nœuds.
  await p.evaluate(() => { const old = Node.prototype.insertBefore; Node.prototype.insertBefore = function (...a) { if (a[0].tagName === 'MAIN') { Node.prototype.insertBefore = old; throw new Error('panne provoquée'); } return old.apply(this, a); }; });
  await go(p, 'Symétrie');
  await p.waitForTimeout(1200);
  await p.waitForSelector('.big-group');
  await p.evaluate(() => document.querySelector('.app > main').remove());
  await go(p, 'Molécule');
  await p.waitForSelector('.dock');
  await waitFormula(p, 'C2H6O');
});
await test('la navigation ne chevauche jamais les boutons, en français et en anglais', {}, async (p) => {
  const bad = [];
  for (const l of ['FR', 'EN']) {
    await p.click(`.lang >> text=${l}`);
    for (let w = 730; w <= 1930; w += 30) {
      await p.setViewportSize({ width: w, height: 800 });
      if (await p.evaluate(() => {
        const r = (e) => e.getBoundingClientRect();
        const nav = [...document.querySelectorAll('.spaces button')].map(r);
        return [...document.querySelectorAll('.top button')].filter((e) => !e.closest('.spaces')).map(r).some((o) => nav.some((n) => o.left < n.right && n.left < o.right && o.top < n.bottom && n.top < o.bottom));
      })) bad.push(`${l} ${w}`);
      // Chaque onglet se voit en entier, sans avoir à faire défiler.
      const cut = await p.evaluate(() => [...document.querySelectorAll('.spaces button')].filter((e) => { const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left < 0 || r.right > innerWidth + 0.5 || !e.contains(at); }).map((e) => e.textContent));
      if (cut.length) bad.push(`${l} ${w} : ${cut}`);
    }
  }
  assert.deepEqual(bad, []);
});
await test('sur téléphone, un dégradé signale les onglets cachés', { hasTouch: true, viewport: { width: 390, height: 844 } }, async (p) => {
  const more = () => p.getAttribute('.spaces', 'data-more');
  await p.waitForFunction(() => document.querySelector('.spaces').dataset.more === 'right', null, { timeout: 3000 });
  await p.evaluate(() => { const e = document.querySelector('.spaces'); e.scrollLeft = e.scrollWidth; });
  await p.waitForFunction(() => document.querySelector('.spaces').dataset.more === 'left', null, { timeout: 3000 }).catch(async () => assert.equal(await more(), 'left', await p.evaluate(() => { const e = document.querySelector('.spaces'); return `${e.scrollLeft} ${e.scrollWidth} ${e.clientWidth}`; })));
});
await test('Android avec une souris : « Ouvrir » montre tous les fichiers', { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }, async (p) => {
  assert.equal(await p.getAttribute('input[type=file]', 'accept'), null);
});
await test('sur téléphone, « Regarder à l’opposé de d » ouvre la 3D orientée', { hasTouch: true, viewport: { width: 390, height: 844 } }, async (p) => {
  await smiles(p, 'C[C@@H](O)C(=O)O');
  await p.click('.explain .secondary');
  await p.waitForSelector('.sense[data-sense="horaire"]', { timeout: 40000 });
  assert.ok(await p.locator('.stage canvas').isVisible());
});
await test('pincer agrandit la feuille sans dessiner ; stylet puis doigt : le doigt déplace', { chromiumOnly: true, hasTouch: true, viewport: { width: 1180, height: 820 } }, async (p) => {
  const c = await canvas(p);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const zoom = async () => Number((await p.locator('.canvas > svg > g').getAttribute('transform')).match(/scale\(([\d.]+)/)[1]);
  const before = await zoom();
  await touch('touchStart', [[c.x - 40, c.y]]);
  await touch('touchStart', [[c.x - 40, c.y], [c.x + 40, c.y]]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [[c.x - 40 - 12 * i, c.y], [c.x + 40 + 12 * i, c.y]]);
  await touch('touchEnd', []);
  assert.ok((await zoom()) > before * 1.8);
  assert.equal(await p.locator('.formula').count(), 0, 'rien n’est dessiné');
  await touch('touchStart', [[c.x, c.y]]);
  await touch('touchEnd', []);
  await waitFormula(p, 'C2H6');
  await p.evaluate(({ x, y }) => {
    const el = document.querySelector('.canvas');
    el.setPointerCapture = () => {};
    for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { pointerType: 'pen', pointerId: 77, clientX: x, clientY: y + 200, bubbles: true, button: 0 }));
  }, c);
  await waitFormula(p, 'C4H12');
  await touch('touchStart', [[c.x + 200, c.y]]);
  await touch('touchMove', [[c.x + 260, c.y + 30]]);
  await touch('touchEnd', []);
  await p.waitForTimeout(200);
  assert.equal(await formula(p), 'C4H12');
  // Réglage : le doigt dessine aussi, même après un stylet, et le choix survit au rechargement.
  await p.click('.toggles >> text=Doigt');
  await touch('touchStart', [[c.x + 200, c.y - 200]]);
  await touch('touchEnd', []);
  await waitFormula(p, 'C6H18');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('covalium.reglages')).finger), true);
});
/** Envoie des contacts de types différents, comme le font un stylet et une main. */
const contact = (p, sel, list) => p.evaluate(async ([s, l]) => {
  const el = document.querySelector(s); el.setPointerCapture = () => {};
  for (const [type, kind, id, x, y] of l) { const e = new PointerEvent(type, { pointerType: kind, pointerId: id, clientX: x, clientY: y, bubbles: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }); (document.elementFromPoint(x, y)?.closest(s) ? document.elementFromPoint(x, y) : el).dispatchEvent(e); await new Promise(requestAnimationFrame); }
}, [sel, list]);
await test('stylet : la main posée avant ou pendant le tracé ne dessine pas et ne zoome pas', { viewport: { width: 1180, height: 820 } }, async (p) => {
  const c = await canvas(p);
  const zoom = () => p.locator('.canvas > svg > g').getAttribute('transform');
  const before = await zoom();
  // La paume se pose, le stylet trace, la paume bouge, tout se lève.
  await contact(p, '.canvas', [['pointerdown', 'touch', 5, c.x + 150, c.y + 180], ['pointerdown', 'pen', 9, c.x, c.y], ['pointermove', 'touch', 5, c.x + 190, c.y + 220], ['pointermove', 'pen', 9, c.x + 50, c.y + 2], ['pointerdown', 'touch', 6, c.x + 100, c.y + 240], ['pointermove', 'touch', 6, c.x + 10, c.y + 90], ['pointerup', 'touch', 6, c.x + 10, c.y + 90], ['pointermove', 'pen', 9, c.x + 60, c.y + 2], ['pointerup', 'pen', 9, c.x + 60, c.y + 2], ['pointerup', 'touch', 5, c.x + 190, c.y + 220]]);
  await waitFormula(p, 'C2H6');
  assert.equal(await zoom(), before, 'la feuille ne bouge pas');
  const d = await saved(p);
  const [a, b] = d.molecule.atoms;
  assert.ok(Math.abs(b.y - a.y) < 1e-6 && b.x > a.x, 'la liaison suit le stylet, pas la paume');
});
await test('montage : la main posée pendant qu’un stylet déplace une pièce ne zoome pas', { viewport: { width: 1366, height: 860 } }, async (p) => {
  await setup(p, 'Distillation simple');
  const at = await pieceAt(p, 'flask1', 0.75);
  const k = () => p.evaluate(() => document.querySelector('.bench svg > g').getAttribute('transform').match(/scale\(([\d.]+)/)[1]);
  const [before, x0] = [await k(), (await pieceAt(p, 'flask1')).x];
  await contact(p, '.canvas.bench', [['pointerdown', 'pen', 9, at.x, at.y], ['pointermove', 'pen', 9, at.x + 30, at.y], ['pointerdown', 'touch', 5, at.x + 250, at.y + 60], ['pointermove', 'touch', 5, at.x + 320, at.y + 90], ['pointermove', 'pen', 9, at.x + 60, at.y], ['pointerup', 'pen', 9, at.x + 60, at.y], ['pointerup', 'touch', 5, at.x + 320, at.y + 90]]);
  await p.waitForTimeout(100);
  assert.equal(await k(), before);
  assert.ok(Math.abs((await pieceAt(p, 'flask1')).x - x0 - 60) < 6, 'le montage a suivi le stylet');
});

console.log('Retours de la 0.9.0');
/** Part des points qui changent entre deux captures. */
const changed = async (p, a, b) => p.evaluate(async ([x, y]) => {
  const read = async (t) => { const i = new Image(); i.src = `data:image/png;base64,${t}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
  const [m, n] = [await read(x), await read(y)];
  let d = 0; for (let i = 0; i < m.length; i += 4) if (Math.abs(m[i] - n[i]) + Math.abs(m[i + 1] - n[i + 1]) + Math.abs(m[i + 2] - n[i + 2]) > 40) d++;
  return d / (m.length / 4);
}, [a.toString('base64'), b.toString('base64')]);
/** Image stable de la 3D. Dans WebKit, Playwright ajoute lui-même une feuille de style pour photographier : la politique de sécurité la refuse, et c'est normal. */
const look = async (p, sel = '.stage canvas') => { await p.mouse.move(3, 3); await p.waitForTimeout(900); p.shooting = true; try { return await p.locator(sel).first().screenshot(); } finally { await p.waitForTimeout(100); p.shooting = false; } };
const fingers = async (p) => { const cdp = await p.context().newCDPSession(p); return (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); };
const LYING = { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true, chromiumOnly: true };
const TALL = { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, chromiumOnly: true };

await test('un espace dont le téléchargement d’avance finit pendant son ouverture s’affiche', { serviceWorkers: 'block' }, async (p) => {
  // Le fichier de l'espace est retenu, puis rendu juste après le premier dessin et avant les effets, retardés exprès.
  let free; const held = new Promise((ok) => { free = ok; }); let asked = false;
  await p.route(/assets\/Reactivity-.*\.js/, async (r) => { asked = true; await held; await r.continue(); });
  await p.evaluate(() => {
    const later = window.setTimeout.bind(window); const frame = window.requestAnimationFrame.bind(window); window.slow = false;
    window.setTimeout = (f, d, ...a) => later(f, window.slow && (d ?? 0) < 120 ? 1500 : d, ...a);
    window.requestAnimationFrame = (f) => (window.slow ? later(() => f(performance.now()), 1500) : frame(f));
  });
  for (let i = 0; i < 80 && !asked; i++) await p.waitForTimeout(250);
  assert.ok(asked, 'le téléchargement d’avance a commencé');
  await p.evaluate(() => { window.slow = true; [...document.querySelectorAll('.spaces button, .spaces a')].find((b) => b.textContent.includes('Réactivité')).click(); });
  free(); await p.waitForTimeout(1200); await p.evaluate(() => { window.slow = false; });
  await p.waitForSelector('.app > main:not(.waiting)', { timeout: 8000 });
});
await test('n° 14 : sur Android, un fichier annoncé vide s’ouvre quand même', { userAgent: 'Mozilla/5.0 (Linux; Android 15; Redmi Note 13 Pro) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36', viewport: { width: 390, height: 844 } }, async (p) => {
  const file = await readFile(new URL('./exemples/enregistre-sur-android.covalium', import.meta.url), 'utf8');
  // Côté natif imité : il lit le fichier jusqu'au bout et n'en rend que le nom et le texte.
  await p.context().addInitScript((text) => {
    globalThis.asked = [];
    globalThis.__TAURI__ = { core: { invoke: async (cmd) => { asked.push(cmd); return cmd === 'open_file' ? globalThis.reply ?? { name: 'itre.covalium', text, error: null } : cmd === 'take_opened' ? [] : null; } } };
  }, file);
  await p.reload(); await p.waitForSelector('.canvas svg');
  const open = async () => { await p.click('.top [aria-label^="Ouvrir"]'); };
  await open();
  await p.waitForFunction(() => document.querySelectorAll('.docu').length > 0 && [...document.querySelectorAll('.docu input, .docu')].some((e) => /itre/.test(e.value ?? e.textContent)));
  assert.ok((await p.evaluate(() => asked)).includes('open_file'), 'le sélecteur natif est utilisé');
  assert.ok((await saved(p)).molecule.atoms.length > 0);
  for (const [reply, said] of [[{ name: 'a.covalium', text: '', error: null }, /est vide/], [{ name: 'a.covalium', text: '{"format":"covalium","mole', error: null }, /abîmé/], [{ name: 'a.covalium', text: '{"x":1}', error: null }, /pas un document/], [{ name: 'a.covalium', text: '', error: 'trop' }, /trop volumineux/]]) {
    await p.evaluate((r) => { globalThis.reply = r; }, reply);
    await open(); await p.waitForFunction((t) => new RegExp(t).test(document.body.innerText), said.source, { timeout: 5000 });
  }
});
await test('n° 5 : un azote à quatre liaisons est signalé et corrigé en un geste', {}, async (p) => {
  const doc = { format: 'covalium', version: 1, molecule: { atoms: [['C', 0, 0, 0], ['N', 1, 0, 0], ['O', 1.5, 0.87, 0], ['O', 1.5, -0.87, -1]].map(([el, x, y, charge], i) => ({ id: i + 1, el, x, y, charge, isotope: 0, hydrogens: null })), bonds: [[1, 2, 1], [2, 3, 2], [2, 4, 1]].map(([a, b, order], i) => ({ id: 10 + i, a, b, order, stereo: 'none' })) } };
  await p.locator('input[type="file"]').first().setInputFiles({ name: 'nitro.covalium', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
  await p.click('button:has-text("N⁺")');
  await waitFormula(p, 'CH3NO2');
  assert.equal(await p.locator('button:has-text("Mettre N⁺")').count(), 0);
});
await test('n° 2 : montrer tous les axes et tous les plans change vraiment la 3D', {}, async (p) => {
  await go(p, 'Symétrie');
  await p.locator('.shapes button', { hasText: 'C2h' }).first().click(); await p.waitForSelector('.stage canvas');
  const off = await look(p);
  await p.click('.switch >> text=Montrer tous les axes'); const on = await look(p);
  assert.ok(await changed(p, off, on) > 0.02, 'les éléments apparaissent');
  await p.click('.switch >> text=Montrer tous les axes'); const again = await look(p);
  assert.ok(await changed(p, off, again) < 0.002, 'et disparaissent');
});
await test('n° 9 et E : approcher, éloigner, tourner, puis recentrer rend la vue de départ', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)C(=O)O'); await waitVerdict(p, 'R'); await model(p);
  const start = await look(p);
  const b = await p.locator('.stage').boundingBox(); const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 90, y + 50, { steps: 8 }); await p.mouse.up();
  await p.click('.corner3d [aria-label="Approcher la 3D"]'); await p.click('.corner3d [aria-label="Approcher la 3D"]');
  assert.ok(await changed(p, start, await look(p)) > 0.03, 'la vue a changé');
  await p.click('.corner3d [aria-label="Recentrer la 3D"]');
  assert.ok(await changed(p, start, await look(p)) < 0.004, 'la vue de l’ouverture');
  await p.click('.corner3d [aria-label="Éloigner la 3D"]');
  assert.ok(await changed(p, start, await look(p)) > 0.01);
});
await test('n° 10 : rangs et E/Z d’une double liaison sur la 3D, avec le même bouton', {}, async (p) => {
  for (const [s, v] of [['C/C(Br)=C(N)/C', null], ['C/C(Br)=C(/N)C', null]]) {
    await smiles(p, s); await p.waitForSelector('.verdict strong'); await model(p);
    const said = await verdict(p); assert.match(said, /^[EZ]$/);
    await p.waitForFunction((d) => [...document.querySelectorAll('.tags3d *')].some((e) => e.textContent.trim() === d), said);
    await p.waitForFunction(() => { const t = [...document.querySelectorAll('.tags3d .rank')].map((e) => e.textContent.trim()).sort().join(''); return t === 'aabb'; });
    assert.equal(v, null);
  }
  await p.click('.bar3d >> text=Stéréo');
  await p.waitForFunction(() => !document.querySelector('.tags3d .rank'));
});
await test('D : la 3D agrandie garde la liste des centres et l’orientation', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)[C@H](Cl)/C=C/C'); await p.waitForSelector('.verdict strong'); await model(p);
  await p.click('.corner3d [aria-label="3D en plein écran"]'); await p.waitForSelector('.view3d.full');
  const panel = p.locator('.view3d.full').locator('button', { hasText: /R|S|E|Z/ });
  assert.ok(await panel.count() >= 3, 'deux centres et une double liaison');
  const before = await look(p);
  await p.locator('.view3d.full >> text=S’orienter dessus').first().click();
  assert.ok(await changed(p, before, await look(p)) > 0.02);
  await p.keyboard.press('Escape'); await p.waitForSelector('.view3d.full', { state: 'detached' });
  await go(p, 'Symétrie'); await p.waitForSelector('.stage canvas');
  await p.click('.corner3d [aria-label="3D en plein écran"]'); await p.waitForSelector('.solid3d[data-full]');
  await p.locator('.ops button').first().click(); await p.waitForSelector('text=Rejouer');
  await p.keyboard.press('Escape'); await p.waitForSelector('.solid3d[data-full]', { state: 'detached' });
});
await test('n° 11 : téléphone couché, le bas de chaque espace s’atteint au doigt', LYING, async (p) => {
  const touch = await fingers(p);
  for (const name of ['Symétrie', 'Complexes', 'Cyclohexane', 'Stéréochimie', 'Réactivité', 'Éléments']) {
    await go(p, name); await p.waitForTimeout(500);
    // Le doigt part de n'importe quel endroit qui n'est pas une vue 3D.
    const spot = await p.evaluate(() => { for (let y = 330; y > 60; y -= 14) for (let x = 760; x > 40; x -= 20) { const e = document.elementFromPoint(x, y); if (!e || e.closest('.stage, input, select, .top, .spaces, .tabs, .docs')) continue; for (let n = e; n; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if (/auto|scroll/.test(o) && n.scrollHeight > n.clientHeight + 4) { n.dataset.scrolled = '1'; return [x, y]; } } } return null; });
    if (!spot) { const fits = await p.evaluate(() => { const w = document.querySelector('.work, main'); return w.scrollHeight <= w.clientHeight + 4; }); assert.ok(fits, `${name} : tout tient, ou défile`); continue; }
    for (let i = 0; i < 40; i++) {
      const [x] = spot; const y = Math.max(spot[1], 150);
      await touch('touchStart', [[x, y]]); for (let d = 20; d <= 120; d += 20) await touch('touchMove', [[x, y - d]]); await touch('touchEnd', []);
      if (await p.evaluate(() => { const e = document.querySelector('[data-scrolled]'); return e.scrollTop + e.clientHeight >= e.scrollHeight - 6; })) break;
      await p.waitForTimeout(40);
    }
    await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => { const e = document.querySelector('[data-scrolled]'); const ok = e.scrollTop + e.clientHeight >= e.scrollHeight - 6; delete e.dataset.scrolled; return ok; }), `${name} : bas atteint`);
  }
});
await test('n° 12 : téléphone couché, au moins deux tiers de la hauteur pour dessiner', LYING, async (p) => {
  const free = (sel) => p.evaluate((q) => {
    const c = document.querySelector(q).getBoundingClientRect();
    // Hauteur libre au milieu de la feuille : aucune barre par-dessus.
    let n = 0; const x = c.left + c.width / 2;
    for (let y = 0; y < innerHeight; y += 2) if (document.elementFromPoint(x, y)?.closest(q)) n += 2;
    return n / innerHeight;
  }, sel);
  assert.ok(await free('.canvas') >= 2 / 3, `Molécule : ${await free('.canvas')}`);
  await go(p, 'Montage'); assert.ok(await free('.canvas.bench') >= 2 / 3, `Montage : ${await free('.canvas.bench')}`);
});
await test('n° 13 : la recherche de pièces ne recouvre pas les catégories', TALL, async (p) => {
  await go(p, 'Montage');
  for (const width of [360, 412]) {
    await p.setViewportSize({ width, height: 780 });
    const over = await p.evaluate(() => { const s = document.querySelector('.piece-search').getBoundingClientRect(); const i = document.querySelector('.piece-search input'); const l = [...document.querySelectorAll('.shelves button, .shelves summary')].map((e) => e.getBoundingClientRect()).filter((r) => r.width); return { n: l.length, hit: l.some((r) => r.left < s.right - 1 && r.right > s.left + 1 && r.top < s.bottom - 1 && r.bottom > s.top + 1), cut: i.scrollWidth > i.clientWidth + 1 }; });
    assert.ok(over.n > 0); assert.equal(over.hit, false); assert.equal(over.cut, false);
  }
});
await test('n° 15 et 18 : comparer, B suit A, chaque case se vide', {}, async (p) => {
  await smiles(p, 'C[C@@H](O)[C@H](Cl)C'); await p.waitForSelector('.verdict strong');
  await go(p, 'Stéréochimie'); await p.locator('.subnav button, .more-list button', { hasText: 'Comparer' }).first().click().catch(async () => { await p.click('.more button'); await p.click('.more-list >> text=Comparer'); });
  const relation = (t) => p.waitForFunction((x) => document.querySelector('.outcome h2')?.textContent === x, t);
  const slot = (n) => p.locator('.slot').nth(n);
  await slot(1).locator('text=Miroir de A').last().click(); await relation('Énantiomères');
  await slot(0).locator('.tag').first().click(); await relation('Énantiomères');
  assert.match(await slot(1).innerText(), /Liée à A/);
  await slot(1).locator('.tag').first().click(); await relation('Diastéréomères');
  assert.match(await slot(1).locator('h2').innerText(), /modifié/);
  await slot(1).locator('[aria-label="Vider la case B"]').click(); await p.waitForSelector('text=Choisis la seconde molécule');
  await slot(1).locator('.actions >> text=Miroir de A').click(); await relation('Énantiomères');
  await slot(0).locator('[aria-label="Vider la case A"]').click(); await p.waitForSelector('text=Dessine ou choisis la première molécule.');
  assert.match(await slot(0).locator('h2').innerText(), /Première molécule/); assert.match(await slot(1).innerText(), /qui est vide/);
  assert.equal(await p.locator('text=Comparaison en cours…').count(), 0);
  await p.click('text=Tout remettre à zéro'); assert.equal(await slot(0).locator('.mini').count(), 1); assert.equal(await slot(1).locator('.mini').count(), 0);
});
await test('n° 16 : pavé tactile, molette, outil Main et deux doigts dans le montage', {}, async (p) => {
  await setup(p, 'Distillation simple');
  const view = () => p.evaluate(() => { const [x, y] = document.querySelector('.bench svg > g').getAttribute('transform').match(/-?[\d.]+/g).map(Number); const k = Number(document.querySelector('.bench svg > g').getAttribute('transform').match(/scale\(([\d.]+)/)[1]); return { x, y, k }; });
  const wheel = (o) => p.evaluate((q) => { const el = document.querySelector('.canvas.bench'); const b = el.getBoundingClientRect(); const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: b.x + 300, clientY: b.y + 200, ...q }); if (q.notch) Object.defineProperty(e, 'wheelDeltaY', { value: q.notch }); el.dispatchEvent(e); }, o);
  const a = await view();
  await wheel({ deltaX: 12, deltaY: 30, notch: -90 }); const b = await view();
  assert.ok(Math.abs(b.k - a.k) < 1e-6 && Math.abs(b.y - a.y) > 5 && Math.abs(b.x - a.x) > 3, 'deux doigts : déplacer');
  await p.waitForTimeout(300); await wheel({ deltaY: 100, notch: -120 }); const c = await view();
  assert.ok(c.k < b.k, 'molette : éloigner');
  await p.waitForTimeout(300); await wheel({ deltaY: -8, ctrlKey: true }); assert.ok((await view()).k > c.k, 'pincement : approcher');
  await p.locator('.canvas.bench').focus().catch(() => {}); await p.keyboard.press('m');
  const at = await pieceAt(p, 'flask1', 0.75); const [d, x0] = [await view(), at.x];
  await p.mouse.move(at.x, at.y); await p.mouse.down(); await p.mouse.move(at.x + 80, at.y, { steps: 5 }); await p.mouse.up();
  const e = await view(); assert.ok(Math.abs(e.x - d.x) > 60, 'la feuille glisse'); assert.ok(Math.abs((await pieceAt(p, 'flask1')).x - x0 - 80) < 4, 'toute la feuille, pas la pièce seule');
  await p.keyboard.press('Control+z'); assert.equal(await p.locator('.bench [data-piece]').count() > 0, false, 'aucun déplacement de pièce à annuler : on revient avant le montage');
});
await test('n° 16 : au doigt, deux doigts déplacent même en partant d’une pièce', TALL, async (p) => {
  await setup(p, 'Distillation simple'); await p.click('.tabs >> nth=0 >> button >> nth=0'); await p.waitForTimeout(300);
  const touch = await fingers(p); const at = await pieceAt(p, 'flask1', 0.75);
  const T = () => p.locator('.bench svg > g').getAttribute('transform'); const before = await T();
  await touch('touchStart', [[at.x, at.y]]); await touch('touchStart', [[at.x, at.y], [at.x + 60, at.y + 10]]);
  for (let d = 10; d <= 70; d += 10) await touch('touchMove', [[at.x + d, at.y + d / 2], [at.x + 60 + d, at.y + 10 + d / 2]]);
  await touch('touchEnd', []); await p.waitForTimeout(150);
  assert.notEqual(await T(), before); const now = await pieceAt(p, 'flask1', 0.75);
  assert.ok(Math.abs(now.x - at.x - 70) < 16, `la feuille a suivi : ${now.x - at.x}`);
});
await test('G : rectangle à la souris, tracé libre au stylet, Maj ajoute, double-clic prend tout, Échap relâche', {}, async (p) => {
  await smiles(p, 'c1ccccc1.CCO'); await p.waitForFunction(() => { const d = JSON.parse(localStorage.getItem('covalium.onglets') ?? 'null'); return d?.docs[d.active].molecule.atoms.length === 9; }, null, { timeout: 20000 });
  await tool(p, 'Sélectionner et déplacer'); const n = () => p.locator('circle.sel').count();
  const l = []; for (let i = 0; i < 9; i++) l.push(await atomAt(p, i));
  const box = (from, to) => { const xs = l.slice(from, to).map((a) => a.x); const ys = l.slice(from, to).map((a) => a.y); return [Math.min(...xs) - 14, Math.min(...ys) - 14, Math.max(...xs) + 14, Math.max(...ys) + 14]; };
  const [x0, y0, x1, y1] = box(0, 6);
  await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 6 }); await p.mouse.up();
  assert.equal(await n(), 6, 'le rectangle prend le cycle');
  await p.keyboard.down('Shift'); await p.mouse.click(l[8].x, l[8].y); await p.keyboard.up('Shift'); assert.equal(await n(), 7);
  await p.keyboard.press('Escape'); assert.equal(await n(), 0);
  await p.mouse.dblclick(l[0].x, l[0].y); assert.equal(await n(), 6, 'toute la molécule touchée');
  await p.keyboard.press('Escape');
  // Au stylet, le même geste trace un triangle presque vide : rien n'est pris.
  await contact(p, '.canvas', [['pointerdown', 'pen', 9, x0, y0], ['pointermove', 'pen', 9, (x0 + x1) / 2, (y0 + y1) / 2], ['pointermove', 'pen', 9, x1, y1], ['pointerup', 'pen', 9, x1, y1]]);
  assert.ok(await n() < 6, 'un trait n’entoure rien');
});
await test('bout gomme du stylet : efface l’atome touché, dans Molécule et dans le montage', {}, async (p) => {
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O'); const a = await atomAt(p, 2);
  const rub = (sel, x, y) => p.evaluate(([q, u, v]) => { document.querySelector(q).setPointerCapture = () => {}; const el = document.elementFromPoint(u, v).closest(q) && document.elementFromPoint(u, v); for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { pointerType: 'pen', pointerId: 12, clientX: u, clientY: v, bubbles: true, button: 5, buttons: type === 'pointerdown' ? 32 : 0 })); }, [sel, x, y]);
  await rub('.canvas', a.x, a.y); await waitFormula(p, 'C2H6');
  await setup(p, 'Distillation simple'); const count = await p.locator('.bench [data-piece]').count(); const f = await pieceAt(p, 'thermometer', 0.2);
  await rub('.canvas.bench', f.x, f.y); await p.waitForFunction((k) => document.querySelectorAll('.bench [data-piece]').length === k, count - 1);
});
await test('A : les charges partielles sont éteintes au départ, puis lisibles', {}, async (p) => {
  await react(p, 'Benzène', 'COc1ccccc1');
  assert.equal(await p.locator('.delta').count(), 0);
  await p.click('.switch >> text=Charges partielles');
  assert.deepEqual(await p.locator('.bench2 .pane').first().locator('.delta').allTextContents(), ['δ−', 'δ−', 'δ−']);
  await react(p, 'Addition', 'O=C[C@@H](C)c1ccccc1');
  assert.deepEqual((await p.locator('.bench3 .pane').first().locator('.delta').allTextContents()).sort(), ['δ+', 'δ−']);
});
await test('H et J : colonnes nommées, configuration dans la case, recherche par nom', {}, async (p) => {
  await go(p, 'Éléments'); await p.waitForSelector('.big-table [data-z="33"]');
  await p.click('.tint-choice >> text=Familles'); await p.click('.blocks >> text=chalcogènes');
  assert.equal(await p.locator('.big-table [data-z]:not(.off)').count(), 6);
  await p.click('.group-no >> nth=14'); assert.equal(await p.locator('.big-table [data-z]:not(.off)').count(), 6);
  await p.click('.group-no >> nth=14');
  await p.click('.under >> text=Configuration');
  assert.equal((await p.locator('[data-z="79"] > span').innerText()).replace(/\s+/g, ' '), '[Xe] 4f14 5d10 6s1');
  for (const [width, height] of [[1366, 860], [1091, 600], [1920, 1080], [390, 844]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(150);
    // Le texte lui-même, et non son cadre : une seconde ligne peut déborder sans se voir.
    const cut = await p.evaluate(() => [...document.querySelectorAll('.big-table [data-z]')].filter((b) => { const r = document.createRange(); r.selectNodeContents(b.lastElementChild); const [t, c, s] = [r.getBoundingClientRect(), b.getBoundingClientRect(), b.querySelector('b').getBoundingClientRect()]; return t.bottom > c.bottom + 1 || t.left < c.left - 0.5 || t.right > c.right + 0.5 || t.top < s.top + s.height * 0.55; }).map((b) => b.textContent));
    assert.deepEqual(cut, [], `aucune configuration coupée en ${width} × ${height}`);
  }
  await p.setViewportSize({ width: 1366, height: 860 });
  await p.click('[data-z="33"]'); await p.waitForSelector('text=15, pnictogènes'); await p.waitForSelector('text=Métalloïde');
});
await test('I : repère xyz éteint au départ, plans au choix, étiquette du plan de symétrie', {}, async (p) => {
  await go(p, 'Symétrie'); await p.locator('.shapes button', { hasText: /^EauC/ }).first().click(); await p.waitForSelector('.stage canvas');
  assert.equal(await p.locator('.axis-name').count(), 0);
  const off = await look(p); await p.click('.switch >> text=Repère xyz');
  await p.waitForFunction(() => [...document.querySelectorAll('.axis-name')].map((e) => e.textContent).join('') === 'xyz');
  const on = await look(p); await p.click('.frame-choice .chip >> text=yz');
  assert.ok(await changed(p, off, on) > 0.0005); assert.ok(await changed(p, on, await look(p)) > 0.02);
  for (let i = 0; i < 2; i++) { await p.locator('.ops .op-plane').first().click(); await p.waitForTimeout(100); }
  assert.match(await p.locator('.story-text p').first().innerText(), /σv\s*\((xz|yz)\)/);
});
await test('K, L, M : voies de Heck, insertion numérotée, orientation, cas général', {}, async (p) => {
  await go(p, 'Complexes'); await p.locator('.subnav button, .more button', { hasText: /Cycles|Étapes/ }).first().click();
  const pick = async (t) => { await openAll(p); await p.locator('.families button', { hasText: t }).first().click(); };
  await pick('Mizoroki-Heck'); assert.match(await p.locator('.path-pane header').innerText(), /RCH=CHR′/);
  await p.click('.chip >> text=Voie cationique'); assert.match(await p.locator('.path-pane header p').innerText(), /CH2=C\(R\)R′/);
  await p.locator('.arc').nth(3).press('Enter'); assert.match(await p.locator('.story h2').innerText(), /Insertion migratoire 1,2/);
  assert.equal(await p.locator('.insertion .numbered.on').count(), 4);
  await p.click('.chip >> text=Orientation minoritaire'); assert.match(await p.locator('.path-pane header p').innerText(), /RCH=CHR′/);
  await pick('Monsanto'); assert.equal(await p.locator('.chip >> text=Orientation minoritaire').count(), 0);
  await p.locator('.arc').nth(1).press('Enter'); assert.match(await p.locator('.story h2').innerText(), /1,1/);
  await pick('Couplages croisés'); assert.match(await p.locator('.path-pane header').innerText(), /R′–M/);
  assert.equal(await p.locator('.path-pane .chip').first().getAttribute('aria-pressed'), 'true');
});


console.log('Montages de la 1.0.1');
await test('intensité de la couleur : réglable, gardée par l’enregistrement et la relecture', {}, async (p) => {
  await setup(p, 'Dosage par étalonnage UV-visible');
  const seen = () => p.evaluate(() => [...document.querySelectorAll('.bench [data-piece]')].map((g) => [...g.querySelectorAll('path')].map((e) => e.getAttribute('fill-opacity')).filter((v) => v !== null && v !== '0.8').map(Number)[0]).filter((v) => v !== undefined));
  const first = await seen(); assert.deepEqual(first.slice(0, 5).map((v) => Math.round(v * 1000)), [0, 225, 450, 675, 900]);
  const b = await p.locator('.bench [data-piece]').nth(1).boundingBox(); await p.mouse.click(5 + b.x + b.width / 2, b.y + b.height * 0.8);
  const slider = p.locator('label, .slider', { hasText: 'Intensité de la couleur' }).locator('input[type=range]').first(); await slider.waitFor();
  await slider.fill('1'); await p.waitForTimeout(100);
  const after = await seen(); assert.equal(after.filter((v) => Math.abs(v - 0.9) < 1e-6).length, first.filter((v) => Math.abs(v - 0.9) < 1e-6).length + 1);
  const [file] = await Promise.all([p.waitForEvent('download'), p.keyboard.press('Control+s')]);
  const text = await readFile(await file.path(), 'utf8'); assert.match(text, /"strength":0\.5/);
  await p.setInputFiles('input[type=file]', { name: 'gamme.covalium', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(600);
  assert.deepEqual(await seen(), after);
});
for (const [name, w, h] of [['Agitation mécanique', 1366, 768], ['Distillation sous pression réduite, plusieurs fractions', 390, 844], ['Voltampérométrie à trois électrodes', 844, 390]]) await test(`${name} : le schéma entier tient dans la feuille en ${w} × ${h}`, { viewport: { width: w, height: h }, hasTouch: w < 900 }, async (p) => {
  await setup(p, name); if (await p.locator('.tabs').isVisible()) await p.locator('.tabs button').first().click(); await p.waitForTimeout(400);
  const out = await p.evaluate(() => { const c = document.querySelector('.canvas.bench').getBoundingClientRect(); return [...document.querySelectorAll('.canvas.bench [data-piece], .canvas.bench text')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1)).length; });
  assert.equal(out, 0);
});

console.log('Retours de la 1.0.0');
/** Une molette ou un pavé tactile, avec les valeurs que donnent les navigateurs. */
const turnWheel = (p, sel, o) => p.evaluate(([css, q]) => { const el = document.querySelector(css); const b = el.getBoundingClientRect(); const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, ...q }); Object.defineProperty(e, 'wheelDeltaY', { value: q.notch ?? -3 * q.deltaY }); Object.defineProperty(e, 'wheelDeltaX', { value: -3 * (q.deltaX ?? 0) }); el.dispatchEvent(e); }, [sel, o]);
/** Lu après deux images : une machine lente peut dessiner en retard. */
const place = (p) => p.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); return document.querySelector('.canvas > svg > g').getAttribute('transform').match(/-?[\d.]+(?:e-?\d+)?/g).map(Number); });
/**
 * Un cran de molette. Firefox compte une souris en lignes et un pavé tactile en pixels ; Playwright n'y envoie que des pixels,
 * donc un pavé tactile : on y rejoue l'évènement d'une souris. L'essai suivant y fait tourner une vraie molette.
 */
const notch = async (p, dy, ctrl = false) => {
  if (engine === 'firefox') return turnWheel(p, '.canvas', { deltaMode: 1, deltaY: dy / 40, notch: -dy, ctrlKey: ctrl });
  if (ctrl) await p.keyboard.down('Control'); await p.mouse.wheel(0, dy); if (ctrl) await p.keyboard.up('Control');
};
for (const space of ['Molécule', 'Montage']) await test(`n° 1, ${space} : la molette seule zoome, le pavé tactile déplace, un réglage pour chacun`, {}, async (p) => {
  if (space === 'Montage') await setup(p, 'Distillation simple'); else await smiles(p, 'CCO');
  await p.waitForTimeout(300);
  const c = await canvas(p); await p.mouse.move(c.x, c.y);
  let old = await place(p); await notch(p, -120); await p.waitForTimeout(300);
  let now = await place(p); assert.ok(now[2] > old[2] * 1.05, `molette : ${old} puis ${now}`);
  // Le cran de Wayland, qui passait pour un pavé.
  old = now; await turnWheel(p, '.canvas', { deltaY: 106.5, notch: -180 }); await p.waitForTimeout(300); now = await place(p); assert.ok(now[2] < old[2], 'cran de 180');
  old = now; await turnWheel(p, '.canvas', { deltaX: 3, deltaY: 9 }); await p.waitForTimeout(300); now = await place(p); assert.equal(now[2], old[2]); assert.ok(Math.abs(old[1] - now[1] - 9) < 0.01, 'le pavé déplace');
  old = now; await notch(p, -120, true); await p.waitForTimeout(300); now = await place(p); assert.ok(now[2] > old[2], 'Ctrl et molette');
  const choose = async (group, name) => { await p.click('[aria-label="Raccourcis et gestes"], [title="Raccourcis et gestes"]'); await p.locator(`[role="group"][aria-label="${group}"] button`, { hasText: name }).click(); await p.keyboard.press('Escape'); };
  await choose('Molette de la souris', 'Faire défiler'); await choose('Deux doigts sur le pavé tactile', 'Zoomer'); await p.mouse.move(c.x, c.y);
  old = await place(p); await notch(p, 120); await p.waitForTimeout(300); now = await place(p); assert.equal(now[2], old[2]); assert.ok(now[1] < old[1], 'molette réglée sur défiler');
  old = now; await notch(p, -120, true); await p.waitForTimeout(300); now = await place(p); assert.ok(now[2] > old[2], 'Ctrl zoome toujours');
  old = now; await turnWheel(p, '.canvas', { deltaX: 3, deltaY: 9 }); await p.waitForTimeout(100); now = await place(p); assert.ok(now[2] < old[2], 'pavé réglé sur zoomer');
});
/** Souris du système, au lieu de celle de Playwright : pour Firefox, sur un écran où xdotool est installé. */
const REAL = engine === 'firefox' && process.env.DISPLAY && spawnSync('xdotool', ['version']).status === 0;
const onScreen = (p, sel, dx = 0, dy = 0) => p.evaluate(([css, x, y]) => { const r = document.querySelector(css).getBoundingClientRect(); return [window.mozInnerScreenX + r.x + r.width / 2 + x, window.mozInnerScreenY + r.y + r.height / 2 + y].map((v) => String(Math.round(v))); }, [sel, dx, dy]);
const mouse = async (p, ...args) => { spawnSync('xdotool', args); await p.waitForTimeout(120); };
if (REAL) await test('n° 1 : une vraie molette, tournée par le système, zoome dans Firefox', {}, async (p) => {
  await smiles(p, 'CCO'); await p.waitForTimeout(300); await p.bringToFront();
  await p.evaluate(() => { window.turns = []; addEventListener('wheel', (e) => window.turns.push([e.deltaMode, e.deltaY, e.wheelDeltaY]), true); });
  const old = await place(p); await mouse(p, 'mousemove', ...await onScreen(p, '.canvas')); await mouse(p, 'click', '4'); await p.waitForTimeout(500);
  const now = await place(p); const turns = JSON.stringify(await p.evaluate(() => window.turns)); console.log(`    valeurs reçues [deltaMode, deltaY, wheelDeltaY] : ${turns}`);
  assert.ok(now[2] > old[2] * 1.05, `${old} puis ${now}, ${turns}`);
});
await test('n° 1 : l’ancien réglage du pavé tactile est repris, la molette zoome quand même', {}, async (p) => {
  for (const [scroll, wheel, pad] of [['auto', 'zoom', 'pan'], ['pan', 'zoom', 'pan'], ['zoom', 'zoom', 'zoom']]) {
    await p.evaluate((v) => localStorage.setItem('covalium.reglages', JSON.stringify({ scroll: v })), scroll); await p.reload(); await p.waitForSelector('.canvas svg');
    await p.click('[aria-label="Raccourcis et gestes"], [title="Raccourcis et gestes"]');
    const on = (g) => p.locator(`[role="group"][aria-label="${g}"] button[aria-pressed="true"]`).innerText();
    assert.equal(await on('Molette de la souris'), { zoom: 'Zoomer', pan: 'Faire défiler' }[wheel]); assert.equal(await on('Deux doigts sur le pavé tactile'), { zoom: 'Zoomer', pan: 'Déplacer' }[pad], scroll);
  }
});
await test('n° 2 : le clic de molette ne colle jamais, Ctrl + V colle toujours', { permissions: ['clipboard-read', 'clipboard-write'] }, async (p) => {
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O');
  await model(p);
  // Sous Linux, le collage du texte choisi arrive juste après le clic de molette : on le rejoue ici.
  const primary = (sel) => p.evaluate((css) => { const e = document.querySelector(css); const d = new DataTransfer(); d.setData('text/plain', 'c1ccccc1'); return e.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: d })); }, sel);
  for (const sel of ['.canvas', '.stage canvas']) {
    const b = await p.locator(sel).first().boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down({ button: 'middle' }); await p.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 30, { steps: 4 }); await p.mouse.up({ button: 'middle' });
    await primary('body'); await p.waitForTimeout(300);
    assert.equal(await formula(p), 'C2H6O', sel); assert.equal(await p.locator('.toast, [role="alert"]').count(), 0, sel);
  }
  // Dans un champ de texte, le clic de molette garde son sens.
  await p.locator('#smiles').click({ button: 'middle' }); assert.equal(await primary('#smiles'), true);
  const c = await canvas(p); await p.mouse.click(c.x + 250, c.y + 150, { button: 'middle' });
  await p.evaluate(() => navigator.clipboard.writeText('CCC')); await p.keyboard.press('Control+v'); await waitFormula(p, 'C5H14O');
});
for (const space of ['Molécule', 'Montage']) await test(`n° 3, ${space} : clic droit maintenu, clic de molette ou stylet déplacent la feuille`, {}, async (p) => {
  if (space === 'Montage') await setup(p, 'Distillation simple'); else { await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O'); }
  await p.waitForTimeout(300);
  await p.evaluate(() => { window.menus = 0; addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) window.menus++; }); });
  const c = await canvas(p); const doc = JSON.stringify(space === 'Montage' ? await p.evaluate(() => document.querySelectorAll('.bench [data-piece]').length) : (await saved(p)).molecule);
  for (const button of ['right', 'middle']) {
    const old = await place(p);
    await p.mouse.move(c.x, c.y); await p.mouse.down({ button }); await p.mouse.move(c.x + 70, c.y - 40, { steps: 5 }); await p.mouse.up({ button });
    const now = await place(p); assert.deepEqual([Math.round(now[0] - old[0]), Math.round(now[1] - old[1]), now[2]], [70, -40, old[2]], button);
  }
  const still = await place(p); await p.mouse.click(c.x + 5, c.y + 5, { button: 'right' }); assert.deepEqual(await place(p), still, 'un clic droit sans glisser ne fait rien');
  // Bouton latéral d'un stylet, puis Ctrl et clic d'un Mac, qui n'agit que là-bas.
  await p.evaluate(({ x, y }) => { const el = document.querySelector('.canvas'); el.setPointerCapture = () => {}; const f = (t, dx, o = {}) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'pen', button: t === 'pointermove' ? -1 : 2, buttons: 2, clientX: x + dx, clientY: y, bubbles: true, cancelable: true, ...o })); f('pointerdown', 0); f('pointermove', 30); f('pointerup', 30); }, c);
  assert.equal(Math.round((await place(p))[0] - still[0]), 30, 'stylet');
  assert.equal(await p.evaluate(() => window.menus), 0, 'aucun menu sur la feuille');
  assert.equal(JSON.stringify(space === 'Montage' ? await p.evaluate(() => document.querySelectorAll('.bench [data-piece]').length) : (await saved(p)).molecule), doc, 'rien n’est dessiné');
  if (space === 'Molécule') { await p.locator('#smiles').click({ button: 'right' }); assert.equal(await p.evaluate(() => window.menus), 1, 'le menu reste dans les champs de texte'); }
});
await test('n° 3, Mécanismes : le clic droit déplace le dessin dans sa carte, sans toucher au mécanisme', {}, async (p) => {
  await go(p, 'Mécanismes'); await p.locator('.cata summary').first().click(); await p.locator('.mech-list button').first().click(); await p.waitForSelector('.step-draw svg');
  const svg = p.locator('.step-draw > svg').first(); const at = () => p.evaluate(() => { const b = document.querySelector('.step-draw .ink').getBoundingClientRect(); return [b.x, b.y]; });
  const arrows = await p.locator('.step-text li').count(); const b = await svg.boundingBox(); const old = await at();
  for (const button of ['right', 'middle']) { await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down({ button }); await p.mouse.move(b.x + b.width / 2 + 25, b.y + b.height / 2 + 15, { steps: 3 }); await p.mouse.up({ button }); }
  const now = await at(); assert.ok(Math.abs(now[0] - old[0] - 50) < 2 && Math.abs(now[1] - old[1] - 30) < 2, `${old} puis ${now}`);
  // Même tiré très loin, il en reste un morceau dans la carte.
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down({ button: 'right' }); await p.mouse.move(b.x + b.width / 2 + 900, b.y, { steps: 6 }); await p.mouse.up({ button: 'right' });
  const seen = await p.evaluate(() => { const c = document.querySelector('.step-draw').getBoundingClientRect(); const d = document.querySelector('.step-draw .ink').getBoundingClientRect(); return Math.min(c.right, d.right) - Math.max(c.left, d.left); }); assert.ok(seen > 15, `reste ${seen}`);
  await p.click('.step-draw .back-home'); const home = await at(); assert.ok(Math.abs(home[0] - old[0]) < 1 && Math.abs(home[1] - old[1]) < 1); assert.equal(await p.locator('.step-draw .back-home').count(), 0);
  assert.equal(await p.locator('.step-text li').count(), arrows); assert.equal(await p.locator('.step-draw .from').count(), 0);
});
await test('n° 3 et 6 : les gestes sont dans l’aide, en français et en anglais', {}, async (p) => {
  const help = async (name) => { await p.click(`[aria-label="${name}"], [title="${name}"]`); const t = await p.locator('dialog, [role="dialog"]').innerText(); await p.keyboard.press('Escape'); return t; };
  assert.match(await help('Raccourcis et gestes'), /Clic droit ou molette enfoncée\s+Déplacer la feuille, ou la molécule en 3D/);
  await prefer(p, { lang: 'en' }); await p.waitForFunction(() => document.documentElement.lang === 'en');
  const t = await p.evaluate(() => [...document.querySelectorAll('.top button')].map((b) => b.ariaLabel || b.title).find((x) => /shortcut/i.test(x))); assert.match(await help(t), /Right-click or pressed wheel/);
});

/** Boîte de ce qui est dessiné dans une vue 3D, en pixels depuis son coin : lue sur une photo, étiquettes comprises. */
const drawn = async (p, sel = '.stage') => {
  // Boutons et volets posés sur la 3D s'effacent le temps de la photo.
  const veil = (v) => p.evaluate((x) => { for (const e of document.querySelectorAll('.corner3d, .bar3d, .centers, .mirror-note, .view3d .busy, .view3d .caution')) e.style.visibility = x; }, v);
  await veil('hidden'); p.shooting = true; const png = (await p.locator(sel).first().screenshot()).toString('base64'); await veil(''); await p.waitForTimeout(60); p.shooting = false;
  return p.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext('2d'); g.drawImage(img, 0, 0); const { data: d } = g.getImageData(0, 0, img.width, img.height);
    // Le fond est la couleur la plus fréquente : on la prend au bord gauche, au milieu.
    const count = new Map(); for (let i = 0; i < d.length; i += 4 * 97) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; count.set(k, (count.get(k) ?? 0) + 1); }
    const back = [...count].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number); const b = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, w: img.width, h: img.height };
    // Quatre pixels de bord ne comptent pas : coins arrondis et traits du cadre.
    for (let y = 4; y < img.height - 4; y++) for (let x = 4; x < img.width - 4; x++) { const i = 4 * (y * img.width + x); if (Math.abs(d[i] - back[0]) + Math.abs(d[i + 1] - back[1]) + Math.abs(d[i + 2] - back[2]) > 24) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); } }
    return b;
  }, png);
};
/** Retour à la feuille de départ, sans plein écran. */
const fresh = async (p) => { await p.reload(); await p.waitForSelector('.app > main:not(.waiting)'); await p.click('.spaces >> text=Molécule'); await p.waitForSelector('.canvas svg', { state: 'attached' }); };
const VIEWS3D = { // Chaque vue 3D de l'application, et comment l'ouvrir.
  'Newman': async (p) => { await smiles(p, 'O[C@H](C(=O)O)[C@@H](O)C(=O)O'); await waitFormula(p, 'C4H6O6'); await go(p, 'Stéréochimie'); },
  'axe chiral': async (p) => { await smiles(p, 'CC=[C@]=CC'); await go(p, 'Stéréochimie'); await p.locator('.subnav button, .more button', { hasText: /[Aa]xe/ }).first().click(); },
  'cyclohexane': async (p) => { await smiles(p, 'CC1CCCCC1'); await go(p, 'Cyclohexane'); },
  'symétrie': (p) => go(p, 'Symétrie'),
  'complexes': (p) => go(p, 'Complexes'),
};
for (const [w, h] of [[1366, 768], [390, 844], [844, 390]]) await test(`n° 5 : 3D en plein écran, le volet ne cache ni la molécule ni ses boutons, en ${w} × ${h}`, { viewport: { width: w, height: h }, hasTouch: w < 900 }, async (p) => {
  const check = async (what) => {
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const pane = document.querySelector('.solid3d[data-full]'); const a = pane.getBoundingClientRect(); const panel = pane.closest('[data-full="panel"]')?.querySelector('.story, .rotation')?.getBoundingClientRect();
      const over = panel ? Math.max(0, Math.min(a.right, panel.right) - Math.max(a.left, panel.left)) * Math.max(0, Math.min(a.bottom, panel.bottom) - Math.max(a.top, panel.top)) : 0;
      const hidden = [...pane.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(); return [[q.left + 3, q.top + 3], [q.right - 3, q.bottom - 3], [q.left + q.width / 2, q.top + q.height / 2]].some(([x, y]) => { const e = document.elementFromPoint(x, y); return !e || (e !== b && !b.contains(e)); }); }).map((b) => b.ariaLabel || b.textContent);
      return { over, hidden, pane: [a.left, a.top, a.right, a.bottom].map(Math.round), panel: panel && [panel.left, panel.top, panel.right, panel.bottom].map(Math.round), out: a.left < 0 || a.top < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1, size: Math.min(a.width, a.height) };
    });
    assert.ok(r.over <= 2 * Math.max(w, h), `${what} : volet ${r.panel} sur la 3D ${r.pane}`); assert.deepEqual(r.hidden, [], `${what} : boutons cachés`); assert.ok(!r.out && r.size > 180, `${what} : ${r.pane}`);
    const b = await drawn(p, '.solid3d[data-full] .stage canvas');
    assert.ok(b.x0 > 4 && b.y0 > 4 && b.x1 < b.w - 5 && b.y1 < b.h - 5 && b.x1 > b.x0, `${what} : la molécule sort du cadre ${JSON.stringify(b)}`);
    const free = await p.evaluate(() => { const f = (s) => document.querySelector(`.solid3d[data-full] ${s}`)?.getBoundingClientRect(); const o = f('.stage'); return [f('.corner3d')?.bottom - o.top, (f('.bar3d')?.top ?? o.bottom) - o.top]; });
    assert.ok(b.y0 >= free[0] - 1 && b.y1 <= free[1] + 1, `${what} : la molécule ${b.y0}–${b.y1} touche les boutons ${free}`);
    return r;
  };
  for (const [name, open] of Object.entries(VIEWS3D)) {
    await fresh(p); await open(p); await p.waitForSelector('.solid3d canvas'); await p.waitForSelector('.solid3d .corner3d', { timeout: 20000 }); await p.waitForTimeout(700);
    await p.locator('.solid3d [aria-label="3D en plein écran"]').first().click();
    const first = await check(`${name}, volet ouvert`);
    if (name === 'Newman') {
      assert.ok(first.panel);
      await p.waitForSelector('.rotation .energy', { timeout: 30000 }); const tall = await check('avec énergie');
      await p.locator('.rotation input[role="switch"]').click({ force: true }); const low = await check('sans énergie');
      if (first.panel[0] === 0) assert.ok(low.panel[1] > tall.panel[1] + 60, `le volet descend sans la courbe : ${tall.panel} puis ${low.panel}`);
    }
    const toggle = p.locator('.solid3d[data-full] [aria-label="Montrer ou cacher les commandes"]');
    if (await toggle.count()) { await toggle.click(); const r = await check(`${name}, volet fermé`); assert.deepEqual(r.pane, [0, 0, w, h], `${name} : toute la place`); await toggle.click(); await check(`${name}, volet rouvert`); }
  }
});
for (const [w, h] of [[1366, 768], [390, 844], [844, 390]]) await test(`n° 5 : Molécule en plein écran, le volet Stéréochimie prend sa place, en ${w} × ${h}`, { viewport: { width: w, height: h }, hasTouch: w < 900 }, async (p) => {
  await smiles(p, 'C[C@H](O)[C@@H](N)C(=O)O'); await waitVerdict(p, 'S').catch(() => {}); if (w < 900) await p.locator('.tabs button', { hasText: '3D' }).click(); await model(p);
  await p.click('.view3d [aria-label="3D en plein écran"]'); await p.waitForSelector('.view3d.full .centers'); await p.waitForTimeout(900);
  const sum = p.locator('.centers summary');
  for (const open of [true, false]) {
    if (!open) { await sum.click(); await p.waitForTimeout(700); }
    const { stage, panel, hidden } = await p.evaluate(() => { const f = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }; return { stage: f('.view3d .stage'), panel: f('.centers'), hidden: [...document.querySelectorAll('.view3d.full .corner3d button, .view3d.full .bar3d button')].filter((b) => { const q = b.getBoundingClientRect(); const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !b.contains(e); }).map((b) => b.textContent || b.ariaLabel) }; });
    assert.deepEqual(hidden, []);
    if (open) assert.ok(stage[0] >= panel[2] || stage[1] >= panel[3], `${stage} et ${panel}`); else assert.deepEqual(stage, [0, 0, w, h]);
    const b = await drawn(p, '.view3d .stage canvas'); assert.ok(b.x0 > 4 && b.y0 > 4 && b.x1 < b.w - 5 && b.y1 < b.h - 5, JSON.stringify(b));
  }
});
await test('n° 6 : clic droit ou molette enfoncée déplacent toutes les 3D, clic gauche tourne, Recentrer remet tout', {}, async (p) => {
  const near = (a, b, t) => Math.abs(a - b) <= t;
  const mid = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const sel = '.stage canvas';
  const all = { ...VIEWS3D, 'Molécule': async (q) => { await smiles(q, 'CC(O)N'); await model(q); }, 'orbitales': async (q) => { await go(q, 'Symétrie'); await q.locator('.subnav button, .more button', { hasText: /rbitale/ }).first().click(); }, 'maille': async (q) => { await go(q, 'Éléments'); await q.locator('.big-table [data-z="26"]').click(); await q.waitForSelector('.crystal canvas', { timeout: 15000 });
    // À l'écran, le cristal est bien là ; la photo interne de WebKit oublie la 3D placée dans des colonnes.
    if (engine === 'webkit') await q.evaluate(() => { document.querySelector('.crystal').closest('.part').parentElement.style.columns = 'auto'; }); } };
  for (const [name, open] of Object.entries(all)) {
    await fresh(p); await open(p);
    await p.evaluate(() => { window.seen = []; for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'contextmenu', 'click']) addEventListener(t, (e) => window.seen.push(`${t} ${e.button}/${e.buttons} ${Math.round(e.clientX)},${Math.round(e.clientY)} ${e.target.ariaLabel ?? e.target.tagName}`), true); });
    await p.waitForSelector(sel); await p.locator('.corner3d').first().waitFor({ timeout: 20000 }); await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(900);
    const box = await p.locator(sel).first().boundingBox(); const c = [box.x + box.width / 2, box.y + box.height / 2];
    const pull = async (button, dx, dy) => { await p.mouse.move(...c); await p.mouse.down({ button }); await p.mouse.move(c[0] + dx, c[1] + dy, { steps: 6 }); await p.mouse.up({ button }); await p.waitForTimeout(250); };
    const tags = () => p.evaluate(() => [...document.querySelectorAll('.stage .tags3d span')].slice(0, 3).map((s) => { const r = s.getBoundingClientRect(); return [r.x, r.y]; }));
    const zero = await drawn(p, sel); const names = await tags();
    for (const button of ['right', 'middle']) {
      await pull(button, 24, 14); const now = await drawn(p, sel); const [a, b] = [mid(zero), mid(now)];
      assert.ok(near(b[0] - a[0], 24, 2.5) && near(b[1] - a[1], 14, 2.5), `${name}, ${button} : ${a} puis ${b}`); assert.ok(near(now.x1 - now.x0, zero.x1 - zero.x0, 3), `${name} : même taille`);
      (await tags()).forEach((t, i) => assert.ok(near(t[0] - names[i][0], 24, 1.5) && near(t[1] - names[i][1], 14, 1.5), `${name} : les étiquettes suivent`));
      await pull(button, -24, -14);
    }
    // Tirée très loin, il en reste toujours un morceau.
    await pull('right', 2000, 1500); const far = await drawn(p, sel); assert.ok(far.x1 >= 0 && far.x1 - far.x0 > 3, `${name} : ${JSON.stringify(far)}`);
    await p.locator('.corner3d [aria-label="Recentrer la 3D"]').first().click(); await p.waitForTimeout(1000); await p.mouse.move(2, 2);
    const home = await drawn(p, sel); assert.ok(near(mid(home)[0], mid(zero)[0], 2) && near(mid(home)[1], mid(zero)[1], 2), `${name} : recentré, ${mid(zero)} puis ${mid(home)}\n${(await p.evaluate(() => window.seen.slice(-9))).join('\n')}`);
    const photo = async () => { p.shooting = true; const x = (await p.locator(sel).first().screenshot()).toString('base64'); await p.waitForTimeout(60); p.shooting = false; return x; };
    await pull('left', 60, 20); await p.mouse.move(2, 2); const spun = await photo(); await p.locator('.corner3d [aria-label="Recentrer la 3D"]').first().click(); await p.waitForTimeout(1000); assert.notEqual(spun, await photo(), `${name} : le clic gauche tourne`);
  }
});
await test('n° 6 : bouton relâché sans que la page le sache, la 3D ne suit plus la souris et Recentrer répond', {}, async (p) => {
  await smiles(p, 'CC(O)N'); await model(p); await p.waitForTimeout(900); const sel = '.stage canvas'; const zero = await drawn(p, sel);
  const b = await p.locator(sel).first().boundingBox(); const c = [b.x + b.width / 2, b.y + b.height / 2];
  await p.mouse.move(...c); await p.mouse.down({ button: 'right' }); await p.mouse.move(c[0] + 30, c[1] + 20, { steps: 3 });
  // Le relâchement se perd : seul le mouvement suivant, sans bouton, le montre.
  await p.evaluate(() => { const stop = (e) => { e.stopImmediatePropagation(); }; for (const t of ['pointerup', 'pointercancel']) addEventListener(t, stop, { capture: true, once: true }); });
  await p.mouse.up({ button: 'right' }); await p.mouse.move(c[0] - 60, c[1] - 40, { steps: 3 }); await p.waitForTimeout(200);
  const now = await drawn(p, sel); assert.ok(Math.abs(now.x0 - zero.x0 - 30) < 3 && Math.abs(now.y0 - zero.y0 - 20) < 3, `${JSON.stringify(zero)} puis ${JSON.stringify(now)}`);
  await p.locator('.corner3d [aria-label="Recentrer la 3D"]').first().click(); await p.waitForTimeout(1000); await p.mouse.move(2, 2);
  const home = await drawn(p, sel); assert.ok(Math.abs(home.x0 - zero.x0) < 3 && Math.abs(home.y0 - zero.y0) < 3, 'recentré');
});
if (REAL) await test('n° 6 : une vraie souris relâchée hors de la fenêtre, puis Recentrer, dans Firefox', {}, async (p) => {
  await smiles(p, 'CC(O)N'); await model(p); await p.waitForTimeout(900); await p.bringToFront(); const sel = '.stage canvas'; await p.mouse.move(2, 2); const zero = await drawn(p, sel);
  await p.evaluate(() => { window.seen = []; for (const t of ['pointerdown', 'pointerup', 'lostpointercapture', 'click']) addEventListener(t, (e) => window.seen.push(`${t} ${e.button}/${e.buttons} ${e.target.ariaLabel ?? e.target.tagName}`), true); });
  const at = await onScreen(p, sel); await mouse(p, 'mousemove', ...at); await mouse(p, 'mousedown', '3');
  for (const k of [20, 60, 300, 900]) await mouse(p, 'mousemove', String(Math.min(1910, Number(at[0]) + k)), String(Math.min(1190, Number(at[1]) + k)));
  await mouse(p, 'mouseup', '3'); const far = await drawn(p, sel); assert.ok(far.x0 > zero.x0 + 20, 'la molécule a suivi');
  await mouse(p, 'mousemove', ...await onScreen(p, '.corner3d [aria-label="Recentrer la 3D"]')); await mouse(p, 'click', '1'); await p.waitForTimeout(1100);
  const home = await drawn(p, sel); const seen = (await p.evaluate(() => window.seen)).join(' | '); console.log(`    ${seen}`);
  assert.ok(Math.abs(home.x0 - zero.x0) < 3 && Math.abs(home.y0 - zero.y0) < 3, `${JSON.stringify(zero)} puis ${JSON.stringify(home)}\n${seen}`);
});
await test('n° 6 : deux doigts déplacent et pincent la 3D ; un clic droit sans glisser ne choisit rien', { hasTouch: true }, async (p) => {
  await smiles(p, 'CC(O)N'); await model(p); const sel = '.stage canvas'; await p.waitForTimeout(600); const zero = await drawn(p, sel);
  const fingers = (list) => p.evaluate(async (steps) => { const el = document.querySelector('.stage canvas'); el.setPointerCapture = () => {}; const r = el.getBoundingClientRect(); const send = (t, id, [x, y]) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', button: t === 'pointermove' ? -1 : 0, clientX: r.x + r.width / 2 + x, clientY: r.y + r.height / 2 + y, bubbles: true })); send('pointerdown', 11, steps[0][0]); send('pointerdown', 12, steps[0][1]); for (const s of steps.slice(1)) { send('pointermove', 11, s[0]); send('pointermove', 12, s[1]); await new Promise(requestAnimationFrame); } send('pointerup', 11, steps.at(-1)[0]); send('pointerup', 12, steps.at(-1)[1]); await new Promise((ok) => setTimeout(ok, 200)); }, list);
  await fingers([[[-40, 0], [40, 0]], [[-30, 6], [50, 6]], [[-20, 12], [60, 12]]]); const moved = await drawn(p, sel);
  assert.ok(Math.abs((moved.x0 + moved.x1 - zero.x0 - zero.x1) / 2 - 20) < 3 && Math.abs((moved.y0 + moved.y1 - zero.y0 - zero.y1) / 2 - 12) < 3, `${JSON.stringify(zero)} ${JSON.stringify(moved)}`);
  await fingers([[[-60, 0], [60, 0]], [[-40, 0], [40, 0]]]); const small = await drawn(p, sel); assert.ok(small.x1 - small.x0 < (moved.x1 - moved.x0) * 0.85, 'pincer éloigne');
  const b = await p.locator(sel).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: 'right' }); assert.equal(await p.locator('.canvas .rotate, .canvas .halo.sel, .canvas .selected').count(), 0);
});

const tabNames = (p) => p.evaluate(() => [...document.querySelectorAll('.docu')].map((d) => d.querySelector('input')?.value ?? d.querySelector('.name').textContent));
const dirtyTabs = (p) => p.locator('.docu .dot').count();
await test('les fichiers et les onglets de la 1.0.0 se rouvrent, sans rien perdre', {}, async (p) => {
  const old = JSON.parse(await readFile(new URL('./exemples/seance-1.0.0.json', import.meta.url), 'utf8'));
  await p.evaluate((o) => { window.garde = localStorage.setItem.bind(localStorage); }, old);
  // La page range sa séance en partant : on pose l'ancienne séance juste avant le chargement suivant.
  await p.addInitScript((o) => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); localStorage.setItem('covalium.onglets', JSON.stringify(o.onglets)); localStorage.setItem('covalium.reglages', JSON.stringify(o.reglages)); } }, old);
  await p.reload(); await p.waitForSelector('.app > main:not(.waiting)');
  assert.deepEqual(await tabNames(p), ['Synthèse du 30 décembre', 'Sans titre', 'Toluène', 'Sans titre', 'Sans titre']); assert.equal(await dirtyTabs(p), 4);
  await p.waitForTimeout(900); const now = await p.evaluate(() => JSON.parse(localStorage.getItem('covalium.onglets')));
  // La 1.0.1 ajoute à chaque pièce l'intensité de sa couleur : 1, la même teinte qu'avant.
  const plain = (b) => b && { ...b, pieces: b.pieces.map(({ strength, ...x }) => { assert.ok(strength === undefined || strength === 1); return x; }) };
  assert.deepEqual(now.docs.map((d) => [d.name, d.mode, d.clean, d.molecule, d.reagents, plain(d.bench), d.mechanism]), old.onglets.docs.map((d) => [d.name, d.mode, d.clean, d.molecule, d.reagents, d.bench, d.mechanism]));
  assert.equal(now.active, old.onglets.active);
  assert.deepEqual(await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('covalium.reglages')); return [r.wheel, r.pad, r.scroll]; }), ['zoom', 'zoom', undefined]);
  const file = await readFile(new URL('./exemples/synthese-1.0.0.covalium', import.meta.url), 'utf8');
  await p.click('[aria-label="Fermer ou rouvrir des onglets"]'); await p.click('.docs-list >> text=Fermer tout'); await p.click('dialog >> text=Tout fermer sans enregistrer');
  await p.setInputFiles('input[type=file]', { name: 'synthese-1.0.0.covalium', mimeType: 'application/json', buffer: Buffer.from(file) }); await p.waitForTimeout(900);
  const back = await saved(p); const was = JSON.parse(file); for (const k of ['name', 'molecule', 'reagents', 'bench', 'mechanism']) assert.deepEqual(k === 'bench' ? plain(back[k]) : back[k], was[k], k);
});
await test('n° 7 : dix produits et exemples de suite n’ouvrent aucun onglet et ne touchent pas au dessin', {}, async (p) => {
  await smiles(p, 'c1ccccc1'); await waitFormula(p, 'C6H6'); const start = (await saved(p)).molecule;
  await go(p, 'Réactivité'); await p.waitForSelector('.bench2'); assert.equal(await p.locator('.study-bar').count(), 0, 'rien de plus à l’écran au départ');
  const drawing = () => p.locator('.bench2 .mini, .bench2 svg').first().evaluate((e) => e.outerHTML.length); const own = await drawing();
  let clicks = 0;
  for (let i = 0; i < 6; i++) { const b = p.locator('.row .chip'); if (!(await b.count())) break; await b.nth(i % 4).click(); clicks++; await p.waitForTimeout(60); }
  assert.equal(clicks, 6); assert.match(await p.locator('.empty-state').innerText(), /Toutes les places/); assert.equal((await tabNames(p)).length, 1);
  for (let i = 0; i < 4; i++) { await p.click('.study-bar >> text=Revenir en arrière'); clicks++; } assert.equal(await p.locator('.legend-spots').count(), 1);
  assert.deepEqual(await tabNames(p), ['Sans titre']); assert.deepEqual((await saved(p)).molecule, start, 'le dessin de départ est intact');
  await p.click('.study-bar >> text=Remettre à zéro'); assert.equal(await p.locator('.study-bar').count(), 0); assert.equal(await drawing(), own);
  // Un onglet seulement si on le demande : nom clair, pas « non enregistré », jamais deux fois le même.
  await p.locator('.row .chip', { hasText: 'Br' }).click(); const dirty = await dirtyTabs(p);
  await p.click('.study-bar >> text=Ouvrir dans un onglet'); await p.waitForSelector('.canvas svg'); assert.deepEqual(await tabNames(p), ['Sans titre', 'Produit bromé']); assert.equal(await dirtyTabs(p), dirty, 'pas marqué non enregistré');
  await p.locator('.docu .name', { hasText: 'Sans titre' }).click(); await go(p, 'Réactivité'); assert.equal(await p.locator('.study-bar').count(), 1, 'l’étude attend sur son onglet');
  await p.click('.study-bar >> text=Ouvrir dans un onglet'); assert.deepEqual(await tabNames(p), ['Sans titre', 'Produit bromé']); assert.equal(await p.locator('.docu.on input').inputValue(), 'Produit bromé');
  // Dès qu'on y touche, il est marqué comme tout autre travail.
  await p.locator('.docu.on input').fill('Mon produit'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); assert.equal(await dirtyTabs(p), dirty + 1);
});
await test('n° 7 : Addition, Faces, Axes chiraux, Acides et bases, Cyclohexane, Complexes, tous sur place, avec retour et remise à zéro', {}, async (p) => {
  await smiles(p, 'CC'); await waitFormula(p, 'C2H6'); const start = (await saved(p)).molecule;
  const view = async (space, name) => { await go(p, space); const b = p.locator('.subnav button', { hasText: name }).first(); if (await b.count()) await b.click(); else { await p.click('.more > button'); await p.locator('.more-list button', { hasText: name }).click(); } };
  for (const [space, name, example, proof] of [['Réactivité', 'Addition sur C=O', '2-Phénylpropanal', '.bench3'], ['Stéréochimie', 'Faces et syn/anti', 'Acide citrique', '.bench2 .mini'], ['Stéréochimie', 'Axes chiraux', 'Penta-2,3-diène', '.axis-view']]) {
    await view(space, name); await p.locator('.empty-state button', { hasText: example }).click(); await p.waitForSelector(proof, { timeout: 15000 });
    if (name === 'Axes chiraux') { await p.waitForSelector('.solid3d canvas'); await p.locator('.solid3d .corner3d').waitFor({ timeout: 20000 }); const d = p.locator('.axis-board .verdict strong'); const one = await d.innerText(); await p.click('text=Inverser l’axe'); await p.waitForFunction((x) => document.querySelector('.axis-board .verdict strong')?.textContent !== x, one); assert.equal(await p.locator('.study-bar').count(), 1); }
    assert.equal((await tabNames(p)).length, 1, name); assert.deepEqual((await saved(p)).molecule, start, name);
    await p.locator('.study-bar button', { hasText: 'Remettre à zéro' }).click(); await p.waitForSelector('.empty-state'); assert.equal(await p.locator('.study-bar').count(), 0, name);
  }
  await view('Réactivité', 'Acides et bases'); const line = () => p.locator('.acid-line').innerText(); const first = await line(); assert.equal(await p.locator('.study-bar').count(), 0);
  await p.locator('.pk tbody tr').nth(2).locator('button').first().click(); const second = await line(); await p.locator('.pk tbody tr').nth(9).locator('button').last().click(); assert.notEqual(await line(), second);
  await p.click('.study-bar >> text=Revenir en arrière'); assert.equal(await line(), second); await p.click('.study-bar >> text=Remettre à zéro'); assert.equal(await line(), first); assert.equal(await p.locator('.study-bar').count(), 0);
  await go(p, 'Cyclohexane'); const chair = () => p.locator('.chair').first().evaluate((e) => e.textContent); const zero = await chair(); await p.locator('.families button').nth(2).click(); assert.notEqual(await chair(), zero); await p.click('.study-bar >> text=Revenir en arrière'); assert.equal(await chair(), zero);
  await go(p, 'Complexes'); const formula2 = () => p.locator('.story').first().innerText(); const co = await formula2(); await p.locator('.families button').nth(4).click(); await p.waitForTimeout(200); assert.notEqual(await formula2(), co); await p.click('.study-bar >> text=Remettre à zéro'); await p.waitForTimeout(200); assert.equal(await formula2(), co);
  assert.equal((await tabNames(p)).length, 1);
});
await test('n° 7 : vingt onglets fermés en deux clics, puis rouverts', {}, async (p) => {
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O');
  await p.setInputFiles('input[type=file]', { name: 'a.smi', mimeType: 'text/plain', buffer: Buffer.from('C') }); await p.waitForTimeout(300);
  // Dix-huit fichiers de plus : rien n'y est à perdre.
  for (let i = 1; i <= 18; i++) { await p.setInputFiles('input[type=file]', { name: `f${i}.smi`, mimeType: 'text/plain', buffer: Buffer.from('C'.repeat(i + 1)) }); await p.waitForFunction((n) => document.querySelectorAll('.docu').length === n, i + 2, { timeout: 8000 }); }
  assert.equal((await tabNames(p)).length, 20); assert.equal(await dirtyTabs(p), 1);
  // Les autres : le seul travail non enregistré est dans l'onglet gardé, donc aucune question. Deux clics.
  await p.locator('.docu .name').first().click(); await p.click('[aria-label="Fermer ou rouvrir des onglets"]'); await p.click('.docs-list >> text=Fermer les autres');
  assert.deepEqual(await tabNames(p), ['Sans titre']); assert.equal(await p.locator('dialog[open]').count(), 0); assert.match(await p.locator('.notices').innerText(), /19 onglets fermés/);
  await p.click('.notices >> text=Annuler'); assert.equal((await tabNames(p)).length, 20);
  // Tout : une seule question, qui cite le dessin à perdre.
  await p.click('[aria-label="Fermer ou rouvrir des onglets"]'); await p.click('.docs-list >> text=Fermer tout'); assert.match(await p.locator('dialog').innerText(), /Un de ces onglets n’est pas enregistré[\s\S]*Sans titre/);
  await p.click('dialog >> text=Garder ouverts'); assert.equal((await tabNames(p)).length, 20);
  await p.click('[aria-label="Fermer ou rouvrir des onglets"]'); await p.click('.docs-list >> text=Fermer tout'); await p.click('dialog >> text=Tout fermer sans enregistrer');
  assert.deepEqual(await tabNames(p), ['Sans titre']); assert.equal(await p.locator('.docu .close').count(), 0, 'une feuille vierge');
  await p.keyboard.press('Control+Shift+T'); assert.equal((await tabNames(p)).length, 20); await p.locator('.docu .name').first().click(); await waitFormula(p, 'C2H6O'); assert.equal(await dirtyTabs(p), 1, 'le dessin non enregistré revient tel quel');
  await p.keyboard.press('Control+z'); await p.waitForFunction(() => !document.querySelector('.formula')); await p.keyboard.press('Control+y'); await waitFormula(p, 'C2H6O');
});
await test('n° 7 : Ctrl et clic de molette sur un onglet le ferment sans question, avec « Annuler »', {}, async (p) => {
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O'); await p.click('[aria-label="Nouveau dessin"]'); await smiles(p, 'CCN'); await waitFormula(p, 'C2H7N'); await p.click('[aria-label="Nouveau dessin"]'); await smiles(p, 'CCS'); await waitFormula(p, 'C2H6S');
  assert.equal(await dirtyTabs(p), 3); const spot = async (i) => { const b = await p.locator('.docu').nth(i).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); };
  await spot(1); await p.mouse.click(...(await (async () => { const b = await p.locator('.docu').nth(1).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; })()), { button: 'middle' }); await p.waitForSelector('dialog[open]'); await p.click('dialog >> text=Garder ouvert'); assert.equal(await p.locator('.docu').count(), 3, 'sans Ctrl, la question reste');
  await spot(1); await p.keyboard.down('Control'); await p.mouse.down({ button: 'middle' }); await p.mouse.up({ button: 'middle' }); await p.keyboard.up('Control');
  // C'était l'onglet actif : sous Linux, le collage du clic arrive après sa fermeture, et ne doit rien faire.
  assert.equal(await p.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'Le texte choisi ailleurs'); return document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: d })); }), false);
  assert.equal(await p.locator('dialog[open]').count(), 0); assert.equal(await p.locator('.docu').count(), 2); assert.match(await p.locator('.notices').innerText(), /Onglet fermé\s*Annuler/);
  await p.click('.notices >> text=Annuler'); assert.equal(await p.locator('.docu').count(), 3); await waitFormula(p, 'C2H7N'); assert.equal(await p.locator('.docu').nth(1).getAttribute('class'), 'docu on');
  // Plusieurs fermetures de suite se rouvrent dans l'ordre inverse.
  for (let i = 0; i < 2; i++) { await spot(0); await p.keyboard.down('Control'); await p.mouse.down({ button: 'middle' }); await p.mouse.up({ button: 'middle' }); await p.keyboard.up('Control'); } assert.equal(await p.locator('.docu').count(), 1);
  await p.keyboard.press('Control+Shift+T'); await waitFormula(p, 'C2H7N'); await p.keyboard.press('Control+Shift+T'); await waitFormula(p, 'C2H6O'); assert.equal(await p.locator('.docu').count(), 3);
  // Le message s'efface tout seul ; le menu reste.
  await p.waitForSelector('.notices p', { state: 'detached', timeout: 12000 });
});
await test('n° 7 : la bibliothèque ouvre un onglet si la feuille n’est pas vide, et jamais deux fois le même', {}, async (p) => {
  await smiles(p, 'CCO'); await waitFormula(p, 'C2H6O'); const lib = async () => { await p.keyboard.press('Control+k'); await p.fill('.library .search input', 'caféine'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(400); };
  await p.evaluate(() => document.activeElement.blur());
  await lib(); const names = await tabNames(p); assert.equal(names.length, 2); assert.match(names[1], /[Cc]aféine/); assert.equal(await dirtyTabs(p), 1); await p.locator('.docu .name').first().click(); await lib(); assert.equal((await tabNames(p)).length, 2);
});

await test('n° 8 : le score se lit en toutes lettres, se remet à zéro, et un dessin sans centre le dit', {}, async (p) => {
  await go(p, 'Stéréochimie'); await p.click('.more > button'); await p.locator('.more-list button', { hasText: 'Classer soi-même' }).click();
  const title = () => p.locator('.empty-state h2').innerText(); assert.equal(await title(), 'Ta feuille est vide'); assert.equal(await p.locator('.score').count(), 0);
  await p.click('.empty-state >> text=Dessiner'); await smiles(p, 'CC(C)O'); await waitFormula(p, 'C3H8O'); await go(p, 'Stéréochimie'); assert.equal(await title(), 'Ton dessin n’a pas de centre stéréogène');
  await go(p, 'Molécule'); await smiles(p, 'CC(N)O'); await waitFormula(p, 'C2H7NO'); await go(p, 'Stéréochimie'); assert.equal(await title(), 'Il manque un relief sur ton dessin');
  assert.match(await p.locator('.level').innerText(), /^Facile : .*une ou deux liaisons/); await p.click('.quiz-head >> text=Trois sphères ou plus'); assert.match(await p.locator('.level').innerText(), /^Difficile : .*trois liaisons/); await p.click('.quiz-head >> text=Deux sphères au plus');
  await go(p, 'Molécule'); await smiles(p, 'C[C@H](N)O'); await waitFormula(p, 'C2H7NO'); await waitVerdict(p, /./).catch(() => {}); await go(p, 'Stéréochimie'); await p.waitForSelector('.quiz .slots');
  // Une bonne réponse, une mauvaise, puis une seconde bonne : singulier et pluriel.
  const answer = async (good) => {
    const names = await p.locator('.slots button').evaluateAll((l) => l.map((b) => b.lastElementChild.textContent)); const order = ['OH', 'NH2', 'CH3', 'H'].map((n) => names.indexOf(n)); assert.ok(!order.includes(-1), names.join());
    for (const i of good ? order : [...order].reverse()) await p.locator('.slots button').nth(i).click();
    await p.locator('.segments.big button').first().click(); await p.click('text=Vérifier');
  };
  assert.equal(await p.locator('.score').count(), 0, 'pas de score avant la première réponse');
  await answer(true); const score = () => p.locator('.score').innerText(); const first = await score(); const r = /Juste/.test(await p.locator('.feedback').innerText()) ? 1 : 0; const words = r ? '1 bonne réponse' : 'aucune bonne réponse'; assert.match(first, new RegExp(`^Ton score : ${words} sur 1`));
  await p.click('text=Recommencer'); await answer(false); assert.match(await score(), new RegExp(`^Ton score : ${words} sur 2`));
  await p.click('.score >> text=Remettre à zéro'); assert.equal(await p.locator('.score').count(), 0);
  await p.evaluate(() => {}); await p.click('.quiz-head >> text=Au hasard'); await p.waitForSelector('.quiz .slots'); assert.equal(await p.locator('.score').count(), 0);
});
await test('n° 9 : « Miroir de A » et les noms reviennent quand tout est remis', {}, async (p) => {
  await go(p, 'Stéréochimie'); await p.click('.subnav >> text=Comparer deux molécules');
  const slot = (i) => p.locator('.slot').nth(i); const name = async (i) => (await slot(i).locator('h2').innerText()).replace(/^[AB]\s*/, '').trim(); const tags = (i) => slot(i).locator('.mini [role="button"].tag, .mini .tag[role="button"]');
  await slot(0).locator('.combo input').fill('testostérone'); await slot(0).locator('.combo li').first().waitFor(); await p.keyboard.press('Enter'); await p.waitForFunction(() => /estostérone/.test(document.querySelector('.slot h2').textContent));
  await slot(1).locator('.actions >> text=Miroir de A').click(); assert.equal(await name(1), 'Miroir de A'); const n = await tags(1).count(); assert.equal(n, 6);
  const note = () => slot(1).innerText(); const flip = async (i, k) => { await tags(i).nth(k).click(); await p.waitForTimeout(80); };
  await flip(1, 0); assert.equal(await name(1), 'Miroir de A, modifié'); await flip(1, 0); assert.equal(await name(1), 'Miroir de A'); assert.match(await note(), /Liée à A/);
  for (const k of [0, 3, 5]) await flip(1, k); assert.equal(await name(1), 'Miroir de A, modifié'); for (const k of [3, 5, 0]) await flip(1, k); assert.equal(await name(1), 'Miroir de A'); assert.match(await note(), /Liée à A/);
  // Le lien est revenu pour de bon : B suit de nouveau A. Et A, retouchée, ne ment plus sur son nom.
  const B = () => tags(1).allTextContents(); const was = await B(); await flip(0, 2); assert.equal(await name(0), 'testostérone, modifiée'); assert.equal(await name(1), 'Miroir de A'); assert.notDeepEqual(await B(), was);
  await flip(0, 2); assert.equal(await name(0), 'testostérone'); assert.deepEqual(await B(), was);
  // Changer A peut aussi rendre à B son titre.
  await flip(1, 1); assert.equal(await name(1), 'Miroir de A, modifié'); await flip(0, 1); assert.equal(await name(1), 'Miroir de A'); assert.equal(await name(0), 'testostérone, modifiée');
  // Mon dessin : relié tant qu'il n'est pas retouché ici.
  await go(p, 'Molécule'); await smiles(p, 'C[C@H](O)[C@@H](N)C(=O)O'); await waitFormula(p, 'C4H9NO3'); await go(p, 'Stéréochimie'); await slot(0).locator('.actions >> text=Mon dessin').click(); const own = await name(0);
  await flip(0, 0); await flip(0, 1); assert.equal(await name(0), `${own}, modifié`); assert.equal(await slot(0).locator('.actions >> text=Mon dessin').count(), 1); await flip(0, 0); await flip(0, 1); assert.equal(await name(0), own); assert.equal(await slot(0).locator('.actions >> text=Mon dessin').count(), 0, 'de nouveau relié au dessin');
  assert.match(await (await saved(p)).molecule.atoms.length.toString(), /8/);
});

await test('n° 10 : la formule est comprise dès la frappe, partout, avec ses indices', {}, async (p) => {
  await go(p, 'Réactifs'); const box = 'input[placeholder="Ajouter un réactif"]'; const list = () => p.locator('.combo li').allInnerTexts(); const type = async (t) => { await p.fill(box, t); await p.waitForTimeout(120); };
  await p.focus(box); await type('C2'); await p.waitForFunction(() => document.querySelectorAll('.combo li').length > 5, null, { timeout: 10000 });
  let rows = await list(); assert.equal(rows.length, 8); assert.match(rows[7], /Ajouter « C2 » tel quel/); assert.equal(await p.locator('.combo li[aria-selected="true"]').innerText().then((t) => /tel quel/.test(t)), false, 'jamais choisi d’avance');
  for (const r of rows.slice(0, 7)) assert.match(r, /C2/); assert.ok(await p.locator('.combo li').first().locator('sub').count() > 0, 'vrais indices dans la liste'); assert.equal(await p.locator('.typed sub').first().innerText(), '2', 'et dans la case');
  for (const t of ['C₂H₆O', 'c2h6o', 'C2H6O', 'OH6C2']) { await type(t); assert.match((await list())[0], /éthanol/i, t); }
  await type('(C2H5)2O'); assert.match((await list())[0], /éther diéthylique/i);
  await type('co'); assert.match((await list())[0], /monoxyde de carbone/i);
  // Un hydrate garde son eau et sa masse molaire ; une formule inconnue s'ajoute telle quelle.
  await type('CuSO4·5H2O'); assert.match((await list())[0], /sulfate de cuivre\(II\), hydraté/i); await p.keyboard.press('Enter'); const first = p.locator('.line:not(.head)').first(); assert.equal(await first.getByLabel('Formule', { exact: true }).inputValue(), 'CuSO4·5H2O'); assert.match(await first.getByLabel('Masse molaire (g/mol)').inputValue(), /^249,6/);
  await p.focus(box); await type('CoCl2'); assert.equal((await list()).length, 1); await p.keyboard.press('Enter'); assert.equal(await p.locator('.line:not(.head)').nth(1).getByLabel('Formule', { exact: true }).inputValue(), 'CoCl2');
  await go(p, 'Molécule'); await p.keyboard.press('Control+k'); await p.fill('.library .search input', 'c2h6'); await p.waitForTimeout(200); const names = await p.locator('.library .examples strong').allInnerTexts(); assert.match(names[0], /éthane/i); assert.match(names[1], /éthanol/i); assert.equal(await p.locator('.library .typed').innerText().then((t) => t.replace(/\s/g, '')), 'C2H6');
  await go(p, 'Stéréochimie'); await p.click('.subnav >> text=Comparer deux molécules'); const slot = p.locator('.slot').first().locator('.combo input'); await slot.fill('C2H6'); await p.waitForTimeout(150); assert.match(await p.locator('.slot .combo li').first().innerText(), /éthane/i);
  await slot.fill('CCO'); await p.waitForTimeout(150); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.slot h2').textContent.includes('CCO'), null, { timeout: 8000 });
});

for (const [w, h, lang] of [[1366, 768, 'fr'], [390, 844, 'en'], [844, 390, 'fr']]) await test(`n° 11 : la série spectrochimique est visible sous les diagrammes, avec le rôle π de chaque ligand, en ${w} × ${h}`, { viewport: { width: w, height: h }, hasTouch: w < 900 }, async (p) => {
  if (lang === 'en') { await prefer(p, { lang }); await p.waitForFunction(() => document.documentElement.lang === 'en'); }
  await p.locator('.spaces button').nth(4).click(); await p.waitForSelector('.complexlab'); const open = async () => { const b = p.locator('.subnav button').nth(3); if (await b.count()) await b.click(); else { await p.click('.more > button'); await p.locator('.more-list button').nth(0).click(); } await p.waitForSelector('.spectro'); }; await open();
  const band = p.locator('.spectro .band'); await band.waitFor();
  assert.equal(await p.locator('.spectro details').count(), 0, 'rien à déplier'); assert.equal(await p.locator('.role button').count(), 22);
  // Sous les diagrammes, sans faire défiler la page de côté ; seule la bande défile sur un petit écran.
  const place = await p.evaluate(() => { const f = (s) => document.querySelector(s).getBoundingClientRect(); return { under: f('.spectro').top >= f('.fields-two').bottom - 1, page: document.documentElement.scrollWidth <= innerWidth, work: document.querySelector('.work').scrollWidth <= document.querySelector('.work').clientWidth + 1, band: document.querySelector('.band').scrollWidth > document.querySelector('.band').clientWidth + 1, seen: f('.band .roles').bottom <= innerHeight + 2 }; });
  assert.ok(place.under && place.page && place.work, JSON.stringify(place)); assert.equal(place.band, w < 1000); if (w === 1366) assert.ok(place.seen, 'visible sans défiler');
  // La couleur et le texte disent la même chose.
  const roles = await p.evaluate(() => [...document.querySelectorAll('.role')].map((r) => [r.firstElementChild.textContent, getComputedStyle(r.firstElementChild).color, r.querySelectorAll('button').length])); assert.deepEqual(roles.map((r) => r[2]), [12, 2, 2, 6]); assert.equal(new Set([roles[0], roles[2], roles[3]].map((r) => r[1])).size, 3);
  assert.deepEqual(roles.map((r) => r[0]), lang === 'fr' ? ['Donneurs π', 'Accepteur π faible', 'σ seulement', 'Accepteurs π'] : ['π donors', 'Weak π acceptor', 'σ only', 'π acceptors']);
  const pick = async (n) => { await p.locator('.role button').nth(n).click(); await p.waitForSelector('.effect'); return p.locator('.effect').innerText(); };
  const level = () => p.evaluate(() => { const t = [...document.querySelectorAll('.shift .level')].map((l) => [Number(l.getAttribute('x1')), Number(l.getAttribute('y1'))]); return t.filter((q) => q[0] > 160 && q[1] > 60)[0][1] - t.filter((q) => q[0] < 80 && q[1] > 60)[0][1]; });
  const cl = await pick(4); assert.match(cl, lang === 'fr' ? /chlorure[\s\S]*Donneur π\.[\s\S]*diminue[\s\S]*Fe\(II\)\s*:\s*spin haut probable/ : /chloride[\s\S]*π donor\.[\s\S]*smaller[\s\S]*Fe\(II\): probably high spin/i); assert.ok(await level() < 0, 't2g monte');
  const co = await pick(21); assert.match(co, lang === 'fr' ? /Accepteur π\.[\s\S]*augmente[\s\S]*spin bas probable/ : /π acceptor\.[\s\S]*larger[\s\S]*probably low spin/i); assert.ok(await level() > 0, 't2g descend');
  const nh3 = await pick(14); assert.match(nh3, lang === 'fr' ? /σ seulement[\s\S]*spin impossible à prévoir/ : /σ donor only[\s\S]*cannot be predicted/i); assert.equal(await level(), 0);
  if (w !== 1366) return;
  // Un métal de la deuxième série, un tétraèdre, puis un ion sans choix de spin.
  await pick(4); await p.locator('.metals button', { hasText: /^Ru$/ }).click(); assert.match(await p.locator('.effect').innerText(), /spin bas probable\s*: dans les deuxième/); await p.locator('.metals button', { hasText: /^Fe$/ }).click(); await p.locator('.chip', { hasText: 'Tétraèdre' }).click(); assert.match(await p.locator('.effect').innerText(), /4\/9/); await p.locator('.chip', { hasText: 'Octaèdre' }).click();
  // L'image exportée : les deux diagrammes et la série.
  await p.click('text=Exporter'); await p.waitForSelector('dialog .sheet img'); const file = await download(p, () => p.click('dialog >> text=Enregistrer en SVG')); const svg = file.data.toString('utf8'); assert.match(svg, /Fe\(II\), d6, octaèdre/); assert.match(svg, /Série spectrochimique/); assert.match(svg, /Donneurs π/); assert.match(svg, /Champ fort, spin bas/);
  const png = await download(p, () => p.click('dialog >> text=Enregistrer en PNG')); assert.ok(png.data.length > 20000); await p.keyboard.press('Escape');
});
await test('n° 11 : depuis Complexes, « Voir le champ de ces ligands » les entoure dans la série', {}, async (p) => {
  await go(p, 'Complexes'); await p.locator('.families button').nth(1).click(); await p.waitForTimeout(300); await p.click('text=Voir le champ de ces ligands'); await p.waitForSelector('.spectro');
  assert.deepEqual(await p.locator('.role button.mine').allInnerTexts(), ['Cl⁻', 'en']); assert.match(await p.locator('.effect').innerText(), /éthane-1,2-diamine/); assert.match(await p.locator('.spectro').innerText(), /Entourés : les ligands de ton complexe/); assert.match(await p.locator('.total').first().innerText(), /Co\(III\)/);
  await p.click('.subnav >> text=Structure 3D'); await p.locator('.families button').nth(3).click(); await p.waitForTimeout(300); await p.click('text=Voir le champ de ces ligands'); assert.match(await p.locator('.spectro').innerText(), /Aucun ligand de ton complexe/); assert.equal(await p.locator('.effect').count(), 0);
  // Les sources s'ouvrent ailleurs et sont citées.
  assert.deepEqual(await p.locator('.spectro .small-note a').evaluateAll((l) => l.map((a) => new URL(a.href).host)), ['employees.csbsju.edu', 'chem.libretexts.org']);
});

console.log('Performances');
await test('reste fluide avec une grosse molécule', {}, async (p) => {
  await smiles(p, 'CC(C)C[C@H](NC(=O)[C@H](CC(C)C)NC(=O)[C@H](Cc1ccccc1)NC(=O)[C@H](CC(C)C)NC(=O)[C@H](Cc1ccccc1)NC(=O)[C@H](CC(C)C)NC(=O)[C@@H](N)Cc1ccc(O)cc1)C(=O)O');
  await p.waitForSelector('.verdict');
  const c = await canvas(p);
  const ms = await p.evaluate(async ({ x, y }) => {
    const el = document.querySelector('.canvas');
    const t = [];
    for (let i = 0; i < 40; i++) {
      const t0 = performance.now();
      el.dispatchEvent(new PointerEvent('pointermove', { clientX: x + i * 4, clientY: y + i, bubbles: true, pointerId: 1 }));
      await new Promise(requestAnimationFrame);
      t.push(performance.now() - t0);
    }
    return t.sort((a, b) => a - b)[36];
  }, c);
  console.log(`    survol, 9 images sur 10 en moins de ${ms.toFixed(0)} ms`);
  assert.ok(ms < (engine === 'chromium' ? 50 : 120));
});

await browser.close();
server.close();
console.log(`\n${engine} ${part}/${parts} : ${passed} réussis, ${failed.length} en échec`);
process.exit(failed.length ? 1 : 0);
