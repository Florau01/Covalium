// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { CARBONYLS, PHOSPHINES } from '../../core/electrons';
import { dec, tr } from '../i18n';
import { Fx, SourceLink } from './SubNav';

const chosen = signal('PPh3');
const [W, H] = [720, 470];
const x = (c: number) => 62 + ((c - 80) * (W - 90)) / 120;
const y = (nu: number) => 24 + ((2115 - nu) * (H - 74)) / 65;
/** Étiquettes à gauche du point, quand la place à droite est déjà prise. */
const LEFT: ReadonlySet<string> = new Set(['PCy3', 'PMe3', 'P(OMe)3', 'P(iPr)3', 'P(oTol)3', 'P(C6F5)3']);

export function Phosphines() {
  const p = PHOSPHINES.find((q) => q[0] === chosen.value)!;
  const mean = 2070;
  return (
    <div class="bench2 tolman">
      <div class="pane">
        <h2>{tr('Carte de Tolman')}</h2>
        <div class="ring-scroll" tabIndex={0} role="region" aria-label={tr('Carte de Tolman')}><svg class="map-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={tr('Carte de Tolman')}>
          {[80, 100, 120, 140, 160, 180, 200].map((c) => <g key={c}><line class="grid" x1={x(c)} x2={x(c)} y1="20" y2={H - 46} /><text x={x(c)} y={H - 28} text-anchor="middle">{c}°</text></g>)}
          {[2060, 2070, 2080, 2090, 2100, 2110].map((n) => <g key={n}><line class="grid" x1={x(80)} x2={x(200)} y1={y(n)} y2={y(n)} /><text x={x(80) - 8} y={y(n) + 5} text-anchor="end">{n}</text></g>)}
          <text x={(x(80) + x(200)) / 2} y={H - 6} text-anchor="middle" class="axis">{tr('Angle de cône : de plus en plus encombrée')}</text>
          <text transform={`translate(13 ${H / 2 - 20}) rotate(-90)`} text-anchor="middle" class="axis">ν(CO), cm⁻¹</text>
          {PHOSPHINES.map(([name, c, nu]) => (
            <g key={name} class="dot-pick" role="button" tabindex={0} aria-pressed={name === chosen.value} aria-label={`${name}, ${c}°, ${dec(nu, 1)} cm⁻¹`} onClick={() => (chosen.value = name)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chosen.value = name; } }}>
              <circle class="hit" cx={x(c)} cy={y(nu)} r="16" /><circle cx={x(c)} cy={y(nu)} r="5.5" /><text x={x(c) + (LEFT.has(name) ? -10 : 10)} y={y(nu) + (name === 'PMePh2' ? 19 : 5)} text-anchor={LEFT.has(name) ? 'end' : 'start'}>{name.split(/(\d+)/).map((t, i) => (i % 2 ? <tspan key={i} font-size="11" dy="4">{t}</tspan> : t && <tspan key={i} dy={i ? -4 : 0}>{t}</tspan>))}</text>
            </g>
          ))}
        </svg></div>
      </div>
      <div class="stack">
        <div class="pane" role="status">
          <h2><Fx text={p[0]} /></h2>
          <dl class="numbers"><div><dt>{tr('Angle de cône')}</dt><dd><b>{p[1]}°</b></dd></div><div><dt><Fx text={tr('ν(CO) de [Ni(CO)3L]')} /></dt><dd><b>{dec(p[2], 1)}</b> cm⁻¹</dd></div></dl>
          <p>{p[2] < mean ? tr('Donneuse : elle enrichit le métal, qui renvoie plus d’électrons vers les CO. La liaison CO s’affaiblit et ν(CO) baisse.') : p[2] < 2095 ? tr('Accepteur π moyen : elle prend une part des électrons du métal, il en reste moins pour les CO.') : tr('Accepteur π fort, presque comme CO : ν(CO) reste haut.')} {p[1] >= 160 ? tr('Très encombrée : elle se détache facilement et laisse un site libre.') : p[1] <= 118 ? tr('Peu encombrée : plusieurs peuvent entourer le métal.') : ''}</p>
          <p class="muted">{tr('Donner davantage aide l’addition oxydante ; encombrer davantage aide l’élimination réductrice et la dissociation.')}</p>
          <p class="muted small-note"><SourceLink of="tolman" /></p>
        </div>
        <details class="pane"><summary>{tr('ν(CO) : lire la rétrodonation')}</summary>
          <p>{tr('CO libre vibre à 2143 cm⁻¹. Plus le métal donne d’électrons à π*(CO), plus la liaison s’affaiblit et plus ν(CO) baisse.')}</p>
          <table class="delta"><thead><tr><th>{tr('Mode de liaison')}</th><th>ν(CO), cm⁻¹</th></tr></thead><tbody><tr><th>{tr('Terminal')}</th><td>1850–2120</td></tr><tr><th>{tr('Pontant sur deux métaux')}</th><td>1750–1850</td></tr><tr><th>{tr('Pontant sur trois métaux')}</th><td>1620–1730</td></tr></tbody></table>
          <table class="delta"><thead><tr><th>{tr('Effet de la charge')}</th><th>ν(CO), cm⁻¹</th></tr></thead><tbody>{CARBONYLS.flatMap((g) => g.list.map(([f, n]) => <tr key={f}><th><Fx text={f} /> <span class="muted">d<sup>{g.d}</sup></span></th><td>{n}</td></tr>))}</tbody></table>
        </details>
      </div>
    </div>
  );
}
