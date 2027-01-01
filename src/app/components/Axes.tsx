// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal, useComputed, useSignalEffect } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { assignCip, type Ref } from '../../core/cip';
import { condensedGroup } from '../../core/condensed';
import { type Graph, graphOf, type Molecule, updateBond } from '../../core/molecule';
import { cumulenes, isBiarylAxis, orthoCount } from '../../core/stereo';
import { minus } from '../../core/space';
import type { Viewer } from '../../view3d/viewer';
import { tr } from '../i18n';
import type { CipResult } from '../../core/cip';
import type { Model3D } from '../../worker/protocol';
import { type Async, chemWorker, cip, commit, model, withAxis } from '../state';
import { Study } from '../study';
import { Duel, RANKS } from './Duel';
import { halfWidth } from '../label';
import { Icon } from './Icon';
import { MiniMol } from './MiniMol';
import { StudyBar } from './StudyBar';
import { Stage, type Scene3D } from './Stage';

interface Axis { readonly type: 'allene' | 'biaryl'; readonly bond: number; readonly foci: readonly [number, number]; readonly path: readonly number[]; readonly crowd: number }

/** Allènes, et liaisons entre deux cycles plans. */
function axesOf(m: Molecule): Axis[] {
  const g = graphOf(m);
  return [
    ...cumulenes(g).filter((c) => c.path.length % 2 === 1).map((c): Axis => ({ type: 'allene', bond: c.bond, foci: [c.path[0], c.path[c.path.length - 1]], path: c.path, crowd: 0 })),
    ...m.bonds.flatMap((_, i) => (isBiarylAxis(g, i) ? [{ type: 'biaryl' as const, bond: i, foci: g.ends[i] as [number, number], path: g.ends[i], crowd: orthoCount(g, i) }] : [])),
  ];
}

const chosen = signal(0);
const step = signal(0);
const EXAMPLES: ReadonlyArray<readonly [string, string]> = [
  ['Penta-2,3-diène', 'CC=[C@]=CC'], ['BINOL', 'Oc1ccc2ccccc2c1c1c(O)ccc2ccccc12'], ['Acide 6,6′-dinitrodiphénique', 'OC(=O)c1cccc([N+](=O)[O-])c1c1c(C(=O)O)cccc1[N+](=O)[O-]'],
];

/** Échange coins pleins et hachurés aux deux bouts de l'axe. */
const invert = (m: Molecule, a: Axis): Molecule => {
  const ends = a.foci.map((i) => m.atoms[i].id);
  return m.bonds.filter((b) => ends.includes(b.a) && (b.stereo === 'up' || b.stereo === 'down')).reduce((x, b) => updateBond(x, b.id, { order: b.order, stereo: b.stereo === 'up' ? 'down' : 'up' }), m);
};
/** Nom d'un substituant ; un atome de cycle est nommé avec ce qu'il porte en ortho. */
function name(g: Graph, r: Ref, from: number): string {
  if (r.atom === null) return 'H';
  const i = g.atomIndex.get(r.atom)!;
  const inRing = g.neighbors[i].some((n) => n.atom === from && g.ringBond[n.bond]);
  if (!inRing) return condensedGroup(g, i, from);
  const own = g.neighbors[i].find((n) => n.atom !== from && !g.ringBond[n.bond] && g.mol.atoms[n.atom].el !== 'H');
  return own ? `C(${condensedGroup(g, own.atom, i)})` : g.implicitH[i] ? 'CH' : 'C';
}

export const axesStudy = new Study();
/** Classement et géométrie de l'exemple étudié ; ceux du dessin sont déjà calculés. */
const sample = signal<{ readonly cip: Async<CipResult>; readonly model: Async<Model3D> }>({ cip: { state: 'idle' }, model: { state: 'idle' } });
const cipNow = () => (axesStudy.own.value ? cip.value : sample.value.cip);
const modelNow = () => (axesStudy.own.value ? model.value : sample.value.model);
/** Change la molécule étudiée : le dessin lui-même, avec son historique, ou l'exemple. */
const alter = (m: Molecule): void => { if (axesStudy.own.value) commit(m); else axesStudy.adjust(m); };

export function Axes() {
  const m = axesStudy.molecule.value;
  useSignalEffect(() => {
    const x = axesStudy.molecule.value;
    if (axesStudy.own.value) return;
    let value: CipResult;
    try { value = assignCip(x); } catch (e) { sample.value = { cip: { state: 'error', message: (e as Error).message }, model: { state: 'idle' } }; return; }
    sample.value = { cip: { state: 'ok', mol: x, value }, model: { state: 'busy' } };
    const put = (r: Async<Model3D>) => { if (axesStudy.molecule.peek() === x) sample.value = { ...sample.peek(), model: r }; };
    chemWorker.call('model3d', x).then((v) => put({ state: 'ok', mol: x, value: v }), (e: Error) => put({ state: 'error', message: e.message }));
  });
  const g = graphOf(m);
  const list = axesOf(m);
  const a = list[Math.min(chosen.value, list.length - 1)];
  const label = assignCip(m).labels.find((l) => l.unit.kind === 'AX' && a && l.unit.bond === a.bond);
  const view = useRef<Viewer | null>(null);
  const scene = useComputed((): Scene3D | null => {
    const base = modelNow();
    const c = cipNow();
    const mm = axesStudy.molecule.value;
    if (base.state !== 'ok' || base.mol !== mm || c.state !== 'ok') return null;
    const axis = axesOf(mm)[Math.min(chosen.value, axesOf(mm).length - 1)];
    const l = c.value.labels.find((x) => x.unit.kind === 'AX' && axis && x.unit.bond === axis.bond);
    const at = (id: number) => base.value.atoms.findIndex((x) => x.id === id);
    const tags = l && l.unit.kind === 'AX' ? l.rankings.flatMap((r, k) => r.order.map((x, j) => {
      const focus = at(mm.atoms[(l.unit as { foci: readonly number[] }).foci[k]].id);
      const atom = x.atom !== null ? at(x.atom) : base.value.bonds.flatMap((b) => (b.a === focus ? [b.b] : b.b === focus ? [b.a] : [])).find((i) => base.value.atoms[i].el === 'H' && base.value.atoms[i].id === null) ?? -1;
      return { atom, text: RANKS[2 * k + j], cls: `rank rank-${RANKS[2 * k + j]}` };
    })).filter((t) => t.atom >= 0) : [];
    return { model: base.value, key: base.value, tags, marked: new Set(axis ? axis.path.map((i) => at(mm.atoms[i].id)) : []) };
  });
  const look = (animate = true) => {
    const s = scene.peek();
    if (!s || !view.current || !a) return;
    const at = (i: number) => s.model.atoms[s.model.atoms.findIndex((x) => x.id === m.atoms[i].id)];
    const [X, Y] = [at(a.foci[0]), at(a.foci[1])];
    const first = s.tags?.find((t) => t.text === 'a');
    const top = first ? s.model.atoms[first.atom] : at(g.neighbors[a.foci[0]].find((n) => n.atom !== a.path[1])!.atom);
    const axis = minus(Y, X);
    const up = minus(top, X);
    view.current.orient({ x: axis.y * up.z - axis.z * up.y, y: axis.z * up.x - axis.x * up.z, z: axis.x * up.y - axis.y * up.x }, up, animate);
  };

  if (!a) return (
    <div class="empty-state">
      <h2>{tr('Axes chiraux')}</h2>
      <p>{tr('Un allène ou deux cycles reliés par une liaison bloquée peuvent être chiraux sans aucun centre stéréogénique. La molécule dessinée n’a pas d’axe de ce type.')}</p>
      <div class="actions">{EXAMPLES.map(([n, s]) => <button key={n} class="secondary" onClick={() => { chosen.value = 0; void axesStudy.example(s, tr(n)); }}>{tr(n)}</button>)}</div>
      <StudyBar study={axesStudy} />
    </div>
  );

  const R = 60;
  const subs = label?.rankings.flatMap((r, k) => r.order.map((x) => ({ text: name(g, x, a.foci[k]) }))) ?? [];
  const cw = label?.descriptor.endsWith('R') || label?.descriptor.endsWith('r');
  const half = halfWidth(170, R + 43, subs.map((x) => x.text));
  // a en haut, b en bas ; c est placé pour que a, b, c tournent dans le sens du descripteur.
  const spots = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: cw ? -1 : 1, y: 0 }, { x: cw ? 1 : -1, y: 0 }];
  const helix = ({ aR: 'M', aS: 'P', ar: 'm', as: 'p' } as Readonly<Record<string, string>>)[label?.descriptor ?? ''] ?? '';
  const pairs = label?.rankings.flatMap((r, k) => r.comparisons.map((c) => ({ c, pair: 2 * k, center: m.atoms[a.foci[k]].el }))) ?? [];
  return (
    <div class="axes">
      <div class="side-column">
        <div class="pane">
          <h2>{tr('Axe étudié')}</h2>
          <MiniMol
            molecule={m} label={tr('Choisis un axe')} bonds={list.map((x) => x.bond)} bond={a.bond} onBond={(i) => { chosen.value = list.findIndex((x) => x.bond === i); step.value = 0; }} labels={assignCip(m).labels}
            bondName={(i) => tr(list.find((x) => x.bond === i)?.type === 'allene' ? 'Allène' : 'Liaison entre deux cycles')} marked={new Set(a.path)}
          />
          <StudyBar study={axesStudy} />
        </div>
        <div class="pane solid3d">
          <Stage scene={scene} label={tr('Vue 3D')} idle={tr('Calcul de la géométrie…')} ready={(v) => { view.current = v; look(false); }} />
          <div class="bar3d"><button class="chip" onClick={() => look()}>{tr('Dans l’axe')}</button></div>
        </div>
      </div>
      <div class="pane axis-board">
        {label ? (
          <>
            <div class="verdict">
              <strong class={`tag-${label.descriptor}`}>{label.descriptor}</strong>
              <p>{tr('Vus le long de l’axe, a, b puis c tournent dans le sens {s}. Même axe en notation hélicoïdale : {h}.', { s: tr(cw ? 'horaire' : 'antihoraire'), h: helix })}</p>
              <button class="secondary" onClick={() => alter(invert(m, a))}><Icon name="flip-horizontal-2" size={17} />{tr('Inverser l’axe')}</button>
            </div>
            <svg class="proj axis-view" viewBox={`${-half} -118 ${2 * half} 236`} role="img" aria-label={tr('Vue dans l’axe')}>
              <line class="far" x1={-R} y1="0" x2={R} y2="0" /><circle class="rim" r="26" /><line class="fore-bond" x1="0" y1={-R} x2="0" y2={R} /><circle class="hub" r="5" />
              {spots.map((p, k) => subs[k] && (
                <g key={k}>
                  <g class={`mark rank rank-${RANKS[k]}`} transform={`translate(${p.x * (R + 13)} ${p.y * (R + 13)})`}><circle r="8.5" /><text y="4.500">{RANKS[k]}</text></g>
                  <text class={`group${k > 1 ? ' far-text' : ''}`} x={p.x * (R + 27) + (p.y ? 16 : 0)} y={p.y * (R + 13) + 5} text-anchor={p.x < 0 ? 'end' : 'start'}>{subs[k].text.split(/(\d+)/).map((q, i) => (i % 2 ? <tspan key={i} dy="4" font-size="0.72em">{q}</tspan> : <tspan key={i} dy={i ? -4 : 0}>{q}</tspan>))}</text>
                </g>
              ))}
              <path class="turning" d={cw ? 'M10 -41A42 42 0 1 1 -41 -8' : 'M-10 -41A42 42 0 1 0 41 -8'} /><path class="turning head" d={cw ? 'M-47 2L-41 -9L-33 1' : 'M47 2L41 -9L33 1'} />
            </svg>
            <p class="muted">{tr('En trait plein, l’extrémité proche de l’observateur (a, b) ; en trait gris, l’extrémité éloignée (c, d).')}</p>
            {pairs.length > 0 && (
              <>
                <div class="pairs" role="group" aria-label={tr('Couples comparés')}>
                  {pairs.map((p, i) => <button key={i} aria-pressed={step.value % pairs.length === i} onClick={() => (step.value = i)}><span class={`rank rank-${RANKS[p.pair]}`}>{RANKS[p.pair]}</span><b>&gt;</b><span class={`rank rank-${RANKS[p.pair + 1]}`}>{RANKS[p.pair + 1]}</span></button>)}
                </div>
                <Duel {...pairs[step.value % pairs.length]} />
              </>
            )}
          </>
        ) : a.type === 'allene' ? (
          <Undefined text={tr('Le relief de cet allène n’est pas dessiné, ou une extrémité porte deux groupes identiques.')} act={() => alter(withAxis(m, a.bond, a.foci))} button={tr('Fixer le relief')} />
        ) : (
          <Undefined
            text={a.crowd >= 3 ? tr('{n} positions ortho sur 4 sont encombrées : la rotation est sans doute bloquée à température ambiante.', { n: a.crowd })
              : a.crowd === 2 ? tr('2 positions ortho sur 4 sont encombrées : le blocage dépend de la taille des groupes et de la température.')
                : tr('Moins de deux positions ortho sont encombrées : cet axe tourne librement, il n’est pas chiral à température ambiante.')}
            act={() => alter(withAxis(m, a.bond, a.foci))} button={tr('Considérer l’axe comme bloqué')}
          />
        )}
      </div>
    </div>
  );
}

function Undefined({ text, act, button }: { text: string; act: () => void; button: string }) {
  const a = cipNow();
  // Un coin a été posé sans créer de stéréochimie : les deux groupes d'un bout sont identiques.
  const useless = a.state === 'ok' && a.value.notStereogenic.some((u) => u.kind === 'AX');
  return (
    <div class="empty-state">
      <p>{text}</p>
      {useless && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Cet axe a un relief, mais une extrémité porte deux groupes identiques : il n’est pas chiral.')}</p>}
      {!useless && <div class="actions"><button class="primary" onClick={act}>{button}</button></div>}
    </div>
  );
}
