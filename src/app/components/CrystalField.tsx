// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { type Field, FIELDS, type FieldLigand, fill, jahnTeller, levels, likelySpin, type PiRole, SPECTRO, type Spin, spinOnly } from '../../core/electrons';
import { dElectrons, ELEMENTS, metalEntry } from '../../core/metals';
import { colon, dec, tr } from '../i18n';
import { SOURCES } from '../links';
import { roman } from './Paths';
import { fieldSvg } from '../../draw/field';
import { type ExportOptions } from '../spaces';
import { Icon } from './Icon';
import { Fx, SourceLink } from './SubNav';

const field = signal<Field>('OC-6');
const metal = signal('Fe');
const charge = signal(2);
const NAMES: Readonly<Record<Field, string>> = { 'OC-6': 'Octaèdre', 'T-4': 'Tétraèdre', 'SP-4': 'Plan carré', 'SPY-5': 'Pyramide à base carrée', 'TBPY-5': 'Bipyramide trigonale', 'TP-3': 'Triangle', 'L-2': 'Linéaire' };
/** Représentation de chaque niveau dans le groupe de la géométrie idéale, du plus bas au plus haut. */
const LABELS: Readonly<Record<Field, readonly string[]>> = { 'OC-6': ['t2g', 'eg'], 'T-4': ['e', 't2'], 'SP-4': ['eg', 'a1g', 'b2g', 'b1g'], 'SPY-5': ['e', 'b2', 'a1', 'b1'], 'TBPY-5': ['e″', 'e′', 'a1′'], 'TP-3': ['e″', 'a1′', 'e′'], 'L-2': ['δg', 'πg', 'σg⁺'] };
const D = ELEMENTS.map((g) => g.list.filter((e) => e.group)).filter((l) => l.length);
/** Ligand touché dans la série. */
const ligand = signal<string | null>(null);
/** Ligands du complexe d'où l'on vient : ceux de la série, et les noms de ceux qui n'y sont pas. */
const mine = signal<{ readonly keys: ReadonlySet<string>; readonly absent: readonly string[] } | null>(null);
export const inSeries = (key: string): boolean => SPECTRO.some((l) => l.key === key);
/** Ouvre le diagramme d'un complexe étudié ailleurs, avec ses ligands entourés dans la série. */
export function showField(el: string, q: number, f: Field, ligands: readonly { readonly key: string; readonly symbol: string }[]): void {
  batch(() => {
    metal.value = el; charge.value = q; field.value = f;
    const known = SPECTRO.filter((l) => ligands.some((x) => x.key === l.key));
    mine.value = { keys: new Set(known.map((l) => l.key)), absent: [...new Set(ligands.filter((x) => !inSeries(x.key)).map((x) => x.symbol))] };
    ligand.value = known.at(-1)?.key ?? null;
  });
}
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
  // Le cadre suit les niveaux de la géométrie : pas de vide au-dessus ni en dessous.
  const [high, low] = [Math.min(y(ls.at(-1)!.e), ...place) - 34, y(ls[0].e) + 34];
  const left = new Map<number, number>();
  for (const r of rows) { const n = r.reduce((s, i) => s + ls[i].orbitals.length, 0); let x = 122 - (n * (box + gap) - gap) / 2; for (const i of r) { left.set(i, x); x += ls[i].orbitals.length * (box + gap); } }
  return (
    <svg class="field-svg" viewBox={`0 ${high} 340 ${low - high}`} role="img" aria-label={`${tr(strong ? 'Champ fort, spin bas' : 'Champ faible, spin haut')}${colon()}${ls.map((_, i) => `${LABELS[field.value][i]} ${f.boxes[i].reduce((s, n) => s + n, 0)}`).join(', ')}`}>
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
        <p class="muted small-note">{tr('Modèle des charges ponctuelles, énergies en unités de Δo, le champ du même ligand en octaèdre. P est l’énergie d’appariement.')} <SourceLink of="field" /></p>
      </div>
      <div class={`fields-two${both ? '' : ' one'}`} role="status">
        <section class="pane"><h2>{both ? tr('Champ faible, spin haut') : tr('Un seul remplissage possible')}</h2><Diagram strong={false} d={d} /><Facts strong={false} d={d} /></section>
        {both && <section class="pane"><h2>{tr('Champ fort, spin bas')}</h2><Diagram strong d={d} /><Facts strong d={d} /></section>}
      </div>
      <Series d={d} />
    </div>
  );
}

// ---------------------------------------------------------------- série spectrochimique

const ROLES: Readonly<Record<PiRole, string>> = { donor: 'Donneurs π', sigma: 'σ seulement', acceptor: 'Accepteurs π' };
const EFFECT: Readonly<Record<PiRole, readonly [string, string, string]>> = {
  donor: ['Donneur π', 'Donneur π faible', 'Son atome lié garde un autre doublet, qui pousse t2g vers le haut : Δo diminue.'],
  sigma: ['Donneur σ seulement', 'Donneur σ seulement', 'Il n’a rien à échanger avec t2g, qui ne bouge pas : seule la liaison σ écarte les niveaux.'],
  acceptor: ['Accepteur π', 'Accepteur π faible', 'Ses orbitales π* vides prennent des électrons à t2g, qui descend : Δo augmente.'],
};
const SPIN: Readonly<Record<Spin['spin'], string>> = { high: 'Spin haut probable', low: 'Spin bas probable', only: 'Un seul spin possible', unsure: 'Spin impossible à prévoir ainsi' };
const BECAUSE: Readonly<Record<Spin['why'], string>> = {
  weak: 'champ faible, sur un ion de la première série.', strong: 'c’est l’un des deux champs les plus forts de la série.', row: 'dans les deuxième et troisième séries, Δ est grand avec presque tous les ligands.',
  tetra: 'Δt ne vaut que 4/9 de Δo.', single: 'avec ce nombre d’électrons, le ligand n’y change rien.', middle: 'ce ligand est au milieu de la série, ou l’ion est très chargé. Le ligand seul ne suffit pas pour trancher.', shape: 'il n’y a pas de règle simple pour cette géométrie.',
};
/** Ligands voisins de même rôle, réunis sous un seul titre. */
const GROUPS = SPECTRO.reduce<FieldLigand[][]>((out, l) => { const last = out.at(-1); if (last?.[0].role === l.role) last.push(l); else out.push([l]); return out; }, []);

function Series({ d }: { d: number }) {
  const now = SPECTRO.find((l) => l.key === ligand.value);
  const band = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // Venu d'un complexe, on arrive sur son ligand même si la bande défile.
  useEffect(() => { const b = band.current!; const e = b.querySelector<HTMLElement>('[aria-pressed="true"]'); if (e) b.scrollLeft = e.offsetLeft - b.clientWidth / 2; }, []);
  const m = mine.value;
  return (
    <section class="pane spectro" aria-label={tr('Série spectrochimique')}>
      <div class="spectro-head"><h2>{tr('Série spectrochimique')}</h2><p class="muted">{tr('Touche un ligand pour voir son effet sur t2g et Δo.')}</p></div>
      <div class="band" ref={band}>
        <div class="roles">{GROUPS.map((g) => (
          <div key={g[0].key} class={`role ${g[0].role}`} role="group" aria-label={tr(ROLES[g[0].role])}>
            <span>{tr(g.every((l) => l.weak) ? EFFECT[g[0].role][1] : ROLES[g[0].role])}</span>
            <div>{g.map((l) => <button key={l.key} aria-pressed={l.key === ligand.value} class={m?.keys.has(l.key) ? 'mine' : ''} title={`${tr(l.name)}${colon()}${tr(EFFECT[l.role][l.weak ? 1 : 0])}`} onClick={() => { ligand.value = ligand.value === l.key ? null : l.key; requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'nearest' })); }}><Fx text={l.symbol} />{l.by && <small> ({l.by})</small>}</button>)}</div>
          </div>
        ))}</div>
        <p class="scale"><span>{tr('champ faible, petit Δ')}</span><i /><span>{tr('champ fort, grand Δ')}</span></p>
      </div>
      {now && <div class="effect" ref={card} role="status"><Shift l={now} /><Effect l={now} spin={likelySpin(metal.value, charge.value, field.value, d, now)} /></div>}
      {m && <p class="muted">{m.keys.size > 0 ? tr('Entourés : les ligands de ton complexe.') : tr('Aucun ligand de ton complexe n’est dans cette série.')}{m.absent.length > 0 && m.keys.size > 0 && <> {tr('Pas dans la série')}{colon()}{m.absent.map((x, i) => <span key={x}>{i > 0 && ', '}<Fx text={x} /></span>)}.</>}</p>}
      <p class="muted small-note">{tr('Ordre approché : il peut changer un peu d’un métal à l’autre. Δ dépend aussi du métal : il croît avec sa charge, et d’environ moitié d’une série à la suivante. Un tétraèdre est presque toujours en spin haut.')} {tr('Ordre')}{colon()}<Out of="spectro" /> ; {tr('rôles')}{colon()}<Out of="piLigands" />.</p>
    </section>
  );
}
const Out = ({ of }: { of: 'spectro' | 'piLigands' }) => <a href={SOURCES[of][1]} target="_blank" rel="noopener noreferrer">{SOURCES[of][0]}</a>;

function Effect({ l, spin }: { l: FieldLigand; spin: Spin }) {
  const [name, weak, why] = EFFECT[l.role];
  return (
    <div>
      <h3><Fx text={l.symbol} /> <span>{tr(l.name)}</span></h3>
      <p><b class={`tone ${l.role}`}>{tr(l.weak ? weak : name)}.</b> {tr(why)}</p>
      {l.key === 'py' && <p class="muted">{tr('Cas limite : son effet π est faible, et elle reste tout près de l’ammoniac dans la série.')}</p>}
      <p class="spin-line"><Icon name={spin.spin === 'unsure' ? 'circle-help' : 'atom'} size={17} /><span><b>{metal.value}({roman(charge.value)}){colon()}{tr(SPIN[spin.spin]).toLowerCase()}</b>{colon()}{tr(BECAUSE[spin.why])}</span></p>
    </div>
  );
}

/** Niveaux d'un octaèdre avec la seule liaison σ, puis avec l'effet π du ligand. */
function Shift({ l }: { l: FieldLigand }) {
  const move = (l.role === 'donor' ? -1 : l.role === 'acceptor' ? 1 : 0) * (l.weak ? 14 : 30);
  const [eg, t2g] = [34, 116];
  const row = (x: number, y: number, n: number) => Array.from({ length: n }, (_, i) => <line key={`${x}${y}${i}`} class="level" x1={x + i * 24} x2={x + i * 24 + 19} y1={y} y2={y} />);
  const gap = (x: number, y: number) => <><path class="gap" d={`M${x} ${eg + 5}V${y - 5}M${x - 4} ${eg + 12}L${x} ${eg + 5}L${x + 4} ${eg + 12}M${x - 4} ${y - 12}L${x} ${y - 5}L${x + 4} ${y - 12}`} /><text x={x + 7} y={(eg + y) / 2 + 5}>Δ<tspan dy="4" font-size="11">o</tspan></text></>;
  return (
    <svg class={`shift ${l.role}`} viewBox="0 0 290 172" role="img" aria-label={tr(l.role === 'donor' ? 't2g monte, Δo diminue' : l.role === 'acceptor' ? 't2g descend, Δo augmente' : 't2g et Δo ne changent pas')}>
      <text class="orbs" x="42" y="14" text-anchor="middle">{tr('σ seul')}</text><text class="orbs" x="208" y="14" text-anchor="middle">{tr('avec l’effet π')}</text>
      {row(20, eg, 2)}{row(8, t2g, 3)}{row(186, eg, 2)}<g class="moved">{row(174, t2g + move, 3)}</g>
      <path class="link" d={`M66 ${eg}H184M78 ${t2g}L172 ${t2g + move}`} />
      {gap(92, t2g)}{gap(254, t2g + move)}
      <text x="232" y={eg + 5} class="orbs">e<tspan dy="3" font-size="9">g</tspan></text><text class="orbs" x="208" y={t2g + move + 20} text-anchor="middle">t<tspan dy="3" font-size="9">2g</tspan></text>
    </svg>
  );
}

/** Diagramme et série en une image. */
export function fieldPicture(o: ExportOptions): { readonly svg: string; readonly width: number; readonly height: number } {
  const d = dElectrons(metal.value, charge.value) ?? 0;
  const ls = levels(field.value);
  const [weak, strong] = [fill(ls, d, false), fill(ls, d, true)];
  const both = weak.unpaired !== strong.unpaired;
  const facts = (x: typeof weak) => [`${tr('Électrons célibataires')}${colon()}${x.unpaired}`, `μ (${tr('spin seul')})${colon()}${dec(spinOnly(x.unpaired), 2)} μB`, `${tr('Stabilisation (ESCC)')}${colon()}${dec(x.energy, 2)} Δo`];
  return fieldSvg({
    shape: field.value, d, title: `${metal.value}(${roman(charge.value)}), d${d}, ${tr(NAMES[field.value]).toLowerCase()}`, labels: LABELS[field.value],
    sides: both ? [{ strong: false, title: tr('Champ faible, spin haut'), facts: facts(weak) }, { strong: true, title: tr('Champ fort, spin bas'), facts: facts(strong) }] : [{ strong: false, title: tr('Un seul remplissage possible'), facts: facts(weak) }],
    words: { series: tr('Série spectrochimique'), weak: tr('champ faible, petit Δ'), strong: tr('champ fort, grand Δ'), roles: { donor: tr(ROLES.donor), sigma: tr(ROLES.sigma), acceptor: tr(ROLES.acceptor) }, faint: tr(EFFECT.acceptor[1]) },
    chosen: new Set([...(mine.value?.keys ?? []), ...(ligand.value ? [ligand.value] : [])]), color: o.color, background: o.transparent ? null : '#ffffff',
  });
}
