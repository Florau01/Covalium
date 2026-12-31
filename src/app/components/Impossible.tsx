// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { tr } from '../i18n';
import { space, symbols, tab } from '../state';
import { Icon } from './Icon';

/** Dit pourquoi un outil ne peut rien calculer sur le dessin en cours, et comment en sortir. */
export function Impossible({ why }: { why: string }) {
  return (
    <section class="pane impossible" role="status">
      <h2><Icon name="circle-alert" size={20} />{tr('Impossible avec {s}', { s: symbols.value })}</h2>
      <p>{why}</p>
      <p class="muted">{tr('Remplace chaque symbole par un vrai groupe dans Molécule : méthyle, phényle, Br…')}</p>
      <button class="secondary" onClick={() => { tab.value = 'draw'; space.value = 'molecule'; }}><Icon name="pencil" size={17} />{tr('Aller dessiner')}</button>
    </section>
  );
}
