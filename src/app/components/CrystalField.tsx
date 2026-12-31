// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { type Field, FIELDS, fill, jahnTeller, levels, SPECTRO, spinOnly } from '../../core/electrons';
import { dElectrons, ELEMENTS, metalEntry } from '../../core/metals';
import { colon, dec, tr } from '../i18n';
import { roman } from './Paths';
import { SourceLink } from './SubNav';

const field = signal<Field>('OC-6');
const metal = signal('Fe');
const charge = signal(2);
const NAMES: Readonly<Record<Field, string>> = { 'OC-6': 'Octaèdre', 'T-4': 'Tétraèdre', 'SP-4': 'Plan carré', 'SPY-5': 'Pyramide à base carrée', 'TBPY-5': 'Bipyramide trigonale', 'TP-3': 'Triangle', 'L-2': 'Linéaire' };
/** Représentation de chaque niveau dans le groupe de la géométrie idéale, du plus bas au plus haut. */
const LABELS: Readonly<Record<Field, readonly string[]>> = { 'OC-6': ['t2g', 'eg'], 'T-4': ['e', 't2'], 'SP-4': ['eg', 'a1g', 'b2g', 'b1g'], 'SPY-5': ['e', 'b2', 'a1', 'b1'], 'TBPY-5': ['e″', 'e′', 'a1′'], 'TP-3': ['e″', 'a1′', 'e′'], 'L-2': ['δg', 'πg', 'σg⁺'] };
const D = ELEMENTS.map((g) => g.list.filter((e) => e.group)).filter((l) => l.length);
/** Ouvre le diagramme d'un complexe étudié ailleurs. */
export const showField = (el: string, q: number, f: Field): void => { metal.value = el; charge.value = q; field.value = f; };
const Term = ({ text }: { text: string }) => { const m = /^(.)(\w*)(.*)$/u.exec(text)!; return <>{m[1]}{m[2] && <tspan dy="4" font-size="11">{m[2]}</tspan>}{m[3] && <tspan dy={m[2] ? -4 : 0}>{m[3]}</tspan>}</>; };

function Diagram({ strong, d }: { strong: boolean; d: number }) {
  const ls = levels(field.value);
  const f = fill(ls, d, strong);
  const [lo, hi] = [-0.72, 1.32];
  const y = (e: number) => 26 + (268 * (hi - e)) / (hi - lo);
  // Deux niveaux presque à la même hauteur : on écarte leurs étiquettes, pas leurs traits.
  const place: number[] = [];
  ls.forEach((l, i) => { const w = y(l.e); place.push(i && place[i - 1] - w < 34 ? place[i - 1] - 34 : w); });
  // Des niveaux voisins se rangent côte à côte, pour que leurs électrons ne se chevauchent pas.
  const [box, gap] = [32, 7];
  const rows: number[][] = [];
  ls.forEach((l, i) => { const last = rows.at(-1); if (last && y(ls[last.at(-1)!].e) - y(l.e) < 30) last.push(i); else rows.push([i]); });
  const left = new Map<number, number>();
  for (const r of rows) { const n = r.reduce((s, i) => s + ls[i].orbitals.length, 0); let x = 122 - (n * (box + gap) - gap) / 2; for (const i of r) { left.set(i, x); x += ls[i].orbitals.length * (box + gap); } }
  return (
    <svg class="field-svg" viewBox="0 0 340 330" role="img" aria-label={`${tr(strong ? 'Champ fort, spin bas' : 'Champ faible, spin haut')}${colon()}${ls.map((_, i) => `${LABELS[field.value][i]} ${f.boxes[i].reduce((s, n) => s + n, 0)}`).join(', ')}`}>
      <line class="zero" x1="8" x2="232" y1={y(0)} y2={y(0)} />
      {ls.map((l, i) => {
        const w = box; const x0 = left.get(i)!;
        return (
          <g key={i}>
            {l.orbitals.map((o, k) => { const x = x0 + k * (w + gap); const e = f.boxes[i][k]; return <g key={o}><line class="level" x1={x} x2={x + w} y1={y(l.e)} y2={y(l.e)} />{e > 0 && <path class="spin" d={`M${x + (e > 1 ? 12 : 17)} ${y(l.e) + 11}v-22m-4 6l4 -6l4 6`} />}{e > 1 && <path class="spin" d={`M${x + 23} ${y(l.e) - 11}v22m-4 -6l4 6l4 -6`} />}</g>; })}
            <text x="240" y={place[i] - 4} class="term"><Term text={LABELS[field.value][i]} /></text><text x="240" y={place[i] + 15} class="orbs">{l.orbitals.join(', ')}</text>
          </g>
        );
      })}
      <text x="8" y={y(0) - 5} class="orbs">0</text>
    </svg>
  );
}
function Facts({ strong, d }: { strong: boolean; d: number }) {
  const ls = levels(field.value);
  const f = fill(ls, d, strong);
  const free = fill([{ orbitals: ['z²', 'x²−y²', 'xy', 'xz', 'yz'], e: 0 }], d, false);
  const jt = field.value === 'OC-6' ? jahnTeller(f) : null;
  return (
    <dl class="numbers">
      <div><dt>{tr('Électrons célibataires')}</dt><dd><b>{f.unpaired}</b>, {f.unpaired ? tr('paramagnétique') : tr('diamagnétique')}</dd></div>
      <div><dt>μ<sub>{tr('spin seul')}</sub></dt><dd><b>{dec(spinOnly(f.unpaired), 2)}</b> μ<sub>B</sub></dd></div>
      <div><dt>{tr('Stabilisation (ESCC)')}</dt><dd><b>{dec(f.energy, 2)} Δ<sub>o</sub></b>{f.pairs > free.pairs && <> + {f.pairs - free.pairs > 1 && `${f.pairs - free.pairs} `}P</>}</dd></div>
      {jt && <div><dt>{tr('Effet Jahn-Teller')}</dt><dd>{jt === 'strong' ? tr('marqué : l’octaèdre s’allonge') : tr('faible')}</dd></div>}
    </dl>
  );
}
export function CrystalField() {
  const e = metalEntry(metal.value);
  const d = dElectrons(metal.value, charge.value) ?? 0;
  const states = [...e.common, ...e.rare].filter((q) => dElectrons(metal.value, q) !== null).sort((a, b) => a - b);
  const ls = levels(field.value);
  const [weak, strong] = [fill(ls, d, false), fill(ls, d, true)];
  const both = weak.unpaired !== strong.unpaired;
  return (
    <div class="bench2 field-lab">
      <div class="pane">
        <h2>{tr('Ion et géométrie')}</h2>
        <div class="metals d-block" role="group" aria-label={tr('Métal')}>{D.map((row, i) => <div key={i}>{row.map((x) => <button key={x.el} aria-pressed={x.el === metal.value} onClick={() => { metal.value = x.el; if (dElectrons(x.el, charge.value) === null || ![...x.common, ...x.rare].includes(charge.value)) charge.value = x.common.includes(2) ? 2 : x.common[0]; }}>{x.el}</button>)}</div>)}</div>
        <div class="chips" role="group" aria-label={tr('Degré d’oxydation')}>{states.map((q) => <button key={q} class="chip" aria-pressed={q === charge.value} onClick={() => (charge.value = q)}>{metal.value}({roman(q)})</button>)}</div>
        <p class="total"><span>{metal.value}({roman(charge.value)}){colon()}</span> <strong>d<sup>{d}</sup></strong></p>
        <div class="chips" role="group" aria-label={tr('Géométrie')}>{FIELDS.map((f) => <button key={f} class="chip" aria-pressed={f === field.value} onClick={() => (field.value = f)}>{tr(NAMES[f])}</button>)}</div>
        <details><summary>{tr('Champ fort ou champ faible ?')}</summary>
          <p class="series">{SPECTRO.map((s, i) => <span key={s}>{i > 0 && <i>{'<'}</i>}{s.split(/(\d+(?![⁺⁻]))/).map((t, k) => (k % 2 ? <sub key={k}>{t}</sub> : t))}</span>)}</p>
          <ul class="facts"><li>{tr('À droite de NH3, un ion de la première série passe souvent en spin bas s’il est d4 à d7.')}</li><li>{tr('Δ croît avec le degré d’oxydation, et d’environ moitié d’une série à la suivante : les ions des deuxième et troisième séries sont presque toujours en spin bas.')}</li><li>{tr('Δt ne vaut que 4/9 de Δo : un tétraèdre est presque toujours en spin haut.')}</li></ul>
        </details>
        <p class="muted small-note">{tr('Modèle des charges ponctuelles, énergies en unités de Δo, le champ du même ligand en octaèdre. P est l’énergie d’appariement.')} <SourceLink of="field" /></p>
      </div>
      <div class={`fields-two${both ? '' : ' one'}`} role="status">
        <section class="pane"><h2>{both ? tr('Champ faible, spin haut') : tr('Un seul remplissage possible')}</h2><Diagram strong={false} d={d} /><Facts strong={false} d={d} /></section>
        {both && <section class="pane"><h2>{tr('Champ fort, spin bas')}</h2><Diagram strong d={d} /><Facts strong d={d} /></section>}
      </div>
    </div>
  );
}
