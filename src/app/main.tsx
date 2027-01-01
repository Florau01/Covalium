// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import { render } from 'preact';
import { App } from './App';
import { loadAhead } from './components/Later';
import { watchPlaces } from './places';
import { isNative, standalone } from './platform';
import { notify, readyLang, space, start } from './state';
import { washDrawings } from './wash';
import './style.css';

start();
await readyLang();
let host = document.getElementById('root')!;
render(<App />, host);
watchPlaces();
washDrawings(document.body);

/** L'écran correspond-il à l'espace choisi ? Une erreur d'affichage, ou une extension qui modifie la page, peut les désaccorder. */
const healthy = () => {
  const app = host.querySelector('.app');
  return app?.getAttribute('data-space') === space.value && host.querySelectorAll('.app > main').length === 1 && (space.value !== 'molecule' || host.querySelector('.canvas svg') !== null);
};
let rebuilt: number[] = [];
/** Reconstruit tout l'affichage. Le travail est ailleurs, dans l'état de l'application : il n'est pas touché. */
function heal(why: string): void {
  if (healthy()) return;
  const now = Date.now();
  rebuilt = [...rebuilt.filter((t) => now - t < 10_000), now];
  if (rebuilt.length > 3) return;
  const old = host;
  host = document.createElement('div');
  host.id = 'root';
  old.replaceWith(host);
  try { render(null, old); } catch { /* L'ancien affichage est déjà abîmé. */ }
  render(<App />, host);
  console.warn('Affichage reconstruit', why);
  notify('L’affichage s’est réparé après une erreur. Ton travail est intact.');
}
addEventListener('error', (e) => setTimeout(() => heal(e.message), 50));
space.subscribe(() => { setTimeout(() => heal('espace'), 500); });

// Rien de ce qui suit ne doit retarder le premier dessin : le calcul 3D, puis les autres espaces, puis la copie hors ligne.
setTimeout(async () => {
  // Une application installée demande au navigateur de ne pas effacer les dessins gardés.
  if (standalone()) void navigator.storage?.persist?.().catch(() => {});
  await loadAhead();
  if ('serviceWorker' in navigator && !isNative() && import.meta.env.PROD && import.meta.env.MODE !== 'hosted') {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Hors ligne indisponible (navigation privée, par exemple) : l'application fonctionne quand même.
    });
  }
}, 1200);
