// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal } from '@preact/signals';
import { change, CYCLES, ELEMENTARY, EXPECTED, fits, formOf, type Inserted, type Move, type Path, type Species, STEPS, tally } from '../../core/catalysis';
import { SIZE, sketch } from '../../draw/species';
import { both, colon, tr } from '../i18n';
import { type Source, SOURCES } from '../links';
import { Icon } from './Icon';

const path = signal<Path>(CYCLES[0]);
const step = signal(0);
const variant = signal(0);
/** Voie choisie, quand le cycle en a plusieurs, et orientation de l'insertion d'un alcène dissymétrique. */
const route = signal(0);
const minor = signal(false);
/** Pour s'entraîner : noms des étapes et décomptes cachés jusqu'à ce qu'on les demande. */
const quiz = signal(false);
const shown = signal<ReadonlySet<number>>(new Set());
const open = (p: Path) => batch(() => { path.value = p; step.value = 0; variant.value = 0; route.value = 0; minor.value = false; shown.value = new Set(); });
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
export const roman = (n: number) => (n < 0 ? '−' : '') + (ROMAN[Math.abs(n)] ?? String(Math.abs(n)));

/** Formule en SVG : les chiffres collés à une lettre passent en indice, les signes et les étoiles en exposant. */
export const Sup = ({ text }: { text: string }) => { let y = 0; return <>{text.split(/((?<=[A-Za-z)\]′])\d+|(?<=[A-Za-z\d)\]])[+−*]|^\d?[+−]$)/).filter(Boolean).map((t, i) => { const to = /^\d+$/.test(t) && i ? 4 : /^\d?[+−*]$/.test(t) ? -5 : 0; const dy = to - y; y = to; return <tspan key={i} dy={dy} font-size={to ? SIZE * 0.72 : SIZE}>{t}</tspan>; })}</>; };
/** La même chose en HTML : Cl−, H+, [RhCl(PPh3)3]+. Un signe entouré d'espaces reste un signe. */
export const Ion = ({ text }: { text: string }) => <>{text.split(/((?<=\))\d+|(?<=[A-Za-z\]′*])(?<!SN)\d+(?![+−])|(?<=\])\d*[+−](?![\w[])|(?<=[A-Za-z\d)])[+−*](?![\w[]))/).map((t, i) => (i % 2 === 0 ? t : /^\d+$/.test(t) ? <sub key={i}>{t}</sub> : <sup key={i}>{t}</sup>))}</>;
function Marks({ s }: { s: Species }) {
  return <>{sketch(s).marks.map((k, i) => (k.t === 'line' ? <line key={i} x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} class={k.dash ? 'dash' : ''} /> : k.t === 'wedge' ? <path key={i} d={k.d} /> : <text key={i} x={k.x} y={k.y} class={k.metal ? 'metal' : ''}><Sup text={k.text} /></text>))}</>;
}
function Drawing({ s }: { s: Species }) {
  const { box } = sketch(s);
  return <svg class="species-svg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} width={box.w * 1.05} height={box.h * 1.05} role="img" aria-label={`${s.metal}${colon()}${s.at.map((x) => x.replace(/^ene.*/, tr('alcène')).replace(/^yne.*/, tr('alcyne')).replace(/^MCB.*/, tr('cycle à quatre')).replace('□', tr('site libre'))).join(', ')}`}><Marks s={s} /></svg>;
}
/** Le métal et son décompte, sous le dessin. */
function Tally({ s }: { s: Species }) {
  const n = tally(s);
  return <span class="tally">{s.metal}({roman(n.state)}), d<sup>{n.d}</sup>, <b>{n.total} e⁻</b></span>;
}
const Words = ({ s }: { s: Species }) => { const n = tally(s); return <>{s.metal}({roman(n.state)}), d<tspan dy="-5" font-size="10.5">{n.d}</tspan><tspan dy="5">, {n.total} e⁻</tspan></>; };
const wordsOf = (p: Path, list: readonly string[]) => { const v = p.variants?.[variant.value]; return list.map((x) => x.replace('{rm}', v?.rm ?? '').replace('{mx}', v?.mx ?? '')); };
const hidden = (k: number) => quiz.value && !shown.value.has(k);

/** Cycle complet : les espèces sur une ellipse, les étapes sur les arcs. */
function Ring({ p }: { p: Path }) {
  const n = p.species.length;
  const [W, H] = n > 6 ? [1120, 900] : n > 5 ? [980, 760] : [900, 660];
  const [cx, cy, rx, ry] = [W / 2, H / 2, W * 0.355, H * 0.35];
  const at = (t: number, k = 1) => { const a = -Math.PI / 2 + (2 * Math.PI * t) / n; return { x: cx + rx * k * Math.cos(a), y: cy + ry * k * Math.sin(a) }; };
  const boxes = p.species.map((s, i) => { const { box } = sketch(s); const c = at(i); const sx = box.x + box.w / 2; const sy = box.y + box.h / 2; return { c, dx: c.x - sx, dy: c.y - sy - 9, w: box.w / 2 + 12, h: box.h / 2 + 22 }; });
  const inside = (q: { x: number; y: number }, b: (typeof boxes)[number]) => Math.abs(q.x - b.c.x) < b.w && Math.abs(q.y - b.c.y) < b.h;
  return (
    <svg class="ring-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={both(p.name)}>
      <defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10L3 5Z" /></marker></defs>
      {p.moves.map((m, k) => {
        const [a, b] = [boxes[k], boxes[(k + 1) % n]];
        const pts = Array.from({ length: 61 }, (_, i) => ({ t: k + i / 60, ...at(k + i / 60) })).filter((q) => !inside(q, a) && !inside(q, b));
        if (pts.length < 2) return null;
        const mid = at((pts[0].t + pts.at(-1)!.t) / 2);
        const [ox, oy] = [(mid.x - cx) / (rx || 1), (mid.y - cy) / (ry || 1)]; const l = Math.hypot(ox, oy) || 1; const [ux, uy] = [ox / l, oy / l];
        const [ins, outs] = [wordsOf(p, m.in).join(' + '), wordsOf(p, m.out).join(' + ')];
        const label = (text: string, sign: 1 | -1, inward: boolean) => { const r = inward ? -24 : 26; const side = ux * (inward ? -1 : 1); const lines = text.length > 13 ? text.split(' + ') : [text]; const y = mid.y + uy * r + 6 - 9 * (lines.length - 1); return <>{lines.map((t, i) => <text key={i} x={mid.x + ux * r} y={y + 19 * i} text-anchor={side > 0.35 ? 'start' : side < -0.35 ? 'end' : 'middle'} class={sign > 0 ? 'enters' : 'leaves'}><Sup text={`${sign > 0 ? '+' : '−'} ${t}`} /></text>)}</>; };
        const on = step.value === k;
        return (
          <g key={k} class={`arc${on ? ' on' : ''}`} role="button" tabindex={0} aria-pressed={on} aria-label={`${tr('Étape {n}', { n: k + 1 })}${colon()}${hidden(k) ? '?' : tr(STEPS[m.kind][0])}`} onClick={() => (step.value = k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step.value = k; } }}>
            <path class="hit" d={`M${pts.map((q) => `${q.x} ${q.y}`).join('L')}`} />
            <path class="flow" d={`M${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L')}`} marker-end="url(#tip)" />
            <circle cx={mid.x} cy={mid.y} r="13" /><text class="rank" x={mid.x} y={mid.y + 5.5} text-anchor="middle">{k + 1}</text>
            {ins && label(ins, 1, !!outs)}{outs && label(outs, -1, false)}
          </g>
        );
      })}
      {p.species.map((s, i) => <g key={i} class="species-svg" transform={`translate(${boxes[i].dx} ${boxes[i].dy})`}><Marks s={s} />{!quiz.value && <text class="tally" x={boxes[i].c.x - boxes[i].dx} y={boxes[i].c.y - boxes[i].dy + boxes[i].h - 6} text-anchor="middle"><Words s={s} /></text>}</g>)}
    </svg>
  );
}
function Arrow({ p, m }: { p: Path; m: Move }) {
  const [a, b] = [wordsOf(p, m.in), wordsOf(p, m.out)];
  return <span class="move-arrow"><span>{a.length > 0 && <>+ <Ion text={a.join(' + ')} /></>}</span><Icon name="arrow-right" size={30} /><span>{b.length > 0 && <>− <Ion text={b.join(' − ')} /></>}</span></span>;
}
/** Atomes numérotés d'une insertion, avant et après : 1,1, le métal et le groupe sur l'atome 1 ; 1,2, sur deux atomes voisins. */
function Numbered({ metal, a }: { metal: string; a: Inserted }) {
  const atom = (t: string, n?: 1 | 2) => <span class={`numbered${n ? ' on' : ''}`}><i>{n ?? ''}</i><span><Ion text={t} /></span></span>;
  const bond = (t = '–') => <span class="numbered"><i /><span>{t}</span></span>;
  const said = a.two ? tr('Avant{c} {m}–{g} et 1 = {a}, 2 = {b}. Après{c} {m} sur l’atome 1, {g} sur l’atome 2.', { c: colon().trimEnd(), m: metal, g: a.group, a: a.one, b: a.two }) : tr('Avant{c} {m}–{g} et 1 = le carbone de CO. Après{c} {m} et {g} sur l’atome 1.', { c: colon().trimEnd(), m: metal, g: a.group });
  return (
    <figure class="insertion" role="img" aria-label={said}>
      <div aria-hidden="true">{atom(metal)}{bond()}{atom(a.group)}{bond(' + ')}{atom(a.two ? a.one : 'C', 1)}{a.two ? <>{bond(a.order === 3 ? '≡' : '=')}{atom(a.two, 2)}</> : <>{bond('≡')}{atom('O')}</>}{bond(' → ')}{atom(metal)}{bond()}{a.two ? <>{atom(a.one, 1)}{bond(a.order === 3 ? '=' : '–')}{atom(a.two, 2)}{bond()}{atom(a.group)}</> : <>{atom('C', 1)}{atom('(=O)')}{bond()}{atom(a.group)}</>}</div>
      <figcaption>{tr(a.two ? 'Le métal finit sur l’atome 1, le groupe sur l’atome 2 : insertion 1,2.' : 'Le métal et le groupe finissent sur le même atome, le 1 : insertion 1,1.')}</figcaption>
    </figure>
  );
}
function Detail({ p, k }: { p: Path; k: number }) {
  const m = p.moves[k];
  const [a, b] = fits(p, k);
  const c = change(a, b);
  if (hidden(k)) return <div class="story-text"><p>{tr('Quelle étape élémentaire est-ce ? Compte le degré d’oxydation et les électrons avant et après.')}</p><button class="secondary" onClick={() => (shown.value = new Set([...shown.value, k]))}>{tr('Voir la réponse')}</button></div>;
  return (
    <div class="story-text">
      <h2>{tr(STEPS[m.kind][0])}</h2>
      <p>{both(STEPS[m.kind][1])}</p>
      {m.atoms && <Numbered metal={a.metal} a={m.atoms} />}
      {m.note && <p><Ion text={both(m.note)} /></p>}
      {m.kind === 'insertion12' && p.choice && <p><Ion text={both(minor.value ? p.choice.otherwise : p.choice.why)} /></p>}
      <table class="delta"><thead><tr><th /><th>{tr('avant')}</th><th>{tr('après')}</th><th>Δ</th></tr></thead><tbody>
        {([['Degré d’oxydation', roman(tally(a).state), roman(tally(b).state), c.state], ['Électrons de valence', tally(a).total, tally(b).total, c.electrons], ['Coordinence', tally(a).sites, tally(b).sites, c.sites]] as const).map(([n, x, y, d]) => <tr key={n}><th>{tr(n)}</th><td>{x}</td><td>{y}</td><td class={d ? 'moves' : ''}>{signed(d)}</td></tr>)}
      </tbody></table>
    </div>
  );
}

export function Paths() {
  const chosen = path.value;
  const p = formOf(chosen, route.value, minor.value);
  const k = Math.min(step.value, p.moves.length - 1);
  const v = p.variants?.[variant.value];
  const list = (title: string, all: readonly Path[]) => (
    <details open={all.includes(chosen)}><summary>{tr(title)}<span class="count">{all.length}</span></summary><ul class="families">{all.map((x) => <li key={x.key}><button aria-pressed={x === chosen} onClick={() => open(x)}><span class="plain"><Ion text={both(x.name)} /></span></button></li>)}</ul></details>
  );
  return (
    <div class="pathlab">
      <div class="pane chooser">{list('Cycles catalytiques', CYCLES)}{list('Étapes élémentaires', ELEMENTARY)}</div>
      <div class="pane path-pane">
        <header><h2><Ion text={both(p.name)} /></h2><p class="muted"><Ion text={wordsOf(p, [p.equation])[0]} /></p>
          {p.variants && <div class="chips" role="group" aria-label={tr('Partenaire')}>{p.variants.map((x, i) => <button key={x.name} class="chip" aria-pressed={i === variant.value} onClick={() => (variant.value = i)}>{both(x.name)}</button>)}</div>}
          {p.routes && <div class="chips" role="group" aria-label={tr('Voie')}>{p.routes.map((x, i) => <button key={x.name} class="chip" aria-pressed={i === route.value} onClick={() => batch(() => { route.value = i; minor.value = false; step.value = 0; shown.value = new Set(); })}>{both(x.name)}</button>)}</div>}
          {p.choice && !quiz.value && <div class="chips" role="group" aria-label={tr('Orientation de l’insertion')}>{([false, true] as const).map((x) => <button key={String(x)} class="chip" aria-pressed={x === minor.value} title={both(x ? p.choice!.otherwise : p.choice!.why)} onClick={() => (minor.value = x)}>{tr(x ? 'Orientation minoritaire' : 'Orientation majoritaire')}</button>)}</div>}</header>
        {p.loop ? <div class="ring-scroll" tabIndex={0} role="region" aria-label={both(p.name)}><Ring p={p} /></div> : (
          <div class="linear">{p.species.map((s, i) => <><figure key={i}><Drawing s={s} />{!quiz.value && <figcaption><Tally s={s} /></figcaption>}</figure>{p.moves[i] && <button key={`m${i}`} class="move" aria-pressed={i === k} aria-label={tr('Étape {n}', { n: i + 1 })} onClick={() => (step.value = i)}><Arrow p={p} m={p.moves[i]} /></button>}</>)}</div>
        )}
      </div>
      <div class="pane story" role="status">
        {p.moves.length > 1 && <div class="stepper"><button class="tool" aria-label={tr('Étape précédente')} onClick={() => (step.value = (k + p.moves.length - 1) % p.moves.length)}><Icon name="chevron-left" size={20} /></button><b>{tr('Étape {n}', { n: k + 1 })} / {p.moves.length}</b><button class="tool" aria-label={tr('Étape suivante')} onClick={() => (step.value = (k + 1) % p.moves.length)}><Icon name="chevron-right" size={20} /></button></div>}
        {p.loop && <div class="linear small"><figure><Drawing s={fits(p, k)[0]} /></figure><Arrow p={p} m={p.moves[k]} /><figure><Drawing s={fits(p, k)[1]} /></figure></div>}
        <Detail p={p} k={k} />
        <label class="switch"><input type="checkbox" role="switch" checked={quiz.value} onChange={(e) => batch(() => { quiz.value = e.currentTarget.checked; shown.value = new Set(); })} />{tr('Cacher les réponses pour s’entraîner')}</label>
        {(v || p.notes) && <details open={!quiz.value}><summary>{tr('À savoir')}</summary><ul class="facts">{v && <li>{both(v.note)}</li>}{p.notes?.map((x) => <li key={x}><Ion text={both(x)} /></li>)}{p.sources && <li class="muted">{tr(p.sources.length > 1 ? 'Sources' : 'Source')}{colon()}{(p.sources as readonly Source[]).map((x, i) => <span key={x}>{i > 0 && ', '}<a href={SOURCES[x][1]} target="_blank" rel="noopener noreferrer">{tr(SOURCES[x][0])}</a></span>)}</li>}</ul></details>}
        <details><summary>{tr('Tableau des étapes')}</summary>
          <table class="delta"><thead><tr><th>{tr('Étape')}</th><th>{tr('Δ degré')}</th><th>Δ e⁻</th><th>{tr('Δ coordinence')}</th></tr></thead><tbody>{EXPECTED.map(([kind, ...d]) => <tr key={kind}><th>{tr(STEPS[kind][0])}</th>{d.map((x, i) => <td key={i} class={x ? 'moves' : ''}>{signed(x)}</td>)}</tr>)}</tbody></table>
        </details>
      </div>
    </div>
  );
}
