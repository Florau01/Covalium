// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal } from '@preact/signals';
import type { Sheet } from '../../core/atoms';
import { type Cell, PERIODIC } from '../../core/periodic';
import { cellOf, Named, openSheet, sheetOf } from '../atoms';
import { confText } from '../fields';
import { lang, tr } from '../i18n';
import { spot } from './Periodic';
import { Up } from './Up';

const KINDS = [['name', 'Symbole → nom'], ['symbol', 'Nom → symbole'], ['place', 'Trouver la case'], ['conf', 'Configuration'], ['en', 'Électronégativité']] as const;
type Kind = (typeof KINDS)[number][0];
const LEVELS = [['36', '36 premiers'], ['main', 'Sans le bloc f'], ['all', 'Les 118']] as const;
type Level = (typeof LEVELS)[number][0];
export interface Question { readonly kind: Kind; readonly z: number; readonly options: readonly number[] }

const pool = (l: Level): Cell[] => PERIODIC.filter((c) => (l === '36' ? c.z <= 36 : l === 'main' ? c.block !== 'f' && c.z <= 103 : true));
const shuffle = <T,>(list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Une question au hasard, avec des réponses fausses mais voisines, donc plausibles. */
export function ask(kind: Kind, level: Level, last: number, sheet: (z: number) => Sheet): Question {
  const all = pool(level).filter((c) => c.z !== last && (kind !== 'en' || sheet(c.z).en !== undefined));
  const c = all[Math.floor(Math.random() * all.length)];
  if (kind === 'place') return { kind, z: c.z, options: [] };
  if (kind === 'en') {
    const e = sheet(c.z).en!;
    const other = shuffle(all.filter((x) => Math.abs(sheet(x.z).en! - e) >= 0.2))[0];
    return { kind, z: e > sheet(other.z).en! ? c.z : other.z, options: shuffle([c.z, other.z]) };
  }
  const near = shuffle(all.filter((x) => x.z !== c.z)).sort((a, b) => Math.abs(a.z - c.z) - Math.abs(b.z - c.z)).slice(0, 8);
  return { kind, z: c.z, options: shuffle([c.z, ...shuffle(near).slice(0, 3).map((x) => x.z)]) };
}
const kind = signal<Kind>('name');
const level = signal<Level>('36');
const question = signal<Question | null>(null);
const answer = signal<number | null>(null);
const score = signal({ right: 0, total: 0, row: 0 });
const next = () => batch(() => { question.value = ask(kind.value, level.value, question.peek()?.z ?? 0, sheetOf); answer.value = null; });
const change = (f: () => void) => batch(() => { f(); score.value = { right: 0, total: 0, row: 0 }; next(); });
const reply = (z: number) => batch(() => {
  if (answer.value !== null) return;
  const ok = z === question.value!.z;
  answer.value = z;
  score.value = { right: score.value.right + (ok ? 1 : 0), total: score.value.total + 1, row: ok ? score.value.row + 1 : 0 };
});

export function Quiz() {
  if (!question.value) next();
  const q = question.value!;
  const c = cellOf(q.z);
  const said = answer.value;
  const { right, total, row } = score.value;
  const text = q.kind === 'name' ? tr('Quel est cet élément ?') : q.kind === 'symbol' ? tr('Quel est son symbole ?') : q.kind === 'place' ? tr('Touche sa case dans le tableau.') : q.kind === 'conf' ? tr('Quel élément a cette configuration ?') : tr('Lequel est le plus électronégatif ?');
  const big = q.kind === 'name' ? c.symbol : q.kind === 'conf' ? confText(sheetOf(q.z).conf) : q.kind === 'en' ? null : Named(c);
  const label = (z: number) => { const x = cellOf(z); return q.kind === 'symbol' ? x.symbol : q.kind === 'name' ? Named(x) : `${Named(x)} (${x.symbol})`; };
  return (
    <div class="el-quiz">
      <div class="row">
        <div class="segments" role="group" aria-label={tr('Type de question')}>{KINDS.map(([k, n]) => <button key={k} aria-pressed={kind.value === k} onClick={() => change(() => (kind.value = k))}>{tr(n)}</button>)}</div>
        <div class="segments" role="group" aria-label={tr('Niveau')}>{LEVELS.map(([k, n]) => <button key={k} aria-pressed={level.value === k} onClick={() => change(() => (level.value = k))}>{tr(n)}</button>)}</div>
      </div>
      <div class="pane ask">
        <p>{text}</p>
        {big && <strong class={q.kind === 'conf' ? 'long' : undefined}><Up t={big} /></strong>}
        {q.options.length > 0 && (
          <div class="replies">
            {q.options.map((z) => <button key={z} class={`secondary${said !== null && z === q.z ? ' good' : said === z ? ' wrong' : ''}`} disabled={said !== null && z !== q.z && z !== said} aria-disabled={said !== null} onClick={() => reply(z)}>{label(z)}{said !== null && q.kind === 'en' && <small>{sheetOf(z).en!.toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.')}</small>}</button>)}
          </div>
        )}
        {q.kind === 'place' && (
          <div class="wide-scroll">
            <div class="periodic blind">
              {PERIODIC.map((x) => <button key={x.z} class={`bloc-${x.block}${said !== null && x.z === q.z ? ' good' : said === x.z ? ' wrong' : ''}`} style={spot(x)} aria-label={tr('Période {p}', { p: x.period }) + (x.group ? `, ${tr('groupe {g}', { g: x.group })}` : `, ${tr('bloc {b}', { b: x.block })} ${x.column - 2}`)} onClick={() => reply(x.z)}>{said !== null && (x.z === q.z || x.z === said) ? x.symbol : ''}</button>)}
              <span class="gap" style={{ gridRow: 8, gridColumn: 1 }} />
            </div>
          </div>
        )}
        <div class="after" role="status">
          {said !== null && (
            <>
              <p class={said === q.z ? 'bravo' : 'miss'}>{said === q.z ? tr('Oui !') : tr('Non : c’était {n}.', { n: `${Named(c)} (${c.symbol})` })}</p>
              <button class="primary" ref={(b) => b?.focus()} onClick={next}>{tr('Question suivante')}</button>
              <button class="link" onClick={() => openSheet(q.z)}>{tr('Ouvrir la fiche')}</button>
            </>
          )}
        </div>
      </div>
      <p class="muted">{total === 0 ? tr('Le score commence à ta première réponse.') : `${tr('{r} bonnes réponses sur {t}', { r: right, t: total })}${row > 2 ? `, ${tr('{n} d’affilée', { n: row })}` : ''}`}</p>
    </div>
  );
}
