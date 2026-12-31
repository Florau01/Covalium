// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { remember } from '../spaces';
import { batch, computed, signal, useComputed } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { type Shape3D, SHAPES } from '../../core/shapes';
import { cross, dot, length, minus, scale, unit, type V3, v3 } from '../../core/space';
import {
  apply, type Element3D, findSymmetry, formalChi, type Found, GROUPS, groupNamed, irrepOf, type M3, matrixOf, type Op, opOf, type Orbital, ORBITALS, orbitalValue, partners, PHI, type PointGroup, progress, RARE_GROUPS, represent, rotationsIn,
} from '../../core/symmetry';
import { frameFor, type Frame } from '../../core/represent';
import type { Decor, Viewer } from '../../view3d/viewer';
import type { Model3D } from '../../worker/protocol';
import { colon, lang, semicolon, tr, trMessage } from '../i18n';
import { dark, mol, model, title } from '../state';
import { Icon } from './Icon';
import { Reduce, Vibrations } from './Representations';
import { Stage, type Scene3D } from './Stage';
import { SourceLink, SubNav } from './SubNav';

const VIEWS = [['elements', 'Éléments de symétrie'], ['tree', 'Trouver le groupe'], ['tables', 'Tables et orbitales'], ['reduce', 'Réduire et combiner'], ['vibrations', 'Vibrations et orbitales adaptées']] as const;
export const symmetryView = signal<(typeof VIEWS)[number][0]>('elements');
remember('symmetry', { get: () => symmetryView.value, set: (v) => { symmetryView.value = v as typeof symmetryView.value; } });

/** Forme étudiée : indice dans la liste, ou la molécule du dessin. */
const picked = signal<number | 'drawing'>(SHAPES.findIndex((s) => s.formula === 'NH3'));
const tolerance = signal(0.15);
const chosen = signal<{ label: string; index: number } | null>(null);
/** Avancement de l'animation d'une opération, de 0 à 1. */
const time = signal(0);
let frame = 0;
let hold: ReturnType<typeof setTimeout> | undefined;
/** Joue l'opération, montre le résultat, puis revient au départ. */
function play(): void {
  cancelAnimationFrame(frame);
  clearTimeout(hold);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) time.value = 1;
  else {
    const t0 = performance.now();
    const go = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / 1500));
      time.value = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      if (t < 1) frame = requestAnimationFrame(go);
      else hold = setTimeout(() => (time.value = 0), 2200);
    };
    frame = requestAnimationFrame(go);
    return;
  }
  hold = setTimeout(() => (time.value = 0), 2200);
}
const stop = () => { cancelAnimationFrame(frame); clearTimeout(hold); time.value = 0; };

interface Subject { readonly name: string; readonly atoms: Shape3D['atoms']; readonly bonds: Shape3D['bonds']; readonly found: Found; readonly key: unknown; readonly tolerance?: number }
const subject = computed((): Subject | null => {
  const make = (name: string, atoms: Shape3D['atoms'], bonds: Shape3D['bonds'], tol: number, key: unknown): Subject => {
    const found = findSymmetry(atoms, tol);
    return { name, atoms: atoms.map((a) => ({ el: a.el, ...minus(a, found.center) })), bonds, found, key, tolerance: tol };
  };
  if (picked.value !== 'drawing') { const s = SHAPES[picked.value]; return make(s.name, s.atoms, s.bonds, 0.1, s); }
  const m = model.value;
  return m.state === 'ok' && m.mol === mol.value && m.value.atoms.length <= 90 ? make('', m.value.atoms, m.value.bonds, tolerance.value, m.value) : null;
});

// ---------------------------------------------------------------- repère x, y, z

/** Repère de la table de caractères, et plans montrés ; éteint au départ. */
const showFrame = signal(false);
const PLANES = ['xy', 'xz', 'yz'] as const;
type PlaneName = (typeof PLANES)[number];
const shownPlanes = signal<ReadonlySet<PlaneName>>(new Set());
/** Axe perpendiculaire à chaque plan. */
const NORMAL = { xy: 'z', xz: 'y', yz: 'x' } as const;
const frame3d = computed((): Frame | null => {
  const s = showFrame.value ? subject.value : null;
  if (!s) return null;
  const g = groupNamed(s.found.group);
  const f = g && frameFor(s.atoms, g, s.tolerance ?? 0.1);
  if (f) return { ...f, center: v3(0, 0, 0) };
  // Groupe sans table : z suit l'axe principal, x et y sont quelconques.
  const z = s.found.principal?.axis ?? v3(0, 0, 1);
  const x = unit(cross(Math.abs(z.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0), z));
  return { x, y: cross(z, x), z, center: v3(0, 0, 0) };
});
/** Plans du repère à dessiner, dans une couleur que les plans de symétrie n'ont pas. */
export const framePlanes = (f: { readonly x: V3; readonly y: V3; readonly z: V3 }): NonNullable<Decor['planes']> => PLANES.filter((p) => shownPlanes.value.has(p)).map((p) => ({ normal: f[NORMAL[p]], color: dark.value ? '#8fd6b0' : '#2e7d5b', faint: true }));
/** Ajoute au décor les trois axes, leurs lettres et les plans choisis. Ils ne bougent pas pendant une opération. */
function withFrame(d: Decor, size: number): Decor {
  const f = frame3d.value;
  if (!f) return d;
  const names = ['x', 'y', 'z'] as const;
  return { ...d, axes: [...(d.axes ?? []), ...names.map((n) => ({ dir: f[n], color: COLORS().x, thin: true }))], planes: [...(d.planes ?? []), ...framePlanes(f)], labels: names.map((n) => ({ text: n, at: scale(f[n], size * 1.08) })) };
}
/** « (xz) » si ce plan de symétrie est aussi un plan du repère affiché. */
const planeIn = (e: Element3D): string => { const f = frame3d.value; const p = f && e.kind === 'σ' && PLANES.find((n) => Math.abs(dot(f[NORMAL[n]], e.axis)) > 0.999); return p ? `(${p})` : ''; };
export const PlaneChips = () => <div class="chips" role="group" aria-label={tr('Plans du repère')}>{PLANES.map((p) => <button key={p} class="chip" aria-pressed={shownPlanes.value.has(p)} onClick={() => { const next = new Set(shownPlanes.value); if (!next.delete(p)) next.add(p); shownPlanes.value = next; }}>{tr('Plan {p}', { p })}</button>)}</div>;
function FrameSwitch({ s }: { s: Subject }) {
  const g = groupNamed(s.found.group);
  const why = s.found.group === 'C2v' ? 'z suit l’axe C2 et x est perpendiculaire au plan de la molécule : l’eau est dans le plan yz, comme Mulliken l’a recommandé. Échanger x et y échange B1 et B2.'
    : s.found.group === 'Cs' ? 'Pas d’axe de rotation : z est perpendiculaire au plan de symétrie.'
    : !s.found.principal ? 'Pas d’axe principal : ce repère est un choix commode, rien ne l’impose.'
    : /^[TOI]/.test(s.found.group) ? 'Groupe cubique : x, y et z suivent trois axes équivalents.'
    : g ? 'z suit l’axe principal. C’est le repère de la table de caractères du groupe.' : 'z suit l’axe principal ; x et y sont un choix commode.';
  return (
    <div class="frame-choice">
      <label class="switch"><input type="checkbox" role="switch" checked={showFrame.value} onChange={(x) => (showFrame.value = x.currentTarget.checked)} />{tr('Repère xyz')}</label>
      {showFrame.value && <><PlaneChips /><p class="muted">{tr(why)} {s.found.group === 'C2v' && <SourceLink of="waterPlane" />}</p></>}
    </div>
  );
}

/** Ce que dit la 3D quand elle est vide : le calcul est en cours, ou il est impossible. */
export const waiting = (drawing: boolean): string => (drawing && model.value.state === 'error' ? trMessage(model.value.message) : tr('Calcul de la géométrie…'));
const COLORS = () => (dark.value ? { C: '#ff9070', S: '#e5c04a', plane: '#8db4f2', center: '#f08dc0', x: '#8fa3ab' } : { C: '#c8401b', S: '#8a6a00', plane: '#1c4fa0', center: '#b01b6c', x: '#8a9aa1' });
const reach = (s: Subject) => Math.max(1.4, ...s.atoms.map(length)) * 1.15 + 0.5;

function decorOf(list: readonly Element3D[], size: number): Decor {
  const c = COLORS();
  return {
    size, axes: list.filter((e) => e.kind === 'C' || e.kind === 'S').map((e) => ({ dir: e.axis, color: e.kind === 'C' ? c.C : c.S })),
    planes: [...list.filter((e) => e.kind === 'σ').map((e) => ({ normal: e.axis, color: c.plane })), ...list.filter((e) => e.kind === 'S').map((e) => ({ normal: e.axis, color: c.S }))],
    ...(list.some((e) => e.kind === 'i') ? { center: c.center } : {}),
  };
}
const moved = (s: Subject, m: M3): Model3D => ({ atoms: s.atoms.map((a, i) => ({ el: a.el, ...apply(m, a), id: i })), bonds: s.bonds, energy: null });
/** Regarde la molécule de trois quarts, l'axe principal vers le haut. */
export function pose(v: Viewer, up: V3, animate: boolean): void {
  const side = unit(Math.abs(up.z) > 0.95 ? v3(0.8, -0.6, 0) : cross(up, v3(0, 0, 1)));
  const front = cross(side, up);
  const t = (22 * Math.PI) / 180;
  const y = { x: up.x * Math.cos(t) - front.x * Math.sin(t), y: up.y * Math.cos(t) - front.y * Math.sin(t), z: up.z * Math.cos(t) - front.z * Math.sin(t) };
  v.orient(side, y, animate);
}
/** Écrit C3v, D∞h ou S4 avec son indice. */
export const GroupName = ({ name }: { name: string }) => { const m = /^([CDSOTI])(.*)$/.exec(name); return m && m[2] ? <span class="group-name">{m[1]}<sub>{m[2]}</sub></span> : <span class="group-name">{name}</span>; };
/** Représentation irréductible, avec ses indices : A₁g, E′, Σu⁺. */
export const IrrepName = ({ name }: { name: string }) => { const m = /^(.)([^⁺⁻′″'"]*)(.*)$/.exec(name)!; return <span class="irrep">{m[1]}{m[2] && <sub>{m[2]}</sub>}{m[3]}</span>; };
/** Texte SVG où « _x » écrit x en indice. */
const Sub = ({ text }: { text: string }) => <>{text.split(/_(\w+)/).map((p, i) => (i % 2 ? <tspan key={i} dy="4" font-size="11">{p}</tspan> : p && <tspan key={i} dy={i ? -4 : 0}>{p}</tspan>))}</>;
export const Label = ({ text }: { text: string }) => <>{text.split(/(?<=[CS])(\d+|∞)|(?<=σ)([hvd])/).filter((x) => x !== undefined).map((p, i, all) => (i > 0 && /[CSσ]$/.test(all[i - 1]) && /^(\d+|∞|[hvd])$/.test(p) ? <sub key={i}>{p}</sub> : p))}</>;

export function SymmetrySpace() {
  const v = symmetryView.value;
  useEffect(() => { stop(); chosen.value = null; }, [v]);
  return (
    <main class="workshop">
      <SubNav label="Symétrie" views={VIEWS} shown={3} view={symmetryView} />
      <div class="work">{v === 'elements' ? <Elements /> : v === 'tree' ? <Tree /> : v === 'tables' ? <Tables /> : v === 'reduce' ? <Reduce /> : <Vibrations />}</div>
    </main>
  );
}

// ---------------------------------------------------------------- éléments

/** Sur un petit écran la liste est sous la 3D : on y remonte après un choix. */
export const showStage = () => requestAnimationFrame(() => document.querySelector('.work .solid3d')?.scrollIntoView({ block: 'nearest' }));

function Shapes({ hide }: { hide?: boolean }) {
  const pick = (i: number | 'drawing') => { batch(() => { stop(); chosen.value = null; picked.value = i; }); showStage(); };
  return (
    <ul class="families shapes">
      {mol.value.atoms.length > 0 && <li><button aria-pressed={picked.value === 'drawing'} onClick={() => pick('drawing')}>{tr('Ma molécule dessinée')}</button></li>}
      {SHAPES.map((s, i) => <li key={s.name}><button aria-pressed={picked.value === i} onClick={() => pick(i)}>{tr(s.name)}{!hide && <span><GroupName name={s.group} /></span>}</button></li>)}
    </ul>
  );
}

/** Regroupe les éléments portant la même étiquette. */
function families(f: Found): { label: string; list: Element3D[] }[] {
  const out: { label: string; list: Element3D[] }[] = [];
  for (const e of f.elements) { const x = out.find((o) => o.label === e.label); if (x) x.list.push(e); else out.push({ label: e.label, list: [e] }); }
  return out;
}
function meaning(e: Element3D, axis: boolean): string {
  switch (e.kind) {
    case 'C': return e.n === 0 ? tr('Rotation d’un angle quelconque autour de l’axe de la molécule.') : tr('Rotation de {a}° autour de l’axe.', { a: Math.round(360 / e.n) });
    case 'S': return e.n === 0 ? tr('Rotation d’un angle quelconque, puis réflexion dans le plan perpendiculaire.') : tr('Rotation de {a}°, puis réflexion dans le plan perpendiculaire à l’axe.', { a: Math.round(360 / e.n) });
    case 'σ': return !axis ? tr('Réflexion dans un plan.') : e.label === 'σh' ? tr('Réflexion dans le plan perpendiculaire à l’axe principal.') : e.label === 'σd' ? tr('Réflexion dans un plan qui contient l’axe principal et passe entre les axes C2 ou les liaisons.') : tr('Réflexion dans un plan qui contient l’axe principal.');
    case 'i': return tr('Chaque point passe de l’autre côté du centre, à la même distance.');
  }
}

const showAll = signal(false);

function SymmetryStage() {
  const view = useRef<Viewer | null>(null);
  const scene = useComputed((): Scene3D | null => {
    const s = subject.value;
    if (!s) return null;
    const list = families(s.found);
    const pick = chosen.value;
    const e = pick ? list.find((x) => x.label === pick.label)?.list[pick.index] : undefined;
    const m = e ? progress(e.op, time.value) : progress({ kind: 'E' }, 0);
    const size = reach(s);
    // Les numéros suivent les atomes : on voit lesquels ont échangé leur place.
    const heavy = s.atoms.length <= 24;
    const tags = heavy ? s.atoms.flatMap((a, i) => (length(a) > 0.2 ? [{ atom: i, text: String(i + 1), cls: 'atom-number' }] : [])) : [];
    return { model: moved(s, m), key: s.key, tags, decor: withFrame(decorOf(e ? [e] : showAll.value ? s.found.elements.filter((x) => x.kind !== 'S') : [], size), size), radius: size };
  });
  return <Stage scene={scene} label={tr('Vue 3D')} idle={waiting(picked.value === 'drawing')} ready={(v) => { view.current = v; const s = subject.peek(); pose(v, s?.found.principal?.axis ?? v3(0, 0, 1), false); }} />;
}
function Elements() {
  const s = subject.value;
  const list = s ? families(s.found) : [];
  const pick = chosen.value;
  const current = list.find((x) => x.label === pick?.label);
  const e = current?.list[pick!.index];
  const known = s && groupNamed(s.found.group);
  return (
    <div class="symlab">
      <div class="pane chooser"><h2>{tr('Molécules')}</h2><Shapes /></div>
      <div class="pane solid3d"><SymmetryStage /></div>
      <div class="pane story">
        {s && (
          <>
            <div class="verdict"><strong class="big-group"><GroupName name={s.found.group} /></strong><p>{picked.value === 'drawing' ? title.value : tr(s.name)}<br /><span class="muted">{known && !known.linear ? tr('{n} opérations', { n: known.order }) : s.found.linear ? tr('une infinité d’opérations') : ''}</span></p></div>
            {picked.value === 'drawing' && (
              <label class="field"><span>{tr('Tolérance : {t} Å', { t: tolerance.value.toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.') })}</span><input type="range" min="0.05" max="0.6" step="0.05" value={tolerance.value} onInput={(x) => (tolerance.value = Number(x.currentTarget.value))} /><small class="muted">{tr('Groupe de la conformation affichée. Une géométrie calculée n’est jamais parfaite : augmente la tolérance si un élément attendu manque.')}</small></label>
            )}
            <h2>{tr('Touche un élément pour voir l’opération')}</h2>
            {list.length === 0 && <p class="muted">{tr('Aucun élément de symétrie en dehors de l’identité.')}</p>}
            <div class="ops" role="group" aria-label={tr('Éléments de symétrie')}>
              {list.map((x) => (
                <button key={x.label} class={`op op-${x.list[0].kind === 'σ' ? 'plane' : x.list[0].kind}`} aria-pressed={pick?.label === x.label} onClick={() => { chosen.value = { label: x.label, index: pick?.label === x.label ? (pick.index + 1) % x.list.length : 0 }; play(); }}>
                  {x.list.length > 1 && `${x.list.length} `}<Label text={x.label} />
                </button>
              ))}
            </div>
            {e && (
              <div class="story-text">
                <p><b><Label text={e.label} />{planeIn(e)}</b>{current!.list.length > 1 && ` (${pick!.index + 1}/${current!.list.length})`}{colon()}{meaning(e, s.found.principal !== null && s.found.principal !== undefined)}</p>
                <div class="row"><button class="secondary" onClick={play}><Icon name="rotate-cw" size={17} />{tr('Rejouer')}</button><button class="secondary" onClick={() => { stop(); chosen.value = null; }}>{tr('Fermer')}</button></div>
                <p class="muted">{tr('Les numéros suivent les atomes. À la fin, la molécule est superposable à elle-même : seuls des atomes identiques ont échangé leur place.')}</p>
              </div>
            )}
            {!e && list.length > 0 && <label class="switch"><input type="checkbox" role="switch" checked={showAll.value} onChange={(x) => (showAll.value = x.currentTarget.checked)} />{tr('Montrer tous les axes et tous les plans')}</label>}
            <FrameSwitch s={s} />
            {known && <button class="secondary" onClick={() => batch(() => { stop(); chosen.value = null; tableGroup.value = known.name; symmetryView.value = 'tables'; })}>{tr('Table de caractères de')} <GroupName name={known.name} /></button>}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- arbre de décision

type NodeId = 'linear' | 'iLinear' | 'cubic' | 'cubicOrder' | 'axis' | 'plane' | 'iLow' | 'c2' | 'hD' | 'dD' | 'hC' | 'vC' | 's2n';
interface Question { readonly x: number; readonly y: number; readonly short: string; readonly text: string; readonly next: Readonly<Record<string, NodeId | string>> }
const TREE: Readonly<Record<NodeId, Question>> = {
  linear: { x: 60, y: 190, short: 'Linéaire ?', text: 'La molécule est-elle linéaire ?', next: { yes: 'iLinear', no: 'cubic' } },
  iLinear: { x: 215, y: 50, short: 'Centre i ?', text: 'A-t-elle un centre d’inversion ?', next: { yes: '=D∞h', no: '=C∞v' } },
  cubic: { x: 215, y: 240, short: '2 axes C_n, n ≥ 3 ?', text: 'A-t-elle au moins deux axes d’ordre 3 ou plus, de directions différentes ?', next: { yes: 'cubicOrder', no: 'axis' } },
  cubicOrder: { x: 385, y: 130, short: 'Ordre maximal ?', text: 'Quel est l’ordre le plus élevé parmi ces axes ?', next: { 3: '=Td', 4: '=Oh', 5: '=Ih' } },
  axis: { x: 385, y: 300, short: 'Un axe C_n ?', text: 'A-t-elle au moins un axe de rotation ?', next: { yes: 'c2', no: 'plane' } },
  plane: { x: 540, y: 400, short: 'Un plan σ ?', text: 'A-t-elle un plan de symétrie ?', next: { yes: '=Cs', no: 'iLow' } },
  iLow: { x: 700, y: 430, short: 'Centre i ?', text: 'A-t-elle un centre d’inversion ?', next: { yes: '=Ci', no: '=C1' } },
  c2: { x: 540, y: 245, short: 'n C_2 ⊥ C_n ?', text: 'Y a-t-il n axes C2 perpendiculaires à l’axe principal ?', next: { yes: 'hD', no: 'hC' } },
  hD: { x: 700, y: 165, short: 'Plan σ_h ?', text: 'Y a-t-il un plan perpendiculaire à l’axe principal ?', next: { yes: '=Dnh', no: 'dD' } },
  dD: { x: 860, y: 205, short: 'n plans σ_d ?', text: 'Y a-t-il n plans contenant l’axe principal ?', next: { yes: '=Dnd', no: '=Dn' } },
  hC: { x: 700, y: 310, short: 'Plan σ_h ?', text: 'Y a-t-il un plan perpendiculaire à l’axe principal ?', next: { yes: '=Cnh', no: 'vC' } },
  vC: { x: 860, y: 325, short: 'n plans σ_v ?', text: 'Y a-t-il n plans contenant l’axe principal ?', next: { yes: '=Cnv', no: 's2n' } },
  s2n: { x: 1010, y: 375, short: 'Axe S_2n ?', text: 'L’axe principal est-il aussi un axe S d’ordre double ?', next: { yes: '=S2n', no: '=Cn' } },
};
const LEAVES: Readonly<Record<string, readonly [number, number]>> = {
  '=D∞h': [365, 25], '=C∞v': [365, 75], '=Td': [535, 85], '=Oh': [535, 130], '=Ih': [535, 175], '=Cs': [700, 375], '=Ci': [860, 410], '=C1': [860, 450], '=Dnh': [860, 135], '=Dnd': [1010, 180], '=Dn': [1010, 230], '=Cnh': [860, 280], '=Cnv': [1010, 300], '=S2n': [1155, 350], '=Cn': [1155, 400],
};
/** Bonne réponse à une question, et éléments qui la justifient. */
function answerOf(id: NodeId, f: Found): { key: string; proof: Element3D[] } {
  const has = (t: (e: Element3D) => boolean) => f.elements.filter(t);
  const yes = (list: Element3D[]) => ({ key: list.length ? 'yes' : 'no', proof: list });
  const p = f.principal;
  const n = p?.n ?? 0;
  const parallel = (e: Element3D) => !!p && Math.abs(dot(e.axis, p.axis)) > 0.999;
  const across = (e: Element3D) => !!p && Math.abs(dot(e.axis, p.axis)) < 0.05;
  const high = has((e) => e.kind === 'C' && e.n > 2);
  const enough = (list: Element3D[]) => (list.length >= n ? yes(list) : { key: 'no', proof: list });
  switch (id) {
    case 'linear': return { key: f.linear ? 'yes' : 'no', proof: f.linear ? has((e) => e.kind === 'C' && e.n === 0) : [] };
    case 'iLinear': case 'iLow': return yes(has((e) => e.kind === 'i'));
    case 'cubic': return high.length > 1 ? yes(high) : { key: 'no', proof: high };
    case 'cubicOrder': { const top = Math.max(...high.map((e) => e.n)); return { key: String(top), proof: high.filter((e) => e.n === top) }; }
    case 'axis': return yes(has((e) => e.kind === 'C'));
    case 'plane': return yes(has((e) => e.kind === 'σ'));
    case 'c2': return enough(has((e) => e.kind === 'C' && e.n === 2 && across(e)));
    case 'hD': case 'hC': return yes(has((e) => e.kind === 'σ' && parallel(e)));
    case 'dD': case 'vC': return enough(has((e) => e.kind === 'σ' && across(e)));
    case 's2n': return yes(has((e) => e.kind === 'S' && e.n === 2 * n && parallel(e)));
  }
}
const route = signal<readonly { id: NodeId; answer: string }[]>([]);
const mistake = signal<{ id: NodeId; said: string } | null>(null);
const proof = signal<readonly Element3D[]>([]);

function Tree() {
  const s = subject.value;
  useEffect(() => { batch(() => { route.value = []; mistake.value = null; proof.value = []; }); }, [picked.value]);
  const last = route.value.at(-1);
  const at: NodeId | string = last ? TREE[last.id].next[last.answer] : 'linear';
  const done = at.startsWith('=');
  const view = useRef<Viewer | null>(null);
  const scene = useComputed((): Scene3D | null => {
    const x = subject.value;
    return x ? { model: moved(x, progress({ kind: 'E' }, 0)), key: x.key, decor: withFrame(decorOf(proof.value, reach(x)), reach(x)), radius: reach(x) } : null;
  });
  const reply = (key: string) => {
    if (!s || done) return;
    const id = at as NodeId;
    const right = answerOf(id, s.found);
    batch(() => {
      proof.value = right.proof;
      if (right.key === key) { mistake.value = null; route.value = [...route.value, { id, answer: key }]; } else mistake.value = { id, said: key };
    });
  };
  const restart = () => batch(() => { route.value = []; mistake.value = null; proof.value = []; });
  const seen = new Map(route.value.map((r) => [r.id, r.answer]));
  const word = (k: string) => (k === 'yes' ? tr('oui') : k === 'no' ? tr('non') : `C${k}`);
  const pos = (id: string): readonly [number, number] => (id.startsWith('=') ? LEAVES[id] : [TREE[id as NodeId].x, TREE[id as NodeId].y]);
  const right = mistake.value && s ? answerOf(mistake.value.id, s.found) : null;
  return (
    <div class="treelab">
      <div class="pane chooser"><h2>{tr('Molécules')}</h2><button class="secondary" onClick={() => { let i = picked.value; while (i === picked.value) i = Math.floor(Math.random() * SHAPES.length); picked.value = i; }}>{tr('Au hasard')}</button><Shapes hide /></div>
      <div class="pane tree-pane">
        <div class="tree-scroll">
          <svg class="tree" viewBox="-8 0 1200 475" role="img" aria-label={tr('Arbre de décision')}>
            {(Object.keys(TREE) as NodeId[]).flatMap((id) => Object.entries(TREE[id].next).map(([k, to]) => {
              const [[x1, y1], [x2, y2]] = [pos(id), pos(to)];
              const on = seen.get(id) === k;
              return <g key={id + k} class={on ? 'edge on' : 'edge'}><path d={`M${x1 + 62} ${y1}C${x1 + 100} ${y1} ${x2 - 95} ${y2} ${x2 - (to.startsWith('=') ? 30 : 62)} ${y2}`} /><text x={(x1 + 62 + x2 - (to.startsWith('=') ? 30 : 62)) / 2} y={y1 + (y2 - y1) * 0.5 - 5} text-anchor="middle">{word(k)}</text></g>;
            }))}
            {(Object.keys(TREE) as NodeId[]).map((id) => <g key={id} class={`question${at === id ? ' now' : seen.has(id) ? ' on' : ''}`} transform={`translate(${TREE[id].x} ${TREE[id].y})`}><rect x="-62" y="-17" width="124" height="34" rx="5" /><text y="5" text-anchor="middle"><Sub text={tr(TREE[id].short)} /></text></g>)}
            {Object.entries(LEAVES).map(([id, [x, y]]) => <g key={id} class={`leaf${at === id ? ' now' : ''}`} transform={`translate(${x} ${y})`}><rect x="-30" y="-16" width="60" height="32" rx="16" /><text y="5" text-anchor="middle">{id[1]}<tspan dy="4" font-size="12">{id.slice(2)}</tspan></text></g>)}
          </svg>
        </div>
      </div>
      <div class="pane solid3d"><Stage scene={scene} label={tr('Vue 3D')} idle={waiting(picked.value === 'drawing')} ready={(v) => { view.current = v; pose(v, subject.peek()?.found.principal?.axis ?? v3(0, 0, 1), false); }} /></div>
      <div class="pane story" role="status">
        {s && <FrameSwitch s={s} />}
        {!s ? null : done ? (
          <div class="story-text"><div class="verdict"><strong class="big-group"><GroupName name={s.found.group} /></strong><p>{tr('C’est le groupe ponctuel de cette molécule.')}{s.found.principal && s.found.principal.n > 0 && /[CDS]n|2n/.test(at) && ` ${tr('Son axe principal est d’ordre n = {n}.', { n: s.found.principal.n })}`}</p></div>
            <div class="row"><button class="secondary" onClick={restart}>{tr('Recommencer')}</button><button class="secondary" onClick={() => batch(() => { stop(); chosen.value = null; symmetryView.value = 'elements'; })}>{tr('Voir ses éléments')}</button></div></div>
        ) : (
          <div class="story-text">
            <h2>{tr(TREE[at as NodeId].text)}</h2>
            <div class="row big-answers">{Object.keys(TREE[at as NodeId].next).map((k) => <button key={k} class="secondary" onClick={() => reply(k)}>{k === 'yes' ? tr('Oui') : k === 'no' ? tr('Non') : `C${k}`}</button>)}</div>
            {right && <p class="warn"><Icon name="triangle-alert" size={16} />{right.proof.length ? right.key === 'no' ? tr('Non : regarde sur la 3D, il n’y en a que {n}.', { n: right.proof.length }) : tr('Regarde sur la 3D : ils sont dessinés. La bonne réponse est « {r} ».', { r: word(right.key) }) : tr('Non : aucune opération de ce genre ne laisse la molécule inchangée.')}</p>}
            {!right && proof.value.length > 0 && <p class="muted">{tr('Exact. Les éléments trouvés sont dessinés sur la 3D.')}</p>}
            {route.value.length > 0 && <button class="secondary" onClick={() => batch(() => { route.value = route.value.slice(0, -1); mistake.value = null; proof.value = []; })}><Icon name="undo-2" size={16} />{tr('Question précédente')}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- tables de caractères et orbitales

export const tableGroup = signal('C3v');
const orbital = signal<Orbital>('px');
const column = signal(1);
const member = signal(0);
const withMolecule = signal(true);

const NAMES: Readonly<Record<Orbital, readonly [string, string, string?]>> = { s: ['s', ''], px: ['p', 'x'], py: ['p', 'y'], pz: ['p', 'z'], dz2: ['d', 'z', '2'], 'dx2-y2': ['d', 'x²−y²'], dxy: ['d', 'xy'], dxz: ['d', 'xz'], dyz: ['d', 'yz'] };
const Orb = ({ o }: { o: Orbital }) => <span class="orb">{NAMES[o][0]}<sub>{NAMES[o][1]}{NAMES[o][2] && '²'}</sub></span>;
/** Coefficient exact quand il est usuel. */
export function exact(x: number): string {
  const s = x < -1e-9 ? '−' : '';
  const a = Math.abs(x);
  if (Math.abs(a - Math.round(a)) < 1e-6) return Math.round(a) ? s + Math.round(a) : '0';
  const known: readonly [number, string][] = [ [0.5, '1/2'], [Math.sqrt(3) / 2, '√3/2'], [Math.SQRT1_2, '√2/2'], [1 / 3, '1/3'], [2 / 3, '2/3'], [0.25, '1/4'], [0.75, '3/4'], [Math.sqrt(3) / 4, '√3/4'], [Math.SQRT2, '√2'], [Math.sqrt(3), '√3']];
  const k = known.find(([v]) => Math.abs(v - a) < 1e-6);
  return k ? s + k[1] : s + a.toFixed(3).replace('.', lang.value === 'fr' ? ',' : '.');
}
export const chiText = (g: PointGroup, r: number, c: number): string => formalChi(g, r, c) ?? exact(g.irreps[r].chi[c]);

/** Fonctions portées par chaque représentation, réunies quand le groupe les mélange. */
export function basis(g: PointGroup): Map<string, { linear: string[]; quadratic: string[] }> {
  const out = new Map(g.irreps.map((r) => [r.name, { linear: [] as string[], quadratic: [] as string[] }]));
  const FN: Readonly<Record<Orbital, string>> = { s: 'x²+y²+z²', px: 'x', py: 'y', pz: 'z', dz2: 'z²', 'dx2-y2': 'x²−y²', dxy: 'xy', dxz: 'xz', dyz: 'yz' };
  const done = new Set<Orbital>();
  for (const o of ORBITALS) {
    if (done.has(o)) continue;
    const set = partners(g, o);
    set.forEach((x) => done.add(x));
    const r = irrepOf(g, set);
    if (!r) continue;
    const text = set.map((x) => FN[x]).join(', ');
    out.get(r.name)![o.startsWith('p') ? 'linear' : 'quadratic'].push(set.length > 1 ? `(${text})` : text);
  }
  for (const { set, irrep } of rotationsIn(g)) if (irrep) out.get(irrep.name)!.linear.push(set.length > 1 ? `(${set.join(', ')})` : set[0]);
  return out;
}
export const Fn = ({ list }: { list: readonly string[] }) => <>{list.join(semicolon()).split(/(?<=R)([xyz])/).map((t, i) => (i % 2 ? <sub key={i}>{t}</sub> : t))}</>;
/** Nom lisible d'une opération particulière d'une classe. */
function describe(op: Op): string {
  const o = opOf(matrixOf(op));
  if (o.kind === 'E') return tr('identité');
  if (o.kind === 'i') return tr('inversion');
  // L'angle est compté autour de la direction positive de l'axe : on distingue ainsi C3 de C3².
  if (o.kind === 'σ') return tr('réflexion');
  const lead = [o.axis.z, o.axis.y, o.axis.x].find((x) => Math.abs(x) > 1e-6) ?? 1;
  const deg = Math.round(o.deg);
  return `${lead < 0 && deg !== 180 ? '−' : ''}${deg}°`;
}

function Tables() {
  const g = groupNamed(tableGroup.value)!;
  const col = Math.min(column.value, g.classes.length - 1);
  const cls = g.classes[col];
  const op = cls.ops[Math.min(member.value, cls.ops.length - 1)];
  const set = useMemo(() => partners(g, orbital.value), [g, orbital.value]);
  const irrep = irrepOf(g, set);
  const functions = useMemo(() => basis(g), [g]);
  const m = represent(op, set);
  const j = set.indexOf(orbital.value);
  const image = set.map((o, i) => ({ o, k: m[i][j] })).filter((t) => Math.abs(t.k) > 1e-9);
  const sample = SHAPES.find((s) => s.group === g.name);
  const view = useRef<Viewer | null>(null);
  const scene = useComputed((): Scene3D => {
    const gg = groupNamed(tableGroup.value)!;
    const cc = gg.classes[Math.min(column.value, gg.classes.length - 1)];
    const oo = cc.ops[Math.min(member.value, cc.ops.length - 1)];
    const t = progress(oo, time.value);
    const shape = withMolecule.value ? SHAPES.find((s) => s.group === gg.name) : undefined;
    const f = shape && findSymmetry(shape.atoms, 0.1);
    const s: Subject | null = shape && f ? { name: shape.name, atoms: shape.atoms.map((a) => ({ el: a.el, ...minus(a, f.center) })), bonds: shape.bonds, found: f, key: shape } : null;
    const size = s ? reach(s) : 2.6;
    const k = COLORS();
    const o = opOf(matrixOf(oo));
    const own: Element3D[] = o.kind === 'E' ? [] : o.kind === 'i' ? [{ kind: 'i', n: 1, axis: v3(0, 0, 1), label: 'i', op: o }] : [{ kind: o.kind, n: 2, axis: o.axis, label: '', op: o }];
    const d = decorOf(own, size);
    const value = orbital.value;
    const colors: readonly [string, string] = dark.value ? ['#6fa0ef', '#f08dc0'] : ['#2f66c4', '#c8347f'];
    return {
      model: s ? moved(s, t) : { atoms: [], bonds: [], energy: null }, key: `${gg.name}${withMolecule.value}`, radius: size + 0.3,
      decor: {
        ...d, planes: [...(d.planes ?? []), ...framePlanes({ x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1) })], axes: [...(d.axes ?? []), ...[v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)].map((dir) => ({ dir, color: k.x, thin: true }))], labels: (['x', 'y', 'z'] as const).map((n, i) => ({ text: n, at: scale([v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)][i], size * 1.08) })),
        orbital: { key: `${value}${size.toFixed(2)}${dark.value}`, value: (x) => orbitalValue(value, x), size: size * (value === 's' ? 0.42 : 0.72), colors, matrix: t },
      },
    };
  });
  const run = (c: number, i = 0) => { batch(() => { column.value = c; member.value = i; }); play(); };
  const groupChip = (x: PointGroup) => <button key={x.name} class="chip" aria-pressed={x.name === g.name} onClick={() => batch(() => { stop(); tableGroup.value = x.name; column.value = Math.min(1, x.classes.length - 1); member.value = 0; })}><GroupName name={x.name} /></button>;
  const selectOrbital = (o: Orbital) => { stop(); orbital.value = o; };
  return (
    <div class="tablelab">
      <div class="pane table-pane">
        <div class="chips" role="group" aria-label={tr('Groupe ponctuel')}>{GROUPS.map(groupChip)}</div>
        <details class="rare" open={RARE_GROUPS.includes(g)}><summary>{tr('Autres groupes')}<span class="count">{RARE_GROUPS.length}</span></summary><div class="chips" role="group" aria-label={tr('Autres groupes')}>{RARE_GROUPS.map(groupChip)}</div></details>
        <div class="wide-scroll">
          <table class="chars">
            <thead><tr><th><GroupName name={g.name} /></th>{g.classes.map((c, k) => <th key={c.label}><button aria-pressed={k === col} title={tr('Jouer cette opération')} onClick={() => run(k)}><Label text={c.label} /></button></th>)}<th>{tr('fonctions')}</th><th /></tr></thead>
            <tbody>
              {g.irreps.map((r, i) => (
                <tr key={r.name} class={r === irrep ? 'on' : ''}>
                  <th><IrrepName name={r.name} /></th>{r.chi.map((_, k) => <td key={k} class={k === col && r === irrep ? 'hit' : k === col ? 'col' : ''}>{chiText(g, i, k)}</td>)}
                  <td class="fn"><Fn list={functions.get(r.name)!.linear} /></td><td class="fn"><Fn list={functions.get(r.name)!.quadratic} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {g.irreps.some((r) => r.pair) && <p class="muted">{tr('La ligne E réunit deux représentations complexes conjuguées : ses caractères sont leurs sommes.')}</p>}
        {g.linear && <p class="muted">{tr('φ est un angle quelconque ; l’animation le montre à {a}°.', { a: PHI })}</p>}
      </div>
      <div class="pane solid3d"><Stage scene={scene} label={tr('Orbitale en 3D')} ready={(v) => { view.current = v; pose(v, v3(0, 0, 1), false); }} />
        <div class="bar3d">{sample && <button class="chip" aria-pressed={withMolecule.value} onClick={() => (withMolecule.value = !withMolecule.value)}>{tr(sample.name)}</button>}</div>
      </div>
      <div class="pane story">
        <h2>{tr('Orbitale')}</h2>
        <div class="chips" role="group" aria-label={tr('Orbitale')}>{ORBITALS.map((o) => <button key={o} class="chip" aria-pressed={orbital.value === o} onClick={() => selectOrbital(o)}><Orb o={o} /></button>)}</div>
        <div class="story-text" role="status">
          <p class="result"><Label text={cls.label.replace(/^\d+ /, '')} />{op.kind !== 'E' && op.kind !== 'i' && <span class="muted"> ({describe(op)}{cls.ops.length > 1 && `, ${Math.min(member.value, cls.ops.length - 1) + 1}/${cls.ops.length}`})</span>} : <Orb o={orbital.value} /> → {image.map((t, i) => <span key={t.o}>{i > 0 ? (t.k > 0 ? ' + ' : ' − ') : t.k < 0 ? '−' : ''}{Math.abs(Math.abs(t.k) - 1) > 1e-6 && `${exact(Math.abs(t.k))} `}<Orb o={t.o} /></span>)}</p>
          <div class="row"><button class="secondary" onClick={play}><Icon name="rotate-cw" size={17} />{tr('Jouer l’opération')}</button>{cls.ops.length > 1 && <button class="secondary" onClick={() => run(col, (member.value + 1) % cls.ops.length)}>{tr('Autre opération de la classe')}</button>}</div>
          <p>{set.length === 1 ? tr('Cette orbitale n’est mélangée à aucune autre : chaque opération la multiplie par +1 ou −1.') : tr('Les opérations du groupe mélangent ces orbitales : il faut les traiter ensemble.')}</p>
          <div class="matrix-line">
            <table class="matrix" aria-label={tr('Matrice de l’opération')}><tbody>{m.map((row, i) => <tr key={set[i]}><th><Orb o={set[i]} /></th>{row.map((x, k) => <td key={k} class={i === k ? 'diag' : k === j ? 'col' : ''}>{exact(x)}</td>)}</tr>)}</tbody></table>
            <p>{tr('Trace')}{colon()}<b>{exact(m.reduce((t, r, i) => t + r[i], 0))}</b>{irrep && <>. {tr('C’est le caractère de')} <b><IrrepName name={irrep.name} /></b> {tr('pour cette classe.')}</>}</p>
          </div>
        </div>
        <details><summary>{tr('Plans du repère')}</summary><PlaneChips /></details>
      </div>
    </div>
  );
}
