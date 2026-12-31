// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal, useComputed, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { boxes, capacity, type Crystal, crystalBlock, crystalSystem, isException, LATTICES, type Sheet, SHELLS, seriesOf, shells, subshells, superscript, unpaired, unproven, valenceShells, wavelengthColor } from '../../core/atoms';
import { ELEMENTS } from '../../core/metals';
import type { Cell } from '../../core/periodic';
import { cellOf, chosen, cleanRate, elementData, loadNuclides, Named, nuclides, openSheet, prefs, RATE, RATE_DATE, rival, say, setPref, sheetTab, view, write10 } from '../atoms';
import { familyName, type Field, FIELDS, isPredicted, lifeText, massText, MAGNETISM, money, oxText } from '../fields';
import { colon, lang, percent, tr } from '../i18n';
import type { IconName } from '../icons';
import { crystalSource, pubchemCompound, pubchemElement, rsc, SOURCES, type Source, wikipedia, WOLFRAM } from '../links';
import { openLink } from '../platform';
import { dark, space, tool } from '../state';
import { openMetal } from './Complexes';
import { Icon } from './Icon';
import { Nuclides, NuclideStrip } from './Nuclides';
import { Stage, type Scene3D } from './Stage';
import { Up } from './Up';

/** Lien vers une source extérieure, ouvert hors de l'application. */
export function Out({ href, children, cls }: { href: string; children: ComponentChildren; cls?: string }) {
  return <a class={cls} href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => openLink(e, href)}>{children}</a>;
}
const Guess = () => <em class="guess tag-guess" title={tr('Calculé ou extrapolé : jamais mesuré')}>{tr('prédit')}</em>;
function Sources({ list, extra }: { list: readonly Source[]; extra?: readonly (readonly [string, string])[] }) {
  const all = [...list.map((k) => SOURCES[k] as readonly [string, string]), ...(extra ?? [])];
  return <p class="sources">{tr('Sources')}{colon()}{all.map(([n, u], i) => <span key={u}>{i > 0 && ', '}<Out href={u}>{tr(n)}</Out></span>)}</p>;
}
function Rows({ s, fields }: { s: Sheet; fields: readonly Field[] }) {
  return (
    <dl class="rows">
      {fields.map((f) => { const t = f.text(s); return t === null ? null : <div key={f.key}><dt title={f.help && tr(f.help)}>{tr(f.label)}</dt><dd><Up t={t} />{isPredicted(s, f.key) && <Guess />}</dd></div>; })}
    </dl>
  );
}
function Part({ id, title, children, wide }: { id: string; title: string; children: ComponentChildren; wide?: boolean }) {
  return <section class={`part${wide ? ' wide-part' : ''}`} id={`part-${id}`} aria-label={tr(title)}><h2>{tr(title)}</h2>{children}</section>;
}
const PARTS = [['electrons', 'Électrons'], ['reactivity', 'Réactivité'], ['radii', 'Rayons'], ['matter', 'Matière'], ['crystal', 'Cristal'], ['field', 'Électricité, magnétisme, lumière'], ['nucleus', 'Noyau'], ['abundance', 'Abondance'], ['price', 'Prix'], ['danger', 'Dangers']] as const;

export function ElementSheet({ s, c }: { s: Sheet; c: Cell }) {
  useEffect(() => { void loadNuclides(); }, []);
  const at = sheetTab.value;
  const list = nuclides.value?.[c.symbol];
  const measured = FIELDS.field.some((f) => f.text(s) !== null);
  const jump = (id: string) => document.getElementById(`part-${id}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <div class="sheet-lab">
      <Identity s={s} c={c} />
      <div class="sheet-main">
        <div class="sheet-tabs">
          <div class="segments" role="group" aria-label={tr('Contenu de la fiche')}>
            <button aria-pressed={at === 'facts'} onClick={() => (sheetTab.value = 'facts')}>{tr('Propriétés')}</button>
            <button aria-pressed={at === 'isotopes'} onClick={() => (sheetTab.value = 'isotopes')}>{tr('Isotopes')}{list && <span class="count">{list.length}</span>}</button>
          </div>
          {at === 'facts' && <nav class="jumps" aria-label={tr('Aller à')}>{PARTS.map(([id, n]) => <button key={id} class="link" onClick={() => jump(id)}>{tr(n)}</button>)}</nav>}
        </div>
        {at === 'isotopes' ? <Nuclides s={s} c={c} /> : (
          <div class="parts"><div>
            <Electrons s={s} c={c} />
            <Reactivity s={s} />
            <Radii s={s} />
            <Part id="matter" title="Matière"><States s={s} /><Rows s={s} fields={FIELDS.matter} />{s.s === 'He' && <p class="muted">{tr('L’hélium ne gèle à aucune température sous une atmosphère : il lui faut environ 25 atmosphères.')}</p>}<Sources list={['mendeleev', 'pymatgen']} /></Part>
            <CrystalPart s={s} />
            <Part id="field" title="Électricité, magnétisme, lumière"><Rows s={s} fields={FIELDS.field} />{!measured && <p class="muted">{tr('Rien n’a encore été mesuré.')}</p>}{s.mag && <p class="muted">{tr(MAGNETISM[s.mag][1])}</p>}{s.sc === undefined && measured && c.z < 100 && <p class="muted">{tr('Pas de supraconductivité connue à pression ambiante.')}</p>}{measured && <Sources list={['pymatgen', 'supra']} extra={[WOLFRAM]} />}</Part>
            <Spectrum s={s} />
            <Nucleus s={s} c={c} />
            <Abundance s={s} />
            <Price s={s} />
            <Danger s={s} />
          </div></div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- identité

function Identity({ s, c }: { s: Sheet; c: Cell }) {
  const metal = ELEMENTS.flatMap((g) => g.list).find((m) => m.el === c.symbol);
  const step = (d: number) => { chosen.value = Math.min(118, Math.max(1, c.z + d)); };
  return (
    <div class="pane identity-card">
      <div class="turn">
        <button class="tool" disabled={c.z === 1} aria-label={tr('Élément précédent')} title={c.z > 1 ? Named(cellOf(c.z - 1)) : undefined} onClick={() => step(-1)}><Icon name="chevron-left" /></button>
        <span class="muted">{tr('Période {p}', { p: c.period })}{c.group ? `, ${tr('groupe {g}', { g: c.group })}` : ''}, {tr('bloc {b}', { b: c.block })}</span>
        <button class="tool" disabled={c.z === 118} aria-label={tr('Élément suivant')} title={c.z < 118 ? Named(cellOf(c.z + 1)) : undefined} onClick={() => step(1)}><Icon name="chevron-right" /></button>
      </div>
      <div class="id-head">
        <div class={`tile bloc-${c.block}`}><small>{c.z}</small><b>{c.symbol}</b><span>{massText(s)}<i> g/mol</i></span></div>
        <div><h2>{Named(c)}</h2><p>{familyName(c.z)}</p><p class="muted">{say(s.look)[0].toUpperCase() + say(s.look).slice(1)}</p></div>
      </div>
      <p><Up t={say(s.texte)} /></p>
      <div class="fact"><h3>{tr('Le savais-tu ?')}</h3><p><Up t={say(s.fait)} /></p></div>
      <dl class="rows">
        {c.group && <div><dt>{tr('Groupe')}</dt><dd>{c.group}{seriesOf(c) && `, ${say(seriesOf(c)!)}`}{unproven(c.z) && <small>{tr('Chimie pas encore établie')}</small>}</dd></div>}
        <div><dt>{tr('Découverte')}</dt><dd>{typeof s.an === 'number' ? s.an : say(s.an)}<small>{say(s.qui)}</small></dd></div>
        <div><dt>CAS</dt><dd>{s.cas}</dd></div>
        {s.cid && <div><dt>PubChem CID</dt><dd><Out href={pubchemCompound(s.cid)}>{s.cid}</Out></dd></div>}
        <div><dt>SMILES</dt><dd><code>{s.smi}</code></dd></div>
      </dl>
      <div class="outs">
        <Out cls="secondary" href={wikipedia(c)}><Icon name="external-link" size={16} />{tr('Wikipédia')}</Out>
        <Out cls="secondary" href={pubchemElement(c)}><Icon name="external-link" size={16} />PubChem</Out>
        <Out cls="secondary" href={rsc(c)}><Icon name="external-link" size={16} />RSC</Out>
      </div>
      <div class="acts">
        <button class="secondary" onClick={() => batch(() => { tool.value = { kind: 'atom', el: c.symbol }; space.value = 'molecule'; })}><Icon name="pencil" size={16} />{tr('Dessiner avec {s}', { s: c.symbol })}</button>
        {metal && <button class="secondary" onClick={() => { openMetal(c.symbol); space.value = 'complexes'; }}><Icon name="atom" size={16} />{tr('Voir un complexe')}</button>}
        {prefs.value.compare && <button class="secondary" onClick={() => batch(() => { if (rival.value === c.z) rival.value = c.z === 1 ? 2 : c.z - 1; view.value = 'compare'; })}><Icon name="columns-2" size={16} />{tr('Comparer')}</button>}
      </div>
      <Sources list={['ciaaw', 'discovery', ...(seriesOf(c) ? ['groupNames' as const] : [])]} />
    </div>
  );
}

// ---------------------------------------------------------------- électrons

/** Modèle en couches de Bohr : un dessin de comptage, pas la forme réelle des orbitales. */
export function ShellAtom({ conf, neutrons, z }: { conf: string; neutrons: number; z: number }) {
  const count = shells(conf);
  const val = new Map<number, number>();
  for (const v of valenceShells(conf)) val.set(v.n, (val.get(v.n) ?? 0) + v.e);
  const step = Math.min(24, 118 / count.length);
  const edge = Math.max(96, 44 + step * count.length);
  return (
    <svg class="shells" viewBox={`${-edge} ${-edge} ${2 * edge} ${2 * edge}`} style={{ maxWidth: `${Math.round(edge * 2.1)}px` }} role="img" aria-label={tr('Couches électroniques : {l}', { l: count.map((n, i) => `${SHELLS[i]} ${n}`).join(', ') })}>
      {count.map((n, i) => {
        const r = 36 + step * (i + 1);
        const outer = val.get(i + 1) ?? 0;
        const size = Math.min(5, (Math.PI * r) / n / 1.25);
        return (
          <g key={i}>
            <circle class="orbit" r={r} />
            <g class="spin" style={{ '--d': `${26 + i * 11}s`, '--way': i % 2 ? 'reverse' : 'normal' }}>
              {Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n - Math.PI / 2; return <circle key={k} class={k < outer ? 'e valence' : 'e'} cx={(r * Math.cos(a)).toFixed(2)} cy={(r * Math.sin(a)).toFixed(2)} r={size} />; })}
            </g>
          </g>
        );
      })}
      <circle class="core" r="32" />
      <text y="-3">{z} p⁺</text><text y="15">{neutrons} n</text>
    </svg>
  );
}
function Electrons({ s, c }: { s: Sheet; c: Cell }) {
  const count = shells(s.conf);
  const odd = unpaired(s.conf);
  return (
    <Part id="electrons" title="Électrons">
      <div class="electrons">
        <ShellAtom conf={s.conf} neutrons={s.iso[0] - c.z} z={c.z} />
        <div>
          <p class="trio"><span><b>{c.z}</b>{tr(c.z > 1 ? 'protons' : 'proton')}</span><span><b>{c.z}</b>{tr(c.z > 1 ? 'électrons' : 'électron')}</span><span><b>{s.iso[0] - c.z}</b>{tr(s.iso[0] - c.z > 1 ? 'neutrons' : 'neutron')}<small><Up t={`${superscript(s.iso[0])}${s.s}`} /></small></span></p>
          <ol class="shell-list" aria-label={tr('Électrons par couche')}>
            {SHELLS.map((k, i) => <li key={k} class={count[i] ? '' : 'void'} title={k === 'R' ? tr('Aucun élément connu ne remplit la couche R') : undefined}>{k}<b>{count[i] ?? '–'}</b></li>)}
          </ol>
          <Rows s={s} fields={FIELDS.electrons} />
          <p class="muted">{odd === 0 ? tr('Tous les électrons sont appariés.') : odd === 1 ? tr('Un électron célibataire.') : tr('{n} électrons célibataires.', { n: odd })}{isException(c.z, s.conf) && ` ${tr('La configuration s’écarte de la règle de Klechkowski.')}`}</p>
        </div>
      </div>
      {prefs.value.boxes && <Boxes conf={s.conf} />}
      <Sources list={['asd']} />
    </Part>
  );
}
function Boxes({ conf }: { conf: string }) {
  const outer = new Set(valenceShells(conf).map((x) => `${x.n}${x.l}`));
  return (
    <div class="quantum" role="group" aria-label={tr('Cases quantiques')}>
      {subshells(conf).map((x) => (
        <div key={`${x.n}${x.l}`} class={outer.has(`${x.n}${x.l}`) ? 'q outer' : 'q'} role="img" aria-label={`${x.n}${'spdf'[x.l]}${colon()}${x.e}/${capacity(x.l)}`}>
          <span>{boxes(x).map((n, i) => <i key={i}>{n > 0 && '↑'}{n > 1 && '↓'}</i>)}</span><small>{x.n}{'spdf'[x.l]}<sup>{x.e}</sup></small>
        </div>
      ))}
      <p class="muted">{tr('Sous-couches dans l’ordre de remplissage (Klechkowski) ; un électron par case d’abord, de même spin (Hund). En couleur : la valence.')}</p>
    </div>
  );
}

// ---------------------------------------------------------------- réactivité

function Reactivity({ s }: { s: Sheet }) {
  const common = new Set(s.oxc);
  const known = new Set(s.ox);
  const picked = useSignal(0);
  const top = Math.log10(Math.max(...s.ei));
  const low = Math.log10(3);
  const i = Math.min(picked.value, s.ei.length - 1);
  return (
    <Part id="reactivity" title="Réactivité">
      <h3>{tr('Degrés d’oxydation')}{s.pred?.includes('ox') && <Guess />}</h3>
      <ol class="oxbar">
        {Array.from({ length: 15 }, (_, k) => k - 5).map((n) => <li key={n} class={common.has(n) ? 'usual' : known.has(n) ? 'rare' : 'none'}>{known.has(n) ? oxText(n) : <span class="sr">{tr('{n} : inconnu', { n: oxText(n) })}</span>}</li>)}
      </ol>
      <p class="muted">{s.ox.length > 1 ? tr('Foncé : courant. Clair : plus rare. 0 est l’élément seul.') : tr('Aucun composé chimique stable connu.')}</p>
      <Rows s={s} fields={FIELDS.reactivity.filter((f) => f.key !== 'ei1')} />
      <h3>{tr('Potentiels d’ionisation successifs')}</h3>
      <div class="ion-bars" role="group" aria-label={tr('Potentiels d’ionisation successifs')}>
        {s.ei.map((e, k) => <button key={k} aria-pressed={k === i} aria-label={`${k + 1}${colon()}${write10(e, 4)} eV`} onClick={() => (picked.value = k)} onPointerEnter={() => (picked.value = k)}><i style={{ height: `${Math.max(4, ((Math.log10(e) - low) / Math.max(0.3, top - low)) * 100)}%` }} /></button>)}
      </div>
      <p class="ion-text"><b>{tr('Électron n° {n}', { n: i + 1 })}</b>{colon()}{write10(s.ei[i], 4)} eV, {write10(s.ei[i] * 96.485, 4)} kJ/mol{(s.pred?.includes('ei') || (s.eic !== undefined && i >= s.eic)) && <Guess />}</p>
      <p class="muted">{tr('Échelle logarithmique. Un saut brusque montre qu’on entame une couche plus interne.')}</p>
      {s.pot && <><h3>{tr('Potentiels standard à 25 °C')}</h3><ul class="couples">{s.pot.map(([a, b, v]) => <li key={a + b}><span><Species t={a} /> / <Species t={b} /></span><b>{v > 0 ? '+' : v < 0 ? '−' : ''}{Math.abs(v).toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.')} V</b></li>)}</ul></>}
      <Sources list={['ox', 'asd', 'pymatgen', ...(s.pot ? ['redox'] as const : [])]} />
    </Part>
  );
}
/** Formule simple avec indices et charge : Fe3+, H2O, Hg2^2+, H3AsO3. */
function Species({ t }: { t: string }) {
  const m = /^(.*?)(?:\^?(\d*[+-]))?$/.exec(t.includes('^') || /^[A-Z][a-z]?\d*[+-]$/.test(t) ? t : t.replace(/([+-])$/, '^$1'))!;
  return <>{m[1].split(/(\d+)/).map((p, i) => (i % 2 ? <sub key={i}>{p}</sub> : p))}{m[2] && <sup>{m[2].replace('-', '−')}</sup>}</>;
}

// ---------------------------------------------------------------- matière, rayons

function States({ s }: { s: Sheet }) {
  const melt = s.sub ?? s.mp;
  const boil = s.sub ?? s.bp;
  if (melt === undefined && boil === undefined) return null;
  const end = Math.max(600, (boil ?? melt! * 1.6) * 1.2);
  const x = (K: number) => (K / end) * 100;
  return (
    <div class="states" aria-hidden="true">
      <div class="bar">
        {melt !== undefined && <i class="phase-s" style={{ width: `${x(melt)}%` }}>{x(melt) > 22 && tr('Solide')}</i>}
        {!s.sub && <i class="phase-l" style={{ width: `${x(boil ?? end) - x(melt ?? 0)}%` }}>{x(boil ?? end) - x(melt ?? 0) > 22 && tr('Liquide')}</i>}
        {boil !== undefined && <i class="phase-g" style={{ width: `${100 - x(boil)}%` }}>{100 - x(boil) > 14 && tr('Gaz')}</i>}
      </div>
      <span class="now" style={{ left: `${x(298)}%` }}>25 °C</span>
    </div>
  );
}
function Radii({ s }: { s: Sheet }) {
  const list = FIELDS.radii.filter((f) => f.value!(s) !== undefined);
  const k = 46 / 348;
  return (
    <Part id="radii" title="Rayons">
      <div class="circles" aria-hidden="true">{list.map((f) => <figure key={f.key}><svg viewBox="-50 -50 100 100"><circle r={f.value!(s)! * k} /></svg></figure>)}</div>
      <Rows s={s} fields={FIELDS.radii} />
      <p class="muted">{tr('Même échelle pour tous les éléments.')}</p>
      <Sources list={['mendeleev', 'cordero', 'pymatgen']} />
    </Part>
  );
}

// ---------------------------------------------------------------- cristal

export const crystalForm = (c: Crystal) => (c.form === 'noir' ? tr('phosphore noir') : c.form === 'gris' ? tr('sélénium gris') : c.form === 'graphite' ? 'graphite' : c.form === 'solide' ? null : c.form && tr('forme {f}', { f: c.form }));
const blocks = signal<1 | 2>(1);
const touching = signal(false);
function CrystalPart({ s }: { s: Sheet }) {
  const c = s.cr;
  const small = !!c?.at && c.at.length <= 12;
  // La fiche est remontée à chaque élément : s et c ne changent pas pendant la vie du composant.
  const shown = useComputed(() => (c?.at ? crystalBlock(c, small ? blocks.value : 1) : null));
  const lump = shown.value;
  const packed = !!c && ['cfc', 'cc', 'hc', 'dhc', 'sm', 'cs', 'diamant', 'rhombo', 'tc'].includes(c.k);
  const scene = useComputed((): Scene3D | null => {
    const lump = shown.value;
    if (!lump) return null;
    const tint = dark.value ? 0x8db4f2 : 0x3f6fc4;
    const r = touching.value && packed ? lump.near / 2 : Math.min(0.42, lump.near * 0.17);
    return {
      model: { atoms: lump.atoms.map((p) => ({ el: s.s, ...p, id: null, r, tint })), bonds: lump.bonds.map(([a, b]) => ({ a, b, order: 1 as const })), energy: null },
      key: `${s.s}${blocks.value}`, radius: lump.size * 0.98 + r * 0.6,
      decor: { size: lump.size, lines: lump.edges.map(([a, b]) => ({ a, b, color: dark.value ? '#a9bbc1' : '#4c5f67', width: 0.028 })) },
    };
  });
  if (!c) return <Part id="crystal" title="Cristal"><p class="muted">{tr('Structure cristalline inconnue.')}</p></Part>;
  const [name, text] = LATTICES[c.k];
  const cubic = c.a && c.g!.every((x) => x === 90) && c.a[0] === c.a[1] && c.a[1] === c.a[2];
  const flat = c.a && Math.abs(c.a[0] - c.a[1]) < 1e-6;
  const L = (x: number) => x.toFixed(3).replace('.', lang.value === 'fr' ? ',' : '.');
  const form = crystalForm(c);
  const link = crystalSource(c.src);
  return (
    <Part id="crystal" title="Cristal">
      {lump && (
        <>
          <div class="solid3d crystal"><Stage scene={scene} label={tr('Maille cristalline en 3D')} /></div>
          <div class="row crystal-acts">
            {small && <div class="segments" role="group" aria-label={tr('Nombre de mailles')}>{([1, 2] as const).map((n) => <button key={n} aria-pressed={blocks.value === n} onClick={() => (blocks.value = n)}>{n === 1 ? tr('1 maille') : tr('8 mailles')}</button>)}</div>}
            {packed && <label class="switch"><input type="checkbox" role="switch" checked={touching.value} onChange={(e) => (touching.value = e.currentTarget.checked)} />{tr('Sphères au contact')}</label>}
          </div>
        </>
      )}
      <p><b><Up t={tr(name)} /></b>{form && ` (${form})`}{c.src === 'prédit' && <Guess />}. <Up t={tr(text)} />{c.mol && <> <Up t={tr('Chaque bille est ici une molécule H₂ entière, qui tourne sur elle-même.')} /></>}</p>
      {c.a && c.sg && (
        <dl class="rows">
          <div><dt>{tr('Système cristallin')}</dt><dd>{tr(crystalSystem(c.n!))}</dd></div>
          <div><dt>{tr('Groupe d’espace')}</dt><dd><SpaceGroup t={c.sg} /> (n° {c.n})</dd></div>
          <div><dt>{tr('Paramètres de maille')}</dt><dd>{cubic ? `a = ${L(c.a[0])} Å` : flat ? `a = ${L(c.a[0])} Å, c = ${L(c.a[2])} Å` : `a = ${L(c.a[0])}, b = ${L(c.a[1])}, c = ${L(c.a[2])} Å`}{c.g!.some((x) => x !== 90 && x !== 120) && `, β = ${write10(c.g!.find((x) => x !== 90 && x !== 120)!, 4)}°`}</dd></div>
          <div><dt>{tr(c.mol ? 'Molécules par maille' : 'Atomes par maille')}</dt><dd>{c.at!.length}</dd></div>
          {c.cn && <div><dt>{tr('Coordinence')}</dt><dd>{c.cn}</dd></div>}
          {lump && <div><dt>{tr('Plus proches voisins')}</dt><dd>{L(lump.near)} Å</dd></div>}
          {c.T && <div><dt>{tr('Mesuré à')}</dt><dd>{c.T} K</dd></div>}
        </dl>
      )}
      {s.s === 'Cl' && <p class="muted">{tr('Maille et longueur de liaison mesurées ; orientation des molécules reprise du brome, de même structure.')}</p>}
      {(link.length > 0 || c.src === 'CRC') && <Sources list={c.src === 'CRC' ? ['mendeleev'] : []} extra={link} />}
    </Part>
  );
}
/** Symbole international : barre au-dessus pour −3, indice pour les axes hélicoïdaux. */
const SpaceGroup = ({ t }: { t: string }) => <span class="sg">{t.split(/(-\d|_\d)/).map((p, i) => (p[0] === '-' && i % 2 ? <span key={i} class="over">{p[1]}</span> : p[0] === '_' ? <sub key={i}>{p[1]}</sub> : p))}</span>;

// ---------------------------------------------------------------- spectre

function Spectrum({ s }: { s: Sheet }) {
  const near = useSignal<number | null>(null);
  const lines = s.raies;
  const hit = near.value !== null && lines ? lines.reduce((a, b) => (Math.abs(b[0] - near.value!) < Math.abs(a[0] - near.value!) ? b : a)) : null;
  const move = (e: PointerEvent) => { const r = (e.currentTarget as Element).getBoundingClientRect(); near.value = 380 + ((e.clientX - r.left) / r.width) * 410; };
  const nm = (x: number) => x.toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.');
  return (
    <Part id="spectrum" title="Spectre d’émission" wide>
      {!lines ? <p class="muted">{tr('Aucune raie visible n’a été mesurée pour cet élément.')}</p> : (
        <>
          <svg class="spectrum" viewBox="380 0 410 62" preserveAspectRatio="none" role="img" aria-label={tr('{n} raies entre 380 et 790 nm', { n: lines.length })} onPointerMove={move} onPointerDown={move} onPointerLeave={() => (near.value = null)}>
            <rect x="380" width="410" height="62" />
            {lines.map(([w, i, ion]) => <line key={`${w}${ion}`} x1={w} x2={w} y1="0" y2="62" stroke={wavelengthColor(w)} stroke-width={hit?.[0] === w ? 2 : 0.55 + i / 130} opacity={0.3 + 0.7 * Math.sqrt(i / 100)} />)}
          </svg>
          <div class="nm" aria-hidden="true">{[400, 450, 500, 550, 600, 650, 700, 750].map((x) => <span key={x} style={{ left: `${(x - 380) / 4.1}%` }}>{x}</span>)}</div>
          <p class="ion-text">{hit ? <><i class="dot" style={{ background: wavelengthColor(hit[0]) }} /><b>{nm(hit[0])} nm</b>, {tr('intensité relative {i}', { i: hit[1] })}, <Up t={tr(hit[2] === 1 ? 'atome neutre' : 'ion {s}⁺', { s: s.s })} /></> : <>{tr('Raies les plus intenses')}{colon()}{[...lines].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w], i) => <span key={w}>{i > 0 && ', '}<i class="dot" style={{ background: wavelengthColor(w) }} />{nm(w)} nm</span>)}</>}</p>
        </>
      )}
      <Sources list={['handbook']} />
    </Part>
  );
}

// ---------------------------------------------------------------- noyau, abondance, prix, dangers

function Nucleus({ s, c }: { s: Sheet; c: Cell }) {
  const list = nuclides.value?.[c.symbol];
  const stable = list?.filter((x) => x[3] < 0).length ?? 0;
  return (
    <Part id="nucleus" title="Noyau">
      {list && <NuclideStrip list={list} symbol={c.symbol} />}
      <dl class="rows">
        <div><dt>{tr('Radioactivité')}</dt><dd>{s.radio ? tr('Tous ses isotopes sont radioactifs') : stable === 1 ? tr('1 isotope stable') : tr('{n} isotopes stables', { n: stable })}</dd></div>
        <div><dt>{tr(s.radio ? 'Isotope le plus stable' : 'Isotope le plus abondant')}</dt><dd><sup>{s.radio ? s.viea : s.iso[0]}</sup>{s.s}{!s.radio && `, ${percent(write10(s.iso[1], 4))}`}</dd></div>
        {s.radio && <div><dt>{tr('Sa demi-vie')}</dt><dd><Up t={lifeText(s.vie)} /></dd></div>}
      </dl>
      <button class="secondary" onClick={() => openSheet(c.z, 'isotopes')}>{tr('Voir tous les isotopes')}</button>
      <Sources list={['nubase']} />
    </Part>
  );
}
export const PLACES = [['u', 'Univers', 'D’après la composition du Système solaire'], ['c', 'Croûte terrestre', ''], ['m', 'Eau de mer', ''], ['h', 'Corps humain', ''], ['a', 'Air sec', 'En volume']] as const;
export function fraction(x: number): string { const p = x * 100; return p >= 0.01 ? percent(write10(p)) : x >= 1e-9 ? `${write10(x * 1e6)} ${tr('ppm')}` : `${write10(x)}`; }
function Abundance({ s }: { s: Sheet }) {
  return (
    <Part id="abundance" title="Abondance">
      {s.ab ? (
        <>
          <ul class="places">
            {PLACES.map(([k, n, help]) => { const v = s.ab![k]; return <li key={k} title={help && tr(help)}><span>{tr(n)}</span><i><i style={{ width: v ? `${Math.max(1.5, ((Math.log10(v) + 13) / 13) * 100)}%` : 0 }} /></i><b>{v ? <Up t={fraction(v)} /> : '—'}</b></li>; })}
          </ul>
          <p class="muted">{tr('En masse, sauf l’air, en volume. Barres en échelle logarithmique.')}{s.vital && ` ${tr(s.vital === 'o' ? 'Élément essentiel à la vie humaine.' : s.vital === '?' ? 'Rôle dans le corps humain discuté.' : 'Présent dans le corps humain, sans rôle connu.')}`}</p>
          <Sources list={['abundance', ...(s.ab.h ? ['body'] as const : [])]} />
        </>
      ) : <p class="muted">{tr(s.s === 'Tc' || s.s === 'Pm' || s.s === 'Np' || s.s === 'Pu' || s.s === 'At' || s.s === 'Fr' ? 'Seulement à l’état de traces dans la nature.' : 'Élément artificiel : il n’existe pas dans la nature en quantité mesurable.')}</p>}
    </Part>
  );
}
function Price({ s }: { s: Sheet }) {
  const p = s.prix;
  const { euro, rate } = prefs.value;
  const set = (t: string) => { const v = cleanRate(Number(t.replace(',', '.'))); if (v) setPref('rate', v); };
  return (
    <Part id="price" title="Prix">
      {p ? (
        <>
          <div class="price"><strong>{p[0] === p[1] ? <Up t={money(p[0])} /> : <Up t={tr('{a} à {b}', { a: money(p[0]), b: money(p[1]) })} />}</strong><span>{tr('par kilogramme, en {y}', { y: p[2] })}{p[3] && <> (<sup>{p[3]}</sup>{s.s})</>}</span></div>
          <div class="row">
            <div class="segments" role="group" aria-label={tr('Monnaie')}><button aria-pressed={!euro} onClick={() => setPref('euro', false)}>{tr('Dollars')}</button><button aria-pressed={euro} onClick={() => setPref('euro', true)}>{tr('Euros')}</button></div>
            {euro && <label class="rate">1 € = <input type="text" inputMode="decimal" aria-label={tr('Dollars pour un euro')} value={String(rate).replace('.', lang.value === 'fr' ? ',' : '.')} onChange={(e) => set(e.currentTarget.value)} /> $</label>}
          </div>
          <p class="muted">{euro ? (rate === RATE ? tr('Cours de la BCE du {d}, modifiable.', { d: say(RATE_DATE) }) : tr('Cours saisi à la main.')) : tr('Ordre de grandeur : le prix change avec la pureté, la quantité et l’année.')}</p>
          <Sources list={euro ? ['price', 'ecb'] : ['price']} />
        </>
      ) : <p class="muted">{tr('Pas de prix : l’élément n’est pas vendu.')}</p>}
    </Part>
  );
}

export const SIGNS: readonly (readonly [IconName, string, RegExp])[] = [
  ['flame', 'Inflammable', /^H(22|25|26|228)/], ['wind', 'Comburant', /^H27/], ['droplets', 'Corrosif', /^H(314|318)/], ['skull', 'Toxique', /^H(300|301|330|331)/],
  ['heart-pulse', 'Danger pour la santé', /^H(334|34|35|36[01]|37[0-3])/], ['circle-alert', 'Nocif ou irritant', /^H(302|312|332|315|317|319|335)/], ['fish', 'Danger pour l’environnement', /^H(400|410|411)/],
];
export const FORMS: Readonly<Record<string, string>> = { poudre: 'En poudre', stabilisee: 'En poudre, stabilisé', copeaux: 'En poudre ou en copeaux', blanc: 'Phosphore blanc', rouge: 'Phosphore rouge', massif: 'Massif' };
function Danger({ s }: { s: Sheet }) {
  const words = elementData.value!.h;
  const code = (h: string) => (h.startsWith('EUH') ? h : `H${h}`);
  const all = [...new Set(s.clp?.flatMap(([, l]) => l.map(code)))];
  const signs = SIGNS.filter(([, , r]) => all.some((h) => r.test(h)));
  return (
    <Part id="danger" title="Dangers">
      {(signs.length > 0 || s.radio) && <ul class="signs">{s.radio && <li><span class="ray"><Icon name="radiation" size={24} /></span>{tr('Radioactif')}</li>}{signs.map(([i, n]) => <li key={n}><span class="sign"><Icon name={i} size={22} /></span>{tr(n)}</li>)}</ul>}
      {s.clp ? s.clp.map(([form, l]) => (
        <div key={form}>{form && <h3>{tr(FORMS[form])}</h3>}<ul class="hazards">{l.map((h) => <li key={h}><code>{code(h)}</code>{say(words[code(h)])}</li>)}</ul></div>
      )) : (
        <p>{tr(s.radio ? 'Le danger principal est son rayonnement : pas de classification chimique harmonisée en Europe.' : ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'N'].includes(s.s) ? 'Pas de classification harmonisée. Un gaz non toxique, mais il peut asphyxier dans un local fermé en remplaçant l’oxygène.' : 'Pas de classification harmonisée en Europe pour l’élément seul. Beaucoup de métaux en poudre fine sont inflammables, et certains de ses composés peuvent être dangereux.')}</p>
      )}
      {s.clp && <p class="muted">{tr('Classification européenne de l’élément seul ; ses composés peuvent être plus ou moins dangereux. Lis toujours la fiche de sécurité du produit utilisé.')}</p>}
      <Sources list={['clp']} />
    </Part>
  );
}
