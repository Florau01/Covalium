// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';

export type Lang = 'fr' | 'en';
export const LANGS: readonly Lang[] = ['fr', 'en'];
export const lang = signal<Lang>('fr');

/** Dictionnaire anglais, téléchargé seulement si l'anglais sert. Le texte français est la clé. */
export const english = signal<{ readonly EN: Readonly<Record<string, string>>; readonly PATTERNS: ReadonlyArray<readonly [RegExp, string]> } | null>(null);
let coming: Promise<void> | null = null;
export const loadEnglish = (): Promise<void> => (coming ??= import('./en').then((m) => { english.value = m; }, (e) => { coming = null; throw e; }));

const fill = (s: string, vars?: Readonly<Record<string, string | number>>) =>
  vars ? s.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all)) : s;

/** Une clé peut venir d'un texte saisi : on ne lit que les entrées du dictionnaire, jamais « constructor ». */
/** Traduction anglaise d'un texte, quelle que soit la langue affichée ; rien tant que le dictionnaire n'est pas là. */
export const known = (fr: string): string | undefined => (english.value && Object.hasOwn(english.value.EN, fr) ? english.value.EN[fr] : undefined);

/** Traduit un texte de l'interface. */
export function tr(fr: string, vars?: Readonly<Record<string, string | number>>): string {
  return fill(lang.value === 'en' ? (known(fr) ?? fr) : fr, vars);
}

/** Traduit un message produit par le moteur ou un worker, toujours émis en français. */
export function trMessage(fr: string): string {
  if (lang.value === 'fr') return fr;
  const text = known(fr);
  if (text) return text;
  for (const [re, en] of english.value?.PATTERNS ?? []) {
    const m = re.exec(fr);
    if (m) return en.replace(/\$(\d)/g, (_, k: string) => trMessage(m[Number(k)]));
  }
  return fr;
}

/** Texte double « français|anglais », pour les longs commentaires de chimie rangés à côté des données. */
export const both = (t: string): string => { const [fr, en] = t.split('|'); return lang.value === 'fr' ? fr : (en ?? fr); };
/** Deux-points suivi d'une valeur : espace insécable avant en français, rien en anglais. */
export const colon = (): string => (lang.value === 'fr' ? '\u00a0: ' : ': ');
/** Point-virgule entre deux éléments d'une liste. */
export const semicolon = (): string => (lang.value === 'fr' ? '\u00a0; ' : '; ');
/** Pourcentage : 12 % en français, 12% en anglais. */
export const percent = (n: string): string => (lang.value === 'fr' ? `${n}\u00a0%` : `${n}%`);
/** Nombre décimal selon l'usage de la langue. */
export const num = (x: number, digits: number): string => (lang.value === 'fr' ? x.toFixed(digits).replace('.', ',') : x.toFixed(digits));
/** Nombre sans zéros inutiles, avec un vrai signe moins. */
export const dec = (x: number, digits = 2): string => { const t = String(Number(x.toFixed(digits))).replace('-', '−'); return lang.value === 'fr' ? t.replace('.', ',') : t; };
