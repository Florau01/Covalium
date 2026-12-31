// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Cell, PERIODIC } from '../../core/periodic';
import { tool } from '../state';
import { Modal } from './Modal';
import { lang, tr } from '../i18n';

const named = (c: Cell) => (lang.value === 'fr' ? c.name : c.english);

/** Choix d'un élément dans le tableau périodique. */
export function Elements({ close }: { close: () => void }) {
  const t = tool.value;
  const current = t.kind === 'atom' ? t.el : '';
  const pick = (c: Cell) => {
    tool.value = { kind: 'atom', el: c.symbol };
    close();
  };
  return (
    <Modal title={tr('Choisir un élément')} wide onClose={close}>
      <div class="wide-scroll">
        <div class="periodic">
          {PERIODIC.map((c) => (
            <button
              key={c.z} class={`bloc-${c.block}`} style={{ gridRow: c.row + (c.block === 'f' ? 1 : 0), gridColumn: c.column }}
              aria-label={`${named(c)}, ${c.symbol}`} title={`${named(c)} (Z = ${c.z})`} aria-pressed={c.symbol === current} onClick={() => pick(c)}
            ><small>{c.z}</small>{c.symbol}</button>
          ))}
          <span class="gap" style={{ gridRow: 8, gridColumn: 1 }} />
        </div>
      </div>
      <p class="blocks">{(['s', 'p', 'd', 'f'] as const).map((b) => <span key={b}><i class={`bloc-${b}`} />{tr('Bloc {b}', { b })}</span>)}</p>
    </Modal>
  );
}
