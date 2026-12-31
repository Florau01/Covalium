// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal, useSignal } from '@preact/signals';
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { plain } from '../../core/library';
import { type Family, GROUP_FAMILIES, groupOf, REAGENT_FAMILIES, SOLVENT_FAMILIES, speciesOf } from '../../draw/groups';
import { both, tr } from '../i18n';
import { sameTool, type Tool, tool } from '../state';
import { Icon } from './Icon';

/** Ferme un menu quand on touche ailleurs ou qu'on appuie sur Échap, même aussitôt après l'avoir ouvert. */
export function useAway(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void): void {
  useLayoutEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); ref.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus(); } };
    addEventListener('pointerdown', away, true);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); };
  }, [open]);
}

const TABS = { group: ['Groupes', GROUP_FAMILIES], solvent: ['Solvants', SOLVENT_FAMILIES], reagent: ['Réactifs', REAGENT_FAMILIES] } as const satisfies Record<string, readonly [string, readonly Family[]]>;
type Shelf = keyof typeof TABS;
const shelf = signal<Shelf>('group');
/** Familles dépliées ; les premières le sont d'office. */
const unfolded = signal<ReadonlySet<string>>(new Set([GROUP_FAMILIES[0].kind, GROUP_FAMILIES[1].kind, SOLVENT_FAMILIES[0].kind, SOLVENT_FAMILIES[1].kind, REAGENT_FAMILIES[0].kind]));

/** Groupes à greffer, solvants et réactifs à poser : rangés par famille, avec une recherche. */
export function GroupMenu() {
  const open = useSignal(false);
  const query = useSignal('');
  const host = useRef<HTMLDivElement>(null);
  useAway(host, open.value, () => { open.value = false; });
  const t = tool.value;
  const label = t.kind === 'group' ? both(groupOf(t.key).label) : t.kind === 'species' ? both(speciesOf(t.key)?.label ?? '') : tr('Groupes');
  const words = plain(query.value).split(/\s+/).filter(Boolean);
  const fits = (f: Family) => f.list.filter((x) => { const s = plain(`${x.key} ${x.label} ${x.name}`.replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080))); return words.every((w) => s.includes(w)); });
  // Une recherche regarde les trois rayons à la fois.
  const rows = (words.length ? (Object.keys(TABS) as Shelf[]) : [shelf.value]).flatMap((k) => TABS[k][1].map((f) => ({ k, kind: f.kind, list: words.length ? fits(f) : f.list }))).filter((f) => f.list.length);
  return (
    <div class="groups" ref={host}>
      <button class="wide" aria-expanded={open.value} aria-pressed={t.kind === 'group' || t.kind === 'species'} title={tr('Groupes, solvants et réactifs courants')} onClick={() => (open.value = !open.value)}>
        <span>{label}</span><Icon name="chevron-down" size={16} />
      </button>
      {open.value && (
        <div class="pop shelf" role="group" aria-label={tr('Groupes')}>
          <label class="find"><Icon name="search" size={17} /><input type="search" value={query.value} maxLength={60} placeholder={tr('Chercher : Boc, THF, tosylate…')} aria-label={tr('Chercher un groupe, un solvant ou un réactif')} onInput={(e) => (query.value = e.currentTarget.value)} /></label>
          {!words.length && <div class="segments" role="group" aria-label={tr('Rayon')}>{(Object.keys(TABS) as Shelf[]).map((k) => <button key={k} aria-pressed={shelf.value === k} onClick={() => (shelf.value = k)}>{tr(TABS[k][0])}</button>)}</div>}
          <div class="shelf-list">
            {!rows.length && <p class="muted">{tr('Rien ne correspond.')}</p>}
            {rows.map((f) => (
              <details key={`${f.k}${f.kind}`} open={words.length > 0 || unfolded.value.has(f.kind)} onToggle={(e) => { if (words.length) return; const next = new Set(unfolded.value); if (e.currentTarget.open) next.add(f.kind); else next.delete(f.kind); if (next.size !== unfolded.value.size) unfolded.value = next; }}>
                <summary>{both(f.kind)}<span class="count">{f.list.length}</span></summary>
                <div class="shelf-grid">
                  {f.list.map((x) => {
                    const mine: Tool = f.k === 'group' ? { kind: 'group', key: x.key } : { kind: 'species', key: x.key };
                    return <button key={x.key} title={both(x.name)} aria-pressed={sameTool(t, mine)} onClick={() => { tool.value = mine; open.value = false; }}><span>{both(x.label)}</span><small>{both(x.name)}</small></button>;
                  })}
                </div>
              </details>
            ))}
          </div>
          {!words.length && <p class="muted small">{tr(shelf.value !== 'group' ? 'Clique ensuite sur la feuille pour poser la molécule.' : 'Au bout d’une liaison, le groupe prend la place du carbone ; ailleurs, il s’ajoute.')}</p>}
        </div>
      )}
    </div>
  );
}
