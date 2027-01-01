// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal, useSignal, useSignalEffect } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { assignCip, type Ref } from '../../core/cip';
import { condensedGroup } from '../../core/condensed';
import { graphOf, type Molecule } from '../../core/molecule';
import type { FaceSite, PairSite, Prochiral, Topicity } from '../../core/prochiral';
import { type Zigzag, zigzags } from '../../core/relative';
import { untangle } from '../../draw/mechanism';
import { tr, trMessage } from '../i18n';
import { cipWorker } from '../state';
import { Study } from '../study';
import { RANKS } from './Duel';
import { Icon } from './Icon';
import { MiniMol } from './MiniMol';
import { StudyBar } from './StudyBar';
import { Fx, Suggest } from './SubNav';

const EXAMPLES = [['Éthanal', 'CC=O'], ['Éthanol', 'CCO'], ['Acide citrique', 'OC(=O)CC(O)(CC(=O)O)C(=O)O'], ['L-Phénylalanine', 'N[C@@H](Cc1ccccc1)C(=O)O'], ['L-Thréonine', 'C[C@@H](O)[C@H](N)C(=O)O'], ['Acide méso-tartrique', 'O[C@@H](C(=O)O)[C@H](O)C(=O)O']] as const;
const TOPICITY: Readonly<Record<'face' | 'pair', Readonly<Record<Topicity, readonly [string, string]>>>> = {
  face: {
    homotopic: ['Faces homotopes', 'Attaquer l’une ou l’autre donne la même molécule.'],
    enantiotopic: ['Faces énantiotopes', 'Attaquer l’une ou l’autre donne deux énantiomères : seul un réactif ou un catalyseur chiral les distingue.'],
    diastereotopic: ['Faces diastéréotopes', 'Attaquer l’une ou l’autre donne deux diastéréomères : elles ne réagissent pas à la même vitesse.'],
  },
  pair: {
    homotopic: ['Groupes homotopes', 'Remplacer l’un ou l’autre donne la même molécule.'],
    enantiotopic: ['Groupes énantiotopes', 'Remplacer l’un ou l’autre donne deux énantiomères. En RMN, un seul signal dans un solvant achiral.'],
    diastereotopic: ['Groupes diastéréotopes', 'Remplacer l’un ou l’autre donne deux diastéréomères. En RMN, leurs déplacements chimiques peuvent différer.'],
  },
};
const chosen = signal<number | null>(null);

export const facesStudy = new Study();

export function Faces() {
  const m = facesStudy.molecule.value;
  const found = useSignal<{ readonly mol: Molecule; readonly sites: readonly Prochiral[] } | string | null>(null);
  useSignalEffect(() => {
    const x = facesStudy.molecule.value;
    found.value = null;
    if (!x.atoms.length) { found.value = { mol: x, sites: [] }; return; }
    cipWorker.call('prochiral', x).then((sites) => { if (facesStudy.molecule.peek() === x) found.value = { mol: x, sites }; }, (e: Error) => { if (facesStudy.molecule.peek() === x) found.value = e.message; });
  });
  const chains = useMemo(() => zigzags(m), [m]);
  const ready = typeof found.value === 'object' && found.value?.mol === m ? found.value : null;
  const sites = ready?.sites ?? [];
  if (ready && !sites.length && !chains.length) return (
    <Suggest title="Faces, groupes et syn/anti" examples={EXAMPLES} study={facesStudy}
      text="L’outil cherche les faces Re et Si d’un atome plan, les groupes pro-R et pro-S d’un CH₂, et la relation syn ou anti entre deux centres. La molécule dessinée n’en a pas." />
  );
  const g = graphOf(m);
  const index = (s: Prochiral) => g.atomIndex.get(s.atom)!;
  const now = sites.find((s) => s.atom === chosen.value) ?? sites[0];
  return (
    <div class="bench2">
      <div class="pane">
        <h2>{tr(sites.length ? 'Touche un atome' : 'Molécule')}</h2>
        <MiniMol molecule={m} label={tr('Choisis un atome plan ou un CH₂')} labels={assignCip(m).labels} tints={new Map(sites.map((s) => [index(s), s === now ? 'spot-major spot-on' : 'spot-soft']))} picks={sites.map(index)} onPick={(i) => (chosen.value = m.atoms[i].id)} atomName={(i) => tr(sites.find((s) => index(s) === i)?.kind === 'face' ? 'Atome plan, numéro {n}' : 'Carbone à deux groupes identiques, numéro {n}', { n: i + 1 })} />
        <StudyBar study={facesStudy} />
        {typeof found.value === 'string' && <p class="warn">{trMessage(found.value)}</p>}
        {!ready && typeof found.value !== 'string' && <p class="muted" role="status">{tr('Recherche des faces et des groupes…')}</p>}
        {ready && !sites.length && <p class="muted">{tr('Aucune face ni aucun groupe à distinguer ici.')}</p>}
      </div>
      <div class="stack">
        {now && <div class="pane" role="status">{now.kind === 'face' ? <FaceCard s={now} m={m} /> : <PairCard s={now} />}</div>}
        {chains.length > 0 && <SynAnti list={chains} m={m} />}
      </div>
    </div>
  );
}

function FaceCard({ s, m }: { s: FaceSite; m: Molecule }) {
  const g = graphOf(m);
  const i = g.atomIndex.get(s.atom)!;
  const [name, why] = s.topicity ? TOPICITY.face[s.topicity] : ['', ''];
  const label = (r: Ref) => (r.atom === null ? 'H' : condensedGroup(g, g.atomIndex.get(r.atom)!, i));
  return (
    <>
      {s.toward ? (
        <div class="verdict tag-R"><strong>{s.toward}</strong><p>{tr('Face tournée vers toi. a, b puis c y tournent dans le sens {s}. L’autre face est {f}.', { s: tr(s.toward === 'Re' ? 'horaire' : 'antihoraire'), f: s.toward === 'Re' ? 'Si' : 'Re' })}</p></div>
      ) : <p>{tr('Deux groupes sont identiques : les faces n’ont pas de nom.')}</p>}
      {s.toward && s.ranking && <p class="ranks">{s.ranking.order.map((r, k) => <span key={k}><span class={`rank rank-${RANKS[k]}`}>{RANKS[k]}</span> <Fx text={label(r)} /></span>)}</p>}
      {s.topicity && <><h2>{tr(name)}</h2><p>{tr(why)}</p></>}
    </>
  );
}

function PairCard({ s }: { s: PairSite }) {
  const drawing = useMemo(() => untangle(s.drawing), [s]);
  const g = graphOf(drawing);
  const [name, why] = s.topicity ? TOPICITY.pair[s.topicity] : ['', ''];
  const at = (id: number) => g.atomIndex.get(id)!;
  return (
    <>
      {s.labels && <p class="ranks big"><span class="pro near"><i />{tr('Vers toi')}{' '}<b>{s.labels[0]}</b></span><span class="pro far"><i />{tr('Vers l’arrière')}{' '}<b>{s.labels[1]}</b></span></p>}
      <MiniMol molecule={drawing} label={tr('Les deux groupes en relief')} tints={s.labels ? new Map([[at(s.near), 'pro-near'], [at(s.far), 'pro-far']]) : undefined} />
      {s.topicity && <><h2>{tr(name)}</h2><p>{tr(why)}</p></>}
      {s.labels && <p class="muted">{tr('Règle : on donne à l’un des deux {x} une priorité un peu plus haute, comme D face à H. S’il en sort un centre R, ce groupe est pro-R.', { x: s.group })}</p>}
    </>
  );
}

/** Molécule en zigzag : deux groupes du même côté de la feuille sont syn. */
function SynAnti({ list, m }: { list: readonly Zigzag[]; m: Molecule }) {
  const pick = useSignal(0);
  const z = list[pick.value % list.length];
  const W = 62;
  const H = 34;
  const n = z.chain.length;
  const p = (k: number) => ({ x: (k - (n - 1) / 2) * W, y: k % 2 ? -H / 2 : H / 2 });
  const words = (t: string) => t.split(/(?<=[A-Za-z)\]])(\d+)/).map((q, i) => (i % 2 ? <tspan key={i} dy="4" font-size="0.72em">{q}</tspan> : <tspan key={i} dy={i ? -4 : 0}>{q}</tspan>));
  const half = ((n - 1) / 2) * W + 90;
  const label = (i: number) => z.links.find((l) => l.atom === i)!.label ?? 'H';
  const fischer = (r: 'syn' | 'anti') => tr(r === 'syn' ? 'thréo' : 'érythro');
  return (
    <section class="pane">
      <h2>{tr('Syn ou anti')}</h2>
      <svg class="proj zigzag" viewBox={`${-half} -92 ${2 * half} 184`} role="img" aria-label={tr('Chaîne en zigzag')}>
        <path class="line" d={z.chain.map((_, k) => `${k ? 'L' : 'M'}${p(k).x} ${p(k).y}`).join('')} />
        {([[0, z.ends[0], -1], [n - 1, z.ends[1], 1]] as const).map(([k, t, s]) => <text key={k} class="group" x={p(k).x + s * 6} y={p(k).y + 6} text-anchor={s < 0 ? 'end' : 'start'}>{words(t)}</text>)}
        {z.links.map((l, i) => {
          if (!l.label) return null;
          const c = p(i + 1);
          const s = (i + 1) % 2 ? -1 : 1;
          const y = c.y + s * 38;
          return (
            <g key={l.atom}>
              {l.oxo ? <><line x1={c.x - 3.5} x2={c.x - 3.5} y1={c.y} y2={y} /><line x1={c.x + 3.5} x2={c.x + 3.5} y1={c.y} y2={y} /></>
                : l.side === 'up' ? <path class="solid" d={`M${c.x} ${c.y}L${c.x - 5.5} ${y}L${c.x + 5.5} ${y}Z`} />
                  : l.side === 'down' ? Array.from({ length: 6 }, (_, k) => { const t = (k + 1) / 6; return <line key={k} class="thin" x1={c.x - 5.5 * t} x2={c.x + 5.5 * t} y1={c.y + s * 38 * t} y2={c.y + s * 38 * t} />; })
                    : <line x1={c.x} x2={c.x} y1={c.y} y2={y} />}
              <text class="group" x={c.x} y={y + (s < 0 ? -7 : 19)} text-anchor="middle">{words(l.label)}</text>
            </g>
          );
        })}
      </svg>
      <ul class="facts">{z.pairs.map((q) => <li key={`${q.a}-${q.b}`}><b>{q.relation}</b> <Fx text={label(q.a)} /> {tr('et')} <Fx text={label(q.b)} />{q.apart === 1 && ` (${fischer(q.relation)})`}</li>)}</ul>
      {list.length > 1 && <div class="row"><button class="secondary" onClick={() => (pick.value = (pick.value + 1) % list.length)}><Icon name="rotate-cw" size={16} />{tr('Autre chaîne')}</button><span class="muted">{tr('Syn et anti dépendent de la chaîne choisie.')}</span></div>}
      {m.atoms.length > 0 && <p class="muted">{tr('Du même côté de la feuille : syn. De part et d’autre : anti. Pour deux centres voisins, anti correspond à érythro en Fischer.')}</p>}
    </section>
  );
}
