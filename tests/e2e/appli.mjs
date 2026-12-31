// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Pilote la véritable application Windows ou Android, compilée avec l'option « essai » : node tests/e2e/appli.mjs windows|android [captures]
 * Windows : APPLI donne le chemin du programme, qui écoute sur le port 9222 (voir la fabrication).
 * Android : émulateur ou appareil branché, application installée. Le dialogue avec la page passe par le protocole de Chrome, sans intermédiaire.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [system, shots] = process.argv.slice(2);
const android = system === 'android';
if (shots) mkdirSync(shots, { recursive: true });
const brand = JSON.parse(readFileSync(new URL('../../marque/marque.json', import.meta.url), 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const retry = async (fn, times = 40) => { for (let i = 1; ; i++) try { return await fn(); } catch (e) { if (i >= times) throw e; await wait(1500); } };
const adb = (...args) => execFileSync('adb', args, { maxBuffer: 5e7, timeout: 60_000 }).toString();
/** Ce que le système affiche, avec la position de chaque élément. La lecture échoue pendant une animation : l'ancienne est effacée pour ne pas être relue à sa place. */
const ui = () => { adb('shell', 'rm', '-f', '/sdcard/ui.xml'); adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml'); return adb('shell', 'cat /sdcard/ui.xml 2>/dev/null || true'); };
const tap = (x, y) => adb('shell', 'input', 'tap', String(Math.round(x)), String(Math.round(y)));

// ---------------------------------------------------------------- dialogue avec la page
let driver;
const address = async () => {
  if (android) {
    adb('shell', 'am', 'start', '-W', '-n', `${brand.id}/.MainActivity`);
    return retry(async () => {
      const pid = adb('shell', 'pidof', brand.id).trim();
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      await (await fetch('http://127.0.0.1:9333/json/version', { signal: AbortSignal.timeout(4000) })).json();
      return '127.0.0.1:9333';
    });
  }
  driver = spawn(process.env.APPLI, [], { stdio: 'ignore' });
  await retry(async () => (await fetch('http://127.0.0.1:9222/json/version', { signal: AbortSignal.timeout(4000) })).json());
  return '127.0.0.1:9222';
};
const problems = [];
let send;
const attach = async () => {
  const at = await address();
  const target = await retry(async () => { const t = (await (await fetch(`http://${at}/json`)).json()).find((x) => x.type === 'page' && /tauri/.test(x.url)); assert.ok(t, 'page introuvable'); return t; });
  const socket = new WebSocket(target.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/, `ws://${at}`));
  await new Promise((ok, ko) => { socket.onopen = ok; socket.onerror = () => ko(new Error('dialogue refusé')); });
  const pending = new Map(); let next = 1;
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p?.ko(new Error(m.error.message)); else p?.ok(m.result); } else if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
  };
  send = (method, params = {}) => new Promise((ok, ko) => { const id = next++; pending.set(id, { ok, ko }); setTimeout(() => ko(new Error(`${method} : sans réponse`)), 40_000).unref(); socket.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable'); await send('Log.enable');
};
const run = async (fn, ...args) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const until = async (fn, ms = 40_000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(250)) if (await run(fn)) return; throw new Error(`Jamais vrai : ${fn}`); };
/** Clique le premier élément visible qui porte ce texte ou cette étiquette. */
const click = (selector, text = '') => run((s, t) => {
  const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length && (x.textContent.includes(t) || x.getAttribute('aria-label') === t));
  if (!e) throw new Error(`Absent : ${s} ${t}`);
  e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); e.click();
}, selector, text);
const shot = async (name) => {
  if (!shots) return;
  if (android) return writeFileSync(`${shots}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 }));
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${shots}/${name}.png`, Buffer.from(data, 'base64'));
};

let failed = 0;
const test = async (name, fn) => {
  try { await fn(); console.log(`  ✓ ${name}`); } catch (e) {
    failed++;
    console.log(`  × ${name}\n    ${String(e.message).split('\n').slice(0, 8).join('\n    ')}`);
    await shot(`echec-${failed}`).catch(() => {});
  }
};

// ---------------------------------------------------------------- essais
await attach();
await test('l’application s’ouvre', async () => {
  await until(() => !!document.querySelector('.canvas svg'));
  console.log('   ', await run(() => `${location.href} | ${navigator.userAgent} | ${innerWidth} × ${innerHeight} | tactile ${navigator.maxTouchPoints}`));
  await wait(1500);
  await shot('01-depart');
});
const small = await run(() => getComputedStyle(document.querySelector('.tabs')).display !== 'none');
const show = async (name) => { if (small) await click('.tabs button', name); else if (/Bibliothèque|Analyse/.test(name)) await click('.switcher button', name); };
await test('dessine au doigt ou à la souris', async () => {
  const b = await run(() => { const r = document.querySelector('.canvas').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, d: devicePixelRatio }; });
  if (android) {
    const [, x0, y0] = /class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(ui()).map(Number);
    tap(x0 + b.x * b.d, y0 + b.y * b.d);
  } else for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
  await until(() => document.querySelectorAll('.ink line').length > 0, 8000);
  await shot('02-dessin');
});
await test('la bibliothèque, l’analyse et la 3D répondent', async () => {
  await show('Bibliothèque');
  await until(() => !!document.querySelector('.examples button'));
  await click('.examples button', 'Testo');
  await show('Analyse');
  await until(() => document.querySelectorAll('.site').length === 6);
  await show('3D');
  await until(() => document.querySelector('.stage canvas') && !document.querySelector('.busy') && !document.querySelector('.cover'));
  await wait(1200);
  await shot('03-3d');
  await show('Dessin');
});
await test('chaque espace s’ouvre', async () => {
  for (const [i, name] of ['Stéréochimie', 'Cyclohexane', 'Symétrie', 'Complexes', 'Réactivité', 'Mécanismes', 'Éléments', 'Réactifs', 'Montage'].entries()) {
    await click('.spaces button', name);
    await until(() => !!document.querySelector('.app > main:not(.waiting)') && !document.querySelector('.broken'));
    await wait(1500);
    await shot(`1${i}-${name}`);
    assert.deepEqual(await run(() => [...document.querySelectorAll('.cover')].map((e) => e.textContent).filter((t) => /WebGL/.test(t))), [], name);
  }
  await click('.spaces button', 'Molécule');
});
await test('chemins, commandes système et réseau refusés', async () => {
  const r = await run(async () => {
    const inv = (cmd, args) => window.__TAURI__.core.invoke(cmd, args).then((v) => `ok ${v}`, () => 'refus');
    return [await inv('save_file', { name: '../../.bashrc', bytes: [1] }), await inv('open_source', { url: 'https://example.com/' }), await inv('plugin:fs|read_text_file', { path: '/etc/hosts' }),
      await inv('plugin:dialog|open', { options: {} }), await inv('plugin:opener|open_url', { url: 'https://example.com' }), await fetch('https://example.com').then(() => 'ok', () => 'refus')];
  });
  assert.ok(r.every((x) => x === 'refus'), r.join(', '));
});
problems.length = 0;
if (android) {
  await test('la touche Retour ferme une fenêtre ouverte sans quitter', async () => {
    await click('.top button', 'Raccourcis et gestes');
    await until(() => !!document.querySelector('dialog[open]'));
    adb('shell', 'input', 'keyevent', 'BACK');
    await until(() => !document.querySelector('dialog[open]'), 5000);
    const front = () => new RegExp(`(topResumedActivity|ResumedActivity).*${brand.id}`).test(adb('shell', 'dumpsys', 'activity', 'activities'));
    assert.ok(front(), 'l’application reste devant');
    // Retour remonte les lieux visités, prévient, puis laisse l'application passer derrière : jamais plus d'une quinzaine d'appuis.
    let presses = 0;
    while (front() && presses < 16) { adb('shell', 'input', 'keyevent', 'BACK'); presses++; await wait(700); }
    assert.ok(!front(), `toujours devant après ${presses} appuis ; ${adb('shell', 'dumpsys', 'activity', 'activities').match(/.*ResumedActivity.*/g)}`);
    assert.ok(presses >= 2, 'un premier appui prévient');
    adb('shell', 'am', 'start', '-W', '-n', `${brand.id}/.MainActivity`);
    await until(() => !!document.querySelector('.app'));
  });
  await test('le travail est gardé quand l’application se ferme et se rouvre', async () => {
    await wait(800);
    adb('shell', 'am', 'force-stop', brand.id);
    await wait(1500);
    await attach();
    await until(() => document.querySelectorAll('.ink line').length > 5);
    await shot('30-retour');
  });
  await test('enregistrer ouvre le sélecteur du système et écrit le fichier', async () => {
    await click('.top button', 'Enregistrer');
    const button = await retry(async () => { const b = /text="(?:SAVE|Save|ENREGISTRER|Enregistrer)"[^>]*package="[^"]*documentsui"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(ui()); assert.ok(b, 'bouton du système introuvable'); return b; }, 8);
    await shot('31-enregistrer');
    const [, a, b, c, d] = button.map(Number);
    tap((a + c) / 2, (b + d) / 2);
    // Sur un émulateur qui vient de démarrer, le système peut mettre longtemps à créer son premier fichier.
    await until(() => /enregistré/.test(document.querySelector('.notices')?.textContent ?? ''), 90_000);
    await shot('32-enregistre');
    const found = adb('shell', 'find', '/sdcard/Download', '/sdcard/Documents', '-name', `*.${brand.extension}*`).trim();
    assert.ok(found, 'fichier absent');
    assert.match(adb('shell', 'cat', `'${found.split('\n')[0].trim()}'`), new RegExp(`"format":"${brand.extension}"`));
  });
  await test('ouvrir retrouve ce fichier dans le sélecteur du système', async () => {
    const count = () => run(() => document.querySelectorAll('.docu').length);
    const before = await count();
    const spot = () => new RegExp(`text="[^"]*\\.${brand.extension}[^"]*"[^>]*package="[^"]*documentsui"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(ui())?.slice(1).map(Number);
    await click('.top button', 'Ouvrir');
    await retry(async () => assert.ok(spot(), 'fichier absent du sélecteur'), 15).catch(async (e) => { await shot('33-ouvrir'); throw e; });
    await shot('33-ouvrir');
    await retry(async () => { const size = /text="([\d.,]+)\s?[kK]?B\b/.exec(ui())?.[1]; assert.ok(size && size !== '0', `taille affichée : ${size}`); }, 5);
    // La liste peut bouger pendant son chargement : la place du fichier est relue avant chaque appui.
    const tried = [];
    await retry(async () => {
      const at = spot();
      if (at) { tried.push(at.join(' ')); tap((at[0] + at[2]) / 2, (at[1] + at[3]) / 2); await wait(3000); }
      assert.equal(await count(), before + 1);
    }, 8).catch(async (e) => {
      await shot('34-refus');
      throw new Error(`${e.message} ; appuis ${tried.join(' | ')} ; ${await run(() => JSON.stringify({ filtre: document.querySelector('input[type=file]').accept, avis: document.querySelector('.notices')?.textContent }))} ; ${adb('shell', 'dumpsys', 'activity', 'activities').match(/.*ResumedActivity.*/g)}`);
    });
    await shot('35-ouvert');
  });
  // Un autre gestionnaire de fichiers peut confier un document : l'essai dépend des droits du système, il renseigne sans bloquer.
  try {
    // L'index des médias : la seule adresse dont la ligne de commande peut prêter la lecture.
    const list = adb('shell', 'content', 'query', '--uri', 'content://media/external/file', '--projection', '_id:_display_name');
    const id = list.split('\n').filter((l) => l.includes(`.${brand.extension}`)).at(-1)?.match(/_id=(\d+)/)?.[1];
    if (!id) throw new Error('document absent de l’index des médias');
    const before = await run(() => document.querySelectorAll('.docu').length);
    console.log('   « Ouvrir avec » :', adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-t', 'application/octet-stream', '--grant-read-uri-permission', '-d', `content://media/external/file/${id}`, '-n', `${brand.id}/.MainActivity`).replace(/\s+/g, ' ').slice(0, 300));
    await wait(3000);
    console.log(`   onglets avant ${before}, après ${await run(() => document.querySelectorAll('.docu').length)} ; ${await run(() => document.querySelector('.notices')?.textContent ?? '')}`);
    await shot('35b-ouvrir-avec');
  } catch (e) { console.log(`   « Ouvrir avec » non vérifié : ${String(e.message).split('\n')[0]}`); }
  await test('à l’horizontale, tout reste à sa place', async () => {
    adb('shell', 'am', 'start', '-W', '-n', `${brand.id}/.MainActivity`);
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
    adb('shell', 'settings', 'put', 'system', 'user_rotation', '1');
    await until(() => innerWidth > innerHeight, 30_000);
    await wait(1500);
    assert.equal(await run(() => document.documentElement.scrollWidth <= innerWidth), true);
    await shot('36-paysage');
    adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
  });
}
await test('aucune erreur dans la page', () => assert.deepEqual(problems, []));
console.log(failed ? `${failed} en échec` : 'tout est bon');
driver?.kill();
process.exit(failed ? 1 : 0);
