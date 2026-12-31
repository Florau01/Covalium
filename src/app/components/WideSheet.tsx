// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { wideSheet } from '../state';
import { tr } from '../i18n';
import { Icon } from './Icon';

/** Petits écrans : la feuille prend tout l'écran, avec ses outils seulement. */
export const WideSheet = () => {
  const on = wideSheet.value;
  const name = tr(on ? 'Quitter le plein écran' : 'Dessin en plein écran');
  return <button class="tool small-only" title={name} aria-label={name} aria-pressed={on} onClick={() => (wideSheet.value = !on)}><Icon name={on ? 'minimize-2' : 'maximize-2'} size={18} /></button>;
};
