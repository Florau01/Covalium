// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useEffect, useRef } from 'preact/hooks';
import { cleanName, closeTab, docName, MAX_TABS, openTab, switchTab, tabs, title } from '../state';
import { closing } from './Dialogs';
import { Icon } from './Icon';
import { tr } from '../i18n';

/** Ferme un onglet, en demandant d'abord s'il contient un travail non enregistré. */
export function askClose(id: number): void {
  const t = tabs.value.find((x) => x.id === id);
  if (t?.dirty) {
    switchTab(id);
    closing.value = { id, name: t.name };
  } else closeTab(id);
}

export function Tabs() {
  const list = tabs.value;
  const strip = useRef<HTMLDivElement>(null);
  const current = list.find((t) => t.active)?.id;
  useEffect(() => strip.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), [current, list.length]);
  return (
    <div class="docs" ref={strip} role="group" aria-label={tr('Dessins ouverts')}>
      {list.map((t) => (
        <div
          key={t.id} class={`docu${t.active ? ' on' : ''}`} title={t.dirty ? tr('Pas encore enregistré dans un fichier') : undefined}
          onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); askClose(t.id); } }}
        >
          {t.dirty && <span class="dot" role="img" aria-label={tr('Non enregistré')} />}
          {t.active ? (
            <input
              class="doc" aria-label={tr('Nom du document')} value={t.name} maxLength={80} spellcheck={false} size={Math.max(6, Math.min(26, t.name.length))}
              onChange={(e) => { docName.value = cleanName(e.currentTarget.value); e.currentTarget.value = title.value; }}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            />
          ) : <button class="name" aria-label={tr('Afficher {name}', { name: t.name })} onClick={() => switchTab(t.id)}>{t.name}</button>}
          {(list.length > 1 || !t.empty) && (
            <button class="close" aria-label={tr('Fermer {name}', { name: t.name })} title={tr('Fermer')} onClick={() => askClose(t.id)}><Icon name="x" size={15} /></button>
          )}
        </div>
      ))}
      <button class="tool" title={tr('Nouveau dessin')} aria-label={tr('Nouveau dessin')} disabled={list.length >= MAX_TABS} onClick={() => openTab()}><Icon name="plus" size={18} /></button>
    </div>
  );
}
