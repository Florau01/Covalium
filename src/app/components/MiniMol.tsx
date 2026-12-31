// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useMemo } from 'preact/hooks';
import { assignCip, type Label } from '../../core/cip';
import { graphOf, type Molecule } from '../../core/molecule';
import { buildScene, DARK, LABEL_FONT, LIGHT, tagPosition, toScreen } from '../../draw/scene';
import { dark } from '../state';
import { shapeNodes } from './Canvas';

export interface Badge { readonly atom: number; readonly rank: number }
interface Props {
  readonly molecule: Molecule;
  readonly label: string;
  /** Liaisons proposées et liaison choisie, par indice. */
  readonly bonds?: readonly number[];
  readonly bond?: number | null;
  readonly onBond?: (i: number) => void;
  /** Descripteurs à écrire ; aucun par défaut. */
  readonly labels?: readonly Label[];
  readonly onLabel?: (l: Label) => void;
  /** Atomes mis en valeur, et atomes que l'on peut toucher, par indice. */
  readonly marked?: ReadonlySet<number>;
  readonly picks?: readonly number[];
  readonly onPick?: (i: number) => void;
  readonly badges?: readonly Badge[];
  /** Pastilles de couleur sous des atomes, par indice : la classe dit le sens. */
  readonly tints?: ReadonlyMap<number, string>;
  /** Charges partielles à écrire près des atomes, par indice. */
  readonly deltas?: ReadonlyMap<number, string>;
  readonly bondName?: (i: number) => string;
  readonly atomName?: (i: number) => string;
}

/** Dessin d'une molécule en petit, avec des liaisons ou des atomes à choisir. */
export function MiniMol({ molecule: m, label, bonds = [], bond = null, onBond, labels = [], onLabel, marked, picks = [], onPick, badges = [], tints, deltas, bondName, atomName }: Props) {
  const palette = dark.value ? DARK : LIGHT;
  const scene = useMemo(() => buildScene(m, { color: palette, terminal: false, mode: 'skeletal' }), [m, palette]);
  const g = graphOf(m);
  const [w, h] = [Math.max(scene.box.w + 60, 230), Math.max(scene.box.h + 60, 170)];
  const [x, y] = [scene.box.x + scene.box.w / 2 - w / 2, scene.box.y + scene.box.h / 2 - h / 2];
  const at = (i: number) => toScreen(m.atoms[i]);
  const press = (fn: () => void) => ({ role: 'button' as const, tabindex: 0, onClick: fn, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } } });
  const line = (i: number, cls: string) => { const [p, q] = g.ends[i].map(at); return <line class={cls} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />; };
  return (
    <svg class="mini" viewBox={`${x} ${y} ${w} ${h}`} font-family={LABEL_FONT} role={onBond || onPick || onLabel ? 'group' : 'img'} aria-label={label}>
      {bonds.map((i) => (
        <g key={`b${i}`} class={`choice${i === bond ? ' on' : ''}`} aria-label={bondName?.(i)} aria-pressed={i === bond} {...(onBond ? press(() => onBond(i)) : {})}>{line(i, 'pale')}</g>
      ))}
      {tints && [...tints].map(([i, cls]) => <circle key={`t${i}`} class={`spot ${cls}`} cx={at(i).x} cy={at(i).y} r="15" />)}
      {marked && [...marked].map((i) => <circle key={`m${i}`} class="spot" cx={at(i).x} cy={at(i).y} r="15" />)}
      <g class="ink" stroke-width={scene.line} pointer-events="none">{shapeNodes(scene)}</g>
      {picks.map((i) => <g key={`p${i}`} class="choice atom" aria-label={atomName?.(i)} {...(onPick ? press(() => onPick(i)) : {})}><circle cx={at(i).x} cy={at(i).y} r="17" /></g>)}
      {labels.map((l) => {
        const p = l.unit.kind === 'TH' ? tagPosition(m, { atom: l.unit.focus }, 0.52) : tagPosition(m, { bond: l.unit.bond }, 0.5);
        const fn = onLabel && (() => onLabel(l));
        return (
          <g key={`${l.unit.kind}${l.unit.kind === 'TH' ? l.unit.focus : l.unit.bond}`} class={`mark tag tag-${l.descriptor}`} transform={`translate(${p.x} ${p.y})`} {...(fn ? press(fn) : { 'pointer-events': 'none' })}>
            <circle r="10.5" /><text y="4.8">{l.descriptor}</text>
          </g>
        );
      })}
      {deltas && [...deltas].map(([i, sign]) => { const p = tagPosition(m, { atom: i }, 0.62); return <text key={`d${i}`} class={`delta ${sign === 'δ+' ? 'plus' : 'minus'}`} x={p.x} y={p.y + 5} text-anchor="middle">{sign}</text>; })}
      {badges.map((b) => {
        const p = at(b.atom);
        const o = g.neighbors[b.atom][0] ? at(g.neighbors[b.atom][0].atom) : p;
        const d = Math.hypot(p.x - o.x, p.y - o.y) || 1;
        return <g key={`r${b.atom}`} class={`mark rank rank-${'abcd'[b.rank]}`} transform={`translate(${p.x + ((p.x - o.x) / d) * 17} ${p.y + ((p.y - o.y) / d) * 17})`}><circle r="8.5" /><text y="4.500">{'abcd'[b.rank]}</text></g>;
      })}
    </svg>
  );
}

/** Descripteurs R/S de chaque atome d'une molécule, par indice. */
export const descriptors = (m: Molecule): Map<number, string> =>
  new Map(assignCip(m).labels.flatMap((l) => (l.unit.kind === 'TH' ? [[l.unit.focus, l.descriptor] as const] : [])));
