// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { AGENTS, type Fn, FUNCTIONS, reachable, routes } from '../../core/redox';
import { tr } from '../i18n';
import { showExample } from './Mechanism';
import { Icon } from './Icon';
import { Fx } from './SubNav';

const from = signal<Fn>('primary');
const to = signal<Fn>('aldehyde');
const STARTS = (Object.keys(FUNCTIONS) as Fn[]).filter((f) => reachable(f).length);
const MODES = { yes: null, slow: 'lent', cold: '1 équivalent, −78 °C' } as const;
const choose = (f: Fn, t?: Fn) => { from.value = f; to.value = t ?? (reachable(f).includes(to.value) ? to.value : reachable(f)[0]); };

export function Redox() {
  const [f, t] = [from.value, to.value];
  const list = routes(f, t);
  const kinds = ['oxidant', 'reductant'] as const;
  return (
    <div class="redox">
      <section class="pane">
        <div class="from-to">
          <label>{tr('Je pars de')}<select value={f} onChange={(e) => choose(e.currentTarget.value as Fn)}>{STARTS.map((k) => <option key={k} value={k}>{tr(FUNCTIONS[k][1])}</option>)}</select><span class="fn"><Fx text={FUNCTIONS[f][0]} /></span></label>
          <strong aria-hidden="true">→</strong>
          <label>{tr('Je veux')}<select value={t} onChange={(e) => (to.value = e.currentTarget.value as Fn)}>{reachable(f).map((k) => <option key={k} value={k}>{tr(FUNCTIONS[k][1])}</option>)}</select><span class="fn"><Fx text={FUNCTIONS[t][0]} /></span></label>
        </div>
      </section>
      <div class="agents" role="status">
        {list.map(({ agent: a, mode }) => (
          <section key={a.key} class="pane agent">
            <h2><Fx text={tr(a.name)} />{MODES[mode] && <span class="badge">{tr(MODES[mode]!)}</span>}</h2>
            <p class="muted"><Fx text={tr(a.conditions)} /></p>
            {a.note && <p>{tr(a.note)}</p>}
            {a.shows?.[f] && <button class="link" onClick={() => void showExample(a.shows![f]!)}>{tr('Voir le mécanisme')}</button>}
          </section>
        ))}
      </div>
      <details class="pane">
        <summary>{tr('Voir le tableau complet')}</summary>
        {kinds.map((kind) => {
          const rows = AGENTS.filter((a) => a.kind === kind);
          const cols = STARTS.filter((k) => rows.some((a) => a.does[k]));
          return (
            <div class="wide-scroll" key={kind}>
              <table class="chars redox-table">
                <caption>{tr(kind === 'oxidant' ? 'Oxydants' : 'Réducteurs')}</caption>
                <thead><tr><th>{tr('Réactif')}</th>{cols.map((k) => <th key={k} title={tr(FUNCTIONS[k][1])}><Fx text={FUNCTIONS[k][0]} /></th>)}</tr></thead>
                <tbody>{rows.map((a) => <tr key={a.key}><th><Fx text={tr(a.name)} /></th>{cols.map((k) => { const d = a.does[k]; return <td key={k}>{d ? <button class="link" onClick={() => choose(k, d[0])}><Fx text={FUNCTIONS[d[0]][0]} />{d[1] !== 'yes' && '*'}</button> : <span class="muted">–</span>}</td>; })}</tr>)}</tbody>
              </table>
            </div>
          );
        })}
        <p class="muted"><Icon name="triangle-alert" size={15} /> {tr('* : lent, ou arrêté en route à froid. Un tiret veut dire : pas de réaction utile dans les conditions habituelles.')}</p>
      </details>
    </div>
  );
}
