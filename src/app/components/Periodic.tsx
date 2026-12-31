// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { computed, signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { FAMILIES, type Family, family, FAMILY_NAMES, LINES, matches, NO_FILTER, type Phase, phaseAt, SERIES, trend } from '../../core/atoms';
import { type Block, type Cell, PERIODIC } from '../../core/periodic';
import { celsius, cellOf, chosen, current, elementData, type Extra, EXTRAS, filters, lit, loadElements, loadFailed, Named, openSheet, prefs, say, setPref, setTint, sheetOf, temperature, type View, view, write10 } from '../atoms';
import { cellLines, confText, familyName, groupText, lineHelp, lineText, LINE_NAMES, linePredicted, massText, PHASES } from '../fields';
import { colon, tr } from '../i18n';
import { remember } from '../spaces';
import { heat } from '../tints';
import { Compare } from './ElementCompare';
import { Quiz } from './ElementQuiz';
import { ElementSheet } from './ElementSheet';
import { Icon } from './Icon';
import { NuclideMap } from './Nuclides';
import { Up } from './Up';

const EXTRA_TEXT: Readonly<Record<Extra, readonly [string, string]>> = {
  trend: ['Couleurs de tendance', 'Plus la valeur choisie est grande, plus la case est foncée. En multicolore, du bleu au rouge.'],
  temperature: ['Curseur de température', 'Montre quels éléments sont solides, liquides ou gazeux.'],
  search: ['Recherche et filtres', 'Par nom, symbole, numéro, bloc, état ou famille.'],
  compare: ['Comparer deux éléments', 'Toutes les grandeurs côte à côte.'],
  map: ['Carte des isotopes', 'Tous les noyaux connus, selon leurs protons et leurs neutrons.'],
  quiz: ['Quiz', 'Symboles, noms, places et configurations.'],
  boxes: ['Cases quantiques', 'Le remplissage des orbitales, dans la fiche.'],
};
const TITLES: Readonly<Record<Exclude<View, 'sheet'>, string>> = { table: 'Tableau', compare: 'Comparer', map: 'Carte des isotopes', quiz: 'Quiz' };

/** Case survolée ou atteinte au clavier. */
const hot = signal<number | null>(null);
const optionsOpen = signal(false);
remember('elements', {
  get: () => (view.value === 'sheet' ? `sheet:${chosen.value}` : view.value),
  set: (v) => { const [k, z] = v.split(':'); if (z) openSheet(Number(z)); else view.value = k as View; },
});

export function PeriodicSpace() {
  useEffect(() => { void loadElements(); }, []);
  if (!elementData.value) return <main class="workshop"><div class="work"><p class="muted loading">{tr(loadFailed.value ? 'Les données n’ont pas pu être chargées. Recharge la page.' : 'Chargement des données…')}</p></div></main>;
  const v = view.value;
  const p = prefs.value;
  const tabs: [View, string][] = [['table', tr(TITLES.table)], ['sheet', Named(cellOf(chosen.value))], ...(['compare', 'map', 'quiz'] as const).filter((k) => p[k]).map((k): [View, string] => [k, tr(TITLES[k])])];
  return (
    <main class="workshop atoms">
      <div class="atoms-bar">
        <div class="subnav segments" role="group" aria-label={tr('Éléments')}>
          {tabs.map(([k, name]) => <button key={k} aria-pressed={v === k} onClick={() => (view.value = k)}>{name}</button>)}
        </div>
        <Options />
      </div>
      <div class="work" key={v === 'sheet' ? `sheet${chosen.value}` : v}>{v === 'table' ? <Table /> : v === 'sheet' ? <ElementSheet s={current.value!} c={cellOf(chosen.value)} /> : v === 'compare' ? <Compare /> : v === 'map' ? <NuclideMap /> : <Quiz />}</div>
    </main>
  );
}

function Options() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!optionsOpen.value) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) optionsOpen.value = false; };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { optionsOpen.value = false; box.current?.querySelector('button')?.focus(); } };
    addEventListener('pointerdown', out);
    addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', key); };
  }, [optionsOpen.value]);
  const n = EXTRAS.filter((k) => prefs.value[k]).length;
  return (
    <div class="options" ref={box}>
      <button class="secondary" aria-expanded={optionsOpen.value} onClick={() => (optionsOpen.value = !optionsOpen.value)}><Icon name="settings-2" size={17} />{tr('Options')}{n > 0 && <span class="count">{n}</span>}</button>
      {optionsOpen.value && (
        <div class="options-list" role="group" aria-label={tr('Fonctions facultatives')}>
          <p class="muted">{tr('Tout est éteint au départ. Allume seulement ce qui te sert.')}</p>
          {EXTRAS.map((k) => (
            <label key={k} class="switch"><input type="checkbox" role="switch" checked={prefs.value[k]} onChange={(e) => setPref(k, e.currentTarget.checked)} /><span>{tr(EXTRA_TEXT[k][0])}<small>{tr(EXTRA_TEXT[k][1])}</small></span></label>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- tableau

const ranks = computed(() => (elementData.value && prefs.value.trend ? trend(elementData.value.fiches, prefs.value.line) : null));
const kept = computed((): ReadonlySet<number> | null => {
  const f = filters.value;
  if (!elementData.value || !prefs.value.search || JSON.stringify(f) === JSON.stringify(NO_FILTER)) return null;
  return new Set(PERIODIC.filter((c) => matches(c, sheetOf(c.z), f)).map((c) => c.z));
});
/** Place sur la grille ; le bloc f est décalé d'un interligne. */
export const spot = (c: Cell): Record<string, string | number> => ({ gridRow: c.row + (c.block === 'f' ? 1 : 0), gridColumn: c.column });

/** Première ligne occupée de chaque colonne : le numéro du groupe se place juste au-dessus. */
const HEADS = Array.from({ length: 18 }, (_, i) => Math.min(...PERIODIC.filter((c) => c.column === i + 1 && c.block !== 'f').map((c) => c.row)));

/** Case voisine dans une direction, en sautant les vides. */
export function neighbour(z: number, dx: number, dy: number): number {
  const from = PERIODIC[z - 1];
  if (dx) return Math.min(118, Math.max(1, z + dx));
  const list = PERIODIC.filter((c) => (dy > 0 ? c.row > from.row : c.row < from.row) && Math.abs(c.column - from.column) <= (c.block === 'f' || from.block === 'f' ? 1 : 0));
  const rows = list.map((c) => c.row);
  const row = dy > 0 ? Math.min(...rows) : Math.max(...rows);
  return list.filter((c) => c.row === row).sort((a, b) => Math.abs(a.column - from.column) - Math.abs(b.column - from.column))[0]?.z ?? z;
}
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Table() {
  const p = prefs.value;
  const host = useRef<HTMLDivElement>(null);
  const keep = kept.value;
  const colored = !!ranks.value?.size;
  const T = temperature.value;
  const move = (e: KeyboardEvent, z: number) => {
    const a = ARROWS[e.key];
    if (!a) return;
    e.preventDefault();
    host.current?.querySelector<HTMLElement>(`[data-z="${neighbour(z, a[0], a[1])}"]`)?.focus();
  };
  const plain = !p.temperature && !colored;
  const glow = plain ? lit.value : null;
  const legend = (k: Block | Family | `g${number}`, cls: string, name: string) => <button key={k} aria-pressed={lit.value === k} title={tr('Mettre en valeur')} onClick={() => (lit.value = lit.value === k ? null : k)}><i class={cls} />{name}</button>;
  const focusable = hot.value ?? chosen.value;
  return (
    <div class="table-view">
      <div class="under" role="group" aria-label={tr('Ligne sous chaque symbole')}>
        <span class="muted">{tr('Sous chaque symbole')}</span>
        {LINES.map((l) => <button key={l} class="chip" title={lineHelp(l)} aria-pressed={p.line === l} onClick={() => setPref('line', l)}>{tr(LINE_NAMES[l][0])}</button>)}
        <span class="tint-choice" role="group" aria-label={tr('Couleurs')}><span class="muted">{tr('Couleurs')}</span>{([['block', 'Blocs'], ['family', 'Familles']] as const).map(([k, t]) => <button key={k} class="chip" aria-pressed={!p.trend && !p.temperature && p.tint === k} onClick={() => setTint(k)}>{tr(t)}</button>)}
          {p.trend && ([[false, 'Tendance en bleu'], [true, 'Tendance multicolore']] as const).map(([k, t]) => <button key={t} class="chip" aria-pressed={p.heat === k} onClick={() => setPref('heat', k)}>{tr(t)}</button>)}</span>
      </div>
      {p.search && <Search found={keep?.size ?? 118} />}
      {p.temperature && <Heat />}
      <div class="wide-scroll">
        <div class={`big-table${p.line === 'config' ? ' config-line' : ''}`} ref={host} role="group" aria-label={tr('Tableau périodique')} onPointerLeave={() => (hot.value = null)}>
          {HEADS.map((row, i) => { const g = i + 1; const name = `${tr('Groupe {g}', { g })}${SERIES[g] ? `, ${say(SERIES[g])}` : ''}`; return <button key={`g${g}`} class="group-no" tabIndex={-1} style={{ gridRow: row, gridColumn: g }} title={name} aria-label={name} aria-pressed={glow === `g${g}`} disabled={!plain} onClick={() => (lit.value = lit.value === `g${g}` ? null : `g${g}`)}>{g}</button>; })}
          {PERIODIC.map((c) => {
            const s = sheetOf(c.z);
            const rank = ranks.value?.get(c.symbol);
            const phase = p.temperature ? phaseAt(s, T) : null;
            const cls = phase ? `phase-${phase === '?' ? 'x' : phase}` : colored ? (rank === undefined ? 'no-rank' : p.heat ? 'heat-bg' : 'rank-bg') : p.tint === 'family' ? `fam-${family(c.z)}` : `bloc-${c.block}`;
            const lines = cellLines(c, p.line); const text = lines.join(' ');
            const wide = Math.max(...lines.map((t) => t.replace(/[⁰¹²³⁴-⁹⁺⁻]/g, '').length + (p.line === 'config' ? 0.55 * (t.match(/[⁰¹²³⁴-⁹]/g)?.length ?? 0) : 0)));
            return (
              <button
                key={c.z} data-z={c.z} class={`${cls}${(keep && !keep.has(c.z)) || (glow && glow !== c.block && glow !== family(c.z) && glow !== `g${c.group}`) ? ' off' : ''}`} style={{ ...spot(c), gridRow: Number(spot(c).gridRow) + 1, '--n': Math.max(5, wide), ...(rank !== undefined ? p.heat ? { '--heat': `light-dark(${heat(rank, 'light')}, ${heat(rank, 'dark')})` } : { '--t': rank.toFixed(3) } : {}) }}
                tabIndex={c.z === focusable ? 0 : -1} aria-label={`${Named(c)}, ${c.symbol}, ${c.z}${p.line === 'name' ? '' : `, ${text}`}`}
                onClick={() => openSheet(c.z)} onPointerEnter={() => (hot.value = c.z)} onFocus={() => (hot.value = c.z)} onKeyDown={(e) => move(e, c.z)}
              ><small>{c.z}</small><b>{c.symbol}</b><span class={`${linePredicted(s, p.line) ? 'guess' : ''}`}>{lines.map((t, i) => <>{i > 0 && <br />}<Up key={i} t={t} /></>)}</span></button>
            );
          })}
          <Preview z={hot.value} />
        </div>
      </div>
      <p class="blocks">
        {p.temperature ? (['s', 'l', 'g', '?'] as Phase[]).map((k) => <span key={k}><i class={`phase-${k === '?' ? 'x' : k}`} />{tr(PHASES[k])}</span>)
          : colored ? <span class="scale">{tr(LINE_NAMES[p.line][0])}{colon()}{tr('faible')}<i class={p.heat ? 'ramp hot' : 'ramp'} style={p.heat ? { background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((t) => `light-dark(${heat(t, 'light')}, ${heat(t, 'dark')})`).join(', ')})` } : undefined} />{tr('élevée')}{ranks.value!.size < 118 && <><i class="no-rank" />{tr('Pas de donnée')}</>}</span>
          : p.tint === 'family' ? <>{FAMILIES.map((f) => legend(f, `fam-${f}`, tr(FAMILY_NAMES[f])))}{([15, 16] as const).map((g) => legend(`g${g}`, 'column-mark', tr('Groupe {g}{c} {n}', { g, c: colon().trimEnd(), n: say(SERIES[g]) })))}</>
          : (['s', 'p', 'd', 'f'] as const).map((b) => legend(b, `bloc-${b}`, tr('Bloc {b}', { b })))}
        {glow?.startsWith('g') && !(p.tint === 'family' && ['g15', 'g16'].includes(glow)) && <span>{tr('Groupe {g}', { g: glow.slice(1) })}{SERIES[Number(glow.slice(1))] && `, ${say(SERIES[Number(glow.slice(1))])}`}</span>}
        {ranks.value?.size === 0 && <span>{tr('Pas de tendance à colorer pour cette ligne : choisis une grandeur chiffrée.')}</span>}
        {PERIODIC.some((c) => linePredicted(sheetOf(c.z), p.line)) && <span><em class="guess">123</em>{tr('valeur prédite')}</span>}
      </p>
    </div>
  );
}

/** Résumé de la case survolée, dans le vide en haut du tableau. */
function Preview({ z }: { z: number | null }) {
  const line = prefs.value.line;
  if (z === null) return <div class="preview muted" aria-hidden="true"><p>{tr('Touche un élément pour ouvrir sa fiche.')}</p><p>{lineHelp(line)}</p></div>;
  const c = cellOf(z);
  const s = sheetOf(z);
  return (
    <div class="preview" aria-hidden="true">
      <div class={`stamp ${prefs.value.tint === 'family' ? `fam-${family(z)}` : `bloc-${c.block}`}`}><small>{z}</small><b>{c.symbol}</b></div>
      <div><strong>{Named(c)}</strong><p>{familyName(z)}{c.group ? <small class="muted"> {groupText(c)}</small> : null}</p><p>{massText(s)} g/mol</p><p><Up t={confText(s.conf)} /></p></div>
      {!['name', 'mass', 'config'].includes(line) && <p class="preview-line">{tr(LINE_NAMES[line][0])}{colon()}<b><Up t={lineText(c, line)} /></b></p>}
    </div>
  );
}

function Heat() {
  const T = temperature.value;
  const count = (k: Phase) => PERIODIC.filter((c) => phaseAt(sheetOf(c.z), T) === k).length;
  const set = (x: number) => { if (Number.isFinite(x)) temperature.value = Math.round(Math.min(6000, Math.max(0, x))); };
  // Le curseur est resserré vers le froid, où beaucoup d'éléments changent d'état.
  const pos = Math.sqrt(T / 6000) * 1000;
  return (
    <div class="heat">
      <label><Icon name="thermometer" size={18} /><span class="sr">{tr('Température')}</span><input type="range" min="0" max="1000" step="1" value={pos} aria-valuetext={`${T} K`} onInput={(e) => set(6000 * (Number(e.currentTarget.value) / 1000) ** 2)} /></label>
      <output><b>{celsius(T)} °C</b> <span class="muted">({write10(T, 4)} K)</span></output>
      <div class="row">{([[298, 'Ambiante'], [77, 'Azote liquide'], [1811, 'Fer fondu']] as const).map(([k, n]) => <button key={k} class="chip" aria-pressed={T === k} onClick={() => set(k)}>{tr(n)}</button>)}</div>
      <p class="muted">{tr('{s} solides, {l} liquides, {g} gaz sous une atmosphère', { s: count('s'), l: count('l'), g: count('g') })}</p>
    </div>
  );
}

function Search({ found }: { found: number }) {
  const f = filters.value;
  const set = (x: Partial<typeof f>) => (filters.value = { ...f, ...x });
  const pick = <K extends 'block' | 'state' | 'kind' | 'radio'>(k: K, v: (typeof f)[K]) => set({ [k]: f[k] === v ? null : v } as Partial<typeof f>);
  const enter = (e: KeyboardEvent) => { if (e.key === 'Enter' && kept.value?.size) openSheet([...kept.value][0]); };
  return (
    <div class="finder">
      <label class="find"><Icon name="search" size={17} /><input type="search" value={f.text} placeholder={tr('Nom, symbole ou numéro')} aria-label={tr('Chercher un élément')} maxLength={40} onInput={(e) => set({ text: e.currentTarget.value })} onKeyDown={enter} /></label>
      <div class="row" role="group" aria-label={tr('Filtres')}>
        {(['s', 'p', 'd', 'f'] as const).map((b) => <button key={b} class="chip" aria-pressed={f.block === b} onClick={() => pick('block', b)}>{tr('Bloc {b}', { b })}</button>)}
        <span class="rule-v" />
        {([['metal', 'Métaux'], ['metalloid', 'Métalloïdes'], ['nonmetal', 'Non-métaux']] as const).map(([k, n]) => <button key={k} class="chip" aria-pressed={f.kind === k} onClick={() => pick('kind', k)}>{tr(n)}</button>)}
        <span class="rule-v" />
        {(['s', 'l', 'g'] as const).map((k) => <button key={k} class="chip" aria-pressed={f.state === k} onClick={() => pick('state', k)}>{tr(PHASES[k])}</button>)}
        <span class="rule-v" />
        <button class="chip" aria-pressed={f.radio === true} onClick={() => pick('radio', true)}>{tr('Radioactifs')}</button>
        <button class="chip" aria-pressed={f.radio === false} onClick={() => pick('radio', false)}>{tr('Stables')}</button>
      </div>
      <p class="muted" role="status">{found === 118 ? tr('118 éléments') : found === 1 ? Named(cellOf([...(kept.value ?? [])][0])) : tr('{n} éléments', { n: found })}</p>
      {kept.value && <button class="link" onClick={() => (filters.value = NO_FILTER)}>{tr('Tout effacer')}</button>}
    </div>
  );
}
