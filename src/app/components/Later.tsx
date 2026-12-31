// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { tr } from '../i18n';
import { loadLibrary, modelWorker } from '../state';

/** Dans l'ordre : le calcul et l'affichage 3D puis les noms, dont la première molécule a besoin, puis les espaces. */
const compute = (): Promise<unknown> => modelWorker.call('warm', null);
const coming: (() => Promise<unknown>)[] = [() => import('../../view3d/viewer'), compute, loadLibrary];
/** Vrai quand la 3D peut se préparer sans gêner : ses fichiers sont là et la page est au repos. */
export const calm = signal(false);
/** Télécharge d'avance, un par un et sans gêner, tout ce qui n'est chargé qu'à l'ouverture. */
export async function loadAhead(): Promise<void> {
  const idle = () => new Promise<void>((ok) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => ok(), { timeout: 3000 }); else setTimeout(ok, 200); });
  for (let load = coming.shift(); load; load = coming.shift()) {
    await idle();
    await load().catch(() => {});
    if (load === compute) { await idle(); calm.value = true; }
  }
}

/** Composant téléchargé à la première ouverture ; `wait` tient sa place, et un échec propose de réessayer. */
export function later<P extends object>(load: () => Promise<ComponentType<P>>, wait: (failed: (() => void) | null) => preact.JSX.Element | null): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  const get = () => load().then((c) => { ready = c; });
  coming.push(get);
  return function Later(props: P) {
    const [, redraw] = useState(0);
    const [failed, setFailed] = useState(false);
    const Shown = ready;
    // Le téléchargement d'avance peut finir entre ce dessin et l'effet : il faut alors redessiner, sinon l'écran resterait vide.
    useEffect(() => { if (!Shown && !failed) (ready ? Promise.resolve() : get()).then(() => redraw((n) => n + 1), () => setFailed(true)); }, [failed]);
    return Shown ? <Shown {...props} /> : wait(failed ? () => setFailed(false) : null);
  };
}

/** Écran d'un espace pendant son téléchargement, presque toujours trop court pour être vu. */
export const Waiting = (failed: (() => void) | null) => (
  <main class="workshop waiting" aria-busy={!failed}>
    {failed && (
      <div class="work"><section class="pane broken" role="alert">
        <h2>{tr('Cet espace n’a pas pu être chargé')}</h2>
        <p>{tr('Vérifie ta connexion, ou recharge la page si l’application vient d’être mise à jour. Ton travail est gardé.')}</p>
        <div class="row"><button class="primary" onClick={failed}>{tr('Réessayer')}</button><button class="secondary" onClick={() => location.reload()}>{tr('Recharger la page')}</button></div>
      </section></div>
    )}
  </main>
);
