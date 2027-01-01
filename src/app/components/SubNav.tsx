// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { colon, tr } from '../i18n';
import { type Source, SOURCES } from '../links';
import type { Study } from '../study';
import { Icon } from './Icon';
import { StudyBar } from './StudyBar';

/** Vues d'un espace : les premières en boutons, les autres dans un menu « Plus » pour garder l'écran calme. */
export function SubNav<K extends string>({ label, views, shown, view }: { label: string; views: readonly (readonly [K, string])[]; shown: number; view: Signal<K> }) {
  const open = useSignal(false);
  const box = useRef<HTMLDivElement>(null);
  const [front, rest] = [views.slice(0, shown), views.slice(shown)];
  const current = rest.find(([k]) => k === view.value);
  useEffect(() => {
    const away = (e: Event) => { if (!(e instanceof KeyboardEvent ? e.key !== 'Escape' : box.current?.contains(e.target as Node))) open.value = false; };
    addEventListener('pointerdown', away); addEventListener('keydown', away);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away); };
  }, []);
  return (
    <div class="subbar">
      <div class="subnav segments" role="group" aria-label={tr(label)}>
        {front.map(([k, name]) => <button key={k} aria-pressed={view.value === k} onClick={() => (view.value = k)}>{tr(name)}</button>)}
      </div>
      {rest.length > 0 && (
        <div class="more" ref={box}>
          <button class={`secondary${current ? ' on' : ''}`} aria-expanded={open.value} aria-haspopup="true" onClick={() => (open.value = !open.value)}>{current ? tr(current[1]) : tr('Plus')}<Icon name="chevron-down" size={16} /></button>
          {open.value && <div class="more-list" role="group" aria-label={tr('Autres outils')}>{rest.map(([k, name]) => <button key={k} aria-pressed={view.value === k} onClick={() => { view.value = k; open.value = false; }}>{tr(name)}</button>)}</div>}
        </div>
      )}
    </div>
  );
}

/** Rien à étudier dans la molécule : on propose des exemples, étudiés sur place. */
export function Suggest({ title, text, examples, study }: { title: string; text: string; examples: readonly (readonly [string, string])[]; study: Study }) {
  return (
    <div class="empty-state">
      <h2>{tr(title)}</h2>
      <p>{tr(text)}</p>
      <div class="actions">{examples.map(([n, s]) => <button key={n} class="secondary" onClick={() => void study.example(s, tr(n))}>{tr(n)}</button>)}</div>
      <StudyBar study={study} />
    </div>
  );
}

/** Formule courte : les chiffres qui suivent un élément ou une parenthèse passent en indice. */
export const Fx = ({ text }: { text: string }) => <>{text.split(/(?<=[A-Za-z)\]])(\d+)/).map((p, i) => (i % 2 ? <sub key={i}>{p}</sub> : p))}</>;

/** « Source : … », avec un lien ouvert à part. */
export const SourceLink = ({ of }: { of: Source }) => <span class="source-link">{tr('Source')}{colon()}<a href={SOURCES[of][1]} target="_blank" rel="noopener noreferrer">{tr(SOURCES[of][0])}</a></span>;
