// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import brand from '../../marque/marque.json';

/** Nom, extension et ancien nom de l'application. Tout vient de `marque/marque.json`. */
export const { name: NAME, extension: EXT } = brand;
/** Extension et format des fichiers de l'ancien nom, toujours lus. */
export const FORMER = brand.former.extension;
export const isFormat = (v: unknown): boolean => v === EXT || v === FORMER;

/** Donne aux données gardées sous l'ancien nom leur nouvelle clé. Une donnée déjà écrite sous le nouveau nom l'emporte ; rien n'est perdu si le stockage refuse. */
export function migrate(store: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>): void {
  const old = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k): k is string => !!k?.startsWith(`${FORMER}.`));
  for (const k of old) {
    const next = EXT + k.slice(FORMER.length);
    const value = store.getItem(k);
    if (value === null || store.getItem(next) !== null) continue;
    // La copie double la place occupée : l'original part d'abord, et revient si l'écriture échoue.
    store.removeItem(k);
    try { store.setItem(next, value); } catch { store.setItem(k, value); }
  }
}
try { migrate(localStorage); } catch { /* Stockage interdit : l'application marche sans. */ }

/** Lit une donnée gardée par l'application, `null` si elle manque ou est abîmée. */
export function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(`${EXT}.${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
/** Faux si le stockage est plein ou interdit : le travail reste enregistrable dans un fichier. */
export function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(`${EXT}.${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
