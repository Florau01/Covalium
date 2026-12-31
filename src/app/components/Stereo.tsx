// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { remember } from '../spaces';
import { signal } from '@preact/signals';
import { Axes } from './Axes';
import { Compare } from './Compare';
import { Excess } from './Excess';
import { Exercise } from './Exercise';
import { Faces } from './Faces';
import { Projections } from './Projections';
import { tr } from '../i18n';
import { symbols } from '../state';
import { Impossible } from './Impossible';
import { SubNav } from './SubNav';

const VIEWS = [['projections', 'Cram, Newman, Fischer'], ['faces', 'Faces et syn/anti'], ['axes', 'Axes chiraux'], ['compare', 'Comparer deux molécules'], ['excess', 'Excès énantiomérique'], ['exercise', 'Classer soi-même']] as const;
export const stereoView = signal<(typeof VIEWS)[number][0]>('projections');
remember('stereo', { get: () => stereoView.value, set: (v) => { stereoView.value = v as typeof stereoView.value; } });

const WHY: Readonly<Record<string, string>> = {
  projections: 'Une projection se construit sur la géométrie et les priorités de vrais atomes.',
  faces: 'Les faces Re et Si, comme pro-R et pro-S, dépendent de priorités que ce symbole ne permet pas de classer.',
  axes: 'Un axe chiral se lit sur la géométrie 3D, qui n’existe pas pour un groupe quelconque.',
  compare: 'Le symbole peut cacher n’importe quel groupe : deux dessins ne se comparent pas.',
};
export function StereoSpace() {
  const v = stereoView.value;
  return (
    <main class="workshop">
      <SubNav label="Stéréochimie" views={VIEWS} shown={4} view={stereoView} />
      <div class="work">
        {symbols.value && WHY[v] ? <Impossible why={tr(WHY[v])} /> : v === 'projections' ? <Projections /> : v === 'faces' ? <Faces /> : v === 'axes' ? <Axes /> : v === 'excess' ? <Excess /> : v === 'exercise' ? <Exercise /> : <Compare />}
      </div>
    </main>
  );
}
