// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { applyArrows, type Arrow, describe, exposeH, follows, freeElectrons, landing, LINKS, type LinkKind, MAX_ARROWS, MAX_STEP_ATOMS, MAX_STEPS, type Mechanism, parseMechanism, type Remark, type Step, stepOf } from '../../core/mechanism';
import { written } from '../../core/generic';
import { type Atom, EMPTY, addAtom, addBond, graphOf, merge, type Molecule, moveAtoms, subset } from '../../core/molecule';
import { smilesError } from '../../core/smiles';
import { type Hit, hitTest, type Point } from '../../draw/geometry';
import { dash, dots } from '../../draw/arrows';
import { centerOf, fragmentOf, rotate, turnOver } from '../../draw/edit';
import { fragments, lineUp, mechanismSvg, settle, stepScene } from '../../draw/mechanism';
import { addOrbital, aimOrbital, dropOrbital, onAtom } from '../../draw/orbitals';
import { BOND, buildScene, DARK, hydrogenAngles, LABEL_FONT, LIGHT, toModel, toScreen } from '../../draw/scene';
import type { Pair } from '../../core/atoms';
import { plain } from '../../core/library';
import { say as both } from '../atoms';
import { colon, tr } from '../i18n';
import { chemWorker, dark, editStep, finishStep, mechanism, mol, notify, setSetting, settings, space, stepEdit } from '../state';
import { Contacts } from '../contacts';
import { grabs } from '../gestures';
import { extras } from '../spaces';
import { shapeNodes } from './Canvas';
import { useAway } from './GroupMenu';
import { Icon } from './Icon';
import { Repair } from './Repair';
import type { IconName } from '../icons';
import { brush, held, orbitalAt, OrbitalBar, OrbitalHalo, OrbitalPicker, pointAngle } from './Orbitals';

/** Départ d'une flèche en attente de sa cible, et flèche choisie. */
const picked = signal<{ readonly step: number; readonly from: readonly number[] } | null>(null);
const chosen = signal<{ readonly step: number; readonly id: number } | null>(null);
/** Ce que fait un geste sur le dessin : tracer une flèche, déplacer une molécule ou poser une orbitale. */
type Mode = 'pair' | 'single' | 'move' | 'orbital';
const mode = signal<Mode>('pair');
const drawing = () => mode.value === 'pair' || mode.value === 'single';
/** Molécule choisie pour être déplacée, désignée par l'un de ses atomes. */
const grabbed = signal<{ readonly step: number; readonly atom: number } | null>(null);
/** Départ choisi dans une étape, s'il existe encore : une annulation a pu effacer ses atomes. */
const fromOf = (k: number, s: Step): readonly number[] | null => {
  const p = picked.value;
  const g = graphOf(s.mol);
  return p?.step === k && p.from.every((id) => g.atomIndex.has(id)) ? p.from : null;
};
const reset = () => { picked.value = null; chosen.value = null; grabbed.value = null; held.value = null; };

const now = () => mechanism.value.value;
const change = (k: number, patch: Partial<Step>, key = '') => mechanism.commit({ steps: now().steps.map((s, i) => (i === k ? { ...s, ...patch } : s)) }, key && `${key}${k}`);
const changeArrow = (k: number, id: number, patch: Partial<Arrow>, key = '') => change(k, { arrows: now().steps[k].arrows.map((a) => (a.id === id ? { ...a, ...patch } : a)) }, key);
const say = (r: Remark) => tr(r.text, r.vars);

/** Touches de l'espace : Suppr retire la flèche choisie, Échap abandonne. */
function mechanismKey(k: string): boolean {
  const c = chosen.value;
  if ((k === 'delete' || k === 'backspace') && c) { change(c.step, { arrows: now().steps[c.step].arrows.filter((a) => a.id !== c.id) }); chosen.value = null; return true; }
  const h = held.value;
  if ((k === 'delete' || k === 'backspace') && h && h.step !== null && now().steps[h.step]) { change(h.step, { mol: dropOrbital(now().steps[h.step].mol, h.id) }); held.value = null; return true; }
  if (k === 'escape' && (c || h || picked.value || grabbed.value)) { reset(); return true; }
  return false;
}

extras.mechanism = {
  key: (e) => mechanismKey(e.key.toLowerCase()),
  draw: (o) => mechanismSvg(mechanism.value.value, { color: o.color ? LIGHT : null, terminal: false, overlap: settings.value.overlap, points: settings.value.points, pairs: settings.value.pairs, background: o.transparent ? null : '#ffffff', titles: o.titles, accent: o.color ? '#b01b6c' : '#000000' }),
};

type Example = { readonly name: Pair; readonly steps: Mechanism['steps']; readonly titles: readonly Pair[] };
interface Raw { readonly kind: Pair; readonly list: readonly { readonly name: Pair; readonly steps: readonly { readonly title: Pair }[] }[] }
const examples = signal<readonly { readonly kind: Pair; readonly list: readonly Example[] }[] | null>(null);
let loading: Promise<void> | null = null;
const loadExamples = () => (loading ??= import('../../data/mecanismes.json').then((m) => {
  examples.value = (m.default as unknown as readonly Raw[]).map((k) => ({ kind: k.kind, list: k.list.map((x) => ({ name: x.name, titles: x.steps.map((s) => s.title), steps: parseMechanism({ steps: x.steps.map((s) => ({ ...s, title: '' })) }).steps })) }));
}).catch(() => { loading = null; notify('Les exemples n’ont pas pu être chargés', 'error'); }));
function open(x: Example | undefined): void {
  if (!x) return;
  reset();
  mechanism.commit({ steps: x.steps.map((s, i) => ({ ...s, title: both(x.titles[i]) })) });
}
/** Ouvre un exemple d'après son nom français, depuis un autre espace. */
export async function showExample(name: string): Promise<void> {
  await loadExamples();
  const x = examples.value?.flatMap((k) => k.list).find((e) => e.name[0] === name);
  if (!x) return;
  open(x);
  space.value = 'mechanism';
}
function fromDrawing(): void {
  const m = mol.value;
  if (m.atoms.length > MAX_STEP_ATOMS) return notify('Dessin trop grand pour un mécanisme : 200 atomes au maximum', 'error');
  reset();
  mechanism.commit({ steps: [stepOf(lineUp(m))] });
}

const MODES: readonly (readonly [Mode, string, string])[] = [
  ['pair', 'Doublet', 'Déplace un doublet d’électrons'], ['single', 'Un électron', 'Hameçon : déplace un seul électron, pour les radicaux'],
  ['move', 'Déplacer', 'Déplacer et tourner les molécules'], ['orbital', 'Orbitales', 'Dessiner des orbitales et leur recouvrement'],
];
/** Recherche d'un mécanisme usuel, toujours à portée. */
function Finder() {
  const on = useSignal(false);
  const host = useRef<HTMLDivElement>(null);
  useAway(host, on.value, () => { on.value = false; });
  return (
    <div class="finder-pop" ref={host}>
      <button class="secondary" aria-expanded={on.value} onClick={() => (on.value = !on.value)}><Icon name="search" size={17} />{tr('Chercher un mécanisme')}</button>
      {on.value && <div class="pop"><Catalogue done={() => { on.value = false; }} focus /></div>}
    </div>
  );
}

export function MechanismSpace() {
  // Revenir ici referme l'étape ouverte dans l'éditeur, en gardant les changements.
  useEffect(() => { void loadExamples(); if (stepEdit.value) finishStep(true); return reset; }, []);
  const { steps } = now();
  if (!steps.length) return <main class="workshop"><div class="work"><Start /></div></main>;
  return (
    <main class="workshop">
      <div class="mech-bar">
        <div class="segments modes" role="group" aria-label={tr('Outil')}>
          {MODES.map(([m, label, title]) => <button key={m} aria-pressed={mode.value === m} title={tr(title)} onClick={() => { if (mode.value !== m && !(drawing() && (m === 'pair' || m === 'single'))) reset(); mode.value = m; }}>{tr(label)}</button>)}
        </div>
        <div class="segments" role="group" aria-label={tr('Doublets non liants')}>
          <span>{tr('Doublets non liants')}</span>
          <button aria-pressed={settings.value.pairs && !settings.value.points} title={tr('Un tiret par doublet')} onClick={() => { setSetting('pairs', true); setSetting('points', false); }}>{tr('Tirets')}</button>
          <button aria-pressed={settings.value.pairs && settings.value.points} title={tr('Deux points par doublet')} onClick={() => { setSetting('pairs', true); setSetting('points', true); }}>{tr('Points')}</button>
          <button aria-pressed={!settings.value.pairs} title={tr('Seuls les doublets qui servent à une flèche restent visibles')} onClick={() => setSetting('pairs', false)}>{tr('Masqués')}</button>
        </div>
        <span class="grow" />
        <Finder />
        <button class="secondary" onClick={() => { reset(); mechanism.commit({ steps: [] }); }}><Icon name="file-plus" size={17} />{tr('Nouveau')}</button>
        {mode.value === 'orbital' && <div class="orbital-strip"><OrbitalPicker on={brush.value} pick={(k) => { brush.value = k; held.value = null; }} /></div>}
      </div>
      <div class="work">
        <div class="steps">
          {steps.map((s, k) => <div class="step-pair" key={k}><StepCard s={s} k={k} last={k === steps.length - 1} next={steps[k + 1]} />{k < steps.length - 1 && <Bridge s={s} k={k} />}</div>)}
        </div>
      </div>
    </main>
  );
}

function Start() {
  const empty = !mol.value.atoms.length;
  return (
    <div class="mech-start">
      <section class="pane form">
        <h2>{tr('Écrire un mécanisme')}</h2>
        <ol>
          <li>{tr('Dessine les réactifs dans Molécule, côte à côte sur la même feuille.')}</li>
          <li>{tr('Ici, touche un doublet ou une liaison, puis sa cible : la flèche se trace.')}</li>
          <li>{tr('L’étape suivante se calcule à partir de tes flèches, charges comprises.')}</li>
        </ol>
        <div class="row">
          <button class="primary" disabled={empty} onClick={fromDrawing}><Icon name="spline" size={18} />{tr('Partir de mon dessin')}</button>
          {empty && <button class="secondary" onClick={() => (space.value = 'molecule')}><Icon name="pencil" size={17} />{tr('Aller dessiner')}</button>}
        </div>
        <p class="muted">{tr('L’outil compte les électrons et vérifie les règles de valence. Il ne dit pas si une réaction a vraiment lieu.')}</p>
      </section>
      <Catalogue />
    </div>
  );
}

/** Thèmes dépliés : tout est replié au départ, pour ne montrer que dix lignes. */
const unfolded = signal<ReadonlySet<string>>(new Set());
/** Exemples rangés par thème, avec une recherche qui ignore les accents. */
function Catalogue({ done, focus }: { done?: () => void; focus?: boolean }) {
  const query = useSignal('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus) input.current?.focus(); }, []);
  const all = examples.value;
  const words = plain(query.value).split(/\s+/).filter(Boolean);
  const shown = all?.map((k) => ({ ...k, list: k.list.filter((x) => { const t = plain([...x.name, ...k.kind].join(' ')); return words.every((w) => t.includes(w)); }) })).filter((k) => k.list.length);
  const count = all?.reduce((n, k) => n + k.list.length, 0) ?? 0;
  return (
    <section class="pane form cata">
      <div class="catalogue-head"><h2>{tr('Exemples')}{count > 0 && <span class="count">{count}</span>}</h2><label class="find"><Icon name="search" size={17} /><input ref={input} type="search" value={query.value} maxLength={60} placeholder={tr('Chercher un mécanisme')} aria-label={tr('Chercher un mécanisme')} onInput={(e) => (query.value = e.currentTarget.value)} /></label></div>
      {!shown ? <p class="muted">{tr('Chargement des données…')}</p> : !shown.length ? <p class="muted">{tr('Aucun mécanisme ne correspond.')}</p>
        : shown.map((k) => <details key={k.kind[0]} open={words.length > 0 || unfolded.value.has(k.kind[0])} onToggle={(e) => { if (words.length) return; const next = new Set(unfolded.value); if (e.currentTarget.open) next.add(k.kind[0]); else next.delete(k.kind[0]); if (next.size !== unfolded.value.size) unfolded.value = next; }}><summary><h3>{both(k.kind)}</h3><span class="count">{k.list.length}</span></summary><div class="mech-list">{k.list.map((x) => <button key={x.name[0]} class="secondary" onClick={() => { open(x); done?.(); }}>{both(x.name)}</button>)}</div></details>)}
    </section>
  );
}

const LINK_TEXT: Readonly<Record<LinkKind, readonly [string, string]>> = { forward: ['→', 'Réaction'], equilibrium: ['⇌', 'Équilibre'], resonance: ['↔', 'Mésomérie'] };
function Bridge({ s, k }: { s: Step; k: number }) {
  return (
    <div class="bridge">
      <input value={s.over} maxLength={120} placeholder={tr('Conditions')} aria-label={tr('Conditions de l’étape {n}', { n: k + 1 })} onInput={(e) => change(k, { over: e.currentTarget.value }, 'over')} />
      <div class="segments" role="group" aria-label={tr('Flèche de réaction après l’étape {n}', { n: k + 1 })}>
        {LINKS.map((l) => <button key={l} aria-pressed={s.link === l} title={tr(LINK_TEXT[l][1])} aria-label={tr(LINK_TEXT[l][1])} onClick={() => change(k, { link: l })}>{LINK_TEXT[l][0]}</button>)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- une étape

const SPECIES: readonly (readonly [string, string])[] = [['H₂O', 'O'], ['HO⁻', '[OH-]'], ['H₃O⁺', '[OH3+]'], ['H⁺', '[H+]'], ['NH₃', 'N'], ['CH₃OH', 'CO'], ['CN⁻', '[C-]#N'], ['Cl⁻', '[Cl-]'], ['Br⁻', '[Br-]'], ['HCl', 'Cl'], ['HBr', 'Br'], ['Br₂', 'BrBr'], ['Cl₂', 'ClCl']];
/** Espèces génériques : des symboles en ligne, chacun lié au suivant. */
const row = (...list: (readonly [string, Atom['charge']?])[]): Molecule => {
  let m = EMPTY; let last = 0;
  list.forEach(([el, charge = 0], i) => { let id: number; [m, id] = addAtom(m, { el, charge, x: i, y: 0 }); if (last) m = addBond(m, last, id); last = id; });
  return m;
};
const ANY: readonly (readonly [string, Molecule])[] = [['Nu⁻', row(['Nu', -1])], ['E⁺', row(['E', 1])], ['R–X', row(['R'], ['X'])], ['R–MgX', row(['R'], ['Mg'], ['X'])], ['R⁺', row(['R', 1])], ['R⁻', row(['R', -1])]];
function insert(k: number, extra: Molecule): void {
  const s = now().steps[k];
  if (!s) return;
  if (s.mol.atoms.length + extra.atoms.length > MAX_STEP_ATOMS) throw new Error('Étape trop grande pour un mécanisme : 200 atomes au maximum');
  const right = Math.max(0, ...s.mol.atoms.map((a) => a.x));
  const left = Math.min(...extra.atoms.map((a) => a.x));
  change(k, { mol: lineUp(merge(s.mol, extra, right + 3 - left, 0)[0]) });
}
async function add(k: number, smiles: string): Promise<boolean> {
  try {
    const error = smilesError(smiles);
    if (error) throw new Error(error);
    const extra = await chemWorker.call('fromSmiles', smiles);
    insert(k, extra);
    return true;
  } catch (e) {
    notify(e instanceof Error ? e.message : 'SMILES illisible', 'error');
    return false;
  }
}

function StepCard({ s, k, last, next }: { s: Step; k: number; last: boolean; next?: Step }) {
  const adding = useSignal(false);
  const text = useSignal('');
  const outcome = useMemo(() => applyArrows(s), [s.mol, s.arrows]);
  const mine = chosen.value?.step === k ? s.arrows.find((a) => a.id === chosen.value!.id) : undefined;
  const from = fromOf(k, s);
  const agree = next && s.arrows.length ? follows(outcome, next.mol) : null;
  const forward = () => {
    if (!outcome.ok) return;
    const drawn = settle(s.mol, outcome.mol, outcome.touched);
    const steps = [...now().steps];
    if (next) steps[k + 1] = { ...next, mol: drawn, arrows: [] };
    else steps.push(stepOf(drawn));
    if (steps.length > MAX_STEPS) return notify('16 étapes au maximum', 'error');
    reset();
    mechanism.commit({ steps });
    if (outcome.flattened) notify('Relief retiré autour des atomes modifiés : précise-le toi-même');
  };
  const drop = () => { reset(); mechanism.commit({ steps: now().steps.filter((_, i) => i !== k) }); };
  return (
    <section class="pane step" aria-label={tr('Étape {n}', { n: k + 1 })}>
      <header>
        <h2>{tr('Étape {n}', { n: k + 1 })}</h2>
        <input value={s.title} maxLength={120} placeholder={tr('Titre')} aria-label={tr('Titre de l’étape {n}', { n: k + 1 })} onInput={(e) => change(k, { title: e.currentTarget.value }, 'title')} />
        <button class="tool" title={tr('Ajouter une espèce')} aria-label={tr('Ajouter une espèce')} aria-expanded={adding.value} onClick={() => (adding.value = !adding.value)}><Icon name="plus" size={18} /></button>
        <button class="tool" title={tr('Modifier le dessin')} aria-label={tr('Modifier le dessin')} onClick={() => { reset(); editStep(k); }}><Icon name="pencil" size={17} /></button>
        <button class="tool" title={tr('Supprimer l’étape')} aria-label={tr('Supprimer l’étape')} onClick={drop}><Icon name="trash-2" size={17} /></button>
      </header>
      {adding.value && (
        <div class="species">
          {SPECIES.map(([n, smi]) => <button key={n} class="chip" onClick={() => add(k, smi)}>{n}</button>)}
          {ANY.map(([n, m]) => <button key={n} class="chip any" title={tr('Espèce générique')} onClick={() => { try { insert(k, m); } catch (e) { notify((e as Error).message, 'error'); } }}>{n}</button>)}
          <form onSubmit={async (e) => { e.preventDefault(); if (text.value.trim() && await add(k, text.value.trim())) text.value = ''; }}>
            <input value={text.value} placeholder="SMILES" aria-label={tr('SMILES de l’espèce à ajouter')} maxLength={2000} onInput={(e) => (text.value = e.currentTarget.value)} /><button class="secondary">{tr('Ajouter')}</button>
          </form>
        </div>
      )}
      <Sheet s={s} k={k} />
      <Repair mol={s.mol} fix={(m) => change(k, { mol: m })} />
      <div class="step-tools" role="group" aria-label={tr('Actions sur les flèches')}>
        {mode.value === 'move' ? <MoveTools s={s} k={k} /> : mode.value === 'orbital' ? <OrbitalBar mol={s.mol} step={k} change={(m) => change(k, { mol: m })} /> : from ? <From s={s} k={k} from={from} /> : mine ? <ArrowTools s={s} k={k} a={mine} /> : <p class="muted">{tr(s.arrows.length ? 'Touche une flèche pour la régler, ou un doublet pour en tracer une autre.' : 'Touche un doublet ou une liaison, puis sa cible.')}</p>}
      </div>
      {s.arrows.length > 0 && <div class="step-text"><ol>{s.arrows.map((a) => { const d = describe(s.mol, a); return <li key={a.id}><button aria-pressed={mine?.id === a.id} onClick={() => { picked.value = null; chosen.value = mine?.id === a.id ? null : { step: k, id: a.id }; }}>{d ? say(d) : tr('Flèche incomplète')}</button></li>; })}</ol></div>}
      {s.arrows.length > 0 && (
        <div class="step-next">
          {!outcome.ok ? <p class="bad" role="status">{outcome.problems.map(say).join(' ')}</p> : (
            <>
              {agree === true && <p class="fine" role="status">{tr('Les flèches mènent bien à l’étape {n}.', { n: k + 2 })}</p>}
              {agree === false && <p class="bad" role="status">{tr('Les flèches ne mènent pas à l’étape {n}.', { n: k + 2 })}</p>}
              {last ? <button class="primary" onClick={forward}><Icon name="chevron-right" size={18} />{tr('Étape suivante')}</button>
                : agree !== true && <button class="secondary" onClick={forward}>{tr('Recalculer l’étape {n}', { n: k + 2 })}</button>}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Départ choisi : ce qui part, et de quoi rendre un H visible. */
function From({ s, k, from }: { s: Step; k: number; from: readonly number[] }) {
  const g = graphOf(s.mol);
  const i = g.atomIndex.get(from[0]);
  if (i === undefined) return null;
  const el = (id: number) => written(s.mol.atoms[g.atomIndex.get(id)!]?.el ?? '');
  const showH = () => {
    // L'hydrogène sort dans le premier creux, au bout d'une vraie liaison.
    const angle = hydrogenAngles(g, i)[0] ?? 0;
    const a = s.mol.atoms[i];
    picked.value = null;
    change(k, { mol: exposeH(s.mol, from[0], { x: a.x + Math.cos(angle), y: a.y + Math.sin(angle) }) });
  };
  return (
    <>
      <p>{from.length === 2 ? tr('Départ : liaison {a}–{b}. Touche la cible.', { a: el(from[0]), b: el(from[1]) }) : tr('Départ : {a}. Touche la cible.', { a: el(from[0]) })}</p>
      {from.length === 1 && g.implicitH[i] > 0 && <button class="secondary" onClick={showH}>{tr('Dessiner un H de {a}', { a: el(from[0]) })}</button>}
      <button class="link" onClick={reset}>{tr('Abandonner')}</button>
    </>
  );
}
function ArrowTools({ s, k, a }: { s: Step; k: number; a: Arrow }) {
  const third = a.from.length === 2 && a.to.length === 2 && a.to.some((t) => !a.from.includes(t)) && !graphOf(s.mol).ends.some(([p, q]) => a.to.every((t) => [s.mol.atoms[p].id, s.mol.atoms[q].id].includes(t)));
  const swap = () => { const far = a.to.find((t) => !a.from.includes(t))!; const near = a.to.find((t) => a.from.includes(t))!; changeArrow(k, a.id, { to: [a.from.find((x) => x !== near)!, far] }); };
  const bend = useMemo(() => stepScene(s, { color: null, terminal: false, pairs: true }).curves.find((c) => c.id === a.id)?.bend ?? 0.5, [s, a]);
  return (
    <>
      <button class="secondary" onClick={() => changeArrow(k, a.id, { bend: -bend })}>{tr('Changer de côté')}</button>
      <button class="secondary" onClick={() => changeArrow(k, a.id, { half: !a.half })}>{tr(a.half ? 'Passer à un doublet' : 'Passer à un électron')}</button>
      {third && <button class="secondary" title={tr('La nouvelle liaison se fait avec l’autre atome')} onClick={swap}>{tr('Changer d’extrémité')}</button>}
      {a.bend !== null && <button class="secondary" onClick={() => changeArrow(k, a.id, { bend: null })}>{tr('Arc automatique')}</button>}
      <button class="secondary danger" onClick={() => mechanismKey('delete')}>{tr('Supprimer')}</button>
    </>
  );
}

/** Molécule choisie dans une étape, avec son centre. */
function grabIn(k: number, m: Molecule): { ids: ReadonlySet<number>; center: Point } | null {
  const h = grabbed.value;
  if (h?.step !== k || !m.atoms.some((a) => a.id === h.atom)) return null;
  const ids = fragmentOf(m, h.atom);
  return { ids, center: centerOf(m, ids) };
}
function MoveTools({ s, k }: { s: Step; k: number }) {
  const h = grabIn(k, s.mol);
  const many = fragments(s.mol).length > 1;
  const act = (f: (m: Molecule, ids: ReadonlySet<number>, c: Point) => Molecule, key = '') => h && change(k, { mol: f(s.mol, h.ids, h.center) }, key);
  const slide = (x: number, y: number) => act((m, ids) => moveAtoms(m, (a) => ({ x: a.x + x, y: a.y + y }), ids), 'slide');
  const turn = (d: number) => act((m, ids, c) => rotate(m, (d * Math.PI) / 180, c, ids), 'turn');
  const Go = ({ name, icon, go }: { name: string; icon: IconName; go: () => void }) => <button class="tool" title={tr(name)} aria-label={tr(name)} onClick={go}><Icon name={icon} size={18} /></button>;
  return (
    <>
      {!h ? <p class="muted">{tr('Glisse une molécule pour la déplacer. Touche-la pour la tourner.')}</p> : (
        <>
          <Go name="Tourner de 15° vers la gauche" icon="rotate-ccw" go={() => turn(15)} /><Go name="Tourner de 15° vers la droite" icon="rotate-cw" go={() => turn(-15)} />
          <span class="rule-v" />
          <Go name="Vers la gauche" icon="arrow-left" go={() => slide(-0.25, 0)} /><Go name="Vers le haut" icon="arrow-up" go={() => slide(0, 0.25)} /><Go name="Vers le bas" icon="arrow-down" go={() => slide(0, -0.25)} /><Go name="Vers la droite" icon="arrow-right" go={() => slide(0.25, 0)} />
          <button class="secondary" title={tr('Demi-tour dans l’espace : la molécule reste la même')} onClick={() => act((m, ids, c) => turnOver(m, c, ids))}>{tr('Retourner')}</button>
        </>
      )}
      {many && <button class="secondary" title={tr('Remet les molécules côte à côte')} onClick={() => change(k, { mol: lineUp(s.mol) })}>{tr('Ranger')}</button>}
    </>
  );
}

// ---------------------------------------------------------------- feuille interactive

type Act =
  | { readonly kind: 'arrow'; readonly start: Point; moved: boolean; readonly fresh: boolean }
  | { readonly kind: 'bend'; readonly id: number }
  | { readonly kind: 'slide'; readonly start: Point; readonly ids: ReadonlySet<number>; moved: boolean }
  | { readonly kind: 'turn'; readonly center: Point; readonly from: number; readonly ids: ReadonlySet<number> }
  | { readonly kind: 'orbital'; readonly start: Point; readonly atom: number | null; readonly id: number; readonly mol: Molecule }
  | { readonly kind: 'pan'; readonly x: number; readonly y: number };
function Sheet({ s: saved, k }: { s: Step; k: number }) {
  /** Dessin provisoire pendant un geste ; il n'entre dans l'historique qu'à la fin. */
  const trial = useSignal<Molecule | null>(null);
  const frame = useRef<readonly number[] | null>(null);
  const s = useMemo(() => (trial.value ? { ...saved, mol: trial.value } : saved), [saved, trial.value]);
  const svg = useRef<SVGSVGElement>(null);
  const near = useSignal<Hit>(null);
  const ghost = useSignal<Point | null>(null);
  const act = useRef<Act | null>(null);
  /** Déplacement du dessin dans sa carte, en unités du dessin ; il ne fait pas partie du mécanisme. */
  const shift = useSignal<Point>({ x: 0, y: 0 });
  const contacts = useRef(new Contacts<null>()).current;
  const palette = settings.value.color ? (dark.value ? DARK : LIGHT) : null;
  const pairs = settings.value.pairs;
  const { points, overlap, terminal } = settings.value;
  const v = useMemo(() => stepScene(s, { color: palette, terminal, pairs, overlap }), [s, palette, pairs, terminal, overlap]);
  const free = useMemo(() => freeElectrons(s.mol), [s.mol]);
  const g = graphOf(s.mol);
  const m = s.mol;
  const moving = mode.value === 'move';
  // Pour déplacer, il faut de la place autour ; et le cadre ne bouge pas pendant le geste.
  const pad = moving ? 62 : 26;
  const [fw, fh] = [Math.max(260, v.box.w + 2 * pad), Math.max(150, v.box.h + 2 * pad)];
  if (!trial.value || !frame.current) frame.current = [v.box.x + v.box.w / 2 - fw / 2, v.box.y + v.box.h / 2 - fh / 2, fw, fh];
  const [x0, y0, w, h] = frame.current;
  const [x, y] = [x0 - shift.value.x, y0 - shift.value.y];
  const grab = moving ? grabIn(k, m) : null;
  const from = fromOf(k, s);
  const sel = chosen.value?.step === k ? chosen.value.id : null;
  const at = (id: number) => toScreen(m.atoms[g.atomIndex.get(id)!]);
  const idsOf = (t: Hit): readonly number[] | null => { if (!t) return null; if (t.kind === 'atom') return [t.id]; const b = m.bonds[g.bondIndex.get(t.id)!]; return [b.a, b.b]; };
  const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((z) => b.includes(z));

  const link = (start: readonly number[], end: readonly number[]) => {
    picked.value = null;
    let to = end;
    const l = landing(m, { from: start, to: end });
    if (!l || (start.length === 1 && same(start, end))) return notify('Cette flèche ne relie pas des atomes voisins : son arrivée doit toucher son départ.', 'error');
    // Une liaison qui va vers un autre atome retient avec quelle extrémité elle se fait.
    if (start.length === 2 && end.length === 1 && 'pair' in l) to = l.pair;
    if (s.arrows.length >= MAX_ARROWS) return notify('Trop de flèches sur cette étape', 'error');
    const id = Math.max(0, ...s.arrows.map((a) => a.id)) + 1;
    change(k, { arrows: [...s.arrows, { id, from: [...start], to: [...to], half: mode.value === 'single', bend: null }] });
    chosen.value = { step: k, id };
  };
  const pose = (t: NonNullable<Hit>): readonly [Molecule, number] | null => {
    const r = addOrbital(m, idsOf(t)!, brush.value);
    if (!r) notify(onAtom(brush.value) ? 'Cette orbitale se pose sur un atome' : 'Cette orbitale se pose sur une liaison', 'error');
    return r;
  };
  const choose = (t: Hit) => {
    const ids = idsOf(t);
    if (!drawing()) {
      if (!t || !ids) return reset();
      if (moving) grabbed.value = { step: k, atom: ids[0] };
      else { const r = pose(t); if (r) { change(k, { mol: r[0] }); held.value = { step: k, id: r[1] }; } }
      return;
    }
    if (!ids) return reset();
    if (!from) { chosen.value = null; picked.value = { step: k, from: ids }; } else if (same(from, ids)) picked.value = null; else link(from, ids);
  };

  // Cadre et poignée de la molécule choisie.
  const around = grab && (() => { const { box } = buildScene(subset(m, grab.ids), { color: null, terminal, mode: 'skeletal', overlap: false }); return { x: box.x - 13, y: box.y - 13, w: box.w + 26, h: box.h + 26 }; })();
  const knob = around && { x: around.x + around.w / 2, y: around.y - 20 };
  const spot = (e: { clientX: number; clientY: number }): Point => { const c = svg.current!.getScreenCTM(); if (!c) return { x: 0, y: 0 }; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(c.inverse()); return { x: p.x, y: p.y }; };
  const reach = (e: PointerEvent) => (e.pointerType === 'mouse' ? 1 : 1.25);
  const arrowAt = (p: Point) => v.curves.find((c) => c.points.slice(3, 14).some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 8));
  const down = (e: PointerEvent) => {
    if (grabs(e)) {
      if (contacts.down(e, null) === 'ignore' || contacts.size > 1) return;
      act.current = { kind: 'pan', x: e.clientX, y: e.clientY };
      svg.current!.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button) return;
    // Un seul contact agit : un deuxième doigt ou la main posée ne dérange pas le geste, un stylet le reprend.
    const mine = contacts.down(e, null);
    if (mine === 'replace') abort();
    if (mine === 'ignore' || contacts.size > 1) return;
    const p = spot(e);
    if (!drawing()) {
      const t = hitTest(m, toModel(p), reach(e));
      if (moving) {
        if (grab && knob && Math.hypot(p.x - knob.x, p.y - knob.y) < 16) { const c = toScreen(grab.center); act.current = { kind: 'turn', center: grab.center, from: Math.atan2(p.y - c.y, p.x - c.x), ids: grab.ids }; } else {
          if (!t) return reset();
          const atom = idsOf(t)![0];
          grabbed.value = { step: k, atom };
          act.current = { kind: 'slide', start: p, ids: fragmentOf(m, atom), moved: false };
        }
      } else {
        const over = t ? null : orbitalAt(m, toModel(p));
        if (over !== null) { held.value = { step: k, id: over }; return; }
        if (!t) return reset();
        const r = pose(t);
        if (!r) return;
        act.current = { kind: 'orbital', start: p, atom: t.kind === 'atom' && onAtom(brush.value) ? t.id : null, id: r[1], mol: r[0] };
        trial.value = r[0];
      }
      svg.current!.setPointerCapture(e.pointerId);
      return;
    }
    const c = !from && sel !== null ? v.curves.find((z) => z.id === sel) : undefined;
    if (c && Math.hypot(p.x - c.mid.x, p.y - c.mid.y) < 14) { act.current = { kind: 'bend', id: c.id }; svg.current!.setPointerCapture(e.pointerId); return; }
    const over = !from && arrowAt(p);
    if (over) { picked.value = null; chosen.value = { step: k, id: over.id }; return; }
    const t = hitTest(m, toModel(p), reach(e));
    if (!t) return reset();
    const fresh = !from;
    if (fresh) choose(t);
    act.current = { kind: 'arrow', start: p, moved: false, fresh };
    svg.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (contacts.size && !contacts.first(e)) return;
    const a = act.current;
    if (a?.kind === 'pan') {
      // Un pixel d'écran en unités du dessin ; un morceau du dessin reste toujours dans le cadre.
      const u = svg.current!.getScreenCTM()?.a || 1;
      const hold = (v: number, frame: number, own: number) => { const most = Math.max(0, (frame + own) / 2 - 30); return Math.max(-most, Math.min(most, v)); };
      shift.value = { x: hold(shift.value.x + (e.clientX - a.x) / u, w, v.box.w), y: hold(shift.value.y + (e.clientY - a.y) / u, h, v.box.h) };
      act.current = { kind: 'pan', x: e.clientX, y: e.clientY };
      return;
    }
    const p = spot(e);
    if (a?.kind === 'bend') {
      const arrow = s.arrows.find((z) => z.id === a.id);
      const c = v.curves.find((z) => z.id === a.id);
      if (!arrow || !c) return;
      const [q, r] = [c.points[0], c.points[16]];
      const l = Math.hypot(r.x - q.x, r.y - q.y) || 1;
      // Hauteur de l'arc au milieu, rapportée à la courbe tracée.
      const height = ((p.x - q.x) * -(r.y - q.y) + (p.y - q.y) * (r.x - q.x)) / l / BOND;
      const bend = Math.round(Math.max(-4, Math.min(4, height)) * 100) / 100;
      changeArrow(k, a.id, { bend: Math.abs(bend) < 0.08 ? Math.sign(bend || 1) * 0.08 : bend }, 'bend');
      return;
    }
    if (a?.kind === 'slide') {
      if (!a.moved && Math.hypot(p.x - a.start.x, p.y - a.start.y) < 5) return;
      a.moved = true;
      trial.value = moveAtoms(saved.mol, (z) => ({ x: z.x + (p.x - a.start.x) / BOND, y: z.y - (p.y - a.start.y) / BOND }), a.ids);
      return;
    }
    if (a?.kind === 'turn') {
      const c = toScreen(a.center);
      const raw = a.from - Math.atan2(p.y - c.y, p.x - c.x);
      trial.value = rotate(saved.mol, e.altKey ? raw : Math.round(raw / (Math.PI / 36)) * (Math.PI / 36), a.center, a.ids);
      return;
    }
    if (a?.kind === 'orbital') {
      if (a.atom !== null && Math.hypot(p.x - a.start.x, p.y - a.start.y) > 10) trial.value = aimOrbital(a.mol, a.id, pointAngle(a.mol, a.atom, toModel(p), e.altKey));
      return;
    }
    if (a && !a.moved && Math.hypot(p.x - a.start.x, p.y - a.start.y) > 9) a.moved = true;
    near.value = hitTest(m, toModel(p), reach(e));
    ghost.value = fromOf(k, s) ? p : null;
  };
  const up = (e: PointerEvent) => {
    const first = contacts.first(e);
    contacts.up(e);
    if (!first) return;
    const a = act.current;
    act.current = null;
    if (a?.kind === 'slide' || a?.kind === 'turn' || a?.kind === 'orbital') {
      const done = trial.value;
      trial.value = null;
      if (done && done !== saved.mol) change(k, { mol: done });
      if (a.kind === 'orbital') held.value = { step: k, id: a.id };
      return;
    }
    if (a?.kind !== 'arrow') return;
    const t = hitTest(m, toModel(spot(e)), reach(e));
    if (a.fresh && !a.moved) return;
    ghost.value = null;
    choose(t);
  };
  const leave = () => { near.value = null; ghost.value = null; };
  const abort = () => { act.current = null; trial.value = null; leave(); };
  /** Sous un atome ou une liaison, le doigt trace ; ailleurs, il fait défiler la page. */
  const holds = useRef<(e: Touch) => boolean>(() => false);
  holds.current = (e) => hitTest(m, toModel(spot(e)), 1.25) !== null;
  useEffect(() => {
    const e = svg.current!;
    const stay = (t: TouchEvent) => { if (t.touches.length === 1 && t.cancelable && holds.current(t.touches[0])) t.preventDefault(); };
    e.addEventListener('touchstart', stay, { passive: false });
    return () => e.removeEventListener('touchstart', stay);
  }, []);
  const press = (t: Hit) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); choose(t); } };
  const state = (ids: readonly number[], t: NonNullable<Hit>) => `target${from && same(from, ids) ? ' from' : ''}${near.value?.kind === t.kind && near.value.id === t.id ? ' near' : ''}`;
  const start = from && (from.length === 2 ? { x: (at(from[0]).x + at(from[1]).x) / 2, y: (at(from[0]).y + at(from[1]).y) / 2 } : at(from[0]));
  const count = (i: number) => { const f = free[i]; return !f ? '' : `, ${f === 1 ? tr('un électron libre') : f % 2 ? tr('{n} électrons non liants', { n: f }) : f === 2 ? tr('1 doublet') : tr('{n} doublets', { n: f / 2 })}`; };
  const away = shift.value.x !== 0 || shift.value.y !== 0;
  return (
    <div class={`step-draw${from || !drawing() ? ' drawing' : ''} mode-${mode.value}`} onContextMenu={(e) => e.preventDefault()}>
      {away && <button class="tool back-home" title={tr('Remettre le dessin à sa place')} aria-label={tr('Remettre le dessin à sa place')} onClick={() => (shift.value = { x: 0, y: 0 })}><Icon name="focus" size={18} /></button>}
      <svg ref={svg} viewBox={`${x} ${y} ${w} ${h}`} style={{ maxWidth: `${Math.round(w * 1.35)}px` }} font-family={LABEL_FONT} role="group" aria-label={tr('Dessin de l’étape {n}', { n: k + 1 })} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { const first = contacts.first(e); contacts.up(e); if (first) abort(); }} onPointerLeave={leave}>
        {m.bonds.map((b, i) => { const [p, q] = g.ends[i].map((z) => toScreen(m.atoms[z])); const t: Hit = { kind: 'bond', id: b.id }; const c = (r: number) => ({ x: p.x + (q.x - p.x) * r, y: p.y + (q.y - p.y) * r }); return <line key={b.id} class={state([b.a, b.b], t)} x1={c(0.3).x} y1={c(0.3).y} x2={c(0.7).x} y2={c(0.7).y} role="button" tabindex={0} aria-label={tr('Liaison {a}–{b}', { a: written(m.atoms[g.ends[i][0]].el), b: written(m.atoms[g.ends[i][1]].el) })} onKeyDown={press(t)} />; })}
        {m.atoms.map((a, i) => { const p = toScreen(a); const t: Hit = { kind: 'atom', id: a.id }; return <circle key={a.id} class={state([a.id], t)} cx={p.x} cy={p.y} r="15" role="button" tabindex={0} aria-label={`${tr('Atome {el}', { el: written(a.el) })}${count(i)}`} onKeyDown={press(t)} />; })}
        <g class="ink" stroke-width={v.scene.line} pointer-events="none">{shapeNodes(v.scene)}</g>
        <OrbitalHalo mol={m} step={k} />
        <g pointer-events="none">{v.lone.map((l, i) => { if (!l.pair) return <circle key={i} class="dot" cx={l.at.x} cy={l.at.y} r="2.8" />; if (points) return <g key={i}>{dots(l).map((q, j) => <circle key={j} class="dot" cx={q.x} cy={q.y} r="2.2" />)}</g>; const [p, q] = dash(l); return <line key={i} class="lone" x1={p.x} y1={p.y} x2={q.x} y2={q.y} />; })}</g>
        {v.curves.map((c) => (
          <Curved key={c.id} on={c.id === sel} label={`${tr('Flèche {n}', { n: s.arrows.findIndex((a) => a.id === c.id) + 1 })}${colon()}${(() => { const d = describe(m, s.arrows.find((a) => a.id === c.id)!); return d ? say(d) : ''; })()}`} pick={() => { picked.value = null; chosen.value = { step: k, id: c.id }; }}>
            <path d={c.d} /><path class="head" d={c.head} />{c.id === sel && <circle class="handle" cx={c.mid.x} cy={c.mid.y} r="6" />}
          </Curved>
        ))}
        {around && knob && <g class="grab-box" pointer-events="none"><rect x={around.x} y={around.y} width={around.w} height={around.h} rx="5" /><line x1={knob.x} y1={around.y} x2={knob.x} y2={knob.y + 8} /><circle cx={knob.x} cy={knob.y} r="8" /></g>}
        {ghost.value && start && <line class="ghost" x1={start.x} y1={start.y} x2={ghost.value.x} y2={ghost.value.y} />}
      </svg>
    </div>
  );
}
function Curved({ on, label, pick, children }: { on: boolean; label: string; pick: () => void; children: ComponentChildren }) {
  return <g class={`curved${on ? ' on' : ''}`} role="button" tabindex={0} aria-pressed={on} aria-label={label} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(); } }}>{children}</g>;
}
