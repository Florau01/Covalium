// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { extras, remember } from '../spaces';
import { batch, computed, signal, useComputed } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { buildComplex, complexFormula, type ComplexModel, configuration, helicity, type Isomer, isomers, metalOf, type Polyhedron, priorities, pucker, relations, type Relation, SITES, skew } from '../../core/complex';
import { dElectrons, ELEMENTS, metalEntry, usualShapes } from '../../core/metals';
import { LIGANDS, ligandOf } from '../../core/ligands';
import { cross, dot, length, minus, plus, scale, unit, type V3, v3 } from '../../core/space';
import { findSymmetry, groupNamed } from '../../core/symmetry';
import type { Decor, Viewer } from '../../view3d/viewer';
import { colon, tr } from '../i18n';
import { dark, space } from '../state';
import { CrystalField, fieldPicture, showField } from './CrystalField';
import { Electrons } from './Electrons';
import { Icon } from './Icon';
import { Paths, roman } from './Paths';
import { Phosphines } from './Phosphines';
import { type Scene3D, Stage } from './Stage';
import { Trail } from '../study';
import { TrailBar } from './StudyBar';
import { SubNav } from './SubNav';
import { GroupName, pose, showStage, symmetryView, tableGroup } from './Symmetry';

interface Composition { readonly metal: string; readonly shape: Polyhedron; readonly kinds: readonly string[] }
const many = (...k: (string | [string, number])[]) => k.flatMap((t) => (typeof t === 'string' ? [t] : Array.from({ length: t[1] }, () => t[0])));
const oc = (metal: string, ...k: (string | [string, number])[]): Composition => ({ metal, shape: 'OC-6', kinds: many(...k) });
/** Complexes connus, pour commencer. */
const at = (metal: string, shape: Polyhedron, ...k: (string | [string, number])[]): Composition => ({ metal, shape, kinds: many(...k) });
export const EXAMPLES: ReadonlyArray<{ readonly title: string; readonly list: readonly Composition[] }> = [
  { title: 'Chélates', list: [oc('Co3', ['en', 3]), oc('Co3', ['Cl', 2], ['en', 2]), oc('Cr3', ['ox', 3]), oc('Cr3', ['acac', 3]), oc('Ru2', ['bpy', 3]), oc('Fe2', ['phen', 3]), oc('Ru2', ['bpy', 2], ['Cl', 2]), oc('Co3', ['gly', 3]), oc('Ir3', ['ppy', 3]), oc('Fe3', ['cat', 3]), oc('Co3', 'edta'), oc('Ru2', ['terpy', 2]), oc('Co3', ['tacn', 2]), oc('Co3', 'CO3', ['NH3', 4]), oc('Co3', ['Br', 2], 'en', ['NH3', 2]), oc('Fe2', 'por', ['im', 2])] },
  { title: 'Ligands à une dent', list: [oc('Co3', ['Cl', 2], ['NH3', 4]), oc('Co3', ['NH3', 3], ['NO2', 3]), oc('Co3', ['NH3', 5], 'NO2'), oc('Co3', ['NH3', 5], 'ONO'), oc('Pt4', 'Br', 'Cl', 'I', 'NH3', 'NO2', 'py'), oc('Fe2', ['CN', 6]), oc('Fe2', ['CN', 5], 'NO'), oc('Cr0', ['CO', 6])] },
  { title: 'Cinq voisins', list: [at('Fe0', 'TBPY-5', ['CO', 5]), at('Cu2', 'TBPY-5', 'NH3', 'tren'), at('Cu2', 'TBPY-5', ['Cl', 5]), at('V4', 'SPY-5', ['acac', 2], 'O'), at('Fe3', 'SPY-5', 'Cl', 'por')] },
  { title: 'Quatre voisins', list: [at('Pt2', 'SP-4', ['Cl', 2], ['NH3', 2]), at('Cu2', 'SP-4', ['gly', 2]), at('Cu2', 'SP-4', ['dtc', 2]), at('Ni2', 'SP-4', ['CN', 4]), at('Ni2', 'SP-4', ['Cl', 2], 'dppe'), at('Rh1', 'SP-4', 'Cl', ['PPh3', 3]), at('Ir1', 'SP-4', 'CO', 'Cl', ['PPh3', 2]), at('Ni2', 'T-4', ['Cl', 4]), at('Zn2', 'T-4', ['NH3', 4]), at('Ni0', 'T-4', ['CO', 4]), at('Mn7', 'T-4', ['O', 4])] },
  { title: 'Deux ou trois voisins', list: [at('Ag1', 'L-2', ['NH3', 2]), at('Au1', 'L-2', ['CN', 2]), at('Hg2', 'TP-3', ['I', 3])] },
];
const SHAPE_NAMES: Readonly<Record<Polyhedron, string>> = { 'OC-6': 'Octaèdre', 'TBPY-5': 'Bipyramide trigonale', 'SPY-5': 'Pyramide à base carrée', 'SP-4': 'Plan carré', 'T-4': 'Tétraèdre', 'TP-3': 'Triangle', 'L-2': 'Linéaire' };

const composition = signal<Composition>(EXAMPLES[0].list[0]);
const selected = signal(0);
/** Ligands dont le plissement a été inversé à la main. */
const flipped = signal<ReadonlySet<number>>(new Set());
const reading = signal<'none' | 'helix' | 'index'>('none');
const mirror = signal(false);
const hull = signal(true);
const composing = signal(false);
const allStates = signal(false);
const choose = (c: Composition) => batch(() => { composition.value = c; selected.value = 0; flipped.value = new Set(); reading.value = 'none'; mirror.value = false; });
const compositionTrail = new Trail(composition, choose);
/** Ouvre un complexe de ce métal : un exemple connu s'il y en a un, sinon des ligands simples dans sa géométrie habituelle. */
export function openMetal(el: string): void {
  tab.value = 'structure';
  const known = EXAMPLES.flatMap((g) => g.list).find((c) => new RegExp(`^${el}-?\\d+$`).test(c.metal));
  if (known) return choose(known);
  const charge = [...metalEntry(el).common].sort((a, b) => Number(b === 2 || b === 3) - Number(a === 2 || a === 3))[0];
  const shape = usualShapes(el, charge)[0];
  choose(at(`${el}${charge}`, shape, [charge > 4 ? 'O' : charge === 0 ? 'CO' : 'Cl', SITES[shape].length]));
}
const pickIsomer = (i: number) => batch(() => { selected.value = i; flipped.value = new Set(); reading.value = 'none'; });

const free = computed(() => SITES[composition.value.shape].length - composition.value.kinds.reduce((s, k) => s + ligandOf(k).donors.length, 0));

interface Described { readonly iso: Isomer; readonly pr: readonly number[]; readonly rel: readonly Relation[]; readonly hel: ReturnType<typeof helicity>; readonly conf: ReturnType<typeof configuration> }
const described = computed((): readonly Described[] => {
  const { metal, kinds, shape } = composition.value;
  const m = metalOf(metal);
  const raw = isomers(kinds, shape).map((iso) => { const pr = priorities(m, kinds, iso.seats); return { iso, pr, rel: relations(pr, shape), hel: helicity(kinds, iso.seats, shape), conf: configuration(pr, shape) }; });
  // Énantiomères côte à côte, Δ ou A en premier ; fac avant mer, cis avant trans.
  // À cinq voisins, la forme la plus symétrique d'abord : [VO(acac)2] existe avec l'oxygène au sommet.
  const base = raw.map((d) => `${shape.endsWith('5') && d.iso.chiral ? 'z' : ''}${d.rel.map((r) => r.word).join()} ${d.conf?.digits ?? ''}`);
  const sign = (d: Described) => d.hel?.name ?? d.conf?.letter ?? '';
  const order = raw.map((_, i) => i).sort((a, b) => {
    const key = (i: number) => { const k = raw[i].iso.mirror; const [lo, hi] = [Math.min(i, k), Math.max(i, k)]; return `${[base[i], base[k]].sort()[0]} ${String(lo).padStart(3, '0')}${hi} ${sign(raw[i])}`; };
    return key(a) < key(b) ? -1 : 1;
  });
  return order.map((i) => ({ ...raw[i], iso: { ...raw[i].iso, mirror: order.indexOf(raw[i].iso.mirror) } }));
});
/** Nom des donneurs d'un rang : Cl, NH3, ou N(gly) quand le ligand a des donneurs différents. */
function rankName(d: Described, kinds: readonly string[], rank: number): string {
  const s = d.iso.seats[d.pr.indexOf(rank)];
  const l = ligandOf(kinds[s.ligand]);
  const ranks = new Set(d.iso.seats.flatMap((x, i) => (x.ligand === s.ligand ? [d.pr[i]] : [])));
  return ranks.size > 1 ? `${l.atoms[l.donors[s.donor]][0]}(${l.symbol})` : l.symbol;
}
export interface IsomerName { readonly words: readonly { readonly word: string; readonly of: string | null }[]; readonly sign: string | null; readonly extra: string | null }
/** Nom court de chaque isomère : seulement ce qui le distingue des autres. */
const names = computed((): readonly IsomerName[] => {
  const all = described.value;
  const { kinds, shape } = composition.value;
  const five = shape === 'TBPY-5' || shape === 'SPY-5';
  const base = all.map((d): IsomerName => {
    // Cinq voisins : ce sont les places sur l'axe qui distinguent les isomères.
    if (five) {
      const top = shape === 'SPY-5' ? [0] : [0, 1].sort((a, b) => d.pr[a] - d.pr[b]);
      const words = all.length > 1 ? [{ word: shape === 'SPY-5' ? 'apical' : 'axial', of: top.map((i) => rankName(d, kinds, d.pr[i])).join(' + ') }] : [];
      return { words, sign: d.iso.chiral ? (d.conf?.letter ?? d.hel?.name ?? null) : null, extra: null };
    }
    const useful = d.rel.filter((r) => new Set(all.map((o) => o.rel.find((x) => x.rank === r.rank)?.word)).size > 1);
    const short = useful.length === 1 || (d.rel.length === 2 && useful.length === 2 && useful[0].word === useful[1].word && shape === 'OC-6' && /fac|mer/.test(useful[0].word));
    const words = short ? [{ word: useful[0].word, of: null }] : useful.map((r) => ({ word: r.word, of: rankName(d, kinds, r.rank) }));
    return { words, sign: d.iso.chiral ? (d.hel?.name ?? d.conf?.letter ?? null) : null, extra: null };
  });
  const text = (n: IsomerName) => JSON.stringify([n.words, n.sign]);
  const seen = new Map<string, number>();
  base.forEach((n) => seen.set(text(n), (seen.get(text(n)) ?? 0) + 1));
  const withIndex = base.map((n, i) => (seen.get(text(n))! > 1 || (!n.words.length && !n.sign && all.length > 1) ? { ...n, extra: all[i].conf?.digits ? `${shape}-${all[i].conf!.digits}` : null } : n));
  const again = new Map<string, number>();
  return withIndex.map((n) => { const k = text(n) + n.extra; const c = (again.get(k) ?? 0) + 1; again.set(k, c); const total = withIndex.filter((o) => text(o) + o.extra === k).length; return total > 1 ? { ...n, extra: `${n.extra ?? ''} n° ${c}`.trim() } : n; });
});

const structure = computed((): { c: ComplexModel; chosen: Described } | null => {
  const d = described.value[selected.value];
  if (!d) return null;
  const { metal, kinds, shape } = composition.value;
  const make = (twist: (1 | -1)[]) => buildComplex(metalOf(metal), kinds, d.iso.seats, shape, twist);
  const ones = kinds.map((): 1 | -1 => 1);
  const foldable = kinds.some(foldableRing);
  let c = make(ones);
  if (foldable) {
    // Par défaut, le plissement le plus courant autour de cette hélice : λ avec Δ, δ avec Λ.
    const want = d.hel?.name === 'Λ' ? 'δ' : 'λ';
    const twist = ones.map((t, i) => { const r = c.rings.find((x) => x.ligand === i); const now = r && foldableRing(kinds[i]) ? pucker(c, r) : null; return ((now && now !== want ? -t : t) * (flipped.value.has(i) ? -1 : 1)) as 1 | -1; });
    if (twist.some((t) => t < 0)) c = make(twist);
  }
  return { c, chosen: d };
});
const foldableRing = (key: string) => key === 'en';

const palette = () => (dark.value ? { hull: '#4c6673', front: '#ff9070', back: '#8db4f2', axis: '#e5c04a' } : { hull: '#a9b8bd', front: '#c8401b', back: '#1c4fa0', axis: '#8a6a00' });
/** Deux premiers cycles dont les arêtes donnent le sens de l'hélice, celui de devant en premier. */
function pairOf(c: ComplexModel, name: 'Δ' | 'Λ'): { front: readonly [V3, V3]; back: readonly [V3, V3]; toward: V3 } | null {
  const line = (r: ComplexModel['rings'][number]) => [c.atoms[r.donors[0]], c.atoms[r.donors[1]]] as const;
  for (const [i, r] of c.rings.entries()) for (const q of c.rings.slice(i + 1)) {
    if (r.donors.some((x) => q.donors.includes(x)) || skew(line(r), line(q)) !== (name === 'Δ' ? 1 : -1)) continue;
    const [a, b] = [line(r), line(q)];
    const n = unit(cross(minus(a[1], a[0]), minus(b[1], b[0])));
    const gap = dot(minus(scale(plus(a[0], a[1]), 0.5), scale(plus(b[0], b[1]), 0.5)), n);
    return { front: a, back: b, toward: gap > 0 ? n : scale(n, -1) };
  }
  return null;
}
/** Axe C3 d'un tris-chélate : perpendiculaire commune aux deux faces reliées par les trois cycles. */
function propeller(c: ComplexModel): V3 | null {
  if (c.rings.length !== 3 || new Set(c.rings.flatMap((r) => r.donors)).size !== 6) return null;
  const mids = c.rings.map((r) => plus(c.atoms[r.donors[0]], c.atoms[r.donors[1]]));
  const n = cross(minus(mids[1], mids[0]), minus(mids[2], mids[0]));
  return length(n) < 0.2 ? null : unit(n);
}
const reflect = (p: V3, n: V3): V3 => minus(p, scale(n, 2 * dot(p, n)));
const SIDE = v3(0.8, -0.6, 0);

function sceneOf(s: { c: ComplexModel; chosen: Described }, mirrored: boolean): Scene3D {
  const { c, chosen } = s;
  const at = (i: number): V3 => (mirrored ? reflect(c.atoms[i], SIDE) : c.atoms[i]);
  const k = palette();
  const size = Math.max(...c.atoms.map(length)) + 0.6;
  const lines: NonNullable<Decor['lines']>[number][] = [];
  if (hull.value) {
    c.donors.forEach((a, i) => c.donors.slice(i + 1).forEach((b) => { if (dot(unit(c.atoms[a]), unit(c.atoms[b])) > -0.62) lines.push({ a: at(a), b: at(b), color: k.hull, width: 0.02 }); }));
  }
  if (reading.value === 'helix' && !mirrored) {
    const p = chosen.hel && pairOf(c, chosen.hel.name);
    if (p) { lines.push({ a: p.front[0], b: p.front[1], color: k.front, width: 0.07 }, { a: p.back[0], b: p.back[1], color: k.back, width: 0.07 }); if (propeller(c)) for (const r of c.rings) { const e = [at(r.donors[0]), at(r.donors[1])] as const; if (!lines.some((l) => l.width > 0.05 && l.a === e[0])) lines.push({ a: e[0], b: e[1], color: k.axis, width: 0.07 }); } }
  }
  const numbers = reading.value === 'index' && !mirrored;
  return {
    key: `${JSON.stringify(composition.value)}${selected.value}${mirrored}`, radius: size,
    model: { atoms: c.atoms.map((a, i) => ({ el: a.el, ...at(i), id: i })), bonds: c.bonds, energy: null },
    tags: numbers ? c.donors.map((d, i) => ({ atom: d, text: String(chosen.pr[i]), cls: 'atom-number big' })) : [],
    decor: { size, lines },
  };
}

/** Formule avec indices : NH3 → NH₃. */
const Fx = ({ text }: { text: string }) => <span>{text.split(/(\d+)/).map((t, i) => (i % 2 ? <sub key={i}>{t}</sub> : t))}</span>;
function Formula({ c }: { c: Composition }) {
  const { parts, charge } = complexFormula(metalOf(c.metal), c.kinds);
  const q = Math.abs(charge);
  return <span class="formula-c">[{metalOf(c.metal).el}{parts.map((p) => <span key={p.text}>{p.group ? <>(<Fx text={p.text} />)</> : p.text}{p.count > 1 && <sub>{p.count}</sub>}</span>)}]{q > 0 && <sup>{q > 1 ? q : ''}{charge > 0 ? '+' : '−'}</sup>}</span>;
}
const Name = ({ n }: { n: IsomerName }) => <>{n.words.map((w, i) => <span key={i}>{i > 0 && ', '}<i>{w.word}</i>{w.of && <>-<Fx text={w.of} /></>}</span>)}{/[AC]/.test(n.sign ?? '') && n.extra ? <span>{n.extra}-<b>{n.sign}</b></span> : <>{n.extra && <span class="muted">{n.extra}</span>}{n.sign && <b class="sign">{n.sign}</b>}</>}{!n.words.length && !n.sign && !n.extra && tr('Forme unique')}</>;
/** Électrons de valence dans le modèle ionique : deux par donneur. Non compté quand un ligand donne un nombre variable d'électrons. */
const electrons = (c: Composition, m: { el: string; charge: number }): number | null => { const d = dElectrons(m.el, m.charge); return d === null || c.kinds.some((k) => k === 'O' || k === 'NO') ? null : d + 2 * SITES[c.shape].length; };

function Structure() {
  const s = structure.value;
  const view = useRef<Viewer | null>(null);
  const scene = useComputed((): Scene3D | null => (structure.value ? sceneOf(structure.value, false) : null));
  const image = useComputed((): Scene3D | null => (structure.value && mirror.value ? sceneOf(structure.value, true) : null));
  const c = composition.value;
  const all = described.value;
  const me = s?.chosen;
  const pairs = all.filter((d) => d.iso.chiral).length / 2;
  const start = (v: Viewer) => pose(v, v3(0, 0, 1), false);
  const see = (toward: V3, right: V3) => { const r = unit(minus(right, scale(toward, dot(right, toward)))); view.current?.orient(r, cross(toward, r), true); };
  const pair = s && me?.hel ? pairOf(s.c, me.hel.name) : null;
  const c3 = s && me?.hel ? propeller(s.c) : null;
  /** Ce que l'on voit réellement, lu sur les positions : l'arête de derrière monte-t-elle vers la droite ? */
  const rises = pair ? ((): boolean => { const x = unit(minus(pair.front[1], pair.front[0])); const y = cross(pair.toward, x); const b = minus(pair.back[1], pair.back[0]); return dot(b, x) * dot(b, y) > 0; })() : false;
  const point = s ? findSymmetry(skeleton(s.c, c.kinds), 0.15).group : null;
  const fieldOf = (SITES[c.shape].length && dElectrons(metalOf(c.metal).el, metalOf(c.metal).charge) !== null) ? c.shape : null;
  return (
      <div class="complexlab">
        <div class="pane chooser">
          <div class="segments" role="group" aria-label={tr('Choix du complexe')}><button aria-pressed={!composing.value} onClick={() => (composing.value = false)}>{tr('Exemples')}</button><button aria-pressed={composing.value} onClick={() => (composing.value = true)}>{tr('Composer')}</button></div>
          {composing.value ? <Composer /> : EXAMPLES.map((g) => (
            <section key={g.title}><h2>{tr(g.title)}</h2><ul class="families">{g.list.map((e) => <li key={JSON.stringify(e)}><button aria-pressed={e.metal === c.metal && e.shape === c.shape && [...e.kinds].sort().join() === [...c.kinds].sort().join()} onClick={() => { choose(e); showStage(); }}><Formula c={e} /></button></li>)}</ul></section>
          ))}
        </div>
        <div class={`solids${mirror.value ? ' two' : ''}`}>
          <div class="pane solid3d">
            <Stage scene={scene} label={tr('Vue 3D')} idle={tr('Remplis tous les sites pour voir le complexe.')} ready={(v) => { view.current = v; start(v); }} />
            <div class="bar3d"><button class="chip" aria-pressed={hull.value} onClick={() => (hull.value = !hull.value)}>{tr('Polyèdre')}</button>{s && <button class="chip" aria-pressed={mirror.value} onClick={() => (mirror.value = !mirror.value)}><Icon name="flip-horizontal-2" size={16} />{tr('Miroir')}</button>}</div>
          </div>
          {mirror.value && me && <div class="pane solid3d"><Stage scene={image} label={tr('Image dans le miroir')} ready={start} /><p class="mirror-note">{me.iso.chiral ? <>{tr('Énantiomère')}{colon()}<Name n={names.value[me.iso.mirror]} /></> : tr('Même molécule : l’image se superpose à l’original.')}</p></div>}
        </div>
        <div class="pane story" role="status">
          <p class="big-formula"><Formula c={c} /></p>
          <TrailBar trail={compositionTrail} />
          {free.value > 0 ? <p class="muted">{free.value === 1 ? tr('Il reste un site à occuper.') : tr('Il reste {n} sites à occuper.', { n: free.value })}</p> : !me ? <p class="warn">{tr('Ces ligands ne peuvent pas occuper ce polyèdre ensemble.')}</p> : (
            <>
              <p class="muted">{metalOf(c.metal).el}({roman(metalOf(c.metal).charge)}){dElectrons(metalOf(c.metal).el, metalOf(c.metal).charge) !== null && <>, d<sup>{dElectrons(metalOf(c.metal).el, metalOf(c.metal).charge)}</sup></>}, {tr(SHAPE_NAMES[c.shape]).toLowerCase()}{electrons(c, metalOf(c.metal)) !== null && tr(', {n} électrons', { n: electrons(c, metalOf(c.metal))! })}. {all.length === 1 ? tr('Un seul stéréoisomère.') : `${tr('{n} stéréoisomères', { n: all.length })}${pairs ? `, ${pairs === 1 ? tr('dont une paire d’énantiomères') : tr('dont {p} paires d’énantiomères', { p: pairs })}` : ''}.`}</p>
              {all.length > 1 && <div class="isomers" role="group" aria-label={tr('Stéréoisomères')}>{all.map((_, i) => <button key={i} class="chip" aria-pressed={i === selected.value} onClick={() => pickIsomer(i)}><Name n={names.value[i]} /></button>)}</div>}
              <Card on={reading.value === 'helix'} title={me.hel ? me.hel.name : null} name={tr('Hélice des cycles chélatés')}>
                {me.hel && pair && (
                  <>
                    <p>{me.hel.name === 'Δ' ? tr('Hélice à droite.') : tr('Hélice à gauche.')} {me.hel.pairs.length > 1 && new Set(me.hel.pairs).size > 1 && tr('Couples de cycles : {l}. Le signe majoritaire donne le nom.', { l: me.hel.pairs.join(' ') })}</p>
                    <div class="row">
                      <button class="secondary" onClick={() => { reading.value = 'helix'; see(pair.toward, minus(pair.front[1], pair.front[0])); showStage(); }}>{tr('Voir deux arêtes')}</button>
                      {c3 && <button class="secondary" onClick={() => { reading.value = 'helix'; see(c3, s!.c.atoms[s!.c.rings[0].donors[0]]); showStage(); }}>{tr('Regarder selon C3')}</button>}
                    </div>
                    {reading.value === 'helix' && <p class="muted">{rises ? tr('Deux arêtes : celle de devant (rouge) est horizontale, celle de derrière (bleue) monte vers la droite, donc Δ.') : tr('Deux arêtes : celle de devant (rouge) est horizontale, celle de derrière (bleue) descend vers la droite, donc Λ.')} {c3 && (me.hel.name === 'Δ' ? tr('Selon C3 : chaque cycle s’éloigne de toi en tournant dans le sens horaire.') : tr('Selon C3 : chaque cycle s’éloigne de toi en tournant dans le sens antihoraire.'))}</p>}
                  </>
                )}
              </Card>
              {me.conf && (me.conf.digits || me.conf.letter) && !(c.kinds.length === 1) && new Set(me.pr).size > 1 && (
                <Card on={reading.value === 'index'} title={`${c.shape}${me.conf.digits ? `-${me.conf.digits}` : ''}${me.conf.letter ? `-${me.conf.letter}` : ''}`} name={tr('Indice de configuration (règles CIP)')}>
                  <p class="ranks">{[...new Set(me.pr)].sort((a, b) => a - b).map((r) => <span key={r}><b class="atom-number">{r}</b> <Fx text={rankName(me, c.kinds, r)} /></span>)}</p>
                  <div class="row"><button class="secondary" onClick={() => { reading.value = 'index'; const u = SITES[c.shape][me.conf!.axis]; const first = me.conf!.ring[0] ?? SITES[c.shape].findIndex((x) => Math.abs(dot(x, u)) < 0.5); const up = SITES[c.shape][first]; const toward = c.shape === 'T-4' ? scale(u, -1) : c.shape === 'SP-4' ? v3(0, 0, 1) : u; const vup = c.shape === 'SP-4' ? u : unit(minus(up, scale(toward, dot(up, toward)))); view.current?.orient(cross(vup, toward), vup, true); showStage(); }}>{tr('Lire sur la 3D')}</button></div>
                  {reading.value === 'index' && <IndexText d={me} shape={c.shape} />}
                  {me.iso.chiral && !me.conf.letter && c.shape === 'OC-6' && <p class="muted">{tr('A ou C demanderait des numéros « prime » pour distinguer les chélates identiques : on utilise plutôt Δ et Λ.')}</p>}
                </Card>
              )}
              <Folds s={s!} kinds={c.kinds} />
              <p class="chirality-line">{me.iso.chiral ? tr('Chiral.') : tr('Achiral.')} {point && <>{tr('Groupe ponctuel')}{colon()}<GroupName name={point} />{groupNamed(point) && <button class="link" onClick={() => batch(() => { tableGroup.value = point; symmetryView.value = 'tables'; space.value = 'symmetry'; })}>{tr('voir sa table')}</button>}</>}</p>
              {fieldOf && <button class="link" onClick={() => batch(() => { showField(metalOf(c.metal).el, metalOf(c.metal).charge, fieldOf, [...new Set(c.kinds)].map(ligandOf)); tab.value = 'field'; })}>{tr('Voir le champ de ces ligands')}</button>}
              <p class="muted small-note">{tr('Structure idéalisée : longueurs et angles usuels, sans calcul d’énergie. Les ligands à une dent comptent comme des points pour le groupe ponctuel.')}</p>
            </>
          )}
        </div>
      </div>
  );
}

const VIEWS = [['structure', 'Structure 3D'], ['count', 'Décompte d’électrons'], ['paths', 'Étapes et cycles'], ['field', 'Champ cristallin'], ['tolman', 'Phosphines et CO']] as const;
const tab = signal<(typeof VIEWS)[number][0]>('structure');
remember('complexes', { get: () => tab.value, set: (v) => { tab.value = v as typeof tab.value; } });
extras.complexes = { ready: () => tab.value === 'field', draw: (o) => (tab.value === 'field' ? fieldPicture(o) : null) };
export function Complexes() {
  const v = tab.value;
  return (
    <main class="workshop">
      <SubNav label="Complexes" views={VIEWS} shown={3} view={tab} />
      <div class="work">{v === 'structure' ? <Structure /> : v === 'count' ? <Electrons /> : v === 'paths' ? <Paths /> : v === 'field' ? <CrystalField /> : <Phosphines />}</div>
    </main>
  );
}

function Card({ title, name, children }: { on: boolean; title: string | null; name: string; children: ComponentChildren }) {
  return title === null ? null : <section class="reading"><h2><strong>{title}</strong> {name}</h2>{children}</section>;
}

/** Explique la lecture de l'indice, chiffre par chiffre. */
function IndexText({ d, shape }: { d: Described; shape: Polyhedron }) {
  const { conf, pr } = d;
  if (shape === 'T-4') return <p class="muted">{tr('Le n° 4 est derrière. De 1 à 2 à 3, on tourne dans le sens {s} : {l}.', { s: conf!.letter === 'R' ? tr('horaire') : tr('antihoraire'), l: conf!.letter! })}</p>;
  if (shape === 'TBPY-5' || shape === 'SPY-5') return (
    <p class="muted">
      {shape === 'TBPY-5' ? tr('Les deux chiffres sont les numéros des ligands axiaux, le plus petit d’abord.') : tr('Premier chiffre : le ligand du sommet. Second chiffre : à la base, en face du plus prioritaire.')}{' '}
      {conf!.letter && tr('Vu depuis ce sommet, la suite la plus basse, {s}, se lit dans le sens {t} : {l}.', { s: conf!.ring.map((i) => pr[i]).join(' '), t: conf!.letter === 'C' ? tr('horaire') : tr('antihoraire'), l: conf!.letter })}
    </p>
  );
  if (shape === 'SP-4') return <p class="muted">{tr('En face du n° 1 se trouve le n° {n} : c’est l’indice.', { n: conf!.digits })}</p>;
  const [a, b] = conf!.digits;
  return (
    <p class="muted">
      {tr('Premier chiffre : en face du n° 1 le plus proche de toi se trouve le n° {a}. Second chiffre : dans le plan, en face du plus prioritaire se trouve le n° {b}.', { a, b })}{' '}
      {conf!.letter ? tr('Dans le plan, la suite la plus basse, {s}, se lit dans le sens {t} : {l}.', { s: conf!.ring.map((i) => pr[i]).join(' '), t: conf!.letter === 'C' ? tr('horaire') : tr('antihoraire'), l: conf!.letter }) : tr('Les deux sens de lecture donnent la même suite : ni A ni C.')}
    </p>
  );
}

function Folds({ s, kinds }: { s: { c: ComplexModel }; kinds: readonly string[] }) {
  const rings = s.c.rings.filter((r, i, all) => foldableRing(kinds[r.ligand]) && all.findIndex((x) => x.ligand === r.ligand) === i).map((r) => ({ r, sign: pucker(s.c, r) })).filter((x) => x.sign);
  if (!rings.length) return null;
  return (
    <section class="reading"><h2><strong>{rings.map((x) => x.sign).join('')}</strong> {tr('Plissement des cycles N–C–C–N')}</h2>
      <div class="row">{rings.map(({ r, sign }, i) => <button key={r.ligand} class="chip" aria-label={tr('Inverser le cycle {n}', { n: i + 1 })} onClick={() => { const n = new Set(flipped.value); if (!n.delete(r.ligand)) n.add(r.ligand); flipped.value = n; }}><Icon name="rotate-cw" size={15} />{tr('cycle {n}', { n: i + 1 })}{colon()}{sign}</button>)}</div>
      <p class="muted">{tr('Touche un cycle pour l’inverser. À température ambiante, δ et λ s’échangent très vite ; Δ et Λ, seulement si le métal échange facilement ses ligands.')}</p>
    </section>
  );
}

/** Squelette pour la symétrie : métal, donneurs, et atomes lourds des chélates. */
function skeleton(c: ComplexModel, kinds: readonly string[]) {
  const donors = new Set(c.donors);
  return c.atoms.flatMap((a, i) => {
    if (!i) return [a];
    const l = c.spans.findIndex(([p, q]) => i >= p && i < q);
    if (ligandOf(kinds[l]).rings.length) return a.el === 'H' ? [] : [a];
    return donors.has(i) ? [{ ...a, el: kinds[l] }] : [];
  });
}

function Composer() {
  const c = composition.value;
  const m = metalOf(c.metal);
  const entry = metalEntry(m.el);
  const usual = usualShapes(m.el, m.charge);
  const room = SITES[c.shape].length;
  const count = (k: string) => c.kinds.filter((x) => x === k).length;
  const set = (kinds: readonly string[]) => choose({ ...c, kinds });
  /** Garde les ligands si le nombre de sites ne change pas. */
  const move = (metal: string, shape: Polyhedron) => choose({ metal, shape, kinds: SITES[shape].length === room ? c.kinds : [] });
  const pickState = (el: string, charge: number) => { const shapes = usualShapes(el, charge); move(`${el}${charge}`, shapes.includes(c.shape) ? c.shape : shapes[0]); };
  const others = (Object.keys(SITES) as Polyhedron[]).filter((p) => !usual.includes(p));
  const showRare = allStates.value || entry.rare.includes(m.charge);
  const d = dElectrons(m.el, m.charge);
  const shapeButton = (p: Polyhedron) => <button key={p} class="chip" aria-pressed={p === c.shape} onClick={() => move(c.metal, p)}>{tr(SHAPE_NAMES[p])} <span class="muted">{SITES[p].length}</span></button>;
  const state = (n: number) => <button key={n} class="chip" aria-pressed={n === m.charge} onClick={() => pickState(m.el, n)}>{m.el}({roman(n)})</button>;
  const teeth = [1, 2, 3, 4, 6].map((n) => LIGANDS.filter((l) => l.donors.length === n));
  const TITLES = ['Une dent', 'Deux dents', 'Trois dents', 'Quatre dents', 'Six dents'];
  return (
    <div class="composer">
      <h2>{tr('1. Métal')}</h2>
      <div class="metals" role="group" aria-label={tr('Métal')}>
        {ELEMENTS.map((g) => <div key={g.title} role="group" aria-label={tr(g.title)}>{g.list.map((e) => <button key={e.el} aria-pressed={e.el === m.el} onClick={() => pickState(e.el, e.common.includes(m.charge) ? m.charge : e.common.includes(2) ? 2 : e.common[0])}>{e.el}</button>)}</div>)}
      </div>
      <h2>{tr('2. Degré d’oxydation')}</h2>
      <div class="chips" role="group" aria-label={tr('Degré d’oxydation')}>{entry.common.map(state)}</div>
      {entry.rare.length > 0 && (showRare
        ? <><h3>{tr('Plus rares')}</h3><div class="chips" role="group" aria-label={tr('Degrés plus rares')}>{entry.rare.map(state)}</div></>
        : <button class="link" onClick={() => (allStates.value = true)}>{tr('Voir les degrés plus rares')}</button>)}
      {d !== null && <p class="muted">{tr('Configuration')} d<sup>{d}</sup></p>}
      <h2>{tr('3. Géométrie')}</h2>
      <div class="chips" role="group" aria-label={tr('Géométries habituelles')}>{usual.map(shapeButton)}</div>
      <h3>{tr('Autres géométries')}</h3>
      <div class="chips" role="group" aria-label={tr('Autres géométries')}>{others.map(shapeButton)}</div>
      <h2>{tr('4. Ligands')} <span class="muted">{room - free.value}/{room}</span></h2>
      <div class="chips">{[...new Set(c.kinds)].map((k) => <button key={k} class="chip on" aria-label={tr('Retirer {l}', { l: ligandOf(k).symbol })} onClick={() => { const i = c.kinds.lastIndexOf(k); set(c.kinds.filter((_, j) => j !== i)); }}><Fx text={ligandOf(k).symbol} /> × {count(k)}<Icon name="x" size={14} /></button>)}{c.kinds.length > 0 && <button class="link" onClick={() => set([])}>{tr('Tout retirer')}</button>}</div>
      {teeth.map((g, i) => { const usable = g.filter((l) => l.donors.length <= room && !(l.facing && (c.shape === 'T-4' || c.shape === 'TP-3' || (c.shape === 'TBPY-5' && l.donors.length === 4))) && !(l.rings.length && c.shape === 'L-2')); return usable.length === 0 ? null : (
        <section key={i}><h3>{tr(TITLES[i])}</h3><div class="chips">{usable.map((l) => <button key={l.key} class="chip" title={tr(l.name)} disabled={l.donors.length > free.value} onClick={() => set([...c.kinds, l.key])}><Fx text={l.symbol} /></button>)}</div></section>
      ); })}
    </div>
  );
}
