// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useEffect, useRef } from 'preact/hooks';
import type { Viewer } from '../../view3d/viewer';
import { tr } from '../i18n';
import { Icon } from './Icon';

/** Un appui zoome d'un cran ; un appui long continue. */
function Zoom({ way, viewer }: { way: 1 | -1; viewer: () => Viewer | null }) {
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = () => { clearTimeout(wait.current); clearInterval(timer.current); };
  useEffect(() => stop, []);
  const step = (f: number) => viewer()?.zoomBy(way > 0 ? 1 / f : f);
  const name = tr(way > 0 ? 'Approcher la 3D' : 'Éloigner la 3D');
  return (
    <button
      class="tool" title={name} aria-label={name}
      onPointerDown={(e) => { if (e.button !== 0) return; stop(); wait.current = setTimeout(() => { timer.current = setInterval(() => step(1.035), 40); }, 350); }}
      onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={() => { stop(); step(1.22); }}
    ><Icon name={way > 0 ? 'plus' : 'minus'} size={18} /></button>
  );
}

/** Commandes communes à toutes les vues 3D : approcher, éloigner, recentrer, plein écran. */
export function Controls3D({ viewer, full, setFull, children }: { viewer: () => Viewer | null; full: boolean; setFull: (v: boolean) => void; children?: preact.ComponentChildren }) {
  return (
    <div class="corner3d" role="group" aria-label={tr('Commandes de la 3D')}>
      {children}
      <Zoom way={1} viewer={viewer} />
      <Zoom way={-1} viewer={viewer} />
      <button class="tool" title={tr('Recentrer la 3D')} aria-label={tr('Recentrer la 3D')} onClick={() => viewer()?.recentre()}><Icon name="focus" size={18} /></button>
      <button class="tool" title={tr(full ? 'Quitter le plein écran (Échap)' : '3D en plein écran')} aria-label={tr(full ? 'Quitter le plein écran' : '3D en plein écran')} aria-pressed={full}
        onClick={() => setFull(!full)}><Icon name={full ? 'minimize-2' : 'maximize-2'} size={18} /></button>
    </div>
  );
}
