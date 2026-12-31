// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, computed, effect, signal } from '@preact/signals';
import { type ElementData, type Family, type Isotope, type Line, LINES, NO_FILTER, type Filters, type Pair, type Sheet, short } from '../core/atoms';
import { type Block, type Cell, PERIODIC } from '../core/periodic';
import { lang } from './i18n';
import { read, write } from './brand';

// ---------------------------------------------------------------- données, chargées au premier besoin

export const elementData = signal<ElementData | null>(null);
export const nuclides = signal<Readonly<Record<string, readonly Isotope[]>> | null>(null);
export const loadFailed = signal(false);
let sheets: Promise<void> | null = null;
let isotopes: Promise<void> | null = null;
export const loadElements = (): Promise<void> => (sheets ??= import('../data/elements.json').then((m) => { elementData.value = m.default as unknown as ElementData; loadFailed.value = false; }).catch(() => { sheets = null; loadFailed.value = true; }));
export const loadNuclides = (): Promise<void> => (isotopes ??= import('../data/isotopes.json').then((m) => { nuclides.value = m.default as unknown as Record<string, Isotope[]>; loadFailed.value = false; }).catch(() => { isotopes = null; loadFailed.value = true; }));

// ---------------------------------------------------------------- réglages du module

/** Fonctions facultatives : éteintes au départ, pour garder un tableau léger. */
export const EXTRAS = ['trend', 'temperature', 'search', 'compare', 'map', 'quiz', 'boxes'] as const;
export type Extra = (typeof EXTRAS)[number];
/** Couleur des cases quand aucune tendance ni température ne les colore. */
export type Tint = 'block' | 'family';
export type Prefs = Readonly<Record<Extra, boolean>> & { readonly line: Line; readonly tint: Tint; readonly heat: boolean; readonly euro: boolean; readonly rate: number };
/** Cours de référence de la Banque centrale européenne : dollars pour un euro. */
export const RATE = 1.0704;
export const RATE_DATE: Pair = ['16 décembre 2026', '16 December 2026'];
const DEFAULTS: Prefs = { trend: false, temperature: false, search: false, compare: false, map: false, quiz: false, boxes: false, line: 'name', tint: 'block', heat: false, euro: false, rate: RATE };
export const cleanRate = (x: unknown): number | null => (typeof x === 'number' && x >= 0.1 && x <= 10 ? x : null);
export function cleanPrefs(raw: unknown): Prefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const on = Object.fromEntries(EXTRAS.map((k) => [k, r[k] === true])) as Record<Extra, boolean>;
  if (on.trend && on.temperature) on.trend = false;
  return { ...on, line: LINES.includes(r.line as Line) ? (r.line as Line) : DEFAULTS.line, tint: r.tint === 'family' ? 'family' : 'block', heat: r.heat === true, euro: r.euro === true, rate: cleanRate(r.rate) ?? RATE };
}
export const prefs = signal<Prefs>(cleanPrefs(read('tableau')));
effect(() => { write('tableau', prefs.value); });
export const setPref = <K extends keyof Prefs>(k: K, v: Prefs[K]) => batch(() => {
  // Deux façons de colorer les cases ne peuvent pas servir en même temps.
  const other = v === true && k === 'trend' ? { temperature: false } : v === true && k === 'temperature' ? { trend: false } : {};
  prefs.value = { ...prefs.value, ...other, [k]: v };
  if (v === false && (view.value === k)) view.value = 'table';
  if (v === false && k === 'search') filters.value = NO_FILTER;
});

/** Choisir les blocs ou les familles éteint les couleurs de tendance et de température. */
export const setTint = (tint: Tint) => (batch(() => { lit.value = null; prefs.value = { ...prefs.value, tint, trend: false, temperature: false }; }));

// ---------------------------------------------------------------- navigation

export type View = 'table' | 'sheet' | 'compare' | 'map' | 'quiz';
export const view = signal<View>('table');
/** Élément ouvert dans la fiche, et onglet de la fiche. */
export const chosen = signal(26);
export const sheetTab = signal<'facts' | 'isotopes'>('facts');
export const rival = signal(29);
export const filters = signal<Filters>(NO_FILTER);
export const temperature = signal(298);
/** Bloc ou famille mis en valeur depuis la légende. */
export const lit = signal<Block | Family | `g${number}` | null>(null);
export const openSheet = (z: number, at: 'facts' | 'isotopes' = 'facts') => batch(() => { chosen.value = z; sheetTab.value = at; view.value = 'sheet'; });
export const sheetOf = (z: number): Sheet => elementData.value!.fiches[z - 1];
export const cellOf = (z: number): Cell => PERIODIC[z - 1];
export const current = computed(() => (elementData.value ? sheetOf(chosen.value) : null));

// ---------------------------------------------------------------- écriture

export const say = (p: Pair): string => p[lang.value === 'fr' ? 0 : 1];
export const nameOf = (c: Cell): string => (lang.value === 'fr' ? c.name : c.english);
export const Named = (c: Cell): string => { const n = nameOf(c); return n[0].toUpperCase() + n.slice(1); };
/** Nombre écrit selon la langue : virgule et espaces fines, ou point et virgules. */
export function write10(x: number, digits = 3): string {
  const t = short(x, digits).replace('-', '−');
  const [int, dec] = t.includes('×') || t.startsWith('10') && /[⁰-⁹⁻¹²³]/.test(t) ? [t, undefined] : t.split('.');
  if (dec === undefined && !/^−?\d+$/.test(int)) return lang.value === 'fr' ? t.replace('.', ',') : t;
  const grouped = int.replace(/\B(?=(\d{3})+$)/g, lang.value === 'fr' ? '\u202f' : ',');
  const all = int.replace('−', '').length > 4 ? grouped : int;
  return dec === undefined ? all : `${all}${lang.value === 'fr' ? ',' : '.'}${dec}`;
}
export const celsius = (K: number): string => write10(Math.round((K - 273.15) * (Math.abs(K - 273.15) < 100 ? 10 : 1)) / (Math.abs(K - 273.15) < 100 ? 10 : 1), 5);
