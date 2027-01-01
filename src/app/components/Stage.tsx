// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Signal, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Model3D } from '../../worker/protocol';
import type { Decor, Tag3D, Viewer } from '../../view3d/viewer';
import { dark, settings, wideStage } from '../state';
import { grabs } from '../gestures';
import { makeRoom } from '../room';
import { tr } from '../i18n';
import { Controls3D } from './Controls3D';
import { Icon } from './Icon';

export interface Scene3D {
  readonly model: Model3D;
  /** Change quand il s'agit d'une autre molécule : la vue est alors recentrée. */
  readonly key: unknown;
  readonly tags?: readonly Tag3D[];
  readonly marked?: ReadonlySet<number>;
  readonly decor?: Decor;
  /** Rayon à cadrer, quand le décor dépasse la molécule. */
  readonly radius?: number;
}

let nextStage = 1;
/** Vue 3D autonome, pilotée par un signal. `ready` reçoit la vue pour l'orienter. */
export function Stage({ scene, ready, label, idle }: { scene: Signal<Scene3D | null>; ready?: (v: Viewer) => void; label: string; idle?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const key = useRef<unknown>(null);
  const status = useSignal<'loading' | 'ready' | 'failed'>('loading');
  const me = useRef(0);
  if (!me.current) me.current = nextStage++;
  const full = wideStage.value?.id === me.current;
  // Le plein écran agrandit le cadre de la 3D ; les commandes de l'atelier restent à côté, dans un volet que l'on peut fermer.
  const [panel, setPanel] = useState(false);
  useLayoutEffect(() => {
    const pane = host.current!.closest<HTMLElement>('.solid3d');
    const lab = pane?.closest<HTMLElement>('.symlab, .treelab, .tablelab, .complexlab, .ringlab, .projections, .axes');
    if (!pane || !full) return;
    const story = lab?.querySelector<HTMLElement>('.story, .rotation');
    setPanel(!!story);
    pane.dataset.full = '';
    if (lab) lab.dataset.full = 'panel';
    const stop = story && makeRoom(pane, story);
    return () => { stop?.(); delete pane.dataset.full; if (lab) delete lab.dataset.full; };
  }, [full]);
  useEffect(() => () => { if (wideStage.peek()?.id === me.current) wideStage.value = null; }, []);
  const lab = () => host.current?.closest<HTMLElement>('[data-full]')?.parentElement?.closest<HTMLElement>('[data-full]');
  useEffect(() => {
    let alive = true;
    import('../../view3d/viewer').then(({ Viewer }) => {
      if (!alive || !host.current) return;
      viewer.current = new Viewer(host.current, { onHover: () => {}, onPick: () => {}, grabs });
      status.value = 'ready';
    }).catch(() => { if (alive) status.value = 'failed'; });
    return () => { alive = false; viewer.current?.dispose(); viewer.current = null; };
  }, []);
  // En plein écran, la molécule se cadre entre les boutons du haut et ceux du bas.
  useEffect(() => { viewer.current?.reserve(full ? 50 : 0, full && host.current!.closest('.solid3d')?.querySelector('.bar3d') ? 54 : 0); }, [full]);
  useSignalEffect(() => {
    if (status.value !== 'ready') return;
    const v = viewer.current!;
    const s = scene.value;
    v.setAppearance(settings.value.style3d, true, dark.value);
    if (!s) { v.setModel(null); key.current = null; return; }
    if (s.key !== key.current) {
      key.current = s.key;
      v.setModel(s.model);
      if (s.radius) v.frameFor(s.radius);
      ready?.(v);
    } else v.moveModel(s.model, s.radius !== undefined);
    v.setDecor(s.decor ?? null);
    v.setMarks(s.marked ?? new Set(), s.tags ?? []);
  });
  return (
    <section class="view3d" aria-label={label}>
      <div class="stage" ref={host} onContextMenu={(e) => e.preventDefault()} data-behind={tr('derrière')} />
      {status.value === 'failed' && <p class="cover">{tr('La 3D ne démarre pas sur cet appareil. Vérifie que l’accélération graphique (WebGL) est activée.')}</p>}
      {status.value !== 'failed' && !scene.value && idle && <p class="cover">{idle}</p>}
      {status.value !== 'failed' && scene.value && (
        <Controls3D viewer={() => viewer.current} full={full} setFull={(v) => (wideStage.value = v ? { id: me.current } : null)}>
          {full && panel && <button class="tool" title={tr('Montrer ou cacher les commandes')} aria-label={tr('Montrer ou cacher les commandes')} onClick={() => { const e = lab(); if (e) e.dataset.full = e.dataset.full === 'panel' ? 'bare' : 'panel'; }}><Icon name="settings-2" size={18} /></button>}
        </Controls3D>
      )}
    </section>
  );
}
