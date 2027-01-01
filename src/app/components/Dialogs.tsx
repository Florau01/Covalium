// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { computed, signal, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { writeMolfile } from '../../core/molfile';
import { LIGHT, tagPosition, toSvg } from '../../draw/scene';
import { rasterise, saveFile } from '../platform';
import { save } from '../files';
import { cip, closeTabs, formulaMode, mol, notify, setSetting, type Settings, settings, space, title } from '../state';
import { Elements } from './Elements';
import { Modal } from './Modal';
import { closeNow } from './Tabs';
import { later } from './Later';
import { extras } from '../spaces';
import { tr } from '../i18n';

export const dialog = signal<'export' | 'poster' | 'dossier' | 'help' | 'elements' | 'about' | null>(null);

/** Onglets dont la fermeture attend une réponse ; `names` cite ceux qui ne sont pas enregistrés. */
export const closing = signal<{ readonly ids: ReadonlySet<number>; readonly names: readonly string[] } | null>(null);

function Closing({ ids, names }: { ids: ReadonlySet<number>; names: readonly string[] }) {
  const done = () => (closing.value = null);
  const [name] = names;
  if (ids.size > 1) return (
    <Modal title={tr('Fermer sans enregistrer ?')} onClose={done}>
      <p>{names.length > 1 ? tr('{n} de ces onglets ne sont pas enregistrés dans un fichier :', { n: names.length }) : tr('Un de ces onglets n’est pas enregistré dans un fichier :')}</p>
      <ul class="facts">{names.slice(0, 6).map((n, i) => <li key={i}>{n}</li>)}{names.length > 6 && <li>…</li>}</ul>
      <div class="actions end">
        <button class="secondary" onClick={done}>{tr('Garder ouverts')}</button>
        <button class="secondary danger" onClick={() => { done(); closeNow(ids); }}>{tr('Tout fermer sans enregistrer')}</button>
      </div>
    </Modal>
  );
  return (
    <Modal title={tr('Fermer sans enregistrer ?')} onClose={done}>
      <p>{tr('« {name} » n’est pas enregistré dans un fichier. Si tu fermes cet onglet, son contenu sera perdu.', { name })}</p>
      <div class="actions end">
        <button class="secondary" onClick={done}>{tr('Garder ouvert')}</button>
        <button class="secondary danger" onClick={() => { done(); closeNow(ids); }}>{tr('Fermer sans enregistrer')}</button>
        <button class="primary" onClick={async () => { if (await save()) { done(); closeTabs(ids); } }}>{tr('Enregistrer et fermer')}</button>
      </div>
    </Modal>
  );
}

const hide = () => (dialog.value = null);

const options = signal({ color: false, terminal: false, tags: false, transparent: true, plain: false, titles: true });
const drawing = computed(() => {
  const m = mol.value;
  const o = options.value;
  const made = extras[space.value]?.draw?.(o);
  if (made) return made;
  const c = cip.value;
  const tags = o.tags && c.state === 'ok' && c.mol === m
    ? c.value.labels.map((l) => ({
        text: l.descriptor, color: o.color ? (/[RrZz]$/.test(l.descriptor) ? '#1c4fa0' : '#b01b6c') : '#000000',
        at: l.unit.kind === 'TH' ? tagPosition(m, { atom: l.unit.focus }, 0.5, formulaMode.value) : tagPosition(m, { bond: l.unit.bond }, 0.48, formulaMode.value),
      }))
    : [];
  return toSvg(m, { color: o.color ? LIGHT : null, terminal: o.terminal, mode: formulaMode.value, overlap: settings.value.overlap, background: o.transparent ? null : '#ffffff', tags });
});

function Export() {
  const url = useSignal('');
  const setup = space.value === 'bench';
  const steps = space.value === 'mechanism';
  const field = space.value === 'complexes';
  const alone = !setup && !steps && !field;
  const { svg, width, height } = drawing.value;
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    url.value = u;
    return () => URL.revokeObjectURL(u);
  }, [svg]);
  const run = async (fn: () => Promise<string | false>) => {
    try {
      const done = await fn();
      if (done) notify(done);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Export impossible', 'error');
    }
  };
  const write = (name: string, data: () => Promise<Blob> | Blob) => run(async () => (await saveFile(name, await data())) && `${name} enregistré`);
  const box = (k: keyof typeof options.value, label: string) => (
    <label class="check">
      <input type="checkbox" checked={options.value[k]} onChange={(e) => (options.value = { ...options.value, [k]: e.currentTarget.checked })} />{tr(label)}
    </label>
  );
  return (
    <Modal title={tr('Exporter')} onClose={hide}>
      <div class={`sheet ${options.value.transparent ? 'clear' : ''}`}>{url.value && <img src={url.value} alt={tr('Aperçu de l’export')} />}</div>
      <div class="checks">
        {setup && box('plain', 'Noir et blanc')}
        {!setup && box('color', steps || field ? 'En couleur' : 'Hétéroatomes en couleur')}
        {steps && box('titles', 'Titres des étapes')}
        {alone && box('tags', 'Descripteurs R/S et Z/E')}
        {alone && formulaMode.value === 'skeletal' && box('terminal', 'CH₃ terminaux')}
        {box('transparent', 'Fond transparent')}
      </div>
      <div class="actions">
        <button class="primary" onClick={() => write(`${title.value}.svg`, () => new Blob([svg], { type: 'image/svg+xml' }))}>{tr('Enregistrer en SVG')}</button>
        <button class="primary" onClick={() => write(`${title.value}.png`, () => rasterise(svg, width, height, 4))}>{tr('Enregistrer en PNG')}</button>
        <button class="secondary" onClick={() => run(async () => {
          if (!('ClipboardItem' in globalThis)) throw new Error('Ce navigateur ne sait pas copier une image');
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': rasterise(svg, width, height, 4) })]);
          return 'Image copiée';
        })}>{tr('Copier l’image')}</button>
        {alone && <button class="secondary" onClick={() => write(`${title.value}.mol`, () => new Blob([writeMolfile(mol.value, title.value)], { type: 'chemical/x-mdl-molfile' }))}>Molfile</button>}
      </div>
      <p class="muted">{tr('Le SVG reste net à toutes les tailles dans Word, LibreOffice ou LaTeX. Le PNG est enregistré en haute définition.')}</p>
    </Modal>
  );
}

const PosterDialog = later(() => import('./Poster').then((m) => m.PosterDialog), () => null);
const About = later(() => import('./About').then((m) => m.About), () => null);
const DossierDialog = later(() => import('./Poster').then((m) => m.DossierDialog), () => null);

const KEYS: ReadonlyArray<readonly [string, string]> = [
  ['V', 'Sélectionner'], ['X', 'Gommer'], ['Molette', 'Zoomer'], ['Clic droit ou molette enfoncée', 'Déplacer la feuille, ou la molécule en 3D'], ['Espace maintenu', 'Déplacer la feuille'], ['Deux doigts sur le pavé tactile', 'Déplacer la feuille ; pincer pour zoomer'], ['Maj et clic', 'Ajouter à la sélection, ou retirer'], ['Double-clic', 'Sélectionner toute la molécule'],
  ['1, 2, 3', 'Liaison simple, double, triple'], ['W, D', 'Coin plein, coin hachuré'], ['K', 'Chaîne'],
  ['A', 'Benzène'], ['5, 6, 7, 8', 'Cycles'], ['C, N, O, S, P, F, I, H', 'Atome ; remplace celui sous le pointeur'], ['L, B', 'Chlore, brome'], ['R', 'Groupe quelconque R'],
  ['+, −', 'Charge de l’atome sous le pointeur'], ['Suppr', 'Effacer la sélection'], ['Ctrl Z, Ctrl Y', 'Annuler, rétablir'],
  ['Ctrl C, X, V', 'Copier, couper, coller (SMILES compris)'], ['Ctrl D', 'Dupliquer la sélection'], ['Ctrl A', 'Tout sélectionner'], ['Ctrl S, Ctrl O', 'Enregistrer, ouvrir'], ['Ctrl K', 'Chercher une molécule'],
  ['Ctrl et clic de molette sur un onglet', 'Le fermer sans question ni enregistrement'], ['Ctrl Maj T', 'Rouvrir le dernier onglet fermé'],
  ['Alt', 'Angle libre pendant un tracé'],
];
const BENCH_KEYS: typeof KEYS = [
  ['Clic sur une pièce', 'L’emboîter sur la pièce choisie'], ['Glisser', 'Déplacer tout le montage'], ['Alt et glisser', 'Sortir une pièce du montage'], ['Double-clic', 'Écrire dans une légende, ou prendre tout le montage'], ['M', 'Déplacer la feuille sans toucher aux pièces'], ['T', 'Ajouter une légende'], ['R', 'Tourner de 15°'], ['Flèches', 'Déplacer finement'],
];

/** Réglages de gestes, gardés d'une fois à l'autre. */
function Gestures() {
  const pick = <K extends 'select' | 'wheel' | 'pad'>(k: K, label: string, list: ReadonlyArray<readonly [Settings[K], string]>) => (
    <div class="field"><span>{tr(label)}</span><div class="segments" role="group" aria-label={tr(label)}>{list.map(([v, n]) => <button key={v} aria-pressed={settings.value[k] === v} onClick={() => setSetting(k, v)}>{tr(n)}</button>)}</div></div>
  );
  return (
    <div class="gesture-settings">
      {pick('select', 'Sélection', [['auto', 'Automatique'], ['box', 'Rectangle'], ['lasso', 'Lasso']])}
      <p class="muted">{tr('Automatique : un rectangle à la souris, un tracé libre au stylet ou au doigt.')}</p>
      {pick('wheel', 'Molette de la souris', [['zoom', 'Zoomer'], ['pan', 'Faire défiler']])}
      {pick('pad', 'Deux doigts sur le pavé tactile', [['pan', 'Déplacer'], ['zoom', 'Zoomer']])}
      <p class="muted">{tr('Avec Ctrl, la molette zoome toujours. Si ton appareil est mal reconnu, donne le même geste aux deux.')}</p>
    </div>
  );
}

function Help() {
  // Au doigt, les gestes comptent plus que les raccourcis du clavier.
  const touch = matchMedia('(pointer: coarse)').matches;
  const keys = (
    <>
      <h3>{tr('Clavier')}</h3>
      <dl class="keys">{KEYS.map(([k, v]) => <div key={k}><dt>{tr(k)}</dt><dd>{tr(v)}</dd></div>)}</dl>
      <h3>{tr('Montage')}</h3>
      <dl class="keys">{BENCH_KEYS.map(([k, v]) => <div key={k}><dt>{tr(k)}</dt><dd>{tr(v)}</dd></div>)}</dl>
    </>
  );
  const gestures = (
    <>
      <h3>{tr('Tablette')}</h3>
      <p>{tr('Deux doigts déplacent et agrandissent la feuille. Dès que tu utilises un stylet, le doigt ne dessine plus : tu peux poser la main. Le bouton « Doigt », sur la feuille, le fait dessiner aussi. Le bout gomme du stylet efface.')}</p>
    </>
  );
  return (
    <Modal title={tr('Raccourcis et gestes')} onClose={hide}>
      {touch ? <>{gestures}<Gestures />{keys}</> : <><Gestures />{keys}{gestures}</>}
      <h3>{tr('D’où viennent les résultats')}</h3>
      <p>{tr('Les descripteurs suivent les règles CIP (IUPAC 2013) par un algorithme exact, contrôlé sur une suite publiée de composés de référence. La géométrie 3D vient d’OpenChemLib et du champ de force MMFF94s. Rien n’est deviné, et rien ne quitte ton appareil.')}</p>
      <p>{tr('Les fiches des éléments viennent de bases publiques (NIST, NUBASE2020, CRC, règlement CLP…), recoupées entre elles ; chaque rubrique cite ses sources. Une valeur jamais mesurée porte la mention « prédit ».')}</p>
      <p>{tr('Les groupes ponctuels, les tables de caractères et les stéréoisomères des complexes sont calculés à partir de la géométrie et des rotations du polyèdre. Les complexes sont des structures idéalisées, sans calcul d’énergie.')}</p>
      <p><button class="link" onClick={() => (dialog.value = 'about')}>{tr('Confidentialité, mentions légales et licences')}</button></p>
    </Modal>
  );
}

export function Dialogs() {
  if (closing.value) return <Closing {...closing.value} />;
  switch (dialog.value) {
    case 'export': return <Export />;
    case 'poster': return <PosterDialog close={hide} />;
    case 'dossier': return <DossierDialog close={hide} />;
    case 'help': return <Help />;
    case 'elements': return <Elements close={hide} />;
    case 'about': return <About close={hide} />;
    default: return null;
  }
}
