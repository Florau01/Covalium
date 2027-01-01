// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { untracked, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { Molecule } from '../../core/molecule';
import type { Model3D } from '../../worker/protocol';
import type { Sight, Tag3D, Viewer } from '../../view3d/viewer';
import { activeLabel, aim, cip, dark, full3d, hoverAtoms, mol, model, sameSite, selection, setSetting, settings, site, siteOf } from '../state';
import { CentersPanel } from './Analysis';
import { Controls3D } from './Controls3D';
import { calm } from './Later';
import { grabs } from '../gestures';
import { tr, trMessage } from '../i18n';

const RANKS = ['a', 'b', 'c', 'd'];

/** Indices, dans le modèle 3D, du centre étudié et de ses substituants classés. */
function sightOf(m: Model3D): Sight | null {
  if (!settings.value.stereo) return null;
  const l = activeLabel.value;
  if (!l || l.unit.kind === 'CT') return null;
  const index = new Map(m.atoms.flatMap((a, i) => (a.id === null ? [] : [[a.id, i] as const])));
  const ends = (l.unit.kind === 'TH' ? [l.unit.focus] : l.unit.foci).map((i) => index.get(mol.value.atoms[i].id) ?? -1);
  if (ends.includes(-1)) return null;
  const order = l.rankings.flatMap((k, side) => k.order.filter((r) => !r.duplicate).map((r) => {
    if (r.atom !== null) return index.get(r.atom) ?? -1;
    return bareH(m, ends[side]);
  }));
  return order.slice(0, 3).some((i) => i < 0) ? null : { center: ends[0], order, ...(ends.length > 1 ? { far: ends[1] } : {}) };
}

/** Double liaison étudiée : ses deux bouts et leurs substituants classés, en indices du modèle 3D. */
function doubleOf(m: Model3D): { ends: readonly [number, number]; ranked: readonly (readonly number[])[]; text: string } | null {
  const l = settings.value.stereo ? activeLabel.value : null;
  if (!l || l.unit.kind !== 'CT') return null;
  const index = new Map(m.atoms.flatMap((a, i) => (a.id === null ? [] : [[a.id, i] as const])));
  const [p, q] = l.unit.foci.map((i) => index.get(mol.value.atoms[i].id) ?? -1);
  if (p < 0 || q < 0) return null;
  const ranked = l.rankings.map((r, side) => r.order.filter((x) => !x.duplicate).map((x) => (x.atom !== null ? index.get(x.atom) ?? -1 : bareH(m, side ? q : p))));
  return { ends: [p, q], ranked, text: l.descriptor };
}
/** Hydrogène non dessiné porté par cet atome du modèle. */
const bareH = (m: Model3D, at: number): number => {
  for (const b of m.bonds) {
    const n = b.a === at ? b.b : b.b === at ? b.a : -1;
    if (n >= 0 && m.atoms[n].el === 'H' && m.atoms[n].id === null) return n;
  }
  return -1;
};
/** Pose la double liaison à plat, de face, le groupe prioritaire du premier bout vers le haut. */
function lookFlat(v: Viewer, m: Model3D, d: NonNullable<ReturnType<typeof doubleOf>>): void {
  const [p, q] = d.ends.map((i) => m.atoms[i]);
  const side = d.ranked.flatMap((r, k) => (r[0] >= 0 ? [{ to: m.atoms[r[0]], from: k ? q : p }] : []))[0];
  const axis = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
  v.orient(axis, side ? { x: side.to.x - side.from.x, y: side.to.y - side.from.y, z: side.to.z - side.from.z } : { x: -axis.y, y: axis.x, z: 0 });
}

export function View3D() {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const status = useSignal<'loading' | 'ready' | 'failed'>('loading');

  const alive = useRef(true);
  const asked = useRef(false);
  // La carte graphique s'ouvre à la première molécule, ou avant si la page est au repos et la 3D à l'écran.
  useSignalEffect(() => {
    const early = calm.value && host.current!.clientWidth > 0;
    if (asked.current || (model.value.state === 'idle' && !early)) return;
    asked.current = true;
    import('../../view3d/viewer').then(({ Viewer }) => {
      if (!alive.current || !host.current) return;
      const idOf = (i: number | null) => (i === null || model.value.state !== 'ok' ? null : model.value.value.atoms[i].id);
      viewer.current = new Viewer(host.current, {
        onHover: (i) => {
          const id = idOf(i);
          if (hoverAtoms.value.size === (id === null ? 0 : 1) && (id === null || hoverAtoms.value.has(id))) return;
          hoverAtoms.value = new Set(id === null ? [] : [id]);
        },
        onPick: (i) => {
          const id = idOf(i);
          selection.value = new Set(id === null ? [] : [id]);
          if (id === null || cip.value.state !== 'ok') return;
          const c = cip.value;
          const s = { kind: 'atom', id } as const;
          if (c.value.labels.some((l) => sameSite(siteOf(c.mol, l), s))) site.value = s;
        },
        grabs,
      });
      status.value = 'ready';
    }).catch(() => { if (alive.current) status.value = 'failed'; });
  });
  useEffect(() => () => {
    alive.current = false;
    viewer.current?.dispose();
    viewer.current = null;
  }, []);

  useEffect(() => { viewer.current?.reserve(full3d.value ? 50 : 0, full3d.value ? 54 : 0); }, [full3d.value]);

  const rough = useRef<Molecule | null>(null);
  /** Visée demandée avant que le modèle à jour ne soit prêt. */
  const waiting = useRef(false);
  const look = () => {
    const m = model.peek();
    const ready = m.state === 'ok' && m.mol === mol.peek() && viewer.current ? m.value : null;
    const s = ready && sightOf(ready);
    const d = ready && !s && doubleOf(ready);
    waiting.current = !s && !d;
    if (!ready || waiting.current) return;
    // Le clic peut précéder l'affichage du modèle qui vient d'être calculé : on le pose d'abord.
    viewer.current!.setModel(ready);
    if (s) viewer.current!.lookAway(s);
    else if (d) lookFlat(viewer.current!, ready, d);
  };
  useSignalEffect(() => {
    if (status.value !== 'ready') return;
    const m = model.value;
    const v = viewer.current!;
    // La forme définitive prend la place de la forme provisoire sans que la vue ne tourne.
    if (m.state === 'ok') { if (rough.current === m.mol) v.moveModel(m.value); else v.setModel(m.value); }
    else if (m.state !== 'busy') v.setModel(null);
    else if (m.rough) v.setModel(m.rough.value);
    rough.current = m.state === 'busy' && m.rough ? m.rough.mol : null;
    if (m.state === 'ok' && waiting.current) untracked(look);
  });
  useSignalEffect(() => {
    if (status.value === 'ready') viewer.current!.setAppearance(settings.value.style3d, settings.value.hydrogens3d, dark.value);
  });
  useSignalEffect(() => {
    if (status.value !== 'ready' || model.value.state !== 'ok' || model.value.mol !== mol.value) return;
    const m = model.value.value;
    void settings.value;
    const marked = new Set<number>();
    m.atoms.forEach((a, i) => { if (a.id !== null && (selection.value.has(a.id) || hoverAtoms.value.has(a.id))) marked.add(i); });
    const tags: Tag3D[] = [];
    const sight = sightOf(m);
    if (sight) {
      sight.order.forEach((i, k) => {
        if (i >= 0 && (settings.value.hydrogens3d || m.atoms[i].el !== 'H' || m.atoms[i].id !== null)) {
          tags.push({ atom: i, text: RANKS[k], cls: `rank rank-${RANKS[k]}` });
        }
      });
    }
    const double = doubleOf(m);
    if (double) {
      const shownAtom = (i: number) => settings.value.hydrogens3d || m.atoms[i].el !== 'H' || m.atoms[i].id !== null;
      double.ranked.forEach((r, side) => r.slice(0, 2).forEach((i, k) => { if (i >= 0 && shownAtom(i)) tags.push({ atom: i, from: double.ends[side], text: RANKS[k], cls: `rank rank-${RANKS[k]}` }); }));
      tags.push({ atom: double.ends[0], mid: double.ends[1], text: double.text, cls: 'geometry' });
    }
    if (!settings.value.stereo) viewer.current!.forgetSight();
    viewer.current!.setMarks(marked, tags);
  });
  const lastAim = useRef(aim.value);
  useSignalEffect(() => {
    if (aim.value === lastAim.current) return;
    lastAim.current = aim.value;
    untracked(look);
  });

  const m = model.value;
  const open = cip.value.state === 'ok' && cip.value.value.undefinedSites.length > 0;
  const many = open && cip.value.state === 'ok' && cip.value.value.undefinedSites.length > 1;
  return (
    <section class={`view3d${full3d.value ? ' full' : ''}`} aria-label={tr('Vue 3D')}>
      <div class="stage" ref={host} onContextMenu={(e) => e.preventDefault()} data-behind={tr('derrière')} />
      {status.value === 'failed' && (
        <p class="cover">{tr('La 3D ne démarre pas sur cet appareil. Vérifie que l’accélération graphique (WebGL) est activée.')}</p>
      )}
      {status.value !== 'failed' && m.state === 'idle' && <p class="cover">{tr('Le modèle 3D apparaîtra ici.')}</p>}
      {m.state === 'error' && <p class="cover">{trMessage(m.message)}</p>}
      {m.state === 'busy' && <span class="busy" role="status">{tr(m.rough ? 'Forme provisoire, calcul en cours…' : 'Calcul de la géométrie…')}</span>}
      {m.state === 'ok' && open && settings.value.stereo && <span class="caution">{many ? tr('Les positions « ? » sont montrées sous une de leurs formes') : tr('La position « ? » est montrée sous une de ses deux formes')}</span>}
      {m.state !== 'idle' && <div class="bar3d">
        <div class="segments" role="group" aria-label={tr('Style de la 3D')}>
          {([['balls', 'Boules'], ['sticks', 'Bâtons'], ['space', 'Volumes']] as const).map(([k, label]) => (
            <button key={k} aria-pressed={settings.value.style3d === k} onClick={() => setSetting('style3d', k)}>{tr(label)}</button>
          ))}
        </div>
        <button class="chip" aria-pressed={settings.value.hydrogens3d} title={tr('Afficher les hydrogènes')}
          onClick={() => setSetting('hydrogens3d', !settings.value.hydrogens3d)}>H</button>
        <button class="chip" aria-pressed={settings.value.stereo} title={tr('Afficher la stéréochimie sur la 3D et dans l’analyse')}
          onClick={() => setSetting('stereo', !settings.value.stereo)}>{tr('Stéréo')}</button>
      </div>}
      {m.state !== 'idle' && <Controls3D viewer={() => viewer.current} full={full3d.value} setFull={(v) => (full3d.value = v)} />}
      {full3d.value && m.state !== 'idle' && settings.value.stereo && <CentersPanel />}
    </section>
  );
}
