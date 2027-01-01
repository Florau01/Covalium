// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { canReopen, cleanName, closeTab, closeTabs, docName, MAX_TABS, notifyUndo, openTab, reopenTabs, switchTab, tabs, title } from '../state';
import { closing } from './Dialogs';
import { useAway } from './GroupMenu';
import { Icon } from './Icon';
import { tr } from '../i18n';

/** Ferme un onglet, en demandant d'abord s'il contient un travail non enregistré. */
export function askClose(id: number): void {
  const t = tabs.value.find((x) => x.id === id);
  if (t?.dirty) {
    switchTab(id);
    closing.value = { ids: new Set([id]), names: [t.name] };
  } else closeTab(id);
}
/** Ferme plusieurs onglets, avec une seule question, et seulement s'il y a du travail non enregistré. */
function askCloseAll(ids: ReadonlySet<number>): void {
  const names = tabs.value.filter((t) => ids.has(t.id) && t.dirty).map((t) => t.name);
  if (names.length) closing.value = { ids, names };
  else closeNow(ids);
}
/** Ferme sans question ; le message laisse quelques secondes pour revenir en arrière. */
export function closeNow(ids: ReadonlySet<number>): void {
  const some = tabs.value.filter((t) => ids.has(t.id) && !t.empty).length;
  closeTabs(ids);
  if (some) notifyUndo(some > 1 ? `${some} onglets fermés` : 'Onglet fermé', reopenTabs);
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
          onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
          onAuxClick={(e) => { if (e.button !== 1) return; e.preventDefault(); if (e.ctrlKey || e.metaKey) closeNow(new Set([t.id])); else askClose(t.id); }}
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
      {(list.length > 1 || canReopen.value) && <Menu />}
    </div>
  );
}

/** Fermer plusieurs onglets d'un coup, ou rouvrir le dernier fermé. */
function Menu() {
  const open = useSignal<{ readonly x: number; readonly y: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const list = tabs.value;
  useAway(host, open.value !== null, () => { open.value = null; });
  const act = (f: () => void) => () => { open.value = null; f(); };
  // La barre défile et couperait la liste : celle-ci se place par rapport à l'écran.
  const place = (e: MouseEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); open.value = open.value ? null : { x: Math.max(6, Math.min(r.left, innerWidth - 226)), y: r.bottom + 4 }; };
  return (
    <div class="docs-menu" ref={host}>
      <button class="tool" title={tr('Fermer ou rouvrir des onglets')} aria-label={tr('Fermer ou rouvrir des onglets')} aria-expanded={open.value !== null} onClick={place}><Icon name="chevron-down" size={18} /></button>
      {open.value && (
        <div class="docs-list" style={{ left: `${open.value.x}px`, top: `${open.value.y}px` }}>
          <button disabled={list.length < 2} onClick={act(() => askCloseAll(new Set(list.filter((t) => !t.active).map((t) => t.id))))}>{tr('Fermer les autres')}</button>
          <button disabled={list.every((t) => t.empty)} onClick={act(() => askCloseAll(new Set(list.map((t) => t.id))))}>{tr('Fermer tout')}</button>
          <button disabled={!canReopen.value} onClick={act(reopenTabs)}>{tr('Rouvrir le dernier fermé')}</button>
        </div>
      )}
    </div>
  );
}
