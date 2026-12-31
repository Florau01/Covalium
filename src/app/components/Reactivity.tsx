// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { remember } from '../spaces';
import { signal } from '@preact/signals';
import { Acidity } from './Acidity';
import { Arenes } from './Arenes';
import { Addition } from './Addition';
import { Redox } from './Redox';
import { tr } from '../i18n';
import { symbols } from '../state';
import { Impossible } from './Impossible';
import { SubNav } from './SubNav';

const VIEWS = [['arene', 'Benzène substitué'], ['addition', 'Addition sur C=O'], ['acid', 'Acides et bases'], ['redox', 'Oxydants et réducteurs']] as const;
const view = signal<(typeof VIEWS)[number][0]>('arene');
remember('reactivity', { get: () => view.value, set: (v) => { view.value = v as typeof view.value; } });

const WHY: Readonly<Record<string, string>> = {
  arene: 'L’orientation dépend de l’effet donneur ou accepteur du groupe, inconnu ici.',
  addition: 'La face attaquée dépend de la taille et de la nature des groupes, inconnues ici.',
};
export function ReactivitySpace() {
  const v = view.value;
  return (
    <main class="workshop">
      <SubNav label="Réactivité" views={VIEWS} shown={4} view={view} />
      <div class="work">{symbols.value && WHY[v] ? <Impossible why={tr(WHY[v])} /> : v === 'arene' ? <Arenes /> : v === 'addition' ? <Addition /> : v === 'acid' ? <Acidity /> : <Redox />}</div>
    </main>
  );
}
