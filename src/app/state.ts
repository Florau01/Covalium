// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { genericsIn, REASONS } from '../core/generic';
import { batch, computed, effect, signal } from '@preact/signals';
import { type CipResult, decisivePath, type Label } from '../core/cip';
import { separateCharges } from '../core/repair';
import { perceiveStereo } from '../core/stereo';
import { type BondOrder, type BondStereo, EMPTY, graphOf, type Molecule, parseMolecule, updateBond, type OrbitalKind } from '../core/molecule';
import { BOND, buildScene, type FormulaMode, LETTER_SCALE, MODES } from '../draw/scene';
import { ChemWorker } from '../worker/client';
import { EXT, isFormat, NAME, read, write } from './brand';
import { lang, type Lang, LANGS, loadEnglish, tr } from './i18n';
import { type Card, type RawCard, readLibrary } from '../core/library';
import type { Model3D, ScanInput, ScanPoint } from '../worker/protocol';
import { EMPTY_SCHEME, parseScheme, type Scheme } from '../bench/scheme';
import { EMPTY_MECHANISM, MAX_STEP_ATOMS, type Mechanism, parseMechanism } from '../core/mechanism';
import { parseReagents, type Reagent } from '../core/stoichiometry';
import type { Ring } from '../core/chair';
import { type Tape, tape, Track } from './track';

// ---------------------------------------------------------------- espaces de travail

export const SPACES = ['molecule', 'stereo', 'cyclohexane', 'symmetry', 'complexes', 'reactivity', 'mechanism', 'elements', 'reagents', 'bench'] as const;
export type Space = (typeof SPACES)[number];
export const space = signal<Space>('molecule');
export const reagents = new Track<readonly Reagent[]>([]);
export const bench = new Track<Scheme>(EMPTY_SCHEME);
export const mechanism = new Track<Mechanism>(EMPTY_MECHANISM);
/** Étape de mécanisme ouverte dans l'éditeur ; `before` est le dessin de l'onglet, rendu à la fin. */
export const stepEdit = signal<{ readonly step: number; readonly before: Molecule; readonly past: readonly Molecule[]; readonly future: readonly Molecule[] } | null>(null);
/** Substituants du cyclohexane étudié ; il n'appartient à aucun document. */
export const chairRing = new Track<Ring>([{ at: 1, face: 'up', group: 'CH3' }]);
/** Pièces et légendes choisies dans le schéma. */
export const picked = signal<ReadonlySet<number>>(new Set());

// ---------------------------------------------------------------- outils

export type Tool =
  | { kind: 'select' }
  | { kind: 'hand' }
  | { kind: 'erase' }
  | { kind: 'bond'; order: BondOrder; stereo: BondStereo }
  | { kind: 'chain' }
  | { kind: 'ring'; size: number; aromatic: boolean }
  | { kind: 'atom'; el: string }
  | { kind: 'charge'; delta: 1 | -1 }
  | { kind: 'group'; key: string }
  | { kind: 'species'; key: string }
  | { kind: 'orbital'; key: OrbitalKind };

export const tool = signal<Tool>({ kind: 'bond', order: 1, stereo: 'none' });
export const sameTool = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- document et historique

export const mol = signal<Molecule>(EMPTY);
/** Symboles génériques du dessin, « R, X », ou rien : ils rendent certains calculs impossibles. */
export const symbols = computed(() => genericsIn(mol.value));
/** Molécule provisoire pendant un geste ; elle n'entre dans l'historique qu'à la fin. */
export const preview = signal<Molecule | null>(null);
export const shown = computed(() => preview.value ?? mol.value);
/** Écriture de la formule dans l'onglet actif. */
export const formulaMode = signal<FormulaMode>('skeletal');
export const selection = signal<ReadonlySet<number>>(new Set());
/** Nom gardé tel quel pour un dessin jamais nommé ; il est traduit à l'affichage. */
const UNNAMED = 'Sans titre';
const UNNAMED_EN = 'Untitled';
export const docName = signal(UNNAMED);
const shownName = (name: string) => (name === UNNAMED ? tr(UNNAMED) : name);
/** Nom affiché et proposé pour les fichiers. */
export const title = computed(() => shownName(docName.value));

const HISTORY = 300;
const past = signal<readonly Molecule[]>([]);
const future = signal<readonly Molecule[]>([]);
/** Chaque espace a son propre historique : annuler dans le tableau ne touche pas au dessin. */
const track = () => (space.value === 'reagents' ? reagents : space.value === 'bench' ? bench : space.value === 'mechanism' ? mechanism : space.value === 'cyclohexane' ? chairRing : null);
export const canUndo = computed(() => { const t = track(); return t ? t.canUndo.value : past.value.length > 0; });
export const canRedo = computed(() => { const t = track(); return t ? t.canRedo.value : future.value.length > 0; });

const keep = (m: Molecule, ids: ReadonlySet<number>) => {
  const g = graphOf(m);
  return new Set([...ids].filter((i) => g.atomIndex.has(i)));
};

export function commit(next: Molecule, select?: ReadonlySet<number>): void {
  batch(() => {
    preview.value = null;
    if (next !== mol.value) {
      past.value = [...past.value.slice(-HISTORY + 1), mol.value];
      future.value = [];
      mol.value = next;
    }
    selection.value = keep(next, select ?? selection.value);
  });
}

function travel(from: typeof past, to: typeof past): void {
  const m = from.value.at(-1);
  if (!m) return;
  batch(() => {
    preview.value = null;
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, mol.value];
    mol.value = m;
    selection.value = keep(m, selection.value);
  });
}
export const undo = () => { const t = track(); if (t) t.undo(); else travel(past, future); };
export const redo = () => { const t = track(); if (t) t.redo(); else travel(future, past); };

// ---------------------------------------------------------------- onglets

/** Un dessin ouvert. Celui de l'onglet actif vit dans les signaux ci-dessus ; sa copie ici peut être ancienne. */
interface Doc {
  readonly id: number;
  readonly name: string;
  readonly mol: Molecule;
  readonly past: readonly Molecule[];
  readonly future: readonly Molecule[];
  readonly mode: FormulaMode;
  readonly view: { readonly x: number; readonly y: number; readonly k: number } | null;
  readonly reagents: Tape<readonly Reagent[]>;
  readonly bench: Tape<Scheme>;
  readonly mechanism: Tape<Mechanism>;
  /** Dernière version enregistrée dans un fichier. */
  readonly saved: Content | null;
}
/** Tout ce qu'un fichier contient. */
interface Content { readonly name: string; readonly mol: Molecule; readonly reagents: readonly Reagent[]; readonly bench: Scheme; readonly mechanism: Mechanism }
export const MAX_TABS = 20;
let nextDoc = 2;
const blank = (id: number): Doc => ({ id, name: UNNAMED, mol: EMPTY, past: [], future: [], mode: 'skeletal', view: null, reagents: tape([]), bench: tape(EMPTY_SCHEME), mechanism: tape(EMPTY_MECHANISM), saved: null });
const docs = signal<readonly Doc[]>([blank(1)]);
export const activeDoc = signal(1);
const savedAs = signal<Doc['saved']>(null);

const isEmpty = (c: Content) => !c.mol.atoms.length && !c.reagents.length && !c.bench.pieces.length && !c.bench.notes.length && !c.mechanism.steps.length;
const isDirty = (c: Content, saved: Content | null) =>
  !isEmpty(c) && !(saved && saved.mol === c.mol && saved.name === c.name && saved.reagents === c.reagents && saved.bench === c.bench && saved.mechanism === c.mechanism);
const contentOf = (d: Doc): Content => ({ name: d.name, mol: d.mol, reagents: d.reagents.value, bench: d.bench.value, mechanism: d.mechanism.value });
/** Mécanisme à jour, étape en cours d'édition comprise. */
const mechanismNow = computed((): Mechanism => {
  const e = stepEdit.value;
  const m = mechanism.value.value;
  return e && m.steps[e.step] && m.steps[e.step].mol !== mol.value ? withDrawing(m, e.step, mol.value) : m;
});
const live = computed((): Content => ({ name: docName.value, mol: stepEdit.value?.before ?? mol.value, reagents: reagents.value.value, bench: bench.value.value, mechanism: mechanismNow.value }));
export const tabs = computed(() => docs.value.map((d) => {
  const active = d.id === activeDoc.value;
  const c = active ? live.value : contentOf(d);
  return { id: d.id, name: shownName(c.name), active, empty: isEmpty(c), dirty: isDirty(c, active ? savedAs.value : d.saved) };
}));
/** Molécules des onglets ouverts, pour les comparer entre elles. */
export const openMolecules = computed(() => docs.value.flatMap((d) => {
  const [m, name] = d.id === activeDoc.value ? [mol.value, docName.value] : [d.mol, d.name];
  return m.atoms.length ? [{ id: d.id, name: shownName(name), molecule: m }] : [];
}));
export const unsaved = computed(() => tabs.value.filter((t) => t.dirty).length);
export const blankDoc = computed(() => isEmpty(live.value));
export const markSaved = () => { savedAs.value = live.value; };

const snapshot = (): Doc => ({
  id: activeDoc.value, name: docName.value, mol: mol.value, past: past.value, future: future.value, mode: formulaMode.value, view: view.value,
  reagents: reagents.save(), bench: bench.save(), mechanism: mechanism.save(), saved: savedAs.value,
});
function show(d: Doc): void {
  batch(() => {
    preview.value = null;
    activeDoc.value = d.id;
    docName.value = d.name;
    mol.value = d.mol;
    past.value = d.past;
    future.value = d.future;
    formulaMode.value = d.mode;
    reagents.restore(d.reagents);
    bench.restore(d.bench);
    mechanism.restore(d.mechanism);
    picked.value = new Set();
    savedAs.value = d.saved;
    selection.value = new Set();
    site.value = null;
    hoverAtoms.value = new Set();
  });
  if (d.view) view.value = d.view;
  else fitView(d.mol);
}
const store = () => { finishStep(true); docs.value = docs.value.map((d) => (d.id === activeDoc.value ? snapshot() : d)); };

/** Remplace le dessin d'une étape ; les flèches dont un atome a disparu partent avec lui. */
export function withDrawing(m: Mechanism, k: number, drawing: Molecule): Mechanism {
  const ids = new Set(drawing.atoms.map((a) => a.id));
  return { steps: m.steps.map((s, i) => (i === k ? { ...s, mol: drawing, arrows: s.arrows.filter((a) => [...a.from, ...a.to].every((x) => ids.has(x))) } : s)) };
}
/** Ouvre une étape dans l'éditeur de molécules. */
export function editStep(step: number): void {
  const s = mechanism.value.value.steps[step];
  if (!s || stepEdit.value) return;
  batch(() => { stepEdit.value = { step, before: mol.value, past: past.value, future: future.value }; mol.value = s.mol; past.value = []; future.value = []; selection.value = new Set(); site.value = null; space.value = 'molecule'; tab.value = 'draw'; });
  fitView(s.mol);
}
/** Referme l'étape : le dessin de l'onglet revient tel qu'il était. */
export function finishStep(keepIt: boolean): boolean {
  const e = stepEdit.value;
  if (!e) return true;
  const drawn = mol.value;
  if (keepIt && drawn.atoms.length > MAX_STEP_ATOMS) { notify('Étape trop grande pour un mécanisme : 200 atomes au maximum', 'error'); keepIt = false; }
  batch(() => {
    const m = mechanism.value.value;
    if (keepIt && m.steps[e.step] && drawn !== m.steps[e.step].mol) mechanism.commit(withDrawing(m, e.step, drawn));
    stepEdit.value = null; mol.value = e.before; past.value = e.past; future.value = e.future; selection.value = new Set(); site.value = null; preview.value = null;
  });
  fitView(e.before);
  return keepIt;
}

export function switchTab(id: number): void {
  if (id === activeDoc.value) return;
  store();
  const d = docs.value.find((x) => x.id === id);
  if (d) show(d);
}

type Part = { mode?: FormulaMode; reagents?: readonly Reagent[]; bench?: Scheme; mechanism?: Mechanism };
/** Ouvre un dessin sans toucher aux autres ; une feuille encore vierge est réutilisée. */
export function openTab(molecule: Molecule = EMPTY, name = UNNAMED, clean = false, part: Part = {}): void {
  const content: Content = { mol: molecule, name, reagents: part.reagents ?? [], bench: part.bench ?? EMPTY_SCHEME, mechanism: part.mechanism ?? EMPTY_MECHANISM };
  const make = (id: number): Doc => ({ ...blank(id), mol: molecule, name, mode: part.mode ?? 'skeletal', reagents: tape(content.reagents), bench: tape(content.bench), mechanism: tape(content.mechanism), saved: clean ? content : null });
  const reuse = blankDoc.value && !past.value.length && !isEmpty(content);
  if (!reuse && docs.value.length >= MAX_TABS) {
    notify(`${MAX_TABS} onglets au maximum : ferme-en un d’abord`, 'error');
    return;
  }
  if (reuse) show(make(activeDoc.value));
  else {
    store();
    const d = make(nextDoc++);
    docs.value = [...docs.value, d];
    show(d);
  }
}

/**
 * Ouvre un dessin fait par l'application : il porte un nom clair, et n'est pas « non enregistré » tant qu'on n'y touche pas.
 * S'il est déjà ouvert, on y va au lieu d'en ouvrir un second.
 */
export function openOnce(molecule: Molecule, name: string): void {
  const same = (c: Content) => c.name === name && !c.reagents.length && !c.bench.pieces.length && !c.mechanism.steps.length && JSON.stringify([c.mol.atoms, c.mol.bonds]) === JSON.stringify([molecule.atoms, molecule.bonds]);
  const there = docs.value.find((d) => same(d.id === activeDoc.value ? live.value : contentOf(d)));
  if (there) switchTab(there.id);
  else openTab(molecule, name, true);
  space.value = 'molecule';
}

/** Onglets fermés pendant cette séance, du plus ancien au plus récent ; un groupe fermé d'un coup revient d'un coup. */
const closed = signal<readonly { readonly list: readonly { readonly doc: Doc; readonly at: number }[]; readonly active: number }[]>([]);
export const canReopen = computed(() => closed.value.length > 0);

export function closeTabs(ids: ReadonlySet<number>): void {
  store();
  const active = activeDoc.value;
  const gone = docs.value.flatMap((doc, at) => (ids.has(doc.id) && !isEmpty(contentOf(doc)) ? [{ doc, at }] : []));
  if (gone.length) closed.value = [...closed.value.slice(-19), { list: gone, active }];
  const i = docs.value.findIndex((d) => d.id === active);
  const next = docs.value.slice(i).find((d) => !ids.has(d.id))?.id;
  const rest = docs.value.filter((d) => !ids.has(d.id));
  if (!rest.length) rest.push(blank(nextDoc++));
  docs.value = rest;
  if (ids.has(active)) show(rest.find((d) => d.id === next) ?? rest[rest.length - 1]);
}
export const closeTab = (id: number): void => closeTabs(new Set([id]));

/** Rouvre le dernier onglet fermé, ou le dernier groupe, à sa place et avec son historique. */
export function reopenTabs(): void {
  const last = closed.value.at(-1);
  if (!last) return;
  store();
  // La feuille vierge laissée par « Fermer tout » s'efface.
  const list = docs.value.filter((d) => docs.value.length > 1 || !isEmpty(contentOf(d)) || d.past.length);
  const room = MAX_TABS - list.length;
  if (room <= 0) return notify(`${MAX_TABS} onglets au maximum : ferme-en un d’abord`, 'error');
  const back = last.list.slice(0, room);
  for (const { doc, at } of back) list.splice(Math.min(at, list.length), 0, doc);
  const rest = last.list.slice(room);
  closed.value = [...closed.value.slice(0, -1), ...(rest.length ? [{ list: rest, active: last.active }] : [])];
  docs.value = list;
  show(back.find((x) => x.doc.id === last.active)?.doc ?? back[0].doc);
}

// ---------------------------------------------------------------- vue

export const canvasSize = signal({ w: 800, h: 600 });
export const view = signal({ x: 400, y: 300, k: 1 });
export const clampZoom = (k: number) => Math.min(9, Math.max(0.15, k));

export function zoomAt(px: number, py: number, factor: number): void {
  const { x, y, k } = view.value;
  const n = clampZoom(k * factor);
  view.value = { x: px - ((px - x) * n) / k, y: py - ((py - y) * n) / k, k: n };
}

export function fitView(m: Molecule = mol.value): void {
  const { w, h } = canvasSize.value;
  const f = LETTER_SCALE[formulaMode.value];
  const { box } = buildScene(m, { color: null, terminal: false, mode: formulaMode.value });
  if (!m.atoms.length) {
    view.value = { x: w / 2, y: h / 2, k: 1 };
    return;
  }
  const k = clampZoom(Math.min(1.6 / f, (w - 120) / (box.w + BOND), (h - 150) / (box.h + BOND)));
  view.value = { x: w / 2 - (box.x + box.w / 2) * k, y: h / 2 - (box.y + box.h / 2) * k, k };
}

/** Change d'écriture en gardant la taille des lettres et le centre de la vue. */
export function setMode(mode: FormulaMode): void {
  const ratio = LETTER_SCALE[formulaMode.value] / LETTER_SCALE[mode];
  formulaMode.value = mode;
  zoomAt(canvasSize.value.w / 2, canvasSize.value.h / 2, ratio);
  const { box } = buildScene(mol.value, { color: null, terminal: false, mode });
  const { x, y, k } = view.value;
  const { w, h } = canvasSize.value;
  // Si la formule déborde, on la montre entière.
  if (x + box.x * k < 0 || y + box.y * k < 0 || x + (box.x + box.w) * k > w || y + (box.y + box.h) * k > h) fitView();
}

// ---------------------------------------------------------------- réglages

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  lang: Lang;
  color: boolean;
  terminal: boolean;
  tags: boolean;
  /** Stéréodescripteurs dans le panneau d'analyse et sur la 3D. */
  stereo: boolean;
  hydrogens3d: boolean;
  style3d: 'balls' | 'sticks' | 'space';
  /** Courbe d'énergie sous les projections. */
  energy: boolean;
  /** Doublets non liants dans les mécanismes. */
  pairs: boolean;
  /** Un doublet s'écrit avec deux points plutôt qu'un tiret. */
  points: boolean;
  /** Recouvrement entre orbitales voisines. */
  overlap: boolean;
  /** Le doigt dessine aussi quand un stylet sert ; sinon il déplace la feuille. */
  finger: boolean;
  /** Forme de la sélection : rectangle à la souris et lasso au stylet ou au doigt, sauf choix contraire. */
  select: 'auto' | 'box' | 'lasso';
  /** Molette d'une souris, puis deux doigts sur un pavé tactile. Avec Ctrl, les deux zooment. */
  wheel: 'zoom' | 'pan';
  pad: 'pan' | 'zoom';
}
const DEFAULTS: Settings = { theme: 'auto', lang: 'fr', color: true, terminal: false, tags: true, stereo: true, hydrogens3d: true, style3d: 'balls', energy: true, pairs: true, points: false, overlap: true, finger: false, select: 'auto', wheel: 'zoom', pad: 'pan' };

function loadSettings(): Settings {
  const raw = (read('reglages') ?? {}) as Record<string, unknown>;
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  const one = <T extends string>(v: unknown, list: readonly T[], d: T) => (list.includes(v as T) ? (v as T) : d);
  return {
    theme: one(raw.theme, ['auto', 'light', 'dark'], DEFAULTS.theme),
    lang: one(raw.lang, LANGS, DEFAULTS.lang),
    color: bool(raw.color, DEFAULTS.color),
    terminal: bool(raw.terminal, DEFAULTS.terminal),
    tags: bool(raw.tags, DEFAULTS.tags),
    stereo: bool(raw.stereo, DEFAULTS.stereo),
    hydrogens3d: bool(raw.hydrogens3d, DEFAULTS.hydrogens3d),
    energy: bool(raw.energy, DEFAULTS.energy),
    pairs: bool(raw.pairs, DEFAULTS.pairs),
    points: bool(raw.points, DEFAULTS.points),
    overlap: bool(raw.overlap, DEFAULTS.overlap),
    finger: bool(raw.finger, DEFAULTS.finger),
    select: one(raw.select, ['auto', 'box', 'lasso'], DEFAULTS.select),
    wheel: one(raw.wheel, ['zoom', 'pan'], DEFAULTS.wheel),
    // Jusqu'à la 1.0.0, un seul réglage, `scroll`, parlait du pavé tactile.
    pad: one(raw.pad ?? raw.scroll, ['pan', 'zoom'], DEFAULTS.pad),
    style3d: one(raw.style3d, ['balls', 'sticks', 'space'], DEFAULTS.style3d),
  };
}
export const settings = signal<Settings>(loadSettings());
/** L'anglais ne s'affiche qu'une fois son dictionnaire arrivé ; s'il manque, l'application reste en français. */
export const readyLang = async (): Promise<void> => {
  const wanted = settings.value.lang;
  if (wanted === 'en') try { await loadEnglish(); } catch { notify('Le dictionnaire anglais n’a pas pu être chargé', 'error'); return; }
  if (settings.value.lang === wanted) lang.value = wanted;
};
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => {
  settings.value = { ...settings.value, [k]: v };
};

const system = matchMedia('(prefers-color-scheme: dark)');
const systemDark = signal(system.matches);
system.addEventListener('change', (e) => (systemDark.value = e.matches));
export const dark = computed(() => settings.value.theme === 'dark' || (settings.value.theme === 'auto' && systemDark.value));

// ---------------------------------------------------------------- calculs en arrière-plan

/** Des workers séparés : l'analyse CIP ne doit pas attendre la fin d'un calcul 3D. */
export const cipWorker = new ChemWorker(15_000);
export const chemWorker = new ChemWorker(30_000);
/** La 3D d'une grosse molécule prend plusieurs secondes, bien plus sur un téléphone : rien d'autre n'attend derrière elle. */
export const modelWorker = new ChemWorker(120_000);
/** Calculs longs et facultatifs, comme la courbe d'énergie. */
export const slowWorker = new ChemWorker(60_000);
const slowTwin = new ChemWorker(60_000);
const curves = new Map<string, readonly ScanPoint[]>();
/** Courbe d'énergie : une estimation tous les 30° d'abord (`rough`), puis la courbe demandée. Les deux sens de rotation sont calculés en même temps ; une demande plus ancienne est abandonnée. */
export async function energyCurve(input: ScanInput, rough: (points: readonly ScanPoint[]) => void): Promise<readonly ScanPoint[]> {
  const key = JSON.stringify(input);
  slowWorker.cancel();
  slowTwin.cancel();
  const known = curves.get(key);
  if (known) return known;
  const both = async (step: number): Promise<readonly ScanPoint[]> => {
    const [p, q] = await Promise.all([slowWorker.call('scan', { ...input, step, way: 1 }), slowTwin.call('scan', { ...input, step, way: -1 })]);
    const best = p.map((x, i) => Math.min(x.energy, q[i].energy));
    const low = Math.min(...best);
    return p.map((x, i) => ({ angle: x.angle, energy: best[i] - low }));
  };
  rough(await both(30));
  const out = await both(input.step);
  if (curves.size > 40) curves.clear();
  curves.set(key, out);
  return out;
}

export type Async<T> = { state: 'idle' } | { state: 'busy'; /** Résultat provisoire, à montrer en attendant. */ rough?: { mol: Molecule; value: T } } | { state: 'ok'; mol: Molecule; value: T } | { state: 'error'; message: string };
export const cip = signal<Async<CipResult>>({ state: 'idle' });
export const model = signal<Async<Model3D>>({ state: 'idle' });
export const smiles = signal('');

/** N'exécute que la dernière demande lorsqu'une précédente est encore en cours. */
function latest(run: (m: Molecule) => Promise<void>, delay: number): (m: Molecule) => void {
  let next: Molecule | null = null;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pump = async () => {
    if (busy || !next) return;
    const m = next;
    next = null;
    busy = true;
    await run(m);
    busy = false;
    void pump();
  };
  return (m) => {
    next = m;
    clearTimeout(timer);
    timer = setTimeout(pump, delay);
  };
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Calcul impossible');

/** Le nom et le classement s'affichent ensemble : arrivé après, le nom pousserait les boutons sous le doigt. Un nom trop lent n'attend pas. */
const runCip = latest(async (m) => {
  const name = nameOf(m);
  const [found, quick] = await Promise.all([
    cipWorker.call('cip', m).then((value): Async<CipResult> => ({ state: 'ok', mol: m, value }), (e): Async<CipResult> => ({ state: 'error', message: message(e) })),
    Promise.race([name, new Promise<undefined>((ok) => setTimeout(ok, 300, undefined))]),
  ]);
  if (m !== mol.peek()) return;
  batch(() => { cip.value = found; known.value = quick ?? null; });
  if (quick === undefined) void name.then((card) => { if (m === mol.peek()) known.value = card; });
}, 0);

/** Tout ce dont la géométrie dépend : ni la place des atomes sur la feuille, ni leur couleur. Déplacer ou aligner un dessin ne recalcule rien. */
export function shapeKey(m: Molecule): string {
  let key = keys.get(m);
  if (key === undefined) keys.set(m, (key = JSON.stringify([m.atoms.map((a) => [a.id, a.el, a.charge, a.isotope, a.hydrogens]), m.bonds.map((b) => [b.a, b.b, b.order]), perceiveStereo(m).units])));
  return key;
}
const keys = new WeakMap<Molecule, string>();
const models = new Map<string, Model3D>();
let modelTimer: ReturnType<typeof setTimeout> | undefined;
let modelRun: Promise<void> | null = null;
let modelTicket = 0;
/** Géométrie de la molécule, après une courte pause dans le dessin. Un calcul déjà fait resert ; un calcul long devenu inutile est abandonné. */
function runModel(m: Molecule): void {
  const mine = ++modelTicket;
  clearTimeout(modelTimer);
  const key = shapeKey(m);
  const done = models.get(key);
  if (done) { models.delete(key); models.set(key, done); model.value = { state: 'ok', mol: m, value: done }; return; }
  modelTimer = setTimeout(async () => {
    if (modelRun) {
      // Relancer le module de calcul coûte plus qu'une petite molécule : on lui laisse le temps de finir.
      await Promise.race([modelRun, new Promise((ok) => setTimeout(ok, 1200))]);
      if (mine !== modelTicket) return;
      modelWorker.cancel();
      await modelRun;
      if (mine !== modelTicket) return;
    }
    model.value = { state: 'busy' };
    modelRun = modelWorker.call('model3d', m, (value) => { if (mine === modelTicket) model.value = { state: 'busy', rough: { mol: m, value } }; }).then((value) => {
      models.set(key, value);
      if (models.size > 60) models.delete(models.keys().next().value!);
      if (mine === modelTicket) model.value = { state: 'ok', mol: m, value };
    }, (e) => { if (mine === modelTicket) model.value = { state: 'error', message: message(e) }; }).finally(() => { modelRun = null; });
  }, 350);
}
/** Plus rien à calculer : la feuille est vide ou contient un symbole générique. */
const dropModel = (): void => { modelTicket++; clearTimeout(modelTimer); };
const runSmiles = latest(async (m) => {
  const s = await cipWorker.call('toSmiles', m).catch(() => '');
  if (m === mol.peek()) smiles.value = s;
}, 0);

/** `undo` : ce que fait le bouton « Annuler » du message. */
export const notice = signal<{ text: string; kind: 'info' | 'error'; undo?: () => void } | null>(null);
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
export function notify(text: string, kind: 'info' | 'error' = 'info'): void {
  notice.value = { text, kind };
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = null), kind === 'error' ? 7000 : 3000);
}
/** Dit ce qui vient d'être fait, avec de quoi l'annuler pendant quelques secondes. */
export function notifyUndo(text: string, undo: () => void): void {
  notify(text);
  notice.value = { text, kind: 'info', undo: () => { notice.value = null; undo(); } };
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = null), 8000);
}

// ---------------------------------------------------------------- stéréochimie

/** Site étudié dans le panneau : identifiant d'atome (R/S) ou de liaison (Z/E). */
export type Site = { kind: 'atom' | 'bond'; id: number };
export const site = signal<Site | null>(null);
export const hoverAtoms = signal<ReadonlySet<number>>(new Set());
/** Volet affiché sur téléphone et tablette en portrait. */
export const tab = signal<'draw' | 'model' | 'why' | 'library'>('draw');
/** Contenu du panneau de droite. */
export const panel = signal<'why' | 'library'>('why');
export const full3d = signal(false);
/** Vue 3D d'un atelier agrandie à tout l'écran. */
export const wideStage = signal<{ readonly id: number } | null>(null);
/** Feuille de dessin seule à l'écran, avec ses outils. */
export const wideSheet = signal(false);
/** Incrémenté pour demander à la vue 3D de viser à l'opposé du groupe d. */
export const aim = signal(0);

export const siteOf = (m: Molecule, l: Pick<Label, 'unit'>): Site =>
  l.unit.kind === 'TH' ? { kind: 'atom', id: m.atoms[l.unit.focus].id } : { kind: 'bond', id: m.bonds[l.unit.bond].id };
export const sameSite = (a: Site | null, b: Site | null) => a?.kind === b?.kind && a?.id === b?.id;

export const activeLabel = computed(() => {
  const c = cip.value;
  const s = site.value;
  if (c.state !== 'ok' || !s || c.mol !== mol.value) return null;
  return c.value.labels.find((l) => sameSite(siteOf(c.mol, l), s)) ?? null;
});

/** Comparaison ouverte dans le panneau : numéro du classement (0 ou 1) et du couple (0 = a contre b). */
export const duel = signal<{ ranking: number; pair: number }>({ ranking: 0, pair: 0 });

/** Atomes parcourus par la comparaison ouverte, pour les montrer sur le dessin. */
export const trail = computed(() => {
  const l = activeLabel.value;
  if (!settings.value.stereo) return null;
  const c = l?.rankings[duel.value.ranking]?.comparisons[duel.value.pair];
  if (!c) return null;
  const { steps } = decisivePath(c);
  const last = steps.at(-1);
  const ids = (list: readonly { atom: number | null; duplicate: boolean }[]) => list.flatMap((r) => (r.atom === null || r.duplicate ? [] : [r.atom]));
  return {
    pair: duel.value.pair,
    high: new Set(steps.flatMap((s) => ids(s.a))), low: new Set(steps.flatMap((s) => ids(s.b))),
    last: new Set(last ? [...ids(last.a), ...ids(last.b)] : []),
  };
});

/** Donne un relief à un centre resté indéfini : coin plein sur le substituant le plus dégagé. */
export function defineSite(focus: number): void {
  const m = mol.value;
  const g = graphOf(m);
  const degree = (i: number) => g.neighbors[i].length;
  const best = [...g.neighbors[focus]].sort((p, q) => Number(g.ringBond[p.bond]) - Number(g.ringBond[q.bond]) || degree(p.atom) - degree(q.atom))[0];
  if (!best) return;
  site.value = { kind: 'atom', id: m.atoms[focus].id };
  commit(updateBond(m, m.bonds[best.bond].id, { order: 1, stereo: 'up', a: m.atoms[focus].id, b: m.atoms[best.atom].id }));
}

/** Donne un relief à un axe : le premier substituant de sa seconde extrémité passe vers l'avant. */
export function defineAxis(bond: number, foci: readonly [number, number], stereo: 'up' | 'down' = 'up'): void {
  const m = mol.value;
  const next = withAxis(m, bond, foci, stereo);
  if (next === m) return;
  site.value = { kind: 'bond', id: m.bonds[bond].id };
  commit(next);
}
/** La même molécule, avec cet axe en relief. */
export function withAxis(m: Molecule, bond: number, foci: readonly [number, number], stereo: 'up' | 'down' = 'up'): Molecule {
  const g = graphOf(m);
  const [, end] = foci;
  const n = g.neighbors[end].find((x) => m.bonds[x.bond].order === 1 && x.bond !== bond) ?? g.neighbors[end].find((x) => x.bond !== bond);
  if (!n) return m;
  const order = m.bonds[n.bond].order;
  return updateBond(m, m.bonds[n.bond].id, { order, stereo, a: m.atoms[end].id, b: m.atoms[n.atom].id });
}

// ---------------------------------------------------------------- bibliothèque

export const library = signal<readonly Card[]>([]);
/** Incrémenté pour placer le curseur dans la recherche. */
export const searchFocus = signal(0);
let loading: Promise<void> | null = null;
/** Les fiches ne sont chargées qu'au premier besoin. */
export const loadLibrary = (): Promise<void> =>
  (loading ??= import('../data/bibliotheque.json').then((m) => { library.value = readLibrary(m.default as unknown as RawCard[]); }).catch(() => { loading = null; notify('La bibliothèque n’a pas pu être chargée', 'error'); }));

/** Fiche de la molécule dessinée, si elle est dans la bibliothèque. */
export const known = signal<Card | null>(null);
/** Fiche de la bibliothèque qui porte cette molécule. Déplacer le dessin ne change pas sa fiche. */
let named: { key: string; card: Promise<Card | null> } | null = null;
function nameOf(m: Molecule): Promise<Card | null> {
  if (!m.atoms.length) return Promise.resolve(null);
  const key = shapeKey(m);
  if (named?.key !== key) {
    const forget = () => { if (named?.key === key) named = null; return null; };
    const card = Promise.all([chemWorker.call('identity', m), loadLibrary()])
      .then(([id]) => (library.peek().length ? (id && library.peek().find((c) => c.identity === id)) || null : forget()), forget);
    named = { key, card };
  }
  return named.card;
}

// ---------------------------------------------------------------- fichiers

const drawn = (m: Molecule) => ({ atoms: m.atoms, bonds: m.bonds, ...(m.orbitals ? { orbitals: m.orbitals } : {}) });
const written = (c: Content) => ({
  molecule: drawn(c.mol),
  ...(c.reagents.length ? { reagents: c.reagents } : {}),
  ...(c.bench.pieces.length || c.bench.notes.length ? { bench: { pieces: c.bench.pieces, notes: c.bench.notes } } : {}),
  ...(c.mechanism.steps.length ? { mechanism: { steps: c.mechanism.steps.map((s) => ({ ...s, mol: drawn(s.mol) })) } } : {}),
});
export function serialise(): string {
  const body = written(live.value);
  // Le numéro n'augmente que si le fichier contient plus qu'un dessin : l'ancienne version sait lire le reste.
  return JSON.stringify({ format: EXT, version: 'mechanism' in body ? 3 : 'reagents' in body || 'bench' in body ? 2 : 1, name: title.value, mode: formulaMode.value, ...body });
}
const cleanMode = (v: unknown): FormulaMode => (MODES.includes(v as FormulaMode) ? (v as FormulaMode) : 'skeletal');
export function deserialise(text: string): { name: string; molecule: Molecule; part: Part } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    if (!text.trim()) throw new Error('Ce fichier est vide');
    // Le début est le nôtre, la suite manque : un autre message que pour une image ou un texte quelconque.
    if (isFormat(/^\s*\{\s*"format"\s*:\s*"([^"]*)"/.exec(text)?.[1])) throw new Error('Ce fichier est abîmé ou incomplet');
    throw new Error(`Ce fichier n’est pas un document ${NAME}`);
  }
  const d = (raw ?? {}) as Record<string, unknown>;
  if (!isFormat(d.format)) throw new Error(`Ce fichier n’est pas un document ${NAME}`);
  if (d.version !== 1 && d.version !== 2 && d.version !== 3) throw new Error(`Ce document vient d’une version plus récente de ${NAME}`);
  return { name: cleanName(d.name), molecule: separateCharges(parseMolecule(d.molecule)), part: { mode: cleanMode(d.mode), reagents: parseReagents(d.reagents), bench: parseScheme(d.bench), mechanism: parseMechanism(d.mechanism) } };
}
export const cleanName = (v: unknown): string => {
  // Caractères interdits dans un nom de fichier sur l'un des systèmes visés.
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) : '';
  return !s || s === UNNAMED_EN ? UNNAMED : s;
};

/** Remplace le dessin de l'onglet actif ; l'ancien reste dans l'historique. */
export function load(molecule: Molecule): void {
  batch(() => {
    commit(molecule, new Set());
    site.value = null;
  });
  fitView(molecule);
}

/** `where` : remplacer le dessin actif, ou ouvrir un onglet s'il n'est pas vide. */
export async function loadSmiles(s: string, where: 'here' | 'tab'): Promise<boolean> {
  try {
    const m = await chemWorker.call('fromSmiles', s);
    if (where === 'here') load(m);
    else openTab(m);
    return true;
  } catch (e) {
    notify(message(e), 'error');
    return false;
  }
}

export async function cleanDrawing(): Promise<void> {
  try {
    const old = mol.value;
    const next = await chemWorker.call('clean', old);
    // Les atomes gardent leur ordre : les orbitales retrouvent les leurs.
    const ids = new Map(old.atoms.map((a, i) => [a.id, next.atoms[i]?.id]));
    const same = next.atoms.length === old.atoms.length && old.atoms.every((a, i) => next.atoms[i].el === a.el);
    let free = next.nextId;
    load(!old.orbitals || !same ? next : { ...next, orbitals: old.orbitals.map((o) => ({ ...o, id: free++, atoms: o.atoms.map((x) => ids.get(x)!) as unknown as typeof o.atoms })), nextId: free });
  } catch (e) {
    notify(message(e), 'error');
  }
}

/** Rouvre les onglets de la dernière séance ; un onglet illisible est ignoré sans bloquer les autres. */
function restore(): void {
  const raw = read('onglets') as { active?: unknown; docs?: unknown; space?: unknown } | null;
  const old = read('document') as { name?: unknown; molecule?: unknown } | null;
  const list = Array.isArray(raw?.docs) ? raw.docs.slice(0, MAX_TABS) : old ? [old] : [];
  const out: Doc[] = [];
  for (const d of list as Record<string, unknown>[]) {
    try {
      const m = separateCharges(parseMolecule(d.molecule));
      const name = cleanName(d.name);
      const c: Content = { mol: m, name, reagents: parseReagents(d.reagents), bench: parseScheme(d.bench), mechanism: parseMechanism(d.mechanism) };
      out.push({ ...blank(nextDoc++), mol: m, name, mode: cleanMode(d.mode), reagents: tape(c.reagents), bench: tape(c.bench), mechanism: tape(c.mechanism), saved: d.clean === true ? c : null });
    } catch {
      // Sauvegarde automatique abîmée.
    }
  }
  if (!out.length) return;
  if (SPACES.includes(raw?.space as Space)) space.value = raw!.space as Space;
  docs.value = out;
  show(out[typeof raw?.active === 'number' && out[raw.active] ? raw.active : 0]);
}

export function start(): void {
  restore();
  effect(() => { write('reglages', settings.value); });
  effect(() => { void settings.value.lang; void readyLang(); });
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let warned = false;
  const save = () => {
    const list = docs.peek().map((d) => (d.id === activeDoc.peek() ? snapshot() : d));
    const kept = write('onglets', {
      version: 1, active: list.findIndex((d) => d.id === activeDoc.peek()), space: space.peek(),
      docs: list.map((d) => ({ name: d.name, mode: d.mode, clean: !isDirty(contentOf(d), d.saved), ...written(contentOf(d)) })),
    });
    if (kept) warned = false;
    else if (!warned && !tabs.peek().every((t) => t.empty)) { warned = true; notify('Ton travail n’est plus gardé automatiquement : le stockage est plein ou interdit. Enregistre-le dans un fichier.', 'error'); }
  };
  effect(() => {
    void tabs.value; void live.value; void formulaMode.value; void space.value;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  });
  addEventListener('pagehide', save);
  // Sur un téléphone, une application mise de côté peut être fermée sans autre signal que celui-ci.
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  // Deux fenêtres écrivent au même endroit : la dernière l'emporte, il faut le dire.
  let twice = false;
  addEventListener('storage', (event) => { const e = event as StorageEvent; if (e.key === `${EXT}.onglets` && e.newValue && !twice) { twice = true; notify('L’application est ouverte dans une autre fenêtre. Seuls les dessins de la dernière modifiée seront gardés : ferme l’une des deux.', 'error'); } });
  let before: Molecule | null = null;
  effect(() => {
    const m = mol.value;
    const [was, c, d] = [before, cip.peek(), model.peek()];
    before = m;
    // Une orbitale ajoutée ou tournée ne change pas la molécule : rien à recalculer.
    if (was && was !== m && was.atoms === m.atoms && was.bonds === m.bonds && c.state === 'ok' && c.mol === was && d.state === 'ok' && d.mol === was) {
      batch(() => { cip.value = { ...c, mol: m }; model.value = { ...d, mol: m }; });
      return;
    }
    if (!m.atoms.length) {
      dropModel();
      batch(() => {
        cip.value = { state: 'idle' };
        model.value = { state: 'idle' };
        smiles.value = '';
        known.value = null;
      });
    }
    // Avec un symbole générique, rien n'est lancé : chaque panneau dit pourquoi.
    const cause = genericsIn(m);
    if (cause) {
      dropModel();
      batch(() => {
        cip.value = { state: 'error', message: REASONS.cip(cause) };
        model.value = { state: 'error', message: REASONS.model(cause) };
        smiles.value = '';
        known.value = null;
      });
      return;
    }
    runCip(m);
    if (m.atoms.length) {
      runModel(m);
      runSmiles(m);
    }
  });
  // Le centre étudié suit la molécule ; s'il n'y en a qu'un, il est choisi d'office.
  effect(() => {
    const c = cip.value;
    if (c.state !== 'ok') return;
    const s = site.peek();
    const all = c.value.labels.map((l) => siteOf(c.mol, l));
    if (!s || !all.some((x) => sameSite(x, s))) site.value = all[0] ?? null;
  });
  effect(() => {
    void site.value;
    duel.value = { ranking: 0, pair: 0 };
  });
}
