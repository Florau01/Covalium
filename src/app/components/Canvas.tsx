// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, useComputed, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { Label } from '../../core/cip';
import {
  addAtom, addBond, bondBetween, graphOf, type Molecule, moveAtoms, remove, subset, updateAtom,
} from '../../core/molecule';
import {
  addChain, addRing, applyBondTool, centerOf, fragmentOf, rotate, type RingTarget,
} from '../../draw/edit';
import { atomNear, bestDirection, dist, distToSegment, type Hit, hitTest, inPolygon, type Point, snapAngle, sprout } from '../../draw/geometry';
import { dropGroup, dropSpecies, graftGroup } from '../../draw/groups';
import { addOrbital, aimOrbital, onAtom } from '../../draw/orbitals';
import { BOND, buildScene, DARK, LABEL_FONT, LETTER_SCALE, LIGHT, type Scene, tagPosition, toModel, toScreen } from '../../draw/scene';
import {
  activeLabel, aim, canvasSize, cip, clampZoom, commit, dark, defineAxis, defineSite, fitView, formulaMode, hoverAtoms, mol, preview, sameSite, selection, settings, shown,
  site, siteOf, tool, trail, view, zoomAt,
} from '../state';
import { Contacts, eraserEnd, penUsed } from '../contacts';
import { boxSelection, grabs, readScroll } from '../gestures';
import { tr } from '../i18n';
import { held, orbitalAt, OrbitalHalo, pointAngle } from './Orbitals';

type Gesture =
  | { kind: 'pan'; at: Point }
  | { kind: 'tool'; from: Point; hit: Hit; moved: boolean }
  | { kind: 'move'; from: Point; ids: ReadonlySet<number>; moved: boolean; hit: Hit; shift: boolean }
  | { kind: 'lasso'; pts: Point[]; shift: boolean; /** Rectangle tiré d'un coin à l'autre, au lieu d'un tracé libre. */ box: boolean }
  | { kind: 'rotate'; center: Point; start: number }
  | { kind: 'erase'; mol: Molecule };

const endsOf = (m: Molecule, hit: NonNullable<Hit>): readonly number[] => { if (hit.kind === 'atom') return [hit.id]; const b = m.bonds.find((x) => x.id === hit.id)!; return [b.a, b.b]; };
const RANK = ['a', 'b', 'c', 'd'] as const;

export function Canvas() {
  const host = useRef<HTMLDivElement>(null);
  const hover = useSignal<Hit>(null);
  const lasso = useSignal<readonly Point[] | null>(null);
  const hint = useSignal<{ at: Point; text: string } | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const contacts = useRef(new Contacts<Point>()).current;
  const pinch = useRef<{ d: number; mid: Point } | null>(null);
  const space = useRef(false);

  const scene = useComputed(() => buildScene(shown.value, { color: settings.value.color ? (dark.value ? DARK : LIGHT) : null, terminal: settings.value.terminal, mode: formulaMode.value, overlap: settings.value.overlap }));

  useEffect(() => {
    const el = host.current!;
    let first = true;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const old = canvasSize.value;
      canvasSize.value = { w: r.width, h: r.height };
      if (first) fitView();
      else view.value = { ...view.value, x: view.value.x + (r.width - old.w) / 2, y: view.value.y + (r.height - old.h) / 2 };
      first = false;
    });
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      const s = readScroll(e);
      if (s.kind === 'pan') view.value = { ...view.value, x: view.value.x + s.dx, y: view.value.y + s.dy };
      else zoomAt(p.x, p.y, s.factor);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code === 'Space' && !/INPUT|TEXTAREA|BUTTON|SELECT/.test(t.tagName)) {
        space.current = e.type === 'keydown';
        el.classList.toggle('panning', space.current);
        e.preventDefault();
      }
    };
    addEventListener('keydown', key);
    addEventListener('keyup', key);
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', wheel);
      removeEventListener('keydown', key);
      removeEventListener('keyup', key);
    };
  }, []);

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const model = (p: Point): Point => {
    const { x, y, k } = view.value;
    return toModel({ x: (p.x - x) / k, y: (p.y - y) / k });
  };
  /** Zone de contact plus large au doigt et quand le dessin est petit. */
  const reach = (e: PointerEvent) => Math.min(1.45, Math.max(1, (e.pointerType === 'touch' ? 1.3 : 1) / Math.sqrt(view.value.k * LETTER_SCALE[formulaMode.value])));

  const cancel = () => {
    gesture.current = null;
    batch(() => { preview.value = null; lasso.value = null; hint.value = null; });
  };

  function down(e: PointerEvent) {
    const s = local(e);
    const mine = contacts.down(e, s);
    if (mine === 'ignore') return;
    if (mine === 'replace') { pinch.current = null; cancel(); }
    host.current!.setPointerCapture(e.pointerId);
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (contacts.size === 2) {
      cancel();
      const [a, b] = contacts.pair();
      pinch.current = { d: dist(a, b), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    if (contacts.size > 2) return;
    const t = tool.value;
    // Dès qu'un stylet a servi, le doigt déplace la feuille, sauf si l'on a choisi qu'il dessine aussi.
    if (grabs(e) || space.current || t.kind === 'hand' || (e.pointerType === 'touch' && penUsed.value && !settings.value.finger)) {
      gesture.current = { kind: 'pan', at: s };
      return;
    }
    const rubber = eraserEnd(e);
    if (e.button !== 0 && !rubber) return;
    const p = model(s);
    const m = mol.value;
    const hit = hitTest(m, p, reach(e));
    hover.value = hit;
    if (rubber || t.kind === 'erase') {
      gesture.current = { kind: 'erase', mol: erase(m, hit) };
      preview.value = (gesture.current as { mol: Molecule }).mol;
    } else if (t.kind === 'select') {
      if (hit) {
        const own = hit.kind === 'atom' ? [hit.id] : m.bonds.filter((b) => b.id === hit.id).flatMap((b) => [b.a, b.b]);
        const inside = own.every((i) => selection.value.has(i));
        gesture.current = { kind: 'move', from: p, ids: inside ? selection.value : new Set(own), moved: false, hit, shift: e.shiftKey };
      } else {
        gesture.current = { kind: 'lasso', pts: [p], shift: e.shiftKey, box: boxSelection(e) };
      }
    } else {
      gesture.current = { kind: 'tool', from: p, hit, moved: false };
      preview.value = click(m, hit, p);
      // Toucher un lobe choisit son orbitale ; à côté de tout, on ne choisit plus rien.
      if (t.kind === 'orbital') { const id = hit ? null : orbitalAt(m, p); held.value = id === null ? null : { step: null, id }; }
    }
  }

  function move(e: PointerEvent) {
    const s = local(e);
    const known = contacts.move(e, s);
    // Une main posée pendant le tracé ne bouge rien.
    if (!known && (gesture.current || pinch.current || e.pointerType === 'touch')) return;
    if (pinch.current && contacts.size === 2) {
      const [a, b] = contacts.pair();
      const d = dist(a, b);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const { x, y, k } = view.value;
      const n = clampZoom((k * d) / (pinch.current.d || 1));
      const o = pinch.current.mid;
      view.value = { x: mid.x - ((o.x - x) * n) / k, y: mid.y - ((o.y - y) * n) / k, k: n };
      pinch.current = { d, mid };
      return;
    }
    const g = gesture.current;
    const p = model(s);
    if (!g) {
      if (!known) {
        const h = hitTest(mol.value, p, reach(e));
        if (h?.kind !== hover.value?.kind || h?.id !== hover.value?.id) hover.value = h;
      }
      return;
    }
    switch (g.kind) {
      case 'pan':
        view.value = { ...view.value, x: view.value.x + s.x - g.at.x, y: view.value.y + s.y - g.at.y };
        g.at = s;
        break;
      case 'lasso':
        if (g.box) { const [a] = g.pts; g.pts = [a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }]; lasso.value = g.pts; }
        else if (dist(p, g.pts[g.pts.length - 1]) > 0.06) {
          g.pts.push(p);
          lasso.value = [...g.pts];
        }
        break;
      case 'move':
        if (g.moved || dist(p, g.from) > 0.12) {
          g.moved = true;
          const [dx, dy] = [p.x - g.from.x, p.y - g.from.y];
          preview.value = moveAtoms(mol.value, (a) => ({ x: a.x + dx, y: a.y + dy }), g.ids);
        }
        break;
      case 'rotate': {
        const raw = Math.atan2(p.y - g.center.y, p.x - g.center.x) - g.start;
        const angle = e.altKey ? raw : snapAngle(raw, Math.PI / 12);
        preview.value = rotate(mol.value, angle, g.center, selection.value);
        hint.value = { at: s, text: `${Math.round((((angle * 180) / Math.PI + 540) % 360) - 180)}°` };
        break;
      }
      case 'erase':
        g.mol = erase(g.mol, hitTest(g.mol, p, reach(e)));
        preview.value = g.mol;
        break;
      case 'tool':
        if (g.moved || dist(p, g.from) > 0.3) {
          g.moved = true;
          preview.value = drag(mol.value, g, p, e.altKey, s);
        }
    }
  }

  function up(e: PointerEvent) {
    if (!contacts.up(e)) return;
    if (pinch.current) {
      if (!contacts.size) pinch.current = null;
      return;
    }
    const g = gesture.current;
    gesture.current = null;
    hint.value = null;
    if (!g) return;
    if (g.kind === 'lasso') {
      lasso.value = null;
      const ids = new Set(g.shift ? selection.value : []);
      if (g.pts.length > 3) for (const a of mol.value.atoms) if (inPolygon(a, g.pts)) ids.add(a.id);
      selection.value = ids;
      return;
    }
    if (g.kind === 'move' && !g.moved) {
      const next = new Set(g.shift ? selection.value : []);
      const own = g.hit!.kind === 'atom' ? [g.hit!.id] : mol.value.bonds.filter((b) => b.id === g.hit!.id).flatMap((b) => [b.a, b.b]);
      const all = g.shift && own.every((i) => next.has(i));
      for (const i of own) all ? next.delete(i) : next.add(i);
      selection.value = next;
      pickSite(g.hit);
      return;
    }
    if (g.kind === 'pan') return;
    if (g.kind === 'tool' && tool.value.kind === 'orbital' && g.hit) {
      const r = addOrbital(mol.value, endsOf(mol.value, g.hit), tool.value.key);
      held.value = r && { step: null, id: r[1] };
    }
    if (preview.value) commit(preview.value);
  }

  /** Cliquer un centre étiqueté l'ouvre dans le panneau d'explication. */
  function pickSite(hit: Hit) {
    const c = cip.value;
    if (!hit || c.state !== 'ok') return;
    const s = { kind: hit.kind, id: hit.id } as const;
    if (c.value.labels.some((l) => sameSite(siteOf(c.mol, l), s))) site.value = s;
  }

  function click(m: Molecule, hit: Hit, p: Point): Molecule {
    const t = tool.value;
    const target: RingTarget = hit ?? { kind: 'point', at: p };
    switch (t.kind) {
      case 'bond': {
        if (hit?.kind === 'bond') return applyBondTool(m, m.bonds.find((b) => b.id === hit.id)!, t.order, t.stereo);
        let id = hit?.id;
        if (id === undefined) [m, id] = addAtom(m, { el: 'C', ...p });
        const [n, end] = sprout(m, id, bestDirection(m, id, t.order), 'C', t.order);
        return t.stereo === 'none' ? n : addBond(n, id, end, 1, t.stereo);
      }
      case 'chain':
        return hit?.kind === 'bond' ? m : addChain(m, hit?.id ?? p, hit ? along(m, hit.id) : { x: p.x + 0.9, y: p.y }).mol;
      case 'ring': return addRing(m, target, t.size, t.aromatic);
      case 'atom':
        if (hit?.kind === 'atom') return updateAtom(m, hit.id, { el: t.el, isotope: 0, hydrogens: null });
        return hit ? m : addAtom(m, { el: t.el, ...p })[0];
      case 'charge': {
        if (hit?.kind !== 'atom') return m;
        const a = m.atoms.find((x) => x.id === hit.id)!;
        return updateAtom(m, a.id, { charge: Math.max(-4, Math.min(8, a.charge + t.delta)) });
      }
      case 'group':
        if (hit?.kind === 'atom') return graftGroup(m, hit.id, t.key);
        return hit ? m : dropGroup(m, p, t.key);
      case 'species':
        return hit ? m : dropSpecies(m, p, t.key);
      case 'orbital': return (hit && addOrbital(m, endsOf(m, hit), t.key)?.[0]) || m;
      default: return m;
    }
  }
  const along = (m: Molecule, id: number): Point => {
    const a = m.atoms.find((x) => x.id === id)!;
    const d = bestDirection(m, id);
    return { x: a.x + 0.9 * Math.cos(d), y: a.y + 0.9 * Math.sin(d) };
  };

  function drag(m: Molecule, g: Gesture & { kind: 'tool' }, p: Point, free: boolean, s: Point): Molecule {
    const t = tool.value;
    if (t.kind === 'chain') {
      if (g.hit?.kind === 'bond') return m;
      const r = addChain(m, g.hit?.id ?? g.from, p);
      hint.value = { at: s, text: `${r.count} C` };
      return r.mol;
    }
    if (t.kind === 'orbital') {
      const r = g.hit && addOrbital(m, endsOf(m, g.hit), t.key);
      if (!r) return m;
      return g.hit!.kind === 'atom' && onAtom(t.key) ? aimOrbital(r[0], r[1], pointAngle(m, g.hit!.id, p, free)) : r[0];
    }
    if ((t.kind !== 'bond' && t.kind !== 'atom') || g.hit?.kind === 'bond') return click(m, g.hit, g.from);
    let id = g.hit?.id;
    if (id === undefined) [m, id] = addAtom(m, { el: 'C', ...g.from });
    const a = m.atoms.find((x) => x.id === id)!;
    const target = atomNear(m, p, 0.35, new Set([id]));
    const order = t.kind === 'bond' ? t.order : 1;
    const stereo = t.kind === 'bond' ? t.stereo : 'none';
    if (target !== null) return addBond(m, id, target, order, stereo);
    const raw = Math.atan2(p.y - a.y, p.x - a.x);
    const angle = free ? raw : snapAngle(raw);
    const [n, end] = sprout(m, id, angle, t.kind === 'atom' ? t.el : 'C', order);
    return stereo === 'none' || !bondBetween(n, id, end) ? n : addBond(n, id, end, 1, stereo);
  }

  const erase = (m: Molecule, hit: Hit) =>
    !hit ? m : hit.kind === 'atom' ? remove(m, new Set([hit.id])) : remove(m, new Set(), new Set([hit.id]));

  function rotateDown(e: PointerEvent) {
    e.stopPropagation();
    const mine = contacts.down(e, local(e));
    if (mine === 'ignore') return;
    if (mine === 'replace') pinch.current = null;
    host.current!.setPointerCapture(e.pointerId);
    const center = centerOf(mol.value, selection.value);
    const p = model(local(e));
    gesture.current = { kind: 'rotate', center, start: Math.atan2(p.y - center.y, p.x - center.x) };
  }

  const { x, y, k } = view.value;
  // Des carreaux de deux liaisons, regroupés quand on s'éloigne pour rester lisibles.
  const kt = k * LETTER_SCALE[formulaMode.value];
  const tile = BOND * 2 * k * (kt < 0.45 ? 4 : kt < 0.9 ? 2 : 1);
  return (
    <div
      ref={host}
      class={`canvas tool-${tool.value.kind}`}
      role="application"
      aria-label={tr('Feuille de dessin')}
      data-hover={hover.value?.kind}
      style={{ backgroundSize: `${tile}px ${tile}px`, backgroundPosition: `${x}px ${y}px` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={(e) => { if (contacts.up(e)) { pinch.current = null; cancel(); } }}
      onPointerLeave={() => { if (!gesture.current) hover.value = null; }}
      onDblClick={() => {
        const h = hover.value;
        if (tool.value.kind !== 'select' || !h) return;
        const id = h.kind === 'atom' ? h.id : mol.value.bonds.find((b) => b.id === h.id)?.a;
        if (id !== undefined) selection.value = fragmentOf(mol.value, id);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg width="100%" height="100%" font-family={LABEL_FONT}>
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          <Halos hover={gesture.current ? null : hover.value} />
          <Shapes scene={scene.value} />
          <OrbitalHalo mol={shown.value} step={null} />
          <Marks />
          {lasso.value && <polygon class="lasso" points={lasso.value.map(toScreen).map((p) => `${p.x},${p.y}`).join(' ')} />}
          {tool.value.kind === 'select' && selection.value.size > 1 && <RotateHandle onDown={rotateDown} />}
        </g>
      </svg>
      {hint.value && (
        <div class="hint" style={{ left: `${hint.value.at.x + 16}px`, top: `${hint.value.at.y - 34}px` }}>{hint.value.text}</div>
      )}
    </div>
  );
}

/** Formes d'une scène, prêtes à afficher. */
export function shapeNodes(scene: Scene): preact.JSX.Element[] {
  return scene.shapes.map((s, i) => {
    switch (s.t) {
      case 'line': {
        if (s.c1 === s.c2) return <line key={i} x1={s.p.x} y1={s.p.y} x2={s.q.x} y2={s.q.y} stroke={s.c1 ?? undefined} />;
        const m = { x: (s.p.x + s.q.x) / 2, y: (s.p.y + s.q.y) / 2 };
        return (
          <g key={i}>
            <line x1={s.p.x} y1={s.p.y} x2={m.x} y2={m.y} stroke={s.c1 ?? undefined} />
            <line x1={m.x} y1={m.y} x2={s.q.x} y2={s.q.y} stroke={s.c2 ?? undefined} />
          </g>
        );
      }
      case 'poly': return <polygon key={i} class="solid" points={s.pts.map((p) => `${p.x},${p.y}`).join(' ')} />;
      case 'path': return <path key={i} d={s.d} fill="none" />;
      case 'text': return <text key={i} x={s.at.x} y={s.at.y} font-size={s.size} fill={s.color ?? undefined}>{s.text}</text>;
      case 'lobe': return <path key={i} class={`lobe ${s.sign > 0 ? 'plus' : 'minus'}`} d={s.d} />;
      case 'band': return <g key={i} class={`band ${s.sign > 0 ? 'plus' : 'minus'}`}><path d={s.d} /><path class="edge" d={s.edges} /></g>;
      case 'node': return <path key={i} class="node" d={s.d} />;
      case 'dot': return <circle key={i} class="dot" cx={s.at.x} cy={s.at.y} r="2.2" />;
    }
  });
}

/** Recalculé seulement quand la scène change, pas à chaque mouvement du pointeur. */
let lastScene: Scene | null = null;
let lastNodes: preact.JSX.Element[] = [];
function Shapes({ scene }: { scene: Scene }) {
  if (scene !== lastScene) {
    lastScene = scene;
    lastNodes = shapeNodes(scene);
  }
  return <g class="ink" stroke-width={scene.line}>{lastNodes}</g>;
}

function Halos({ hover }: { hover: Hit }) {
  const m = shown.value;
  const g = graphOf(m);
  const f = 0.35 + 0.65 * LETTER_SCALE[formulaMode.value];
  const atom = (id: number, cls: string, r = 15) => {
    const i = g.atomIndex.get(id);
    if (i === undefined) return null;
    const p = toScreen(m.atoms[i]);
    return <circle key={`${cls}${id}`} class={cls} cx={p.x} cy={p.y} r={r * f} />;
  };
  const bond = (i: number, cls: string) => {
    const [p, q] = g.ends[i].map((j) => toScreen(m.atoms[j]));
    return <line key={`${cls}b${i}`} class={cls} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />;
  };
  const sel = selection.value;
  const hb = hover?.kind === 'bond' ? g.bondIndex.get(hover.id) : undefined;
  return (
    <g>
      {m.atoms.map((a, i) => g.valenceError[i] && atom(a.id, 'bad', 19))}
      {m.bonds.map((b, i) => sel.has(b.a) && sel.has(b.b) && bond(i, 'sel'))}
      {[...sel].map((id) => atom(id, 'sel'))}
      {trail.value && settings.value.tags && cip.value.state === 'ok' && cip.value.mol === m && ([['high', trail.value.pair], ['low', trail.value.pair + 1]] as const).flatMap(([side, rank]) =>
        [...trail.value![side]].map((id) => atom(id, `trail rang-${RANK[rank]}${trail.value!.last.has(id) ? ' last' : ''}`, 14)))}
      {[...hoverAtoms.value].map((id) => atom(id, 'peer', 17))}
      {hover?.kind === 'atom' && atom(hover.id, 'hot')}
      {hb !== undefined && bond(hb, 'hot')}
    </g>
  );
}


/** Place les pastilles a, b, c, d le long des liaisons en évitant tout chevauchement. */
function placeRanks(m: Molecule, label: Label): { at: Point; rank: number; key: string }[] {
  const g = graphOf(m);
  const taken: Point[] = [
    label.unit.kind === 'TH' ? tagPosition(m, { atom: label.unit.focus }, 0.52, formulaMode.value) : tagPosition(m, { bond: label.unit.bond }, 0.5, formulaMode.value),
  ];
  const out: { at: Point; rank: number; key: string }[] = [];
  label.rankings.forEach((r, k) => {
    const center = label.unit.kind === 'TH' ? label.unit.focus : label.unit.foci[k];
    const o = m.atoms[center];
    r.order.forEach((x, rank) => {
      if (x.atom === null) return;
      const p = m.atoms[g.atomIndex.get(x.atom)!];
      const d = dist(o, p) || 1;
      const n = { x: -(p.y - o.y) / d, y: (p.x - o.x) / d };
      let best: Point | null = null;
      let score = -Infinity;
      for (const f of [0.55, 0.7, 0.85]) {
        for (const s of [0.29, -0.29]) {
          const c = { x: o.x + (p.x - o.x) * f + s * n.x, y: o.y + (p.y - o.y) * f + s * n.y };
          const q = toScreen(c);
          const free = Math.min(20, ...taken.map((t) => dist(t, q)));
          const clear = Math.min(9, ...g.neighbors[center].map((j) => distToSegment(c, o, m.atoms[j.atom]) * BOND));
          const value = free + clear - f;
          if (value > score) [score, best] = [value, q];
        }
      }
      taken.push(best!);
      out.push({ at: best!, rank: rank + (label.unit.kind === 'AX' && k === 1 ? 2 : 0), key: `${k}${rank}` });
    });
  });
  return out;
}

/** Descripteurs R/S, Z/E et priorités du centre étudié. */
function Marks() {
  const m = shown.value;
  const c = cip.value;
  if (!settings.value.tags || c.state !== 'ok' || c.mol !== m) return null;
  const active = activeLabel.value;
  const at = (p: Point, text: string, cls: string, key: string, on?: () => void) => (
    <g key={key} class={`mark ${cls}`} transform={`translate(${p.x} ${p.y}) scale(${LETTER_SCALE[formulaMode.value]})`} onPointerDown={on && ((e) => { e.stopPropagation(); on(); })}>
      {on && cls.includes('open') && <title>{tr('Clique pour poser un coin plein')}</title>}
      <circle r="10.5" />
      <text y="4.8">{text}</text>
    </g>
  );
  return (
    <g>
      {c.value.labels.map((l) => {
        const s = siteOf(m, l);
        const p = l.unit.kind === 'TH' ? tagPosition(m, { atom: l.unit.focus }, 0.52, formulaMode.value) : tagPosition(m, { bond: l.unit.bond }, 0.5, formulaMode.value);
        const on = sameSite(s, site.value);
        return at(p, l.descriptor, `tag tag-${l.descriptor} ${on ? 'on' : ''}`, `t${s.kind}${s.id}`, () => {
          site.value = s;
          aim.value++;
        });
      })}
      {c.value.undefinedSites.map((u) => {
        const p = u.kind === 'TH' ? tagPosition(m, { atom: u.focus }, 0.52, formulaMode.value) : tagPosition(m, { bond: u.bond }, 0.5, formulaMode.value);
        return at(p, '?', `tag open ${u.kind}`, `o${u.kind}${u.kind === 'TH' ? u.focus : u.bond}`, u.kind === 'TH' ? () => defineSite(u.focus) : u.kind === 'AX' ? () => defineAxis(u.bond, u.foci) : undefined);
      })}
      {active && placeRanks(m, active).map((r) => at(r.at, RANK[r.rank], `rank rank-${RANK[r.rank]}`, `r${r.key}`))}
    </g>
  );
}

function RotateHandle({ onDown }: { onDown: (e: PointerEvent) => void }) {
  const { box } = buildScene(subset(shown.value, selection.value), { color: null, terminal: false, mode: formulaMode.value });
  const cx = box.x + box.w / 2;
  const top = box.y - 22;
  return (
    <g class="rotate" onPointerDown={onDown}>
      <rect x={box.x - 14} y={box.y - 14} width={box.w + 28} height={box.h + 28} rx="4" />
      <line x1={cx} y1={box.y - 14} x2={cx} y2={top - 10} />
      <circle cx={cx} cy={top - 18} r="9" />
    </g>
  );
}
