// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal, useSignal } from '@preact/signals';
import { acidBase, type Carrier, deprotonated, type Origin, type Pair, PAIRS, type Reach, stepsOf } from '../../core/acidity';
import { plain } from '../../core/library';
import { SOURCES } from '../links';
import { colon, dec, lang, percent, tr } from '../i18n';
import { Icon } from './Icon';
import { Trail } from '../study';
import { TrailBar } from './StudyBar';
import { Fx } from './SubNav';

const find = (name: string) => PAIRS.find((p) => p.name === name)!;
/** Acide et base étudiés ensemble. */
const duo = signal<readonly [Pair, Pair]>([find('Cétone (H en α)'), find('Diisopropylamine')]);
const duoTrail = new Trail(duo);
const pick = (a: Pair, b: Pair): void => { if (a !== duo.value[0] || b !== duo.value[1]) duo.value = [a, b]; };
const origin = signal<Origin | null>(null);
const carrier = signal<Carrier | null>(null);
const byName = signal(false);
const ORIGINS: readonly (readonly [Origin, string])[] = [['organic', 'Organiques'], ['mineral', 'Inorganiques']];
const CARRIERS: readonly (readonly [Carrier, string, string])[] = [['O', 'O–H', 'H porté par un oxygène'], ['N', 'N–H', 'H porté par un azote'], ['C', 'C–H', 'H porté par un carbone'], ['S', 'S–H', 'H porté par un soufre'], ['X', 'X–H', 'H porté par un halogène, ou H2']];
const REACH: Readonly<Record<Reach, readonly [string, string]>> = {
  complete: ['Réaction totale', 'L’écart atteint 4 unités : l’acide est déprotoné en entier.'],
  forward: ['Équilibre vers la droite', 'La base est assez forte, mais il reste de l’acide.'],
  balanced: ['Équilibre partagé', 'Les deux acides ont presque la même force.'],
  backward: ['Équilibre vers la gauche', 'La base est trop faible : seule une petite part de l’acide est déprotonée.'],
  none: ['Pas de réaction', 'La base est bien trop faible pour cet acide.'],
};
const shownPk = (p: Pair) => `${p.exact ? '' : '≈ '}${dec(p.pKa)}`;

export function Acidity() {
  const query = useSignal('');
  const words = plain(query.value).split(/\s+/).filter(Boolean);
  const kept = PAIRS.filter((p) => (!origin.value || p.origin === origin.value) && (!carrier.value || p.carrier === carrier.value) && words.every((w) => plain([p.name, tr(p.name), p.acid, p.base, p.reagent ?? '', p.reagent ? tr(p.reagent) : ''].join(' ')).includes(w)));
  const list = byName.value ? [...kept].sort((p, q) => tr(p.name).localeCompare(tr(q.name), lang.value, { numeric: true })) : kept;
  const [a, b] = duo.value;
  const { gap, reach, rough } = acidBase(a, b);
  const [verdict, why] = REACH[reach];
  const steps = stepsOf(a);
  const cited = [...new Set([a.from, b.from])];
  const heading = (text: string, name: boolean) => <th aria-sort={byName.value === name ? 'ascending' : 'none'}><button class="sort" title={tr(name ? 'Trier par nom' : 'Trier par pKa')} onClick={() => (byName.value = name)}>{text}{byName.value === name && <Icon name="chevron-down" size={14} />}</button></th>;
  const able = PAIRS.filter((p) => p.reagent && p.pKa - a.pKa >= 4);
  return (
    <div class="bench2 acids">
      <div class="pane">
        <div class="catalogue-head"><h2>{tr('Couples acide/base')}</h2><label class="find"><Icon name="search" size={17} /><input type="search" value={query.value} maxLength={60} placeholder={tr('Chercher un couple')} aria-label={tr('Chercher un acide ou une base')} onInput={(e) => (query.value = e.currentTarget.value)} /></label></div>
        <div class="chips tight">
          <span role="group" aria-label={tr('Origine')}>{ORIGINS.map(([k, n]) => <button key={k} class="chip" aria-pressed={origin.value === k} onClick={() => (origin.value = origin.value === k ? null : k)}>{tr(n)}</button>)}</span>
          <span role="group" aria-label={tr('Atome qui porte le H')}>{CARRIERS.map(([k, n, why]) => <button key={k} class="chip" aria-pressed={carrier.value === k} title={tr(why)} onClick={() => (carrier.value = carrier.value === k ? null : k)}>{n}</button>)}</span>
        </div>
        <div class="pk-scroll">
          <table class="pk">
            <thead><tr>{heading(tr('Acide'), true)}{heading('pKa', false)}<th>{tr('Base')}</th></tr></thead>
            <tbody>{list.map((p) => (
              <tr key={p.name}>
                <td><button aria-pressed={p === a} title={tr('Prendre comme acide')} onClick={() => pick(p, b)}><b><Fx text={p.acid} /></b><small>{tr(p.name)}</small></button></td>
                <td class="number">{shownPk(p)}</td>
                <td><button aria-pressed={p === b} title={tr('Prendre comme base')} onClick={() => pick(a, p)}><b><Fx text={p.base} /></b>{p.reagent && <small><Fx text={tr(p.reagent)} /></small>}</button></td>
              </tr>
            ))}</tbody>
          </table>
          {!list.length && <p class="muted">{tr('Aucun couple ne correspond.')}</p>}
        </div>
      </div>
      <div class="pane" role="status">
        <p class="acid-line"><span><Fx text={a.acid} /></span><i>+</i><span><Fx text={b.base} /></span><strong>{reach === 'complete' ? '→' : '⇌'}</strong><span><Fx text={a.base} /></span><i>+</i><span><Fx text={b.acid} /></span></p>
        <TrailBar trail={duoTrail} />
        <h2 class={`reach-${reach}`}>{tr(verdict)}</h2>
        <p>{tr(why)}</p>
        <dl class="numbers">
          <div><dt>ΔpKa</dt><dd>{dec(b.pKa)} − {a.pKa < 0 ? `(${dec(a.pKa)})` : dec(a.pKa)} = <b>{dec(gap)}</b></dd></div>
          <div><dt>K</dt><dd><b>10<sup>{dec(gap)}</sup></b></dd></div>
          {Math.abs(gap) < 4 && <div><dt>{tr('Acide déprotoné, à quantités égales')}</dt><dd><b>{percent(dec(deprotonated(gap) * 100, 1))}</b></dd></div>}
        </dl>
        {steps.length > 1 && <div class="steps-acid"><h3>{tr('Acidités successives')}</h3><div class="chips">{steps.map((p) => <button key={p.name} class="chip" aria-pressed={p === a} title={tr(p.name)} onClick={() => pick(p, b)}><Fx text={p.acid} /> <b>{shownPk(p)}</b></button>)}</div></div>}
        {b.pKa > 15.8 && a.pKa > 15.8 && <p class="muted">{tr('Impossible dans l’eau ou un alcool : cette base y arracherait d’abord un H au solvant. Choisis un solvant sans H acide, comme le THF.')}</p>}
        {rough && <p class="muted">{tr('Une valeur précédée de ≈ est extrapolée ou vient d’un autre solvant : compte une à deux unités d’incertitude.')}</p>}
        {able.length > 0 && <details><summary>{tr('Bases qui déprotonent cet acide en entier')}<span class="count">{able.length}</span></summary><div class="chips">{able.map((p) => <button key={p.name} class="chip" aria-pressed={p === b} onClick={() => pick(a, p)}><Fx text={tr(p.reagent!)} /></button>)}</div></details>}
        <p class="muted small-note">{tr(cited.length > 1 ? 'Sources' : 'Source')}{colon()}{cited.map((k, i) => <span key={k}>{i > 0 && ', '}<a href={SOURCES[k][1]} target="_blank" rel="noopener noreferrer">{tr(SOURCES[k][0])}</a></span>)}</p>
      </div>
    </div>
  );
}
