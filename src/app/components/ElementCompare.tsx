// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch } from '@preact/signals';
import type { Sheet } from '../../core/atoms';
import { PERIODIC } from '../../core/periodic';
import { cellOf, chosen, Named, openSheet, rival, sheetOf } from '../atoms';
import { type Field, FIELDS, familyName, isPredicted, massText, oxText } from '../fields';
import { tr } from '../i18n';
import { ShellAtom } from './ElementSheet';
import { Icon } from './Icon';
import { Up } from './Up';

const BLOCKS: readonly (readonly [string, readonly Field[]])[] = [['Électrons', FIELDS.electrons], ['Réactivité', [...FIELDS.reactivity, { key: 'ox', label: 'Degrés d’oxydation courants', text: (s) => (s.oxc ?? [0]).map(oxText).join(', ') }]], ['Rayons', FIELDS.radii], ['Matière', FIELDS.matter], ['Électricité, magnétisme, lumière', FIELDS.field]];

function Picker({ z, set, label }: { z: number; set: (z: number) => void; label: string }) {
  return <select aria-label={label} value={z} onChange={(e) => set(Number(e.currentTarget.value))}>{PERIODIC.map((c) => <option key={c.z} value={c.z}>{c.z}. {Named(c)} ({c.symbol})</option>)}</select>;
}
function Head({ z, set, label }: { z: number; set: (z: number) => void; label: string }) {
  const c = cellOf(z);
  const s = sheetOf(z);
  return (
    <div class="versus-head">
      <Picker z={z} set={set} label={label} />
      <div class="id-head"><div class={`tile bloc-${c.block}`}><small>{z}</small><b>{c.symbol}</b><span>{massText(s)}<i> g/mol</i></span></div><ShellAtom conf={s.conf} neutrons={s.iso[0] - z} z={z} /></div>
      <p class="muted">{familyName(z)}</p>
      <button class="link" onClick={() => openSheet(z)}>{tr('Ouvrir la fiche')}</button>
    </div>
  );
}
function Side({ s, f, share, more }: { s: Sheet; f: Field; share: number | null; more: boolean }) {
  const t = f.text(s);
  return <td class={more ? 'more' : undefined}>{share !== null && <i class="share" style={{ '--p': `${Math.round(share * 100)}%` }} />}<span>{t === null ? '—' : <Up t={t} />}{t !== null && isPredicted(s, f.key) && <em class="guess tag-guess">{tr('prédit')}</em>}</span></td>;
}
/** Deux éléments, ligne à ligne : la plus grande valeur est en gras, les barres donnent le rapport. */
export function Compare() {
  const a = sheetOf(chosen.value);
  const b = sheetOf(rival.value);
  return (
    <div class="versus">
      <div class="versus-tops">
        <Head z={chosen.value} set={(z) => (chosen.value = z)} label={tr('Premier élément')} />
        <button class="tool" title={tr('Échanger')} aria-label={tr('Échanger')} onClick={() => batch(() => { const x = chosen.value; chosen.value = rival.value; rival.value = x; })}><Icon name="shuffle" /></button>
        <Head z={rival.value} set={(z) => (rival.value = z)} label={tr('Second élément')} />
      </div>
      <table class="versus-table">
        {BLOCKS.map(([title, fields]) => {
          const rows = fields.filter((f) => f.text(a) !== null || f.text(b) !== null);
          return (
            <tbody key={title}>
              <tr class="group"><th colSpan={3} scope="colgroup">{tr(title)}</th></tr>
              {rows.map((f) => {
                const [x, y] = [f.value?.(a), f.value?.(b)];
                const top = x !== undefined && y !== undefined && x >= 0 && y >= 0 ? Math.max(x, y) : 0;
                return <tr key={f.key}><Side s={a} f={f} share={top ? x! / top : null} more={top > 0 && x! > y!} /><th scope="row" title={f.help && tr(f.help)}>{tr(f.label)}</th><Side s={b} f={f} share={top ? y! / top : null} more={top > 0 && y! > x!} /></tr>;
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
