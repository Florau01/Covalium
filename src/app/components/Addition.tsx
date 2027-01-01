// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { alphaSubs, type Attack, attack, chelator, type Model, modelFor, type Target, targets } from '../../core/attack';
import { assignCip } from '../../core/cip';
import { condensedGroup } from '../../core/condensed';
import { graphOf, type Molecule } from '../../core/molecule';
import { zigzags } from '../../core/relative';
import { adduct, type NucleophileKey, NUCLEOPHILES } from '../../draw/attack';
import { tr } from '../i18n';
import { openOnce } from '../state';
import { Study } from '../study';
import { halfWidth } from '../label';
import { ChargesSwitch, showCharges } from './Arenes';
import { Icon } from './Icon';
import { MiniMol } from './MiniMol';
import { showExample } from './Mechanism';
import { StudyBar } from './StudyBar';
import { Suggest } from './SubNav';

const EXAMPLES = [['2-Phénylpropanal', 'O=C[C@@H](C)c1ccccc1'], ['2-(Diméthylamino)pentanal', 'O=C[C@H](N(C)C)CCC'], ['2-Méthoxypropanal', 'O=C[C@H](OC)C'], ['3-Phénylbutan-2-one', 'CC(=O)[C@H](C)c1ccccc1']] as const;
const site = signal(0);
const nu = signal<NucleophileKey>('me');
const metal = signal(false);
const swap = signal(false);
const MODELS: Readonly<Record<Model, readonly [string, string, string]>> = {
  felkin: ['Felkin-Anh', 'Le plus gros groupe se place perpendiculaire au C=O. Le nucléophile arrive à l’opposé, du côté du plus petit.', 'Modèle de Felkin-Anh'],
  polar: ['Felkin-Anh polaire', 'Le groupe électroattracteur prend la place du plus gros, perpendiculaire au C=O. Le nucléophile arrive à l’opposé.', 'Felkin-Anh polaire'],
  chelate: ['Cram chélaté', 'Le métal tient ensemble l’oxygène du C=O et le groupe donneur, dans le même plan. Le nucléophile arrive du côté le moins encombré.', 'Modèle de Cram chélaté'],
};

export const additionStudy = new Study();

export function Addition() {
  const m = additionStudy.molecule.value;
  const all = useMemo(() => targets(m), [m]);
  const t = all[Math.min(site.value, all.length - 1)];
  if (!t) return (
    <Suggest title="Quelle face du C=O est attaquée ?" examples={EXAMPLES} study={additionStudy}
      text="Il faut un aldéhyde ou une cétone, avec un centre stéréogénique juste à côté dont le relief est dessiné. L’outil prévoit alors l’alcool majoritaire." />
  );
  const g = graphOf(m);
  const subs = alphaSubs(m, t);
  const grip = chelator(g, subs);
  const model = modelFor(m, t, metal.value);
  const a = attack(m, t, model, swap.value)!;
  const [name, why, example] = MODELS[model];
  const rest = t.rest === null ? 'H' : condensedGroup(g, t.rest, t.carbonyl);
  const [major, minor] = [adduct(m, t, a, nu.value), adduct(m, t, a, nu.value, true)];
  const centre = (x: Molecule) => assignCip(x).labels.some((l) => l.unit.kind === 'TH' && x.atoms[l.unit.focus].id === m.atoms[t.carbonyl].id);
  const useful = centre(major);
  return (
    <div class="bench3">
      <div class="pane">
        <h2>{tr('Substrat')}{all.length > 1 && <button class="link" onClick={() => { site.value = (site.value + 1) % all.length; swap.value = false; }}>{tr('C=O suivant')}</button>}</h2>
        <MiniMol molecule={m} label={additionStudy.name.value} labels={assignCip(m).labels} tints={new Map([[t.carbonyl, 'spot-major']])} deltas={showCharges.value ? new Map([[t.carbonyl, 'δ+'], [t.oxygen, 'δ−']]) : undefined} />
        <StudyBar study={additionStudy} />
        <label class="field-line">{tr('Nucléophile')}
          <select value={nu.value} onChange={(e) => (nu.value = e.currentTarget.value as NucleophileKey)}>{(Object.keys(NUCLEOPHILES) as NucleophileKey[]).map((k) => <option key={k} value={k}>{NUCLEOPHILES[k].reagent.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])}</option>)}</select>
        </label>
        <ChargesSwitch />
        {showCharges.value && <p class="muted">{tr('Le nucléophile, riche en électrons, va vers le carbone δ+ du C=O.')}</p>}
        {grip && <label class="switch"><input type="checkbox" role="switch" checked={metal.value} onChange={(e) => (metal.value = e.currentTarget.checked)} /><span>{tr('Métal chélatant')}<small> Zn²⁺, Mg²⁺, Ti⁴⁺</small></span></label>}
        {metal.value && grip?.weak && <p class="muted">{tr('Un éther silylé est trop encombré pour chélater : le modèle polaire reste valable.')}</p>}
      </div>
      <div class="pane">
        <h2>{tr(name)}</h2>
        <Front a={a} rest={rest} />
        <p>{tr(why)}</p>
        <div class="row">
          <button class="link" onClick={() => (swap.value = !swap.value)}>{tr(model === 'felkin' ? 'Échanger le gros et le moyen groupe' : 'Échanger le moyen et le petit groupe')}</button>
          <button class="link" onClick={() => void showExample(example)}>{tr('Voir le mécanisme')}</button>
        </div>
      </div>
      <div class="pane">
        <h2>{tr('Alcool majoritaire')}<Relation m={major} t={t} from={m} /></h2>
        <MiniMol molecule={major} label={tr('Alcool majoritaire')} labels={assignCip(major).labels} />
        {!useful && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Le carbone formé porte deux groupes identiques : les deux faces donnent le même produit. Change de nucléophile.')}</p>}
        <div class="row"><button class="secondary" onClick={() => openOnce(major, tr('Alcool majoritaire'))}><Icon name="plus" size={16} />{tr('Ouvrir dans un onglet')}</button></div>
        {useful && <details><summary>{tr('Alcool minoritaire')}<Relation m={minor} t={t} from={m} /></summary><MiniMol molecule={minor} label={tr('Alcool minoritaire')} labels={assignCip(minor).labels} /></details>}
      </div>
    </div>
  );
}

/** Syn ou anti entre l'alcool formé et le groupe voisin, sur la plus longue chaîne. */
function Relation({ m, t, from }: { m: Molecule; t: Target; from: Molecule }) {
  const g = graphOf(m);
  const [a, b] = [t.carbonyl, t.alpha].map((i) => g.atomIndex.get(from.atoms[i].id)!);
  const pair = zigzags(m)[0]?.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  return pair ? <span class="count">{pair.relation}</span> : null;
}

const at = (deg: number, r: number) => ({ x: r * Math.sin((deg * Math.PI) / 180), y: -r * Math.cos((deg * Math.PI) / 180) });
const side = (x: number): 'start' | 'middle' | 'end' => (x > 14 ? 'start' : x < -14 ? 'end' : 'middle');
const Words = ({ text }: { text: string }) => <>{text.split(/(?<=[A-Za-z)\]])(\d+)/).map((p, i) => (i % 2 ? <tspan key={i} dy="4" font-size="0.72em">{p}</tspan> : <tspan key={i} dy={i ? -4 : 0}>{p}</tspan>))}</>;

/** Vue dans l'axe Cα–C=O : Cα devant, le carbonyle derrière, le nucléophile en rose. */
function Front({ a, rest }: { a: Attack; rest: string }) {
  const R = 46;
  const arrow = [at(a.nucleophile, 128), at(a.nucleophile, R + 8)];
  const d = Math.atan2(arrow[1].y - arrow[0].y, arrow[1].x - arrow[0].x);
  const head = [0.45, -0.45].map((s) => `${arrow[1].x - 10 * Math.cos(d + s)} ${arrow[1].y - 10 * Math.sin(d + s)}`);
  const half = halfWidth(190, 97, [rest, ...a.placed.map((x) => x.sub.label)]);
  return (
    <svg class="proj newman" viewBox={`${-half} -150 ${2 * half} 300`} role="img" aria-label={tr('Vue dans l’axe Cα–C=O')}>
      {[[90, 'O'], [270, rest]].map(([deg, text]) => { const [p, q, t] = [at(deg as number, R), at(deg as number, 82), at(deg as number, 92)]; return <g key={deg} class="back">{text === 'O' ? <><line x1={p.x} y1={p.y - 3.5} x2={q.x} y2={q.y - 3.5} /><line x1={p.x} y1={p.y + 3.5} x2={q.x} y2={q.y + 3.5} /></> : <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} />}<text class={`group${text === 'O' ? ' red' : ''}`} x={t.x} y={t.y + 5.5} text-anchor={side(t.x)}><Words text={String(text)} /></text></g>; })}
      <circle class="rim" r={R} />
      {a.placed.map((x) => { const deg = x.angle === 90 ? 74 : x.angle; const [q, t] = [at(deg, 84), at(deg, 97)]; return <g key={x.angle} class="fore"><line x1="0" y1="0" x2={q.x} y2={q.y} /><text class={`group${x.role === 'L' || x.role === 'X' ? ' main' : ''}`} x={t.x} y={t.y + 5.5} text-anchor={side(t.x)}><Words text={x.sub.label} /></text></g>; })}
      {a.model === 'chelate' && <><path class="clasp" d="M108 2L136 14M120 -16L142 4" /><text class="group metal" x="140" y="21">M</text></>}
      <circle class="hub" r="4" />
      <g class="curly"><path d={`M${arrow[0].x} ${arrow[0].y}L${arrow[1].x} ${arrow[1].y}`} /><path d={`M${head[0]}L${arrow[1].x} ${arrow[1].y}L${head[1]}`} /></g>
      <text class="group nu" x={at(a.nucleophile, 140).x} y={at(a.nucleophile, 140).y + 5} text-anchor="middle">Nu</text>
      {showCharges.value && <><text class="delta minus" x="108" y="-12" text-anchor="middle">δ−</text><text class="delta plus" x={R * 0.55} y={-R - 8} text-anchor="middle">δ+</text><text class="delta minus" x={at(a.nucleophile, 140).x} y={at(a.nucleophile, 140).y - 13} text-anchor="middle">δ−</text></>}
    </svg>
  );
}
