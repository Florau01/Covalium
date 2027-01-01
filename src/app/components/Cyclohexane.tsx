// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { remember } from '../spaces';
import { batch, computed, signal, useComputed } from '@preact/signals';
import { useMemo, useRef } from 'preact/hooks';
import { assignCip } from '../../core/cip';
import {
  aldolModel, aldolTS, type AnyGroup, balanceOf, type Built3D, chairShape, type Conformer, eliminate, type Enolate, type Face, FACES, find, type GroupKey, groupOf, GROUPS, halfChair, isAxial, leavingOf, openEpoxide, other, place, type Position, POSITIONS, pucker, registerGroup, type Ring, ringModel, ringShape, type RingShape, step, substitute, type Tree,
} from '../../core/chair';
import { condensedGroup } from '../../core/condensed';
import { type Graph, graphOf, type Molecule } from '../../core/molecule';
import { type V3 } from '../../core/space';
import { aldolProduct, readRing, ringMolecule, treeOf } from '../../draw/chair';
import type { Viewer } from '../../view3d/viewer';
import type { Model3D } from '../../worker/protocol';
import { num, percent, tr } from '../i18n';
import { chairRing, mol, notify, openOnce, symbols } from '../state';
import { halfWidth } from '../label';
import { Icon } from './Icon';
import { MiniMol } from './MiniMol';
import { SourceLink } from './SubNav';
import { Chem, sig } from './Reagents';
import { Stage, type Scene3D } from './Stage';
import { TrailBar } from './StudyBar';

const VIEWS = [['chair', 'Chaises'], ['e2', 'E2'], ['sn2', 'SN2'], ['epoxide', 'Époxyde'], ['aldol', 'Aldol, Zimmerman-Traxler']] as const;
export const chairView = signal<(typeof VIEWS)[number][0]>('chair');
remember('cyclohexane', { get: () => chairView.value, set: (v) => { chairView.value = v as typeof chairView.value; } });
/** Avancement de l'inversion : 0 pour la chaise A, 180 pour la chaise B. */
const theta = signal(180);
const brush = signal<GroupKey | null>('CH3');
const showH = signal(false);
const base = signal<'small' | 'bulky'>('small');
const nucleophile = signal<GroupKey>('N3');
const medium = signal<'basic' | 'acid'>('basic');
const epoxideFace = signal<Face>('up');
const enolate = signal<Enolate>('Z');
const metal = signal<'B' | 'Li'>('B');
const favoured = signal(true);
const aldehyde = signal<GroupKey>('Ph');
const ketone = signal<GroupKey>('C2H5');

/** Dans l'atelier de l'époxyde, l'oxygène occupe déjà une face de C1 et de C2 : un groupe posé là ailleurs est mis de côté. */
const ring = computed(() => {
  const r = chairRing.value.value;
  return chairView.value === 'epoxide' && r.some((s) => s.at < 3 && s.face === epoxideFace.value) ? r.filter((s) => s.at > 2 || s.face !== epoxideFace.value) : r;
});
const conformer = computed((): Conformer => (theta.value < 90 ? 'A' : 'B'));

let frame = 0;
function flipTo(c: Conformer): void {
  cancelAnimationFrame(frame);
  const [from, to] = [theta.value, c === 'A' ? 0 : 180];
  if (from === to) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { theta.value = to; return; }
  const t0 = performance.now();
  const go = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - t0) / 900));
    theta.value = from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
    if (t < 1) frame = requestAnimationFrame(go);
  };
  frame = requestAnimationFrame(go);
}
const load = (r: Ring, c?: Conformer) => batch(() => {
  chairRing.commit(r);
  const b = balanceOf(r);
  theta.value = (c ?? b.favoured ?? 'B') === 'A' ? 0 : 180;
});
const make = (s: string): Ring => s.split(' ').filter(Boolean).reduce((r, x) => place(r, Number(x[0]) as Position, x[1] === 'u' ? 'up' : 'down', x.slice(2) as GroupKey), [] as Ring);

type Example = readonly [string, string];
const EXAMPLES: Readonly<Record<'chair' | 'e2' | 'sn2' | 'epoxide', readonly Example[]>> = {
  chair: [['Méthylcyclohexane', '1uCH3'], ['cis-1,2-Diméthylcyclohexane', '1uCH3 2uCH3'], ['trans-1,2-Diméthylcyclohexane', '1uCH3 2dCH3'], ['cis-1,3-Diméthylcyclohexane', '1uCH3 3uCH3'], ['trans-4-tert-Butylcyclohexanol', '1uOH 4dtBu'], ['Menthol', '1uOH 2diPr 5uCH3']],
  e2: [['Chlorure de menthyle', '1uCl 2diPr 5uCH3'], ['Chlorure de néomenthyle', '1dCl 2diPr 5uCH3'], ['cis-1-Bromo-4-tert-butylcyclohexane', '1uBr 4utBu'], ['trans-1-Bromo-4-tert-butylcyclohexane', '1uBr 4dtBu'], ['trans-1-Bromo-2-méthylcyclohexane', '1uBr 2dCH3']],
  sn2: [['cis-1-Bromo-4-tert-butylcyclohexane', '1uBr 4utBu'], ['trans-1-Bromo-4-tert-butylcyclohexane', '1uBr 4dtBu'], ['1-Bromo-1-méthylcyclohexane', '1uBr 1dCH3'], ['Bromocyclohexane', '1uBr']],
  epoxide: [['Époxyde du cyclohexène', ''], ['4-tert-Butyle, même face que O', '4utBu'], ['4-tert-Butyle, face opposée à O', '4dtBu'], ['1-Méthyle', '1dCH3']],
};

const byLabel = new Map<string, GroupKey>();
/** Reconnaît un groupe d'après son écriture condensée ; un groupe hors de la liste est gardé, sans valeur A. */
function known(label: string, g: Graph, start: number, from: number): AnyGroup {
  if (!byLabel.size) for (const k of Object.keys(GROUPS) as GroupKey[]) {
    const { mol: m, ring: ids } = ringMolecule([{ at: 1, face: 'up', group: k }]);
    const h = graphOf(m);
    const i = h.atomIndex.get(ids[0])!;
    byLabel.set(condensedGroup(h, h.neighbors[i].find((n) => !h.ringBond[n.bond])!.atom, i), k);
  }
  const k = byLabel.get(label);
  // Une formule brute ne suffit pas quand il y a un cycle : C6H11 est aussi un méthylcyclopentyle.
  if (k && (k !== 'Cy' && k !== 'Ph' && k !== 'Bn' || sameRing(g, start, from, k))) return k;
  return registerGroup(label, treeOf(g, start, from), g.mol.atoms[start].el === 'C');
}
/** Le substituant est-il bien un cycle à six carbones, attaché directement ou par un CH2 ? */
function sameRing(g: Graph, start: number, from: number, k: GroupKey): boolean {
  const first = k === 'Bn' ? g.neighbors[start].find((n) => n.atom !== from && g.ringBond[n.bond])?.atom ?? g.neighbors[start].find((n) => n.atom !== from)?.atom : start;
  if (first === undefined) return false;
  const seen = [first];
  for (const i of seen) for (const n of g.neighbors[i]) if (g.ringBond[n.bond] && !seen.includes(n.atom)) seen.push(n.atom);
  const doubles = g.mol.bonds.filter((b, i) => g.ringBond[i] && b.order === 2 && seen.includes(g.ends[i][0])).length;
  return seen.length === 6 && seen.every((i) => g.mol.atoms[i].el === 'C') && doubles === (k === 'Cy' ? 0 : 3);
}
function fromDrawing(): void {
  if (symbols.value) return notify(`Impossible : la chaise a besoin de vrais groupes, pas de ${symbols.value}`, 'error');
  const r = readRing(mol.value, known);
  if (!r) return notify('Aucun cyclohexane saturé dans le dessin', 'error');
  load(r.ring);
  if (r.open) notify('Un relief manque sur le dessin : le groupe est placé vers le haut');
  else if (r.unknown.length) notify(`Valeur A inconnue pour ${r.unknown[0]} : les chaises sont montrées sans pourcentage`);
}

// ---------------------------------------------------------------- dessin des chaises

const TURN = (13 * Math.PI) / 180;
const TILT = (17 * Math.PI) / 180;
const K = 52;
interface P2 { readonly x: number; readonly y: number; readonly depth: number }
/** Vue de côté légèrement plongeante, celle des livres : les liaisons axiales restent verticales. La chaise B est tournée à l'opposé, elle apparaît ainsi comme le reflet de la chaise A. */
const view2d = (c: Conformer) => (v: V3): P2 => {
  const turn = c === 'A' ? TURN : -TURN;
  const [x, d] = [v.x * Math.cos(turn) - v.y * Math.sin(turn), v.x * Math.sin(turn) + v.y * Math.cos(turn)];
  return { x: x * K, y: -(v.z * Math.cos(TILT) + d * Math.sin(TILT)) * K, depth: d };
};
const along = (o: V3, d: V3, k: number): V3 => ({ x: o.x + d.x * k, y: o.y + d.y * k, z: o.z + d.z * k });

/** Groupe écrit à l'extrémité d'une liaison ; la formule est retournée quand la liaison arrive par la droite. */
const REVERSED: Readonly<Record<string, string>> = { CH2OH: 'HOH2C', CHO: 'OHC', COCH3: 'H3COC', CF3: 'F3C', SH: 'HS', NMe2: 'Me2N', 'CH=CH2': 'H2C=HC', 'C≡CH': 'HC≡C', CH3: 'H3C', OH: 'HO', NH2: 'H2N', COOH: 'HOOC', CN: 'NC', NO2: 'O2N', OMe: 'MeO', CO2Me: 'MeO2C', SMe: 'MeS', OTs: 'TsO' };
/** Écriture courte des groupes encombrants, pour garder la chaise lisible. */
const SHORT: Readonly<Record<string, string>> = { CH2CH2CH3: 'n-Pr', CH2CH2CH2CH3: 'n-Bu', 'CH2CH(CH3)2': 'i-Bu', 'CH(CH3)CH2CH3': 's-Bu', C6H11: 'Cy', CH2C6H5: 'Bn', 'N(CH3)2': 'NMe2', 'CH(CH3)2': 'i-Pr', 'C(CH3)3': 't-Bu', C6H5: 'Ph', C2H5: 'Et', OCH3: 'OMe', COOCH3: 'CO2Me', SCH3: 'SMe' };
function Tip({ text, p, from, cls = '' }: { text: string; p: P2; from: P2; cls?: string }) {
  const [dx, dy] = [p.x - from.x, p.y - from.y];
  const l = Math.hypot(dx, dy) || 1;
  const upright = Math.abs(dx) < 10;
  const left = !upright && dx < 0;
  const t = left ? (REVERSED[text] ?? text) : text;
  // La première lettre est dans l'axe d'une liaison verticale.
  const [x, y] = [p.x + (dx / l) * 5 + (upright ? -5.5 : 0), p.y + (dy / l) * (upright ? 11 : 8) + 5];
  return <text class={`group ${cls}`} x={x} y={y} text-anchor={left ? 'end' : 'start'}>{t.split(/(\d+)/).map((q, i) => (i % 2 ? <tspan key={i} dy="4" font-size="0.72em">{q}</tspan> : <tspan key={i} dy={i ? -4 : 0}>{q}</tspan>))}</text>;
}

type Bow = { readonly from: P2; readonly to: P2; readonly bend: number };
/** Flèche courbe : elle montre le déplacement d'un doublet. */
function Curly({ from, to, bend }: Bow) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const l = Math.hypot(dx, dy) || 1;
  const c = { x: (from.x + to.x) / 2 - (dy / l) * bend, y: (from.y + to.y) / 2 + (dx / l) * bend };
  const a = Math.atan2(to.y - c.y, to.x - c.x);
  const w = (s: number) => `${to.x - 9 * Math.cos(a + s)} ${to.y - 9 * Math.sin(a + s)}`;
  return <g class="curly"><path d={`M${from.x} ${from.y}Q${c.x} ${c.y} ${to.x} ${to.y}`} /><path d={`M${w(0.45)}L${to.x} ${to.y}L${w(-0.45)}`} /></g>;
}
const mid = (p: P2, q: P2, t = 0.5): P2 => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, depth: 0 });

interface ChairProps {
  readonly shape: RingShape;
  readonly side?: Conformer;
  readonly groups: Ring;
  readonly label: string;
  /** Hydrogènes à écrire, sous la forme « 3up ». */
  readonly hydrogens?: ReadonlySet<string>;
  readonly onPlace?: (at: Position, face: Face) => void;
  readonly arrows?: (at: { ring: (p: Position) => P2; tip: (p: Position, f: Face, k?: number) => P2 }) => preact.ComponentChildren;
  readonly epoxide?: Face;
  readonly letters?: readonly string[];
  /** Liaisons en train de se former ou de se rompre, par leur première position. */
  readonly partial?: readonly Position[];
  readonly double?: readonly Position[];
  readonly hot?: ReadonlySet<string>;
  readonly plain?: boolean;
}
function Chair({ shape, side: which = 'A', groups, label, hydrogens, onPlace, arrows, epoxide, letters, partial = [], double = [], hot, plain }: ChairProps) {
  const project = view2d(which);
  const at = POSITIONS.map((_, i) => project(shape.atoms[i]));
  const ringP = (p: Position) => at[p - 1];
  const tip = (p: Position, f: Face, k = 0.95) => project(along(shape.atoms[p - 1], shape[f][p - 1], k));
  const depth = (p: Position) => (at[p - 1].depth + at[step(p, 1) - 1].depth) / 2;
  const items: { z: number; node: preact.JSX.Element }[] = [];
  for (const p of POSITIONS) {
    const [a, b] = [ringP(p), ringP(step(p, 1))];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const l = Math.hypot(dx, dy);
    const cut = (q: Position) => (letters?.[q - 1] && letters[q - 1] !== 'C' ? 10 : 0);
    const [s, e] = [mid(a, b, cut(p) / l), mid(a, b, 1 - cut(step(p, 1)) / l)];
    const front = depth(p) < -0.6;
    items.push({ z: -depth(p), node: <line key={`r${p}`} class={`bond${front ? ' front' : ''}${partial.includes(p) ? ' partial' : ''}`} x1={s.x} y1={s.y} x2={e.x} y2={e.y} /> });
    if (double.includes(p)) { const n = { x: (-dy / l) * 5, y: (dx / l) * 5 }; const side = (a.x + b.x) / 2 * n.x + (a.y + b.y) / 2 * n.y > 0 ? -1 : 1; const [s2, e2] = [mid(a, b, 0.2), mid(a, b, 0.8)]; items.push({ z: -depth(p), node: <line key={`d${p}`} class="bond partial" x1={s2.x + n.x * side} y1={s2.y + n.y * side} x2={e2.x + n.x * side} y2={e2.y + n.y * side} /> }); }
  }
  for (const p of POSITIONS) for (const f of FACES) {
    const s = find(groups, p, f);
    const h = hydrogens?.has(`${p}${f}`);
    if (!s && !h) continue;
    const [o, t] = [ringP(p), tip(p, f)];
    const vertical = Math.abs(shape[f][p - 1].z) > 0.9;
    items.push({
      z: -o.depth + 0.1,
      node: <g key={`s${p}${f}`} class={`${plain ? '' : vertical ? 'ax' : 'eq'}${hot?.has(`${p}${f}`) ? ' hot' : ''}`}><line class="bond" x1={o.x} y1={o.y} x2={t.x} y2={t.y} /><Tip text={s ? (SHORT[groupOf(s.group).label] ?? groupOf(s.group).label) : 'H'} p={t} from={o} /></g>,
    });
  }
  items.sort((p, q) => p.z - q.z);
  const oxygen = epoxide && (() => { const m = { x: (shape.atoms[0].x + shape.atoms[1].x) / 2, y: (shape.atoms[0].y + shape.atoms[1].y) / 2 }; const l = Math.hypot(m.x, m.y); return project({ x: m.x * (1 + 0.45 / l), y: m.y * (1 + 0.45 / l), z: (epoxide === 'up' ? 1 : -1) * 0.95 }); })();
  const half = halfWidth(190, 135, groups.map((x) => SHORT[groupOf(x.group).label] ?? groupOf(x.group).label));
  return (
    <svg class="proj chair" viewBox={`${-half} -125 ${2 * half} 250`} role={onPlace ? 'group' : 'img'} aria-label={label}>
      {onPlace && POSITIONS.flatMap((p) => FACES.map((f) => {
        const t = tip(p, f, 1.08);
        const o = ringP(p);
        const fn = () => onPlace(p, f);
        const free = !find(groups, p, f);
        return (
          <g key={`${p}${f}`} class={`slot${free ? '' : ' full'}`} role="button" tabindex={0} aria-label={tr('Position {p}, {f}', { p, f: tr(f === 'up' ? 'vers le haut' : 'vers le bas') })} onClick={fn} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }}>
            {free && <line x1={o.x} y1={o.y} x2={t.x} y2={t.y} />}<circle cx={t.x} cy={t.y} r="13" />
          </g>
        );
      }))}
      <g pointer-events="none">
        {oxygen && <><line class="bond" x1={ringP(1).x} y1={ringP(1).y} x2={mid(ringP(1), oxygen, 0.8).x} y2={mid(ringP(1), oxygen, 0.8).y} /><line class="bond" x1={ringP(2).x} y1={ringP(2).y} x2={mid(ringP(2), oxygen, 0.8).x} y2={mid(ringP(2), oxygen, 0.8).y} /><text class="group red" x={oxygen.x} y={oxygen.y + 5} text-anchor="middle">O</text></>}
        {items.map((i) => i.node)}
        {letters?.map((t, i) => (t && t !== 'C' ? <text key={i} class={`group letter${t === 'O' ? ' red' : ''}`} x={at[i].x} y={at[i].y + 5.5} text-anchor="middle">{t}</text> : null))}
        {!letters && POSITIONS.map((p) => { const o = ringP(p); const l = Math.hypot(o.x, o.y * 2.4) || 1; return <text key={`n${p}`} class="number" x={o.x * (1 - 15 / l)} y={o.y * (1 - 15 / l) + 4} text-anchor="middle">{p}</text>; })}
        {arrows?.({ ring: ringP, tip })}
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------- écran

/** Met la 3D dans la position du dessin. */
function sideView(v: Viewer, c: Conformer, animate: boolean): void {
  const t = c === 'A' ? TURN : -TURN;
  v.orient({ x: Math.cos(t), y: -Math.sin(t), z: 0 }, { x: Math.sin(t) * Math.sin(TILT), y: Math.cos(t) * Math.sin(TILT), z: Math.cos(TILT) }, animate);
}

/** Ramène le milieu de la molécule au centre de la vue. */
function centered(m: Built3D): Model3D {
  const span = (k: 'x' | 'y' | 'z') => { const v = m.atoms.map((a) => a[k]); return (Math.min(...v) + Math.max(...v)) / 2; };
  const [x, y, z] = [span('x'), span('y'), span('z')];
  return { atoms: m.atoms.map((a) => ({ ...a, x: a.x - x, y: a.y - y, z: a.z - z })), bonds: m.bonds, energy: null };
}

const share = (x: number) => percent(x > 0.999 ? `> ${num(99.9, 1)}` : x < 0.001 ? `< ${num(0.1, 1)}` : sig(x * 100, x > 0.9 ? 3 : 2));
const allH = new Set(POSITIONS.flatMap((p) => FACES.map((f) => `${p}${f}`)));

export function CyclohexaneSpace() {
  const v = chairView.value;
  return (
    <main class="workshop">
      <div class="subnav segments" role="group" aria-label={tr('Cyclohexane')}>
        {VIEWS.map(([k, name]) => <button key={k} aria-pressed={v === k} onClick={() => { chairView.value = k; if (k === 'epoxide') load(ring.value.filter((s) => s.at > 2 || (s.face !== epoxideFace.value && groupOf(s.group).carbon)).filter((s) => !groupOf(s.group).leaving)); }}>{tr(name)}</button>)}
      </div>
      <div class="work">{v === 'aldol' ? <Aldol /> : <RingLab v={v} />}</div>
    </main>
  );
}

/** Annuler reprend le groupe précédent ; remettre à zéro enlève tous les groupes. */
const ringTrail = { back: () => chairRing.undo(), reset: () => chairRing.commit([]), moved: computed(() => chairRing.value.value.length > 0 || chairRing.canUndo.value), still: computed(() => !chairRing.canUndo.value) };

function Palette({ v }: { v: 'chair' | 'e2' | 'sn2' | 'epoxide' }) {
  const keys = (Object.keys(GROUPS) as GroupKey[]).filter((k) => v !== 'epoxide' || !groupOf(k).leaving);
  const chip = (k: GroupKey) => <button key={k} class="chip" aria-pressed={brush.value === k} title={tr(groupOf(k).name)} onClick={() => (brush.value = k)}><Chem text={groupOf(k).label} /></button>;
  return (
    <div class="pane chooser">
      <h2>{tr('Choisis un groupe, puis touche une position')}</h2>
      <div class="chips" role="group" aria-label={tr('Groupes')}>
        {keys.filter((k) => !groupOf(k).rare).map(chip)}
        <button class="chip" aria-pressed={brush.value === null} title={tr('Remettre un hydrogène')} aria-label={tr('Remettre un hydrogène')} onClick={() => (brush.value = null)}><Icon name="eraser" size={17} /></button>
      </div>
      <details class="more-groups"><summary>{tr('Plus de groupes')}</summary><div class="chips" role="group" aria-label={tr('Plus de groupes')}>{keys.filter((k) => groupOf(k).rare).map(chip)}</div></details>
      <TrailBar trail={ringTrail} />
      <h2>{tr('Exemples')}</h2>
      <ul class="families">{EXAMPLES[v].map(([n, s]) => <li key={n}><button onClick={() => { if (v === 'epoxide') epoxideFace.value = 'up'; load(make(s)); }}>{tr(n)}</button></li>)}</ul>
      {v !== 'epoxide' && mol.value.atoms.length > 0 && <button class="secondary" onClick={fromDrawing}><Icon name="hexagon" size={16} />{tr('Prendre la molécule dessinée')}</button>}
    </div>
  );
}

function RingLab({ v }: { v: 'chair' | 'e2' | 'sn2' | 'epoxide' }) {
  const r = ring.value;
  const b = balanceOf(r);
  const put = (at: Position, face: Face) => {
    if (v === 'epoxide' && at < 3 && face === epoxideFace.value) return;
    const now = find(r, at, face);
    let next = place(r, at, face, now?.group === brush.value ? null : brush.value);
    // Un seul groupe partant à la fois.
    if (brush.value && groupOf(brush.value).leaving && !(now?.group === brush.value)) next = next.filter((s) => !groupOf(s.group).leaving || (s.at === at && s.face === face));
    chairRing.commit(next);
  };
  const e2 = v === 'e2' ? eliminate(r, base.value) : null;
  const sn2 = v === 'sn2' ? substitute(r, nucleophile.value) : null;
  const open = v === 'epoxide' ? openEpoxide(r, epoxideFace.value, nucleophile.value, medium.value) : null;
  const reactive: Conformer | null = e2?.conformer ?? sn2?.axialIn ?? null;

  const drawing = (c: Conformer) => {
    if (open) {
      // Chaque demi-chaise mène à une seule ouverture diaxiale.
      const o = open.openings.find((x) => x.diaxial === c)!;
      const f = epoxideFace.value;
      return (
        <Chair
          shape={ringShape(halfChair(c))} side={c} groups={r} epoxide={f} label={tr('Demi-chaise {c}', { c })} onPlace={put} hydrogens={showH.value ? allH : undefined}
          arrows={({ ring: at, tip }) => {
            const away = other(f);
            const t = tip(o.attacked, away, 1.75);
            const c1 = at(o.attacked);
            const ox = tip(o.attacked, f, 0.62);
            return open.major === null || open.major === o.attacked ? <g><text class="group nu" x={t.x} y={t.y + 5} text-anchor="middle">Nu⁻</text><Curly from={mid(t, c1, 0.22)} to={mid(t, c1, 0.86)} bend={14} /><Curly from={mid(c1, ox, 0.5)} to={mid(c1, tip(o.attacked, f, 1.3), 1)} bend={o.attacked === 1 ? -16 : 16} /></g> : null;
          }}
        />
      );
    }
    const x = leavingOf(r);
    const hot = new Set<string>();
    const hs = new Set<string>(showH.value ? allH : []);
    if (e2 && c === e2.conformer) for (const p of e2.paths) { hs.add(`${p.beta}${other(e2.leaving.face)}`); hot.add(`${p.beta}${other(e2.leaving.face)}`); }
    if (x && c === reactive) hot.add(`${x.at}${x.face}`);
    return (
      <Chair
        shape={chairShape(c)} side={c} groups={r} label={tr('Chaise {c}', { c })} onPlace={put} hydrogens={hs} hot={hot}
        arrows={({ ring: at, tip }) => {
          if (!x || c !== reactive) return null;
          const o = at(x.at);
          const leave = <Curly from={mid(o, tip(x.at, x.face), 0.5)} to={{ ...tip(x.at, x.face, 1.12), x: tip(x.at, x.face).x + 15 }} bend={x.face === 'up' ? 16 : -16} />;
          if (e2) {
            const beta = e2.major[0];
            if (!beta) return null;
            const f = other(x.face);
            const [c2, h] = [at(beta), tip(beta, f, 1.02)];
            const s = f === 'up' ? -1 : 1;
            const b0 = { x: h.x + 46, y: h.y + s * 6, depth: 0 };
            return <g><text class="group nu" x={b0.x + 4} y={b0.y + 5}>{base.value === 'small' ? 'EtO⁻' : 't-BuO⁻'}</text><Curly from={{ ...b0, x: b0.x }} to={{ x: h.x + 12, y: h.y + s * 6, depth: 0 }} bend={s * 10} /><Curly from={mid(c2, h, 0.55)} to={mid(c2, o, 0.42)} bend={(o.x > c2.x ? 1 : -1) * s * -16} />{leave}</g>;
          }
          if (sn2 && !sn2.obstacle) { const d = tip(x.at, x.face, 1); const far = { x: o.x - (d.x - o.x) * 1.25, y: o.y - (d.y - o.y) * 1.25, depth: 0 }; return <g><text class="group nu" x={far.x} y={far.y + (far.y > o.y ? 14 : -4)} text-anchor="middle">Nu⁻</text><Curly from={mid(far, o, 0.08)} to={mid(far, o, 0.84)} bend={12} />{leave}</g>; }
          return null;
        }}
      />
    );
  };

  const view = useRef<Viewer | null>(null);
  const face = (viewer: Viewer, animate: boolean) => sideView(viewer, conformer.peek(), animate);
  const kind = v === 'epoxide' ? 'epoxide' : 'chair';
  const scene = useComputed((): Scene3D => {
    const epoxy = chairView.value === 'epoxide';
    const shape = epoxy ? ringShape(halfChair(conformer.value)) : ringShape(pucker(theta.value));
    const model = ringModel(ring.value, shape, epoxy ? { epoxide: epoxideFace.value } : {});
    const x = leavingOf(ring.value);
    return { model: centered(model), key: chairView.value === 'epoxide' ? 'epoxide' : 'chair', marked: new Set(!epoxy && x ? [x.at - 1] : []) };
  });
  const flat = useMemo(() => ringMolecule(r, v === 'epoxide' ? { epoxide: epoxideFace.value } : {}), [r, v, epoxideFace.value]);
  const shares: Readonly<Record<Conformer, number | null>> = { A: b.share, B: b.share === null ? null : 1 - b.share };
  return (
    <div class="ringlab">
      <Palette v={v} />
      <div class="pane chairs">
        {(['A', 'B'] as const).map((c, k) => (
          <>
            {k === 1 && <button class="flip" aria-label={tr('Inverser la chaise')} title={tr('Inverser la chaise')} onClick={() => flipTo(conformer.value === 'A' ? 'B' : 'A')}><svg width="54" height="30" viewBox="0 0 54 30" aria-hidden="true"><path d="M4 10H50L41 3M50 20H4L13 27" /></svg></button>}
            <figure key={c} class={conformer.value === c ? 'now' : ''}>
              {drawing(c)}
              <figcaption>
                {v === 'epoxide' ? <Half c={c} open={open!} /> : (
                  <>
                    <strong>{!r.length ? '' : shares[c] === null ? '?' : share(shares[c])}</strong>
                    <span class="muted">{b[c].unknown ? tr('valeur A inconnue') : b[c].energy === 0 ? tr('aucun groupe axial') : tr('{e} kJ/mol en axial', { e: sig(b[c].energy, 3) })}</span>
                    {reactive === c && <span class="badge">{tr('chaise réactive')}</span>}
                  </>
                )}
                <button class="chip" aria-pressed={conformer.value === c} onClick={() => flipTo(c)}>{tr('Voir en 3D')}</button>
              </figcaption>
            </figure>
          </>
        ))}
      </div>
      <div class="pane solid3d">
        <Stage key={kind} scene={scene} label={tr('Vue 3D')} ready={(x) => { view.current = x; face(x, false); }} />
        <div class="bar3d">
          <button class="chip" onClick={() => { if (view.current) face(view.current, true); }}>{tr('De côté')}</button>
          <button class="chip" onClick={() => view.current?.orient({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })}>{tr('De dessus')}</button>
          {v !== 'epoxide' && <button class="chip" onClick={() => flipTo(conformer.value === 'A' ? 'B' : 'A')}>{tr('Inverser')}</button>}
        </div>
      </div>
      <div class="pane story">
        <div class="row"><label class="switch"><input type="checkbox" role="switch" checked={showH.value} onChange={(e) => (showH.value = e.currentTarget.checked)} />{tr('Hydrogènes')}</label>
          {v === 'epoxide' && <div class="segments" role="group" aria-label={tr('Face de l’époxyde')}>{FACES.map((f) => <button key={f} aria-pressed={epoxideFace.value === f} onClick={() => batch(() => { epoxideFace.value = f; chairRing.commit(r.filter((s) => s.at > 2 || s.face !== f)); })}>{tr(f === 'up' ? 'O dessus' : 'O dessous')}</button>)}</div>}
        </div>
        {v === 'chair' && <Energies r={r} />}
        {v === 'e2' && <Elimination r={r} />}
        {v === 'sn2' && <Substitution r={r} />}
        {v === 'epoxide' && <Opening r={r} />}
        {(v === 'chair' || v === 'epoxide') && <Product title={tr('Vu de dessus, à plat')} m={flat.mol} />}
      </div>
    </div>
  );
}

const nameOf = (s: { at: Position; group: AnyGroup }) => <><Chem text={groupOf(s.group).label} /> {tr('en {n}', { n: s.at })}</>;

function Product({ title, m, name }: { title: string; m: Molecule; name?: string }) {
  return (
    <div class="product-card">
      <h3>{title}</h3>
      <MiniMol molecule={m} label={title} labels={assignCip(m).labels} />
      <button class="secondary" onClick={() => openOnce(m, name ?? title)}><Icon name="hexagon" size={16} />{tr('Ouvrir dans Molécule')}</button>
    </div>
  );
}

function Energies({ r }: { r: Ring }) {
  const b = balanceOf(r);
  const c = conformer.value;
  const axial = r.filter((s) => isAxial(s.at, s.face, c));
  if (!r.length) return <p class="muted">{tr('Pose un premier groupe : l’application compare aussitôt les deux chaises.')}</p>;
  return (
    <div class="story-text">
      <h2>{tr('Chaise {c}, celle de la 3D', { c })}</h2>
      {axial.length === 0 && <p>{tr('Tous les groupes sont équatoriaux.')}</p>}
      <ul>
        {axial.map((s) => <li key={`${s.at}${s.face}`}><b>{nameOf(s)}</b> {tr('est axial : il touche les liaisons axiales en {a} et {b}, du même côté.', { a: step(s.at, 2), b: step(s.at, -2) })} {costOf(s.group)}</li>)}
        {b[c].clashes.map(([p, q]) => <li key={`${p.at}${q.at}`} class="clash"><b>{nameOf(p)}</b> {tr('et')} <b>{nameOf(q)}</b> {tr('sont axiaux face à face : cette chaise est presque absente.')}</li>)}
      </ul>
      {b.rough && <p class="muted">{tr('Des groupes sont voisins, sur le même carbone ou face à face : la somme des valeurs A n’est alors qu’un ordre de grandeur.')}</p>}
      {b.share === null && <p class="muted">{tr('Aucune valeur A publiée et vérifiée pour {g} : pas de pourcentage. La règle reste la même, un groupe préfère la position équatoriale.', { g: [...new Set(r.filter((s) => groupOf(s.group).a === null).map((s) => groupOf(s.group).label))].join(', ') })}</p>}
      {r.some((s) => groupOf(s.group).tree?.[0] === 'R') && <p class="muted">{tr('En 3D, la boule R remplace un groupe trop compliqué pour cet atelier.')}</p>}
      <p class="muted">{tr('Proportions à 25 °C d’après les valeurs A (Eliel et Wilen, 1994). L’inversion d’une chaise à l’autre demande environ 45 kJ/mol : elle est très rapide à température ambiante.')} <SourceLink of="aValues" />{r.some((s) => ['CF3', 'SH', 'NMe2'].includes(s.group)) && <>, <SourceLink of="aValuesMsu" /></>}</p>
    </div>
  );
}

/** Coût d'un groupe axial, avec l'origine de la valeur quand elle n'est pas mesurée. */
function costOf(k: AnyGroup): string {
  const { a, like } = groupOf(k);
  return a === null ? tr('Coût inconnu.') : like ? tr('Coût estimé : {e} kJ/mol, comme {g}, de même forme près du cycle.', { e: sig(a, 3), g: like }) : tr('Coût : {e} kJ/mol.', { e: sig(a, 3) });
}

const Cost = ({ cost }: { cost: number | null }) => (cost === null ? <p class="muted">{tr('Une valeur A manque : le coût de l’inversion n’est pas chiffré.')}</p> : cost > 0.05
  ? <p>{tr('Cette chaise n’est pas la plus stable : il faut d’abord payer environ {e} kJ/mol, la réaction est donc ralentie.', { e: sig(cost, 2) })}{cost > 15 && ` ${tr('Un groupe aussi encombrant bloque presque le cycle.')}`}</p>
  : <p>{tr('C’est la chaise la plus stable, ou l’égale de l’autre : la réaction démarre sans attendre d’inversion.')}</p>);
const Need = () => <p class="muted">{tr('Pose un groupe partant : Cl, Br, I ou OTs.')}</p>;

function Elimination({ r }: { r: Ring }) {
  const e = eliminate(r, base.value);
  if (!e) return <Need />;
  const rest = r.filter((s) => s !== e.leaving);
  return (
    <div class="story-text">
      <div class="segments" role="group" aria-label={tr('Base')}>{([['small', 'Base peu encombrée (EtO⁻)'], ['bulky', 'Base encombrée (t-BuO⁻)']] as const).map(([k, n]) => <button key={k} aria-pressed={base.value === k} onClick={() => (base.value = k)}>{tr(n)}</button>)}</div>
      <p>{tr('L’E2 demande que H et le groupe partant soient antipériplanaires. Sur un cyclohexane, ils doivent être tous deux axiaux : seule la chaise {c} convient.', { c: e.conformer })}</p>
      {e.paths.length === 0
        ? <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Aucun hydrogène voisin n’est axial à l’opposé du groupe partant : l’E2 anti est impossible.')}</p>
        : <>
          <Cost cost={e.cost} />
          {e.blocked.length > 0 && <p>{tr('Pas d’hydrogène en anti sur C{n} : cette voie est fermée.', { n: e.blocked.join(', C') })} {e.antiZaitsev && tr('L’alcène le plus substitué, attendu d’après Zaïtsev, ne se forme donc pas.')}</p>}
          {e.paths.length === 2 && e.major.length === 1 && <p>{base.value === 'small' ? tr('Les deux voies sont ouvertes : l’alcène le plus substitué domine (Zaïtsev).') : tr('Les deux voies sont ouvertes : la base encombrée arrache le H le plus dégagé (Hofmann).')}</p>}
          <div class="outcomes">{[...e.paths].sort((p, q) => Number(e.major.includes(q.beta)) - Number(e.major.includes(p.beta))).map((p) => <Product key={p.beta} title={e.paths.length === 1 ? tr('Seul alcène formé') : e.major.length === 2 ? tr('Alcène C{a}=C{b}', { a: e.leaving.at, b: p.beta }) : e.major.includes(p.beta) ? tr('Alcène majoritaire') : tr('Alcène minoritaire')} m={ringMolecule(rest, { alkene: [e.leaving.at, p.beta] }).mol} />)}</div>
        </>}
    </div>
  );
}

const NUCLEOPHILES: readonly GroupKey[] = ['N3', 'CN', 'I', 'SMe', 'OMe'];
const Nucleophile = () => (
  <div class="segments" role="group" aria-label={tr('Nucléophile')}>{NUCLEOPHILES.map((k) => <button key={k} aria-pressed={nucleophile.value === k} onClick={() => (nucleophile.value = k)}><Chem text={groupOf(k).label} />⁻</button>)}</div>
);

function Substitution({ r }: { r: Ring }) {
  const s = substitute(r, nucleophile.value);
  if (!s) return <Need />;
  return (
    <div class="story-text">
      <Nucleophile />
      {s.obstacle === 'tertiary' ? <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Le carbone porte déjà un autre groupe : il est tertiaire, la SN2 est impossible.')}</p>
        : <>
          <p>{tr('Le nucléophile arrive à l’opposé de la liaison C–X. Si X est axial, il s’approche par l’extérieur du cycle, côté dégagé ; si X est équatorial, les H axiaux de C{a} et C{b} gênent son approche.', { a: step(s.leaving.at, 2), b: step(s.leaving.at, -2) })}</p>
          <p>{tr('La chaise {c}, où X est axial, est donc la plus réactive.', { c: s.axialIn })}</p>
          <Cost cost={s.cost} />
          {s.obstacle === 'neopentyl' && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Un carbone voisin porte deux groupes, comme dans un néopentyle : la SN2 est très lente.')}</p>}
          <p>{tr('Le carbone est inversé : le nouveau groupe est sur la face opposée. Avec une base forte, l’E2 fait concurrence.')}</p>
          <div class="outcomes"><Product title={tr('Produit de SN2')} m={ringMolecule(s.product).mol} /></div>
        </>}
    </div>
  );
}

function Half({ c, open }: { c: Conformer; open: ReturnType<typeof openEpoxide> }) {
  const o = open.openings.find((x) => x.diaxial === c)!;
  return <><strong>{tr('attaque en C{n}', { n: o.attacked })}</strong><span class="muted">{o.energy === 0 ? tr('autres groupes équatoriaux') : tr('{e} kJ/mol en axial', { e: sig(o.energy, 3) })}</span>{open.major === o.attacked && <span class="badge">{tr('voie majoritaire')}</span>}</>;
}
function Opening({ r }: { r: Ring }) {
  const e = openEpoxide(r, epoxideFace.value, nucleophile.value, medium.value);
  const list = e.major ? [e.openings[e.major - 1]] : e.openings;
  return (
    <div class="story-text">
      <div class="row"><Nucleophile /><div class="segments" role="group" aria-label={tr('Milieu')}>{([['basic', 'Milieu basique'], ['acid', 'Milieu acide']] as const).map(([k, n]) => <button key={k} aria-pressed={medium.value === k} onClick={() => (medium.value = k)}>{tr(n)}</button>)}</div></div>
      <p>{tr('Le nucléophile attaque à l’opposé de l’oxygène : le produit est toujours trans.')}</p>
      <p>{e.reason === 'free' ? tr('En milieu basique, il choisit le carbone le moins encombré, C{n}.', { n: e.major! })
        : e.reason === 'substituted' ? tr('En milieu acide, l’époxyde protoné s’ouvre du côté du carbone le plus substitué, C{n}, qui supporte le mieux la charge positive.', { n: e.major! })
          : e.reason === 'chair' ? tr('Les deux carbones se valent : la chaise décide (Fürst-Plattner). L’attaque en C{n} mène directement à une chaise où Nu et OH sont diaxiaux, les autres groupes restant équatoriaux.', { n: e.major! })
            : tr('Les deux carbones se valent et aucun groupe ne bloque le cycle : les deux attaques donnent autant de produit.')}</p>
      <p class="muted">{tr('Le produit diaxial s’inverse ensuite en diéquatorial, sauf si un groupe encombrant bloque le cycle.')}</p>
      <div class="outcomes">{list.map((o) => <Product key={o.attacked} title={tr('Attaque en C{n}', { n: o.attacked })} m={ringMolecule(o.product).mol} />)}</div>
    </div>
  );
}

// ---------------------------------------------------------------- aldol

const RESIDUES: readonly GroupKey[] = ['CH3', 'C2H5', 'iPr', 'tBu', 'Ph'];
const partOf = (k: GroupKey): Tree | null => groupOf(k).tree;

function Aldol() {
  const ts = aldolTS(enolate.value, favoured.value);
  const parts = { aldehyde: partOf(aldehyde.value), alpha: partOf('CH3'), ketone: partOf(ketone.value) };
  const product = useMemo(() => aldolProduct(ts, parts), [enolate.value, favoured.value, aldehyde.value, ketone.value]);
  const view = useRef<Viewer | null>(null);
  const face = (v: Viewer, animate: boolean) => sideView(v, 'A', animate);
  const scene = useComputed((): Scene3D => ({
    model: centered(aldolModel(aldolTS(enolate.value, favoured.value), metal.value, { aldehyde: partOf(aldehyde.value), alpha: partOf('CH3'), ketone: partOf(ketone.value) })), key: 'aldol',
  }));
  const shape = chairShape('A');
  const choice = <T extends string>(label: string, s: { value: T }, list: ReadonlyArray<readonly [T, preact.ComponentChildren]>) => (
    <div class="field"><span>{label}</span><div class="segments" role="group" aria-label={label}>{list.map(([k, n]) => <button key={k} aria-pressed={s.value === k} onClick={() => (s.value = k)}>{n}</button>)}</div></div>
  );
  const drawTS = (eq: boolean) => {
    const t = aldolTS(enolate.value, eq);
    const eqFace = FACES.find((f) => !isAxial(3, f, 'A'))!;
    const groups: Ring = [{ at: 3, face: eqFace, group: ketone.value }, { at: 4, face: t.alpha.face, group: 'CH3' }, { at: 5, face: t.aldehyde.face, group: aldehyde.value }];
    return <Chair shape={shape} groups={groups} hydrogens={new Set([`4${other(t.alpha.face)}`, `5${other(t.aldehyde.face)}`])} letters={[metal.value === 'B' ? 'B' : 'Li', 'O', 'C', 'C', 'C', 'O']} partial={[4, 6]} double={[2, 3, 5]} label={eq ? tr('État de transition favorisé') : tr('État de transition défavorisé')} />;
  };
  return (
    <div class="ringlab aldol">
      <div class="pane chooser">
        {choice(tr('Énolate'), enolate, [['Z', 'Z'], ['E', 'E']])}
        {choice(tr('Métal'), metal, [['B', tr('bore')], ['Li', tr('lithium')]])}
        {choice(tr('R de l’aldéhyde'), aldehyde, RESIDUES.map((k) => [k, <Chem key={k} text={groupOf(k).label} />]))}
        {choice(tr('R′ de la cétone'), ketone, RESIDUES.map((k) => [k, <Chem key={k} text={groupOf(k).label} />]))}
        <p class="muted">{tr('Z ou E se lit ici entre l’oxygène lié au métal et le méthyle de la double liaison, quel que soit R′.')}</p>
        <h2>{tr('Obtenir l’énolate')}</h2>
        <ul class="recipes">
          <li>{tr('Cétone, 9-BBN-OTf et i-Pr₂NEt : Z')}</li>
          <li>{tr('Cétone, (c-C₆H₁₁)₂BCl et Et₃N : E')}</li>
          <li>{tr('Ester, LDA dans THF : E ; avec HMPA : Z')}</li>
          <li>{tr('Amide, LDA : Z')}</li>
        </ul>
      </div>
      <div class="pane chairs">
        {([true, false] as const).map((eq) => (
          <figure key={String(eq)} class={favoured.value === eq ? 'now' : ''}>
            {drawTS(eq)}
            <figcaption><strong>{eq ? tr('favorisé') : tr('défavorisé')}</strong><span class="muted">{eq ? tr('R équatorial') : tr('R axial')}</span><span class="badge">{aldolTS(enolate.value, eq).outcome}</span><button class="chip" aria-pressed={favoured.value === eq} onClick={() => (favoured.value = eq)}>{tr('Voir en 3D')}</button></figcaption>
          </figure>
        ))}
      </div>
      <div class="pane solid3d"><Stage scene={scene} label={tr('Vue 3D')} ready={(v) => { view.current = v; face(v, false); }} /><div class="bar3d"><button class="chip" onClick={() => { if (view.current) face(view.current, true); }}>{tr('De côté')}</button></div></div>
      <div class="pane story">
        <div class="story-text">
          <h2>{tr('Énolate {e}, aldol {o}', { e: enolate.value, o: ts.outcome })}</h2>
          <p>{enolate.value === 'Z' ? tr('Dans l’énolate Z, le méthyle est du même côté que l’oxygène : il est forcé en position axiale.') : tr('Dans l’énolate E, le méthyle est à l’opposé de l’oxygène : il est en position équatoriale.')}</p>
          <p>{favoured.value ? tr('L’aldéhyde place son groupe R en équatorial, loin de R′ et des ligands du métal : cet état de transition domine.') : tr('Ici R est axial : il se heurte à R′ et au ligand axial du métal, du même côté du cycle. Cette voie reste minoritaire.')}</p>
          <p class="muted">{metal.value === 'B' ? tr('Avec le bore, les liaisons B–O courtes resserrent la chaise : la sélectivité est en général meilleure.') : tr('Avec le lithium, la chaise est plus lâche : la sélectivité dépend beaucoup de la taille de R′.')}</p>
          <div class="outcomes"><Product title={tr('Aldol {o}, un énantiomère du racémique', { o: ts.outcome })} m={product} name={tr('Aldol {o}', { o: ts.outcome })} /></div>
        </div>
      </div>
    </div>
  );
}
