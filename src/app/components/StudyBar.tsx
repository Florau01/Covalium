// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { ReadonlySignal } from '@preact/signals';
import { tr } from '../i18n';
import { mol } from '../state';
import type { Study, Trail } from '../study';
import { Icon } from './Icon';

const Back = ({ go, off }: { go: () => void; off?: boolean }) => <button class="secondary" disabled={off} title={tr('Annule le dernier choix')} onClick={go}><Icon name="undo-2" size={16} />{tr('Revenir en arrière')}</button>;

/** Sous une molécule étudiée qui n'est plus le dessin : un pas en arrière, retour au départ, ou un onglet pour elle. */
export function StudyBar({ study }: { study: Study }) {
  if (study.own.value) return null;
  return (
    <div class="study-bar" role="group" aria-label={tr('Molécule étudiée')}>
      <Back go={() => study.back()} />
      <button class="secondary" title={tr(mol.value.atoms.length ? 'Reprendre mon dessin, qui n’a pas changé' : 'Revenir au départ')} onClick={() => study.reset()}><Icon name="rotate-ccw" size={16} />{tr('Remettre à zéro')}</button>
      <button class="secondary" onClick={() => study.open()}><Icon name="plus" size={16} />{tr('Ouvrir dans un onglet')}</button>
    </div>
  );
}

/** Les deux mêmes boutons pour un outil à choix simples. */
export function TrailBar({ trail }: { trail: Pick<Trail<unknown>, 'back' | 'reset' | 'moved'> & { readonly still?: ReadonlySignal<boolean> } }) {
  if (!trail.moved.value) return null;
  return <div class="study-bar" role="group" aria-label={tr('Choix précédents')}><Back go={() => trail.back()} off={trail.still?.value} /><button class="secondary" onClick={() => trail.reset()}><Icon name="rotate-ccw" size={16} />{tr('Remettre à zéro')}</button></div>;
}
