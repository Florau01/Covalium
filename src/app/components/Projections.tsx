// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal, useComputed, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { assignCip } from '../../core/cip';
import { graphOf } from '../../core/molecule';
import { conformation, cram, fischerOf, invertCentre, type Rotor, rotorBonds, rotorOf, type Sub, wrap } from '../../core/projection';
import { minus, sideOf, torsion, turnAbout, unit } from '../../core/space';
import type { Viewer } from '../../view3d/viewer';
import type { Model3D, ScanPoint } from '../../worker/protocol';
import { tr, trMessage } from '../i18n';
import { type Async, commit, defineSite, mol, model, setSetting, settings, energyCurve } from '../state';
import { Icon } from './Icon';
import { descriptors, MiniMol } from './MiniMol';
import { Chem, sig } from './Reagents';
import { halfWidth } from '../label';
import { Stage, type Scene3D } from './Stage';

/** Liaison étudiée (identifiant) et atome le plus proche de l'observateur (identifiant). */
const chosen = signal<{ bond: number; front: number } | null>(null);
/** Angle du groupe principal de chaque carbone, en degrés dans le sens horaire vu de l'observateur. */
const angles = signal({ front: 0, back: 180 });

const pickBond = (bond: number, front?: number) => {
  const m = mol.value;
  const b = m.bonds[bond];
  if (!b) return;
  chosen.value = { bond: b.id, front: front ?? b.a };
  angles.value = { front: 0, back: 180 };
};

/** Fait tourner le carbone arrière en douceur jusqu'à l'angle voulu. */
let frame = 0;
function swing(to: number): void {
  cancelAnimationFrame(frame);
  const from = angles.value.back;
  const delta = wrap(to - from) || (wrap(to - from) === 0 ? 0 : 180);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { angles.value = { ...angles.value, back: from + delta }; return; }
  const t0 = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - t0) / 380));
    angles.value = { ...angles.value, back: from + delta * (1 - (1 - t) ** 3) };
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
const setPhi = (phi: number) => { cancelAnimationFrame(frame); angles.value = { ...angles.value, back: angles.value.front + phi }; };

// ---------------------------------------------------------------- dessins

const Group = ({ s, x, y, anchor, strong }: { s: Sub; x: number; y: number; anchor: 'start' | 'middle' | 'end'; strong?: boolean }) => (
  <text x={x} y={y + 5.500} text-anchor={anchor} class={strong ? 'group main' : 'group'}><ChemSvg text={s.label} /></text>
);
/** Formule avec indices dans un texte SVG. */
const ChemSvg = ({ text }: { text: string }) => (
  <>{text.split(/(\d+)/).map((p, i) => (p === '' ? null : i % 2 ? <tspan key={i} dy="4" font-size="0.72em">{p}</tspan> : <tspan key={i} dy={i ? -4 : 0}>{p}</tspan>))}</>
);
const place = (deg: number, r: number) => ({ x: r * Math.sin((deg * Math.PI) / 180), y: -r * Math.cos((deg * Math.PI) / 180) });
const side = (x: number): 'start' | 'middle' | 'end' => (x > 12 ? 'start' : x < -12 ? 'end' : 'middle');

const Tag = ({ d, x, y }: { d?: string; x: number; y: number }) => (d ? <g class={`mark tag tag-${d}`} transform={`translate(${x} ${y})`} pointer-events="none"><circle r="10.5" /><text y="4.8">{d}</text></g> : null);

function Newman({ r, rs }: { r: Rotor; rs: ReadonlyMap<number, string> }) {
  const { front, back } = angles.value;
  const host = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; end: 'front' | 'back'; at: number; from: number } | null>(null);
  const angleOf = (e: PointerEvent) => { const b = host.current!.getBoundingClientRect(); return (Math.atan2(e.clientX - b.left - b.width / 2, -(e.clientY - b.top - b.height / 2)) * 180) / Math.PI; };
  const R = 46;
  // Éclipsée : l'arrière est décalé de quelques degrés, comme dans les livres, pour rester lisible.
  const shift = Math.abs(wrap((back - front) * 3)) < 24 ? 9 : 0;
  const start = (end: 'front' | 'back') => (e: PointerEvent) => {
    if (drag.current && e.pointerType !== 'pen') return;
    cancelAnimationFrame(frame);
    host.current!.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, end, at: angleOf(e), from: angles.value[end] };
    e.preventDefault();
  };
  const bold = { front: r.a[0], back: r.b[0] };
  const w = halfWidth(150, 97, [...r.a, ...r.b].map((x) => x.label));
  return (
    <svg
      ref={host} class="proj newman" viewBox={`${-w} -132 ${2 * w} 264`} role="img" aria-label={tr('Projection de Newman')}
      onPointerMove={(e) => { const d = drag.current; if (d?.id === e.pointerId) { let v = d.from + wrap(angleOf(e) - d.at); const other = d.end === 'back' ? angles.value.front : angles.value.back; const near = Math.round(wrap(v - other) / 60) * 60; if (Math.abs(wrap(v - other - near)) < 5) v = other + near; angles.value = { ...angles.value, [d.end]: v }; } }}
      onPointerUp={(e) => { if (drag.current?.id === e.pointerId) drag.current = null; }} onPointerCancel={(e) => { if (drag.current?.id === e.pointerId) drag.current = null; }}
    >
      {r.b.map((s, i) => { const a = back + 120 * i + shift; const [p, q, t] = [place(a, R), place(a, 84), place(a, 97)]; return <g key={`b${i}`} class="back" onPointerDown={start('back')}><line class="wide" x1={p.x} y1={p.y} x2={t.x} y2={t.y} /><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} /><Group s={s} x={t.x} y={t.y} anchor={side(t.x)} strong={s === bold.back} /></g>; })}
      <circle class="rim" r={R} onPointerDown={start('back')} />
      {r.a.map((s, i) => { const a = front + 120 * i; const [q, t] = [place(a, 84), place(a, 97)]; return <g key={`a${i}`} class="fore" onPointerDown={start('front')}><line class="wide" x1="0" y1="0" x2={t.x} y2={t.y} /><line x1="0" y1="0" x2={q.x} y2={q.y} /><Group s={s} x={t.x} y={t.y} anchor={side(t.x)} strong={s === bold.front} /></g>; })}
      <circle class="hub" r="4" />
      <Tag d={rs.get(r.front)} x={place(front + 60, 25).x} y={place(front + 60, 25).y} />
      <Tag d={rs.get(r.back)} x={place(back + 27, 68).x} y={place(back + 27, 68).y} />
    </svg>
  );
}

function Cram({ r, rs }: { r: Rotor; rs: ReadonlyMap<number, string> }) {
  const { front, back } = angles.value;
  const L = 58;
  const C = { front: { x: -40, y: 0 }, back: { x: 40, y: 0 } };
  const bonds = cram(r, front, back).map((b) => {
    const o = C[b.from];
    const len = Math.hypot(b.x, b.y) || 1;
    // Longueur minimale pour qu'un substituant vu de face garde un trait.
    const k = L * Math.max(1, 0.62 / len);
    return { ...b, o, x: o.x + b.x * k, y: o.y - b.y * k };
  }).sort((p, q) => ({ down: 0, plane: 1, up: 2 })[p.depth] - ({ down: 0, plane: 1, up: 2 })[q.depth]);
  const mark = (b: (typeof bonds)[number]) => {
    const [dx, dy] = [b.x - b.o.x, b.y - b.o.y];
    const l = Math.hypot(dx, dy) || 1;
    const n = { x: (-dy / l) * 5.5, y: (dx / l) * 5.5 };
    if (b.depth === 'plane') return <line x1={b.o.x} y1={b.o.y} x2={b.x} y2={b.y} />;
    if (b.depth === 'up') return <path class="solid" d={`M${b.o.x} ${b.o.y}L${b.x + n.x} ${b.y + n.y}L${b.x - n.x} ${b.y - n.y}Z`} />;
    return <>{Array.from({ length: 7 }, (_, i) => { const t = (i + 1.5) / 8; return <line key={i} class="thin" x1={b.o.x + dx * t + n.x * t} y1={b.o.y + dy * t + n.y * t} x2={b.o.x + dx * t - n.x * t} y2={b.o.y + dy * t - n.y * t} />; })}</>;
  };
  const w = halfWidth(165, 114, [...r.a, ...r.b].map((x) => x.label));
  return (
    <svg class="proj" viewBox={`${-w} -120 ${2 * w} 240`} role="img" aria-label={tr('Représentation de Cram')}>
      <line x1={C.front.x} y1="0" x2={C.back.x} y2="0" />
      {bonds.map((b) => {
        const l = Math.hypot(b.x - b.o.x, b.y - b.o.y) || 1;
        const t = { x: b.x + ((b.x - b.o.x) / l) * 12, y: b.y + ((b.y - b.o.y) / l) * 13 };
        const main = b.sub === r.a[0] || b.sub === r.b[0];
        return <g key={`${b.from}${(b.from === 'front' ? r.a : r.b).indexOf(b.sub)}`}>{mark(b)}<Group s={b.sub} x={t.x} y={t.y} anchor={Math.abs(b.x - b.o.x) < 9 ? 'middle' : b.x > b.o.x ? 'start' : 'end'} strong={main} /></g>;
      })}
      <Tag d={rs.get(r.front)} x={C.front.x + 16} y={front % 360 === 0 ? 18 : -18} />
      <Tag d={rs.get(r.back)} x={C.back.x - 16} y={front % 360 === 0 ? 18 : -18} />
    </svg>
  );
}

function FischerView({ rs, r }: { rs: ReadonlyMap<number, string>; r: Rotor | null }) {
  const m = mol.value;
  const f = fischerOf(m);
  if (!f) return <p class="cover">{tr('Fischer a besoin d’une chaîne carbonée ouverte avec au moins un centre stéréogénique.')}</p>;
  const G = 46;
  const h = (f.rungs.length + 1) * G;
  const y = (k: number) => -h / 2 + (k + 1) * G;
  const flip = (i: number) => commit(invertCentre(m, i));
  const w = halfWidth(125, 47, f.rungs.flatMap((c) => (c.kind === 'carbonyl' ? [c.right.label] : [c.left.label, c.right.label])));
  return (
    <svg class="proj" viewBox={`${-w} ${-h / 2 - 20} ${2 * w} ${h + 40}`} role="group" aria-label={tr('Projection de Fischer')}>
      <line x1="0" y1={-h / 2 + 12} x2="0" y2={h / 2 - 12} />
      <Group s={f.top} x={0} y={-h / 2 - 2} anchor="middle" /><Group s={f.bottom} x={0} y={h / 2 + 2} anchor="middle" />
      {f.rungs.map((c, k) => {
        const d = rs.get(c.atom);
        const mine = r && (c.atom === r.front || c.atom === r.back);
        if (c.kind === 'carbonyl') return <g key={c.atom}><rect class="blank" x="-9" y={y(k) - 11} width="18" height="22" /><text class="group" y={y(k) + 5.5} text-anchor="middle">C</text><line x1="10" y1={y(k) - 3} x2="38" y2={y(k) - 3} /><line x1="10" y1={y(k) + 3} x2="38" y2={y(k) + 3} /><Group s={c.right} x={43} y={y(k)} anchor="start" /></g>;
        return (
          <g key={c.atom}>
            {mine && <circle class="spot" cy={y(k)} r="13" />}
            <line x1="-38" y1={y(k)} x2="38" y2={y(k)} />
            <Group s={c.left} x={-43} y={y(k)} anchor="end" /><Group s={c.right} x={43} y={y(k)} anchor="start" />
            {c.open && <g class="mark tag open TH" transform={`translate(15 ${y(k) - 14})`} onClick={() => defineSite(c.atom)}><circle r="10.5" /><text y="4.8">?</text></g>}
            {d && (
              <g class={`mark tag tag-${d} swap`} transform={`translate(15 ${y(k) - 14})`} role="button" tabindex={0} aria-label={tr('Échanger gauche et droite sur ce carbone')} onClick={() => flip(c.atom)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(c.atom); } }}>
                <title>{tr('Échanger gauche et droite : le centre s’inverse')}</title><circle r="10.5" /><text y="4.8">{d}</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- énergie

const curve = signal<Async<readonly ScanPoint[]>>({ state: 'idle' });

/** Courbe périodique lissée passant par tous les points (Catmull-Rom). */
function smooth(p: readonly { x: number; y: number }[]): string {
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, e] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    d += `C${b.x + (c.x - a.x) / 6} ${b.y + (c.y - a.y) / 6} ${c.x - (e.x - b.x) / 6} ${c.y - (e.y - b.y) / 6} ${c.x} ${c.y}`;
  }
  return d;
}

/** La courbe affichée n'est qu'une première estimation. */
const rough = signal(false);
function Energy({ r }: { r: Rotor }) {
  const c = curve.value;
  const host = useRef<SVGSVGElement>(null);
  const phi = wrap(angles.value.back - angles.value.front);
  if (c.state === 'error') return <p class="muted status-line">{trMessage(c.message)}</p>;
  if (c.state !== 'ok') return <p class="muted status-line" role="status">{tr('Calcul de l’énergie à chaque angle…')}</p>;
  const pts = c.value;
  const [W, H, L, T, B] = [760, 190, 46, 14, 30];
  const x = (deg: number) => L + ((deg + 180) / 360) * (W - L - 12);
  const top = Math.max(10, ...pts.map((p) => p.energy));
  const stepY = [5, 10, 20, 50, 100, 200, 500].find((s) => top / s <= 4.5) ?? 1000;
  const max = Math.ceil((top * 1.04) / stepY) * stepY;
  const y = (e: number) => T + (1 - e / max) * (H - T - B);
  const line = [...pts.map((p) => ({ a: wrap(p.angle), e: p.energy })), { a: -180, e: pts.find((p) => p.angle === 180)!.energy }].sort((p, q) => p.a - q.a);
  const at = (deg: number) => { const i = line.findIndex((p) => p.a >= deg); const [p, q] = [line[Math.max(0, i - 1)], line[Math.max(0, i)]]; return q.a === p.a ? q.e : p.e + ((q.e - p.e) * (deg - p.a)) / (q.a - p.a); };
  const now = at(phi);
  const read = (e: PointerEvent) => {
    const b = host.current!.getBoundingClientRect();
    const deg = (((e.clientX - b.left) / b.width) * W - L) / (W - L - 12) * 360 - 180;
    const v = Math.max(-180, Math.min(180, deg));
    const near = Math.round(v / 60) * 60;
    setPhi(Math.abs(v - near) < 4 ? near : v);
  };
  return (
    <svg
      ref={host} class="energy" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Énergie selon l’angle : {e} kJ/mol à {a}°', { e: sig(now, 2), a: Math.round(phi) })}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); read(e); }} onPointerMove={(e) => { if (e.buttons) read(e); }}
    >
      {Array.from({ length: Math.round(max / stepY) + 1 }, (_, i) => i * stepY).map((v) => <g key={v}><line class="grid" x1={L} x2={W - 12} y1={y(v)} y2={y(v)} /><text x={L - 7} y={y(v) + 4} text-anchor="end">{v}</text></g>)}
      {[-180, -120, -60, 0, 60, 120, 180].map((v) => <text key={v} x={x(v)} y={H - 10} text-anchor="middle">{String(v).replace('-', '−')}°</text>)}
      <path class="curve" d={smooth(line.map((p) => ({ x: x(p.a), y: y(p.e) })))} />
      <line class="cursor" x1={x(phi)} x2={x(phi)} y1={T} y2={H - B} />
      <circle class="here" cx={x(phi)} cy={y(now)} r="6.5" />
      <text class="value" x={x(phi) + (phi > 110 ? -12 : 12)} y={Math.max(T + 12, y(now) - 10)} text-anchor={phi > 110 ? 'end' : 'start'}>{sig(now, now < 10 ? 2 : 3)} kJ/mol</text>
      <title>{tr('{a} et {b}', { a: r.a[0].label, b: r.b[0].label })}</title>
    </svg>
  );
}

// ---------------------------------------------------------------- écran

const NAMES: Readonly<Record<ReturnType<typeof conformation>, string>> = {
  'eclipsed-main': 'Éclipsée, les deux groupes principaux face à face', eclipsed: 'Éclipsée', gauche: 'Décalée gauche', anti: 'Décalée anti', between: 'Entre deux conformations',
};

export function Projections() {
  const m = mol.value;
  const options = rotorBonds(m);
  const g = graphOf(m);
  const rs = descriptors(m);
  const labels = assignCip(m).labels.filter((l) => l.unit.kind === 'TH');
  // Au départ, la liaison entre deux centres si elle existe, sinon la première venue.
  const c = chosen.value;
  const now = c ? g.bondIndex.get(c.bond) : undefined;
  const valid = now !== undefined && options.includes(now) && g.atomIndex.has(c!.front) && g.ends[now].includes(g.atomIndex.get(c!.front)!);
  useEffect(() => {
    // Le dessin a pu changer entre l'affichage et cet effet : le prochain affichage s'en chargera.
    if (valid || !options.length || m !== mol.peek()) return;
    const score = (i: number) => g.ends[i].reduce((s, a) => s + (rs.has(a) ? 10 : 0) + g.neighbors[a].length, 0);
    pickBond([...options].sort((a, b) => score(b) - score(a))[0]);
  }, [m]);
  const r = valid ? rotorOf(m, now!, g.atomIndex.get(c!.front)!) : null;
  const phi = wrap(angles.value.back - angles.value.front);

  // Le modèle 3D suit l'angle choisi : tout ce qui est derrière la liaison tourne d'un bloc.
  const view = useRef<Viewer | null>(null);
  const scene = useComputed((): Scene3D | null => {
    const [k, base] = [chosen.value, model.value];
    const mm = mol.value;
    if (!k || base.state !== 'ok' || base.mol !== mm) return null;
    const gg = graphOf(mm);
    const [bi, fi] = [gg.bondIndex.get(k.bond), gg.atomIndex.get(k.front)];
    const rotor = bi === undefined || fi === undefined ? null : rotorOf(mm, bi, fi);
    const turned = rotor && twist(base.value, rotor, angles.value.back - angles.value.front);
    return turned ? { model: turned, key: `${k.bond}/${k.front}/${mm.atoms.length}/${gg.bondIndex.size}`, marked: new Set(turned.atoms.flatMap((a, i) => (a.id === mm.atoms[rotor.front].id || a.id === mm.atoms[rotor.back].id ? [i] : []))) } : null;
  });
  const face = (how: 'cram' | 'newman', animate = true) => {
    const s = scene.peek();
    if (!s || !view.current || !r) return;
    const at = (i: number) => s.model.atoms.findIndex((a) => a.id === m.atoms[i].id);
    const [A, B] = [s.model.atoms[at(r.front)], s.model.atoms[at(r.back)]];
    const P = s.model.atoms[neighbour(s.model, at(r.front), at(r.back), r.a[0].atom === null ? null : m.atoms[r.a[0].atom].id)];
    const axis = unit(minus(B, A));
    const up = turnAbout(minus(P, A), { x: 0, y: 0, z: 0 }, axis, -angles.peek().front);
    // Newman : l'axe s'éloigne de l'observateur ; sa droite est alors axe × haut.
    if (how === 'cram') view.current.orient(axis, up, animate);
    else view.current.orient({ x: axis.y * up.z - axis.z * up.y, y: axis.z * up.x - axis.x * up.z, z: axis.x * up.y - axis.y * up.x }, up, animate);
  };

  useSignalEffect(() => {
    const k = chosen.value;
    const mm = mol.value;
    if (!settings.value.energy || !k) return;
    const gg = graphOf(mm);
    const [bi, fi] = [gg.bondIndex.get(k.bond), gg.atomIndex.get(k.front)];
    const rotor = bi === undefined || fi === undefined ? null : rotorOf(mm, bi, fi);
    if (!rotor) { curve.value = { state: 'idle' }; return; }
    const id = (s: Sub) => (s.atom === null ? null : mm.atoms[s.atom].id);
    curve.value = { state: 'busy' };
    const still = () => chosen.peek() === k && mol.peek() === mm;
    energyCurve({ mol: mm, a: mm.atoms[rotor.front].id, b: mm.atoms[rotor.back].id, front: id(rotor.a[0]), back: id(rotor.b[0]), step: 10 }, (value) => { if (still()) batch(() => { rough.value = true; curve.value = { state: 'ok', mol: mm, value }; }); })
      .then((value) => { if (still()) batch(() => { rough.value = false; curve.value = { state: 'ok', mol: mm, value }; }); }, (e: Error) => { if (still()) curve.value = { state: 'error', message: e.message }; });
  });

  if (!options.length) return <p class="cover">{m.atoms.length ? tr('Aucune liaison simple entre deux carbones tétraédriques : dessine par exemple un butane ou un acide tartrique.') : tr('Dessine d’abord une molécule dans l’espace Molécule, ou ouvre-en une depuis la bibliothèque.')}</p>;
  const name = (i: number) => { const [p, q] = g.ends[i].map((k) => m.atoms[k].el + (g.implicitH[k] ? `H${g.implicitH[k] > 1 ? g.implicitH[k] : ''}` : '')); return tr('Liaison {a}–{b}', { a: p, b: q }); };
  return (
    <div class="projections">
      <div class="side-column">
        <div class="pane">
          <h2>{tr('Liaison étudiée')}</h2>
          <MiniMol molecule={m} label={tr('Choisis une liaison')} bonds={options} bond={now ?? null} bondName={name} onBond={(i) => pickBond(i)} labels={labels} />
        </div>
        <div class="pane solid3d">
          <Stage scene={scene} label={tr('Vue 3D')} idle={tr('Calcul de la géométrie…')} ready={(v) => { view.current = v; face('cram', false); }} />
          <div class="bar3d">
            <button class="chip" onClick={() => face('cram')}>{tr('De côté')}</button>
            <button class="chip" onClick={() => face('newman')}>{tr('Dans l’axe')}</button>
          </div>
        </div>
      </div>
      <div class="boards">
        {r && (['Cram', 'Newman', 'Fischer'] as const).map((k) => (
          <section key={k} class="pane board" aria-label={k}>
            <h2>{k}</h2>
            {k === 'Cram' ? <Cram r={r} rs={rs} /> : k === 'Newman' ? <Newman r={r} rs={rs} /> : <FischerView rs={rs} r={r} />}
            <p class="muted">{k === 'Cram' ? tr('La liaison étudiée est dans le plan, vue de côté.') : k === 'Newman' ? tr('Tire un groupe pour faire tourner son carbone.') : tr('Touche R ou S pour échanger gauche et droite.')}</p>
          </section>
        ))}
      </div>
      <div class="pane rotation">
        <div class="row">
          <button class="tool" aria-label={tr('Tourner de −60°')} title={tr('Tourner de −60°')} onClick={() => swing(angles.value.front + Math.ceil((phi - 1) / 60) * 60 - 60)}><Icon name="rotate-ccw" /></button>
          <input type="range" min="-180" max="180" step="1" value={Math.round(phi)} aria-label={tr('Angle entre les groupes principaux')} onInput={(e) => setPhi(Number(e.currentTarget.value))} />
          <button class="tool" aria-label={tr('Tourner de +60°')} title={tr('Tourner de +60°')} onClick={() => swing(angles.value.front + Math.floor((phi + 1) / 60) * 60 + 60)}><Icon name="rotate-cw" /></button>
          <button class="secondary" onClick={() => { const b = valid ? m.bonds[now!] : null; if (!b) return; const other = b.a === c!.front ? b.b : b.a; batch(() => { chosen.value = { bond: b.id, front: other }; angles.value = { front: 0, back: phi }; }); }}><Icon name="flip-horizontal-2" size={17} />{tr('Regarder de l’autre côté')}</button>
          <label class="switch"><input type="checkbox" role="switch" checked={settings.value.energy} onChange={(e) => setSetting('energy', e.currentTarget.checked)} />{tr('Énergie')}</label>
        </div>
        {r && (
          <p class="conformation" role="status">
            <strong>{tr(NAMES[conformation(phi)])}</strong>
            <span><Chem text={r.a[0].label} /> {tr('et')} <Chem text={r.b[0].label} /> {tr('à {a}°', { a: String(Math.round(phi)).replace('-', '−') })}</span>
          </p>
        )}
        {r && r.open.length > 0 && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Un carbone de cette liaison n’a pas de relief : il est montré sous une de ses deux formes.')} <button class="secondary" onClick={() => defineSite(r.open[0])}>{tr('Fixer le relief')}</button></p>}
        {settings.value.energy && r && <><Energy r={r} /><p class="muted">{m.atoms.some((a) => !/^(H|C|N|O|F|Si|P|S|Cl|Br|I)$/.test(a.el)) ? tr('Champ de force UFF, plus grossier que MMFF94 mais valable pour presque tous les éléments ; molécule isolée dans le vide : lis surtout les creux et les bosses.') : tr('Champ de force MMFF94s, molécule isolée dans le vide : lis surtout les creux, les bosses et leur ordre.')}{rough.value && curve.value.state === 'ok' && <b> {tr('Première estimation, la courbe précise arrive…')}</b>}</p></>}
      </div>
    </div>
  );
}

/** Voisin de `i` portant cet identifiant, ou un hydrogène ajouté si `id` est nul. */
function neighbour(d: Model3D, i: number, not: number, id: number | null): number {
  const list = d.bonds.flatMap((b) => (b.a === i && b.b !== not ? [b.b] : b.b === i && b.a !== not ? [b.a] : []));
  return list.find((k) => d.atoms[k].id === id) ?? list[0] ?? i;
}

/** Amène à `phi` degrés l'angle entre les groupes principaux du modèle. */
function twist(d: Model3D, r: Rotor, phi: number): Model3D | null {
  const m = mol.peek();
  const at = (i: number) => d.atoms.findIndex((a) => a.id === m.atoms[i].id);
  const id = (s: Sub) => (s.atom === null ? null : m.atoms[s.atom].id);
  const [A, B] = [at(r.front), at(r.back)];
  const turning = sideOf(d.bonds, A, B);
  if (!turning) return null;
  const [P, Q] = [neighbour(d, A, B, id(r.a[0])), neighbour(d, B, A, id(r.b[0]))];
  const delta = phi - torsion(d.atoms[P], d.atoms[A], d.atoms[B], d.atoms[Q]);
  const k = unit(minus(d.atoms[B], d.atoms[A]));
  return { ...d, atoms: d.atoms.map((a, i) => (turning.has(i) ? { ...a, ...turnAbout(a, d.atoms[A], k, delta) } : a)) };
}
