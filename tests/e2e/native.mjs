// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Pilote la véritable application Linux par WebKitWebDriver : xvfb-run node tests/e2e/native.mjs [captures] */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

const binary = new URL('../../src-tauri/target/release/covalium', import.meta.url).pathname;
const shots = process.argv[2];
// Profil neuf : les onglets des essais précédents ne doivent pas revenir.
const profile = mkdtempSync('/tmp/covalium-');
const env = { ...process.env, XDG_DATA_HOME: profile, XDG_CACHE_HOME: profile, XDG_CONFIG_HOME: profile, TAURI_AUTOMATION: 'true', TAURI_WEBVIEW_AUTOMATION: 'true' };
const driver = spawn('WebKitWebDriver', ['--port=4455'], { env, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1000);
const call = async (method, path, body) => {
  const r = await fetch(`http://127.0.0.1:4455${path}`, { method, body: body && JSON.stringify(body) });
  const { value } = await r.json();
  if (value?.error) throw new Error(`${value.error} ${value.message}`);
  return value;
};
const drawing = (name, el) => JSON.stringify({ format: 'covalium', version: 1, name, mode: 'skeletal', molecule: { atoms: [{ id: 1, el: 'C', x: 0, y: 0, charge: 0, isotope: 0, hydrogens: null }, { id: 2, el, x: 1, y: 0, charge: 0, isotope: 0, hydrogens: null }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: 'none' }], nextId: 4 } });
writeFileSync(`${profile}/Premier dessin.covalium`, drawing('Premier dessin', 'O'));
writeFileSync(`${profile}/second.covalium`, drawing('Second dessin', 'N'));
let id;
let code = 0;
try {
  ({ sessionId: id } = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary, args: [`${profile}/Premier dessin.covalium`] } } } }));
  const run = (script, ...args) => call('POST', `/session/${id}/execute/async`, { script: `const done = arguments[arguments.length - 1]; (async () => { ${script} })().then(done, (e) => done('ERREUR ' + e));`, args });
  const until = async (script, ms = 15000) => {
    for (const t = Date.now(); Date.now() - t < ms; await wait(150)) {
      const v = await run(`return ${script}`);
      if (v) return v;
    }
    throw new Error(`Jamais vrai : ${script}`);
  };
  const shot = async (name) => shots && writeFile(`${shots}/${name}.png`, Buffer.from(await call('GET', `/session/${id}/screenshot`), 'base64'));
  await until(`!!document.querySelector('.canvas svg')`);
  // Comme un double-clic : le fichier s'ouvre au démarrage, puis un autre dans la même fenêtre.
  await until(`document.querySelector('.docu.on input')?.value === 'Premier dessin'`);
  const again = spawn(binary, ['second.covalium'], { env, cwd: profile, stdio: 'ignore' });
  const ended = await Promise.race([new Promise((ok) => again.on('exit', ok)), wait(8000).then(() => 'encore ouverte')]);
  if (ended !== 0) again.kill();
  assert.equal(ended, 0, 'la seconde ouverture se referme seule');
  await until(`document.querySelector('.docu.on input')?.value === 'Second dessin'`);
  assert.equal(await run(`return document.querySelectorAll('.docu').length`), 2);
  console.log('  ✓ double-clic sur un document : il s’ouvre, et un second rejoint la même fenêtre');
  await run(`document.querySelector('[aria-label="Nouveau dessin"]').click()`);
  console.log('  moteur', await run(`return navigator.userAgent`));
  await run(`document.querySelectorAll('.switcher button')[1].click()`);
  await until(`!!document.querySelector('.examples button')`);
  await run(`[...document.querySelectorAll('.examples button')].find((b) => b.textContent.includes('Testo')).click()`);
  await until(`document.querySelectorAll('.site').length === 6`);
  assert.equal(await run(`return [...document.querySelectorAll('.site strong')].map((s) => s.textContent).sort().join('')`), 'RRSSSS');
  console.log('  ✓ analyse CIP dans l’application native');
  await until(`document.querySelector('.stage canvas') && !document.querySelector('.busy') && !document.querySelector('.cover')`);
  console.log('  ✓ modèle 3D calculé et affiché (WebGL)');
  await run(`document.querySelector('.explain .secondary').click()`);
  await until(`document.querySelector('.sense')?.getAttribute('data-sense')`).catch(async (e) => { await shot('native-dbg'); console.log(await run(`const t=performance.now(); const n=[]; for(let i=0;i<5;i++) n.push(await new Promise(requestAnimationFrame)-t); return JSON.stringify({n, sense: document.querySelector('.sense').outerHTML, tags: document.querySelector('.tags3d').innerHTML, vis: document.visibilityState, h: document.querySelector('.explain .secondary').outerHTML.slice(0,80)})`)); throw e; });
  const frames = await run(`
    const c = document.querySelector('.stage canvas'); const t = [];
    c.setPointerCapture = () => {};
    const e = (type, i) => c.dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX: 1000 + 3 * i, clientY: 200, bubbles: true }));
    e('pointerdown', 0);
    for (let i = 1; i < 40; i++) { const t0 = performance.now(); e('pointermove', i); await new Promise(requestAnimationFrame); t.push(performance.now() - t0); }
    e('pointerup', 40);
    return t.sort((a, b) => a - b)[20];`);
  console.log(`  rotation 3D, image médiane : ${Number(frames).toFixed(0)} ms (rendu logiciel, sans carte graphique)`);
  // Chaque espace s'ouvre dans ce moteur, la 3D comprise.
  const open = (name) => run(`[...document.querySelectorAll('.spaces button')].find((b) => b.textContent.includes(arguments[0])).click()`, name);
  for (const [name, proof, value] of [['Stéréochimie', '.subnav'], ['Cyclohexane', '.ringlab, .workshop'], ['Symétrie', '.big-group', 'C3v'], ['Complexes', '.chirality-line', 'D3'], ['Éléments', '.big-table'], ['Réactifs', '.page, main'], ['Montage', '.bench']]) {
    await open(name);
    await until(`!!document.querySelector('${proof}')`);
    if (value) assert.match(await run(`return document.querySelector('${proof}').textContent`), new RegExp(value));
    if (value) await until(`!!document.querySelector(".solid3d canvas")`);
    await wait(900);
    await shot(`native-${name}`);
  }
  assert.deepEqual(await run(`return [...document.querySelectorAll('.cover')].map((e) => e.textContent)`), []);
  await open('Molécule');
  await until(`!!document.querySelector('.canvas svg')`);
  console.log('  ✓ tous les espaces s’ouvrent');
  await shot('native');
  const r = await run(`
    const inv = (cmd, args) => window.__TAURI__.core.invoke(cmd, args).then((v) => 'ok ' + v, (e) => 'refus ' + e);
    return [
      await inv('save_file', { name: '../../.bashrc', bytes: [1] }),
      await inv('save_file', { name: 'x.desktop', bytes: [1] }),
      await inv('open_source', { url: 'https://example.com/' }),
      await inv('open_source', { url: 'file:///etc/passwd' }),
      await inv('open_file', { path: '/etc/passwd' }),
      await inv('plugin:fs|read_text_file', { path: '/etc/passwd' }),
      await inv('plugin:shell|execute', { program: 'id' }),
      await inv('plugin:event|emit', { event: 'x' }),
      await fetch('https://example.com').then(() => 'ok', () => 'refus'),
    ]`);
  assert.ok(r.every((x) => x.startsWith('refus')), JSON.stringify(r, null, 1));
  console.log('  ✓ chemins, commandes système et réseau refusés');
  // Fermer la fenêtre avec un dessin non enregistré doit ouvrir une question, pas quitter.
  await run(`document.querySelectorAll('.switcher button')[0].click()`);
  await run(`document.querySelector('[aria-label="Nouveau dessin"]').click()`);
  await run(`const i = document.querySelector('#import'); i.value = 'CCO'; i.dispatchEvent(new Event('input', { bubbles: true })); i.form.requestSubmit();`);
  await until(`!!document.querySelector('.docu .dot')`);
  await wait(500);
  const win = spawnSync('xdotool', ['search', '--onlyvisible', '--name', '^Covalium$']).stdout.toString().trim().split('\n')[0];
  spawnSync('python3', ['-c', `
import ctypes, sys
x = ctypes.CDLL('libX11.so.6'); x.XOpenDisplay.restype = ctypes.c_void_p
x.XInternAtom.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]; x.XInternAtom.restype = ctypes.c_ulong
class E(ctypes.Structure): _fields_ = [('type', ctypes.c_int), ('serial', ctypes.c_ulong), ('send', ctypes.c_int), ('d', ctypes.c_void_p), ('w', ctypes.c_ulong), ('mt', ctypes.c_ulong), ('fmt', ctypes.c_int), ('data', ctypes.c_long * 5), ('pad', ctypes.c_long * 24)]
d = x.XOpenDisplay(None); e = E(); e.type = 33; e.w = int(sys.argv[1]); e.mt = x.XInternAtom(d, b'WM_PROTOCOLS', 0); e.fmt = 32; e.data[0] = x.XInternAtom(d, b'WM_DELETE_WINDOW', 0)
x.XSendEvent.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_long, ctypes.c_void_p]
x.XSendEvent(d, e.w, 0, 0, ctypes.byref(e)); x.XFlush.argtypes = [ctypes.c_void_p]; x.XFlush(d)`, win]);
  await wait(1500);
  const asked = spawnSync('xdotool', ['search', '--onlyvisible', '--name', 'Quitter Covalium']).stdout.toString().trim().split('\n')[0];
  assert.ok(asked, 'la question est affichée');
  if (shots) spawnSync('import', ['-window', 'root', `${shots}/native-quitter.png`]);
  spawnSync('xdotool', ['key', 'Escape']);
  await wait(500);
  assert.equal(await run(`return document.querySelectorAll('.docu').length > 0`), true);
  console.log('  ✓ fermer la fenêtre avec un dessin non enregistré ne quitte pas');

  // Enregistrer pour de vrai, par la boîte de dialogue du système.
  const target = `/tmp/essai-${process.pid}.covalium`;
  const windows = () => spawnSync('xdotool', ['search', '--onlyvisible', '--class', 'covalium']).stdout.toString().trim().split('\n').filter(Boolean);
  const known = windows();
  const before = known.length;
  await run(`document.querySelector('[aria-label="Enregistrer"]').click()`);
  // À froid, la boîte de dialogue peut mettre plusieurs secondes à s'ouvrir.
  const t0 = Date.now();
  while (windows().length <= before && Date.now() - t0 < 15000) await wait(100);
  if (process.env.DUREE) console.log('  boîte de dialogue ouverte en', Date.now() - t0, 'ms');
  assert.ok(windows().length > before, 'la boîte de dialogue s’ouvre');
  await wait(1200);
  // Sans gestionnaire de fenêtres, rien ne donne le clavier à la boîte de dialogue.
  spawnSync('xdotool', ['windowfocus', '--sync', windows().find((w) => !known.includes(w))]);
  spawnSync('xdotool', ['key', 'ctrl+a']);
  spawnSync('xdotool', ['type', '--delay', '90', target]);
  // Frappe lente : trop rapide, le clavier simulé perd des lettres pendant que GTK complète le chemin.
  await wait(1500);
  spawnSync('xdotool', ['key', 'Return']);
  await until(`!document.querySelector('.docu.on .dot')`);
  assert.match(readFileSync(target, 'utf8'), /"format":"covalium"/);
  rmSync(target);
  console.log('  ✓ enregistre un fichier à l’endroit choisi, et l’onglet n’est plus marqué');

  await run(`location.href = 'https://example.com/'`).catch(() => {});
  await wait(1200);
  assert.match(await call('GET', `/session/${id}/url`), /^tauri:/);
  console.log('  ✓ la fenêtre ne peut pas quitter l’application');
} catch (e) {
  code = 1;
  console.log('  ×', e.message);
  spawnSync('import', ['-window', 'root', '/tmp/native-echec.png']);
} finally {
  if (id) await call('DELETE', `/session/${id}`).catch(() => {});
  driver.kill();
  await wait(1000);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(code);
