// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type Comparison, decisivePath, type ExplainedStep, type Ref } from '../../core/cip';
import { DARK, LIGHT } from '../../draw/scene';
import { dark, hoverAtoms } from '../state';
import { num, tr } from '../i18n';

const W = 360;
const MID = W / 2;
const ROW = 57;
const GAP = 35;
const R = 14.5;
export const RANKS = ['a', 'b', 'c', 'd'] as const;

/** Règles qui comparent des atomes, sphère par sphère ; les autres se lisent en une phrase. */
const DRAWN = new Set(['1a', '1b', '2', '3', '4a', '4c']);

const symbol = (r: Ref) => (r.duplicate && !Number.isInteger(r.z) ? num(r.z, 1) : r.el);
const z = (r: Ref) => (Number.isInteger(r.z) ? String(r.z) : num(r.z, 2));

/** Phrase de conclusion : le premier point de différence. */
function conclusion(c: Comparison, last: ExplainedStep | undefined): string {
  switch (c.rule) {
    case '1a': {
      if (!last) return '';
      const i = last.a.findIndex((x, k) => !last.b[k] || x.z !== last.b[k].z);
      const [x, y] = [last.a[i], last.b[i]];
      if (!x) return '';
      if (!y) return tr('Première différence en sphère {n} : il reste un {a} en face de rien.', { n: last.sphere, a: x.el });
      return tr('Première différence en sphère {n} : {a} (Z = {x}) passe avant {b} (Z = {y}).', { n: last.sphere, a: x.el, x: z(x), b: y.el, y: z(y) });
    }
    case '1b': return tr('Mêmes atomes partout. Le doublon qui referme un cycle le plus près du centre passe avant.');
    case '2': return tr('Mêmes numéros atomiques partout. L’isotope le plus lourd passe avant.');
    case '3': return tr('Mêmes atomes et mêmes isotopes. La double liaison Z passe avant la double liaison E.');
    case '4a': return tr('Mêmes atomes. Une branche qui porte un centre stéréogénique passe avant une branche qui n’en porte pas.');
    case '4b': return tr('Mêmes atomes. La branche aux descripteurs semblables (R,R ou S,S) passe avant la branche dissemblable (R,S).');
    case '4c': return tr('Mêmes atomes. Le descripteur r passe avant s.');
    case '5': return tr('Les deux branches sont images l’une de l’autre dans un miroir. Celle de descripteur R passe avant celle de descripteur S.');
    case '6': return tr('Les deux substituants sont identiques. La règle 6 en choisit un comme référence.');
  }
}

/** Les deux substituants face à face : chaque ligne est une sphère, jusqu'à la première différence. */
export function Duel({ c, pair, center }: { c: Comparison; pair: number; center: string }) {
  const { steps, ties } = decisivePath(c);
  const last = steps.at(-1);
  const rows = DRAWN.has(c.rule) ? steps : [];
  const colors = dark.value ? DARK : LIGHT;
  const top = 20;
  const place = new Map<number, { x: number; y: number }>();
  const lines: preact.JSX.Element[] = [];
  const nodes: preact.JSX.Element[] = [];
  const draw = (list: readonly Ref[], side: -1 | 1, y: number, from: { x: number; y: number }, key: string, won: boolean) => {
    const gap = Math.min(GAP, 132 / Math.max(1, list.length - 1));
    const first = MID + side * 92 - ((list.length - 1) * gap) / 2;
    if (!list.length) nodes.push(<text key={`${key}e`} class="none" x={MID + side * 92} y={y + 5}>{tr('rien')}</text>);
    list.forEach((r, i) => {
      const x = first + i * gap;
      if (!place.has(r.node)) place.set(r.node, { x, y });
      lines.push(<path key={`${key}l${i}`} d={`M${from.x} ${from.y}C${from.x} ${(from.y + y) / 2} ${x} ${(from.y + y) / 2} ${x} ${y}`} />);
      nodes.push(
        <g
          key={`${key}${i}`} class={`atom${r.duplicate ? ' dup' : ''}${won ? ' won' : ''}`} transform={`translate(${x} ${y})`}
          onPointerEnter={() => { if (r.atom !== null) hoverAtoms.value = new Set([r.atom]); }} onPointerLeave={() => { hoverAtoms.value = new Set(); }}
        >
          <title>{r.duplicate ? tr('Doublon de {el}, compté pour une liaison multiple ou un cycle', { el: r.el }) : `${r.el}, Z = ${z(r)}`}</title>
          <circle r={R} />
          <text y="5" fill={colors[r.el]}>{r.isotope > 0 && <tspan font-size="9" dy="-5">{r.isotope}</tspan>}<tspan dy={r.isotope > 0 ? 5 : 0}>{symbol(r)}</tspan></text>
        </g>,
      );
    });
  };
  rows.forEach((s, k) => {
    const y = top + ROW * (k + 1);
    const at = (i: 0 | 1) => (s.from ? place.get(s.from[i].node) : undefined) ?? { x: MID, y: top };
    const won = s === last;
    draw(s.a, -1, y, at(0), `a${k}`, won);
    draw(s.b, 1, y, at(1), `b${k}`, false);
    nodes.push(
      <g key={`s${k}`} class={`sign${won ? ' won' : ''}`} transform={`translate(${MID} ${y})`}>
        <circle r="13" />
        <text y="6">{won ? '>' : '='}</text>
        {(k === 0 || rows[k - 1].sphere !== s.sphere) && <text class="sphere" y="25">{tr('Sphère {n}', { n: s.sphere })}</text>}
      </g>,
    );
  });
  const height = top + ROW * rows.length + 32;
  const duplicates = rows.some((s) => [...s.a, ...s.b].some((r) => r.duplicate));
  return (
    <figure class={`duel rang-${RANKS[pair]}`}>
      {rows.length > 0 && (
        <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={conclusion(c, last)}>
          {last && <rect class="band" x="2" y={top + ROW * rows.length - 24} width={W - 4} height="53" rx="6" />}
          <g class="links">{lines}</g>
          <g class="center" transform={`translate(${MID} ${top})`}><circle r={R} /><text y="5">{center}</text></g>
          {nodes}
          {([[pair, -1], [pair + 1, 1]] as const).map(([r, side]) => (
            <g key={side} class={`side rang-${RANKS[r]}`} transform={`translate(${MID + side * 118} ${top + ROW - 17})`}><circle r="9.500" /><text y="4.500">{RANKS[r]}</text></g>
          ))}
        </svg>
      )}
      <figcaption>
        <strong>{conclusion(c, last)}</strong>
        {c.rule !== '1a' && <span>{tr('Règle {r} : les règles précédentes ne départagent pas ces deux groupes.', { r: c.rule })}</span>}
        {ties > 0 && c.rule === '1a' && <span>{ties === 1 ? tr('Une autre comparaison donne une égalité avant ce point.') : tr('{n} autres comparaisons donnent une égalité avant ce point.', { n: ties })}</span>}
        {duplicates && <span>{tr('Cercle pointillé : atome compté une fois de plus, pour une liaison multiple ou un cycle.')}</span>}
      </figcaption>
    </figure>
  );
}
