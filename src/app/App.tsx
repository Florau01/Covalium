// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { computed, signal, useSignal, useSignalEffect } from '@preact/signals';
import type { ComponentType } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { bounds, merge, type Molecule, remove, subset, updateAtom } from '../core/molecule';
import { writeMolfile } from '../core/molfile';
import { smilesError } from '../core/smiles';
import { centerOf, mirror, turnOver } from '../draw/edit';
import { hitTest, type Point } from '../draw/geometry';
import { toModel } from '../draw/scene';
import { straighten, straightObstacle } from '../draw/straight';
import { EXT, FORMER, NAME } from './brand';
import { Analysis } from './components/Analysis';
import { Canvas } from './components/Canvas';
import { closing, dialog, Dialogs } from './components/Dialogs';
import { Library } from './components/Library';
import { Icon } from './components/Icon';
import { held, heldIn, OrbitalBar } from './components/Orbitals';
import { dropOrbital } from '../draw/orbitals';
import { Guard } from './components/Guard';
import { later, Waiting } from './components/Later';
import { penUsed } from './contacts';
import { writing } from './gestures';
import { Repair } from './components/Repair';
import { WideSheet } from './components/WideSheet';
import { back } from './places';
import { extras, views } from './spaces';
import type { IconName } from './icons';
import { Tabs } from './components/Tabs';
import { Toolbar } from './components/Toolbar';
import { View3D } from './components/View3D';
import { view as atomsView } from './atoms';
import { openFile, openPicked, receive, save } from './files';
import { mobile, nativePicker, setUnsaved } from './platform';
import {
  bench, blankDoc, canRedo, canUndo, chemWorker, cleanDrawing, commit, dark, finishStep, fitView, formulaMode, full3d, mechanism, mol, notice, notify, panel, picked,
  preview, redo, reopenTabs, searchFocus, selection, setMode, setSetting, settings, shown, type Space, space, SPACES, stepEdit, tab, type Tool, tool, undo, unsaved, view, wideSheet, wideStage, zoomAt,
} from './state';
import { lang, LANGS, tr, trMessage } from './i18n';

/** Téléphones et tablettes grisent les extensions qu'ils ne connaissent pas : ils montrent tout, et le contenu est vérifié à l'ouverture. */
const anyFile = mobile();

/** Ajoute une molécule à droite du dessin et la sélectionne. */
function insert(m: Molecule): void {
  const here = bounds(mol.value);
  const b = bounds(m);
  if (!b) return;
  const c = here ? { x: here.x + here.w + 1.5 - b.x, y: here.y + here.h / 2 - (b.y + b.h / 2) } : { x: 0, y: 0 };
  const [next, ids] = merge(mol.value, m, c.x, c.y);
  commit(next, new Set(ids));
  tool.value = { kind: 'select' };
  fitView(next);
}

const target = () => (selection.value.size ? selection.value : undefined);
const removeSelection = () => { if (selection.value.size) commit(remove(mol.value, selection.value), new Set()); };
const duplicate = () => { if (selection.value.size) insert(subset(mol.value, selection.value)); };

let clip: { text: string; mol: Molecule } | null = null;

const TOOL_KEYS: Readonly<Record<string, Tool>> = {
  v: { kind: 'select' }, x: { kind: 'erase' }, k: { kind: 'chain' },
  '1': { kind: 'bond', order: 1, stereo: 'none' }, '2': { kind: 'bond', order: 2, stereo: 'none' }, '3': { kind: 'bond', order: 3, stereo: 'none' },
  w: { kind: 'bond', order: 1, stereo: 'up' }, d: { kind: 'bond', order: 1, stereo: 'down' },
  a: { kind: 'ring', size: 6, aromatic: true },
  ...Object.fromEntries([5, 6, 7, 8].map((n) => [String(n), { kind: 'ring', size: n, aromatic: false }])),
};
const ELEMENT_KEYS: Readonly<Record<string, string>> = { c: 'C', n: 'N', o: 'O', s: 'S', p: 'P', f: 'F', i: 'I', h: 'H', l: 'Cl', b: 'Br', r: 'R' };

function useKeyboard(open: () => void) {
  useEffect(() => {
    let pointer: Point | null = null;
    const track = (e: PointerEvent) => {
      const c = (e.target as Element).closest?.('.canvas');
      if (!c) { pointer = null; return; }
      const r = c.getBoundingClientRect();
      const { x, y, k } = view.value;
      pointer = toModel({ x: (e.clientX - r.left - x) / k, y: (e.clientY - r.top - y) / k });
    };
    // Un curseur ou un interrupteur garde la main après un réglage : enregistrer et annuler doivent quand même marcher.
    const setting = (t: EventTarget | null) => t instanceof HTMLInputElement && /^(range|checkbox)$/.test(t.type);
    const key = (e: KeyboardEvent) => {
      if (dialog.value || closing.value || (writing(e.target) && !((e.ctrlKey || e.metaKey) && setting(e.target)))) return;
      const k = e.key.toLowerCase();
      if (full3d.value || wideStage.value) {
        if (k === 'escape') { full3d.value = false; wideStage.value = null; }
        return;
      }
      if (k === 'escape' && wideSheet.value && !(space.value === 'bench' ? picked : selection).value.size) { wideSheet.value = false; return; }
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z') e.shiftKey ? redo() : undo();
        else if (k === 'y') redo();
        else if (k === 's') void save();
        else if (k === 'o') open();
        else if (k === 't' && e.shiftKey) reopenTabs();
        else if (extras[space.value]?.key?.(e)) { /* traité */ }
        else if (space.value !== 'molecule') return;
        else if (k === 'a') { selection.value = new Set(mol.value.atoms.map((a) => a.id)); tool.value = { kind: 'select' }; }
        else if (k === 'd') duplicate();
        else if (k === 'k') { panel.value = 'library'; tab.value = 'library'; searchFocus.value++; }
        else return;
        e.preventDefault();
        return;
      }
      if (e.altKey) return;
      if (e.key === '?') { dialog.value = 'help'; return; }
      if (extras[space.value]?.key?.(e)) { e.preventDefault(); return; }
      if (space.value !== 'molecule') return;
      const orbital = heldIn(null, mol.value);
      if (orbital && (k === 'delete' || k === 'backspace')) { commit(dropOrbital(mol.value, orbital.id)); held.value = null; e.preventDefault(); return; }
      if (k === 'delete' || k === 'backspace') { removeSelection(); e.preventDefault(); return; }
      if (k === 'escape') { held.value = null; selection.value = new Set(); tool.value = { kind: 'select' }; return; }
      const hit = pointer && hitTest(mol.value, pointer);
      const atom = hit?.kind === 'atom' ? mol.value.atoms.find((a) => a.id === hit.id) : undefined;
      if (atom && (k === '+' || k === '-')) {
        commit(updateAtom(mol.value, atom.id, { charge: Math.max(-4, Math.min(8, atom.charge + (k === '+' ? 1 : -1))) }));
      } else if (ELEMENT_KEYS[k]) {
        const el = ELEMENT_KEYS[k];
        if (!atom) tool.value = { kind: 'atom', el };
        else if (atom.el !== el) commit(updateAtom(mol.value, atom.id, { el, isotope: 0, hydrogens: null }));
      } else if (TOOL_KEYS[k]) tool.value = TOOL_KEYS[k];
    };
    const copy = (e: ClipboardEvent) => {
      if (space.value !== 'molecule' || writing(e.target) || dialog.value || !mol.value.atoms.length || getSelection()?.toString()) return;
      const m = selection.value.size ? subset(mol.value, selection.value) : mol.value;
      clip = { text: writeMolfile(m), mol: m };
      e.clipboardData?.setData('text/plain', clip.text);
      e.preventDefault();
      if (e.type === 'cut') removeSelection();
    };
    const paste = async (e: ClipboardEvent) => {
      if (space.value !== 'molecule' || writing(e.target) || dialog.value) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!text.trim()) return;
      e.preventDefault();
      if (clip && text.replace(/\r/g, '') === clip.text) return insert(clip.mol);
      try {
        if (/V[23]000/.test(text)) return insert(await chemWorker.call('fromMolfile', text));
        const error = smilesError(text);
        if (error) throw new Error(`Le presse-papiers ne contient ni SMILES ni Molfile. ${error}`);
        insert(await chemWorker.call('fromSmiles', text));
      } catch (err) {
        notify((err as Error).message, 'error');
      }
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      const f = e.dataTransfer?.files[0];
      if (f) void openFile(f);
    };
    const over = (e: DragEvent) => e.preventDefault();
    // Le navigateur affiche lui-même la question ; le texte n'est pas personnalisable.
    const leave = (e: BeforeUnloadEvent) => { if (unsaved.value) e.preventDefault(); };
    addEventListener('beforeunload', leave);
    addEventListener('pointermove', track);
    addEventListener('keydown', key);
    addEventListener('copy', copy);
    addEventListener('cut', copy);
    addEventListener('paste', paste);
    addEventListener('drop', drop);
    addEventListener('dragover', over);
    return () => {
      removeEventListener('beforeunload', leave);
      removeEventListener('pointermove', track);
      removeEventListener('keydown', key);
      removeEventListener('copy', copy);
      removeEventListener('cut', copy);
      removeEventListener('paste', paste);
      removeEventListener('drop', drop);
      removeEventListener('dragover', over);
    };
  }, []);
}

const OBSTACLES = {
  none: 'Redessine la molécule à angles droits',
  ring: 'Angles droits impossibles : la molécule contient un cycle',
  stereo: 'Angles droits impossibles : la molécule perdrait sa stéréochimie',
  crowded: 'Angles droits impossibles : un atome a plus de quatre voisins',
} as const;
const obstacle = computed(() => (formulaMode.value === 'skeletal' ? null : straightObstacle(mol.value)));

/** Téléphone couché : l'écriture et les options d'affichage sont repliées, pour laisser la feuille libre. */
const looks = signal(false);

function MoleculeSpace() {
  const empty = !mol.value.atoms.length;
  return (
    <>
      <div class="tabs" role="group" aria-label={tr('Affichage')}>
        {([['draw', 'Dessin'], ['model', '3D'], ['why', 'Analyse'], ['library', 'Bibliothèque']] as const).map(([k, label]) => (
          <button key={k} aria-pressed={tab.value === k} onClick={() => { tab.value = k; if (k === 'why' || k === 'library') panel.value = k; }}><span>{tr(label)}</span></button>
        ))}
      </div>
      <Toolbar />
      <main>
        <Canvas />
        {stepEdit.value && <div class="step-bar" role="status"><span>{tr('Tu modifies l’étape {n} du mécanisme', { n: stepEdit.value.step + 1 })}</span><button class="secondary" onClick={() => { finishStep(false); space.value = 'mechanism'; }}>{tr('Abandonner')}</button><button class="primary" onClick={() => { if (finishStep(true)) space.value = 'mechanism'; }}>{tr('Terminer')}</button></div>}
        {tool.value.kind === 'orbital' && !empty && <div class="orbital-card"><OrbitalBar mol={shown.value} step={null} change={(m) => commit(m)} /></div>}
        {!preview.value && <Repair mol={mol.value} fix={(m) => commit(m)} />}
        {empty && !preview.value && <p class="invite">{tr('Clique n’importe où pour dessiner')}</p>}
        {!empty && <div class="dock" role="group" aria-label={tr('Actions sur le dessin')}>
          {selection.value.size > 0 && (
            <>
              <button class="tool" title={tr('Dupliquer (Ctrl D)')} aria-label={tr('Dupliquer')} onClick={duplicate}><Icon name="copy" /></button>
              <button class="tool" title={tr('Effacer la sélection (Suppr)')} aria-label={tr('Effacer la sélection')} onClick={removeSelection}><Icon name="trash-2" /></button>
              <span class="rule-v" />
            </>
          )}
          <button disabled={empty} title={tr('Refaire une mise en page régulière')} onClick={cleanDrawing}><Icon name="ruler" size={18} /><span>{tr('Aligner')}</span></button>
          {formulaMode.value !== 'skeletal' && <button disabled={!!obstacle.value} title={tr(OBSTACLES[obstacle.value ?? 'none'])} onClick={() => { commit(straighten(mol.value, formulaMode.value)); fitView(); }}><Icon name="grid-3x3" size={18} /><span>{tr('Angles droits')}</span></button>}
          <button disabled={empty} title={tr('Image dans un miroir : donne l’énantiomère')} onClick={() => commit(mirror(mol.value, centerOf(mol.value, target()), target()))}><Icon name="flip-horizontal-2" size={18} /><span>{tr('Miroir')}</span></button>
          <button disabled={empty} title={tr('Demi-tour dans l’espace : la molécule reste la même')} onClick={() => commit(turnOver(mol.value, centerOf(mol.value, target()), target()))}><Icon name="rotate-3d" size={18} /><span>{tr('Retourner')}</span></button>
          <span class="rule-v" />
          <button class="tool" title={tr('Réduire')} aria-label={tr('Réduire')} onClick={() => zoomAt(window.innerWidth / 3, window.innerHeight / 2.2, 1 / 1.25)}><Icon name="minus" size={18} /></button>
          <button class="tool" title={tr('Agrandir')} aria-label={tr('Agrandir')} onClick={() => zoomAt(window.innerWidth / 3, window.innerHeight / 2.2, 1.25)}><Icon name="plus" size={18} /></button>
          <button class="tool" title={tr('Voir tout le dessin')} aria-label={tr('Voir tout le dessin')} onClick={() => fitView()}><Icon name="focus" size={18} /></button>
          <button class="tool lying" title={tr('Écriture et affichage du dessin')} aria-label={tr('Écriture et affichage du dessin')} aria-expanded={looks.value} onClick={() => (looks.value = !looks.value)}><Icon name="settings-2" size={18} /></button>
          <WideSheet />
        </div>}
        {!empty && <div class={`looks${looks.value ? ' open' : ''}`}><div class="writing segments" role="group" aria-label={tr('Écriture de la formule')}>
          {([['skeletal', 'Topologique'], ['semi', 'Semi-développée'], ['full', 'Développée']] as const).map(([k, label]) => (
            <button key={k} aria-pressed={formulaMode.value === k} onClick={() => setMode(k)}>{tr(label)}</button>
          ))}
        </div>
        <div class="toggles" role="group" aria-label={tr('Affichage du dessin')}>
          <button class="chip" aria-pressed={settings.value.tags} title={tr('Afficher R/S, Z/E et les priorités')} onClick={() => setSetting('tags', !settings.value.tags)}>{tr('Stéréo')}</button>
          {formulaMode.value === 'skeletal' && <button class="chip" aria-pressed={settings.value.terminal} title={tr('Afficher les CH₃ terminaux')} onClick={() => setSetting('terminal', !settings.value.terminal)}>CH₃</button>}
          <button class="chip" aria-pressed={settings.value.color} title={tr('Hétéroatomes en couleur')} onClick={() => setSetting('color', !settings.value.color)}>{tr('Couleurs')}</button>
          {penUsed.value && <button class="chip" aria-pressed={settings.value.finger} title={tr('Le doigt dessine aussi ; sinon il déplace la feuille et seul le stylet dessine')} onClick={() => setSetting('finger', !settings.value.finger)}>{tr('Doigt')}</button>}
        </div></div>}
      </main>
      <aside>
        <View3D />
        <div class="panel">
          <div class="switcher" role="group" aria-label={tr('Panneau')}>
            {([['why', 'Analyse'], ['library', 'Bibliothèque']] as const).map(([k, label]) => (
              <button key={k} aria-pressed={panel.value === k} onClick={() => (panel.value = k)}>{tr(label)}</button>
            ))}
          </div>
          {panel.value === 'why' ? <Analysis /> : <Library />}
        </div>
      </aside>
    </>
  );
}

/** Seul l'espace Molécule part avec la page ; les autres arrivent à leur première ouverture, ou dès que rien ne presse. */
const VIEWS: Readonly<Record<Space, ComponentType>> = {
  molecule: MoleculeSpace,
  stereo: later(() => import('./components/Stereo').then((m) => m.StereoSpace), Waiting),
  cyclohexane: later(() => import('./components/Cyclohexane').then((m) => m.CyclohexaneSpace), Waiting),
  symmetry: later(() => import('./components/Symmetry').then((m) => m.SymmetrySpace), Waiting),
  complexes: later(() => import('./components/Complexes').then((m) => m.Complexes), Waiting),
  reactivity: later(() => import('./components/Reactivity').then((m) => m.ReactivitySpace), Waiting),
  mechanism: later(() => import('./components/Mechanism').then((m) => m.MechanismSpace), Waiting),
  elements: later(() => import('./components/Periodic').then((m) => m.PeriodicSpace), Waiting),
  reagents: later(() => import('./components/Reagents').then((m) => m.Reagents), Waiting),
  bench: later(() => import('./components/Bench').then((m) => m.BenchSpace), Waiting),
};

const NAMES: Readonly<Record<Space, readonly [IconName, string]>> = { molecule: ['pencil', 'Molécule'], stereo: ['rotate-3d', 'Stéréochimie'], cyclohexane: ['hexagon', 'Cyclohexane'], symmetry: ['snowflake', 'Symétrie'], complexes: ['atom', 'Complexes'], reactivity: ['zap', 'Réactivité'], mechanism: ['spline', 'Mécanismes'], elements: ['table-2', 'Éléments'], reagents: ['scale', 'Réactifs'], bench: ['flask-conical', 'Montage'] };
function Nav() {
  const bar = useRef<HTMLElement>(null);
  // Côtés où il reste des onglets à découvrir, quand la barre défile.
  useEffect(() => {
    const e = bar.current!;
    const look = () => { e.dataset.more = [e.scrollLeft > 4 && 'left', e.scrollLeft < e.scrollWidth - e.clientWidth - 4 && 'right'].filter(Boolean).join(' '); };
    const size = new ResizeObserver(look);
    for (const x of [e, ...e.children]) size.observe(x);
    e.addEventListener('scroll', look, { passive: true });
    return () => { size.disconnect(); e.removeEventListener('scroll', look); };
  }, []);
  return (
    <nav ref={bar} class="spaces" aria-label={tr('Espaces de travail')}>
      {SPACES.map((k) => (
        <button key={k} aria-current={space.value === k ? 'page' : undefined} onClick={() => { space.value = k; tab.value = 'draw'; }}><Icon name={NAMES[k][0]} size={17} />{tr(NAMES[k][1])}</button>
      ))}
    </nav>
  );
}

/** Touche Retour d'Android : ferme ce qui est ouvert, puis revient au lieu précédent. Au départ, un second appui met l'application derrière. */
function goBack(e: Event): void {
  const window = document.querySelector<HTMLDialogElement>('dialog[open]');
  if (window) window.close();
  else if (document.querySelector('.top-more.open')) document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  else if (document.querySelector('.pop, .more-list, .options-list, .docs-list')) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  else if (full3d.value) full3d.value = false;
  else if (wideStage.value) wideStage.value = null;
  else if (wideSheet.value) wideSheet.value = false;
  else if (!back()) return;
  e.preventDefault();
}

export function App() {
  const input = useRef<HTMLInputElement>(null);
  const more = useSignal(false);
  useEffect(() => { const away = (e: Event) => { if (!(e.target as Element).closest?.('.top-more, .more-top')) more.value = false; }; addEventListener('pointerdown', away); return () => removeEventListener('pointerdown', away); }, []);
  const open = () => { if (nativePicker()) void openPicked(); else input.current!.click(); };
  useKeyboard(open);
  // Fichiers ouverts depuis le système, avant ou après le démarrage.
  useEffect(() => { void receive(); addEventListener('fichiers', receive); return () => removeEventListener('fichiers', receive); }, []);
  useEffect(() => { addEventListener('retour', goBack); return () => removeEventListener('retour', goBack); }, []);
  useSignalEffect(() => {
    const t = settings.value.theme;
    if (t === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  });
  useSignalEffect(() => { document.documentElement.lang = lang.value; });
  useSignalEffect(() => setUnsaved(unsaved.value, lang.value === 'en'));
  const empty = blankDoc.value;
  const View = VIEWS[space.value];
  const drawable = space.value === 'molecule' ? mol.value.atoms.length > 0 : space.value === 'bench' && bench.value.value.pieces.length + bench.value.value.notes.length > 0 || (views.value[space.value] && extras[space.value]?.ready?.()) || space.value === 'elements' || (space.value === 'mechanism' && mechanism.value.value.steps.length > 0);
  return (
    <div class="app" data-tab={tab.value} data-space={space.value} data-wide={wideSheet.value && (space.value === 'molecule' || space.value === 'bench') ? '' : undefined}>
      <header class="top">
        <h1><img src={dark.value ? './logo-fonce.svg' : './logo-clair.svg'} width="30" height="30" alt="" /><span>{NAME}</span></h1>
        <div class="cluster">
          <button class="tool" title={tr('Annuler (Ctrl Z)')} aria-label={tr('Annuler')} disabled={!canUndo.value} onClick={undo}><Icon name="undo-2" /></button>
          <button class="tool" title={tr('Rétablir (Ctrl Y)')} aria-label={tr('Rétablir')} disabled={!canRedo.value} onClick={redo}><Icon name="redo-2" /></button>
        </div>
        <span class="grow" />
        <div class={`top-more${more.value ? ' open' : ''}`} onClick={() => (more.value = false)}>
        <div class="cluster">
          <button class="tool" title={tr('Ouvrir (Ctrl O)')} aria-label={tr('Ouvrir')} onClick={open}><Icon name="folder-open" /></button>
          <button class="tool" title={tr('Enregistrer (Ctrl S)')} aria-label={tr('Enregistrer')} disabled={empty} onClick={save}><Icon name="save" /></button>
          <button class="tool" title={tr(dark.value ? 'Thème clair' : 'Thème sombre')} aria-label={tr(dark.value ? 'Thème clair' : 'Thème sombre')} onClick={() => setSetting('theme', dark.value ? 'light' : 'dark')}><Icon name={dark.value ? 'sun' : 'moon'} /></button>
          <button class="tool" title={tr('Raccourcis et gestes (?)')} aria-label={tr('Raccourcis et gestes')} onClick={() => (dialog.value = 'help')}><Icon name="circle-help" /></button>
        </div>
        <div class="segments lang" role="group" aria-label={tr('Langue')}>
          {LANGS.map((l) => (
            <button key={l} lang={l} aria-pressed={settings.value.lang === l} title={l === 'fr' ? 'Français' : 'English'} onClick={() => setSetting('lang', l)}>{l.toUpperCase()}</button>
          ))}
        </div>
        </div>
        <button class="tool more-top" title={tr('Fichier, thème, aide, langue')} aria-label={tr('Fichier, thème, aide, langue')} aria-expanded={more.value} onClick={() => (more.value = !more.value)}><Icon name="list-filter" /></button>
        <button class="primary" disabled={!drawable} onClick={() => (dialog.value = space.value !== 'elements' ? 'export' : atomsView.value === 'sheet' ? 'dossier' : 'poster')}><Icon name="image-down" size={18} /><span>{tr('Exporter')}</span></button>
        <input
          ref={input} type="file" hidden accept={anyFile ? undefined : `.${EXT},.${FORMER},.json,.mol,.sdf,.mdl,.smi,.smiles,.txt`}
          onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void openFile(f); }}
        />
      </header>
      <Nav />
      <Tabs />
      <Guard key={space.value}><View /></Guard>
      <div class="notices" role="status">{notice.value && <p class={notice.value.kind}>{trMessage(notice.value.text)}{notice.value.undo && <button onClick={notice.value.undo}>{tr('Annuler')}</button>}</p>}</div>
      <Dialogs />
    </div>
  );
}
