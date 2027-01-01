// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Label, Ref } from '../../core/cip';
import { condensedFormula } from '../../core/condensed';
import { REASONS } from '../../core/generic';
import { formulaOf, graphOf } from '../../core/molecule';
import {
  activeLabel, aim, cip, duel, hoverAtoms, known, loadSmiles, mol, notify, sameSite, site, setSetting, settings, siteOf, smiles, symbols, tab,
} from '../state';
import { Duel, RANKS } from './Duel';
import { Icon } from './Icon';
import { cardName, FormulaText } from './Library';
import { makeRoom } from '../room';
import { lang, num, tr, trMessage } from '../i18n';
import type { Card } from '../../core/library';

export function Analysis() {
  const m = mol.value;
  if (!m.atoms.length) return <Empty />;
  const f = formulaOf(m);
  const condensed = condensedFormula(m);
  return (
    <section class="analysis" aria-label={tr('Analyse')}>
      <div class="scroll">
        {known.value && <Identity card={known.value} />}
        <dl class="facts">
          <div>
            <dt>{tr('Formule')}</dt>
            <dd class="formula">
              <FormulaText f={f} />
            </dd>
          </div>
          <div><dt>{tr('Masse molaire')}</dt><dd class={symbols.value ? 'no' : undefined}>{symbols.value ? tr('Impossible : masse inconnue pour {s}', { s: symbols.value }) : `${num(f.mass, 2)} g/mol`}</dd></div>
          {condensed && <div><dt>{tr('Semi-développée')}</dt><dd class="condensed">{condensed.split(/(\d+)/).map((x, i) => (i % 2 ? <sub key={i}>{x}</sub> : x))}</dd></div>}
        </dl>
        <label class="switch">
          <input type="checkbox" role="switch" checked={settings.value.stereo} onChange={(e) => setSetting('stereo', e.currentTarget.checked)} />
          <span>{tr('Stéréochimie')}</span><small>{tr('ici et sur la 3D')}</small>
        </label>
        {settings.value.stereo && <Stereo />}
      </div>
      <SmilesField />
    </section>
  );
}

/** Nom et constantes de la molécule, quand la bibliothèque la connaît. */
function Identity({ card }: { card: Card }) {
  const facts = [
    card.melting !== null && tr('fond à {t} °C', { t: num(card.melting, card.melting % 1 ? 1 : 0).replace('-', '−') }),
    card.boiling !== null && tr('bout à {t} °C', { t: num(card.boiling, card.boiling % 1 ? 1 : 0).replace('-', '−') }),
    card.density !== null && tr('{d} g/mL à 20 °C', { d: num(card.density, 3) }),
    `CAS ${card.cas}`,
  ].filter(Boolean);
  const names = lang.value === 'fr' ? card.aliases : [];
  return (
    <div class="identity">
      <h2>{cardName(card)}</h2>
      {names.length > 0 && <p class="muted">{names.join(', ')}</p>}
      <p title={tr('Valeurs retenues quand au moins deux sources concordent')}>{facts.join(', ')}</p>
    </div>
  );
}

const GESTURES: ReadonlyArray<readonly [string, string]> = [
  ['Clic sur un atome', 'prolonge la chaîne'],
  ['Clic sur une liaison', 'simple, double, triple'],
  ['Glisser depuis un atome', 'choisit la direction'],
  ['C, N, O, S… sur un atome', 'le remplace'],
  ['Coin plein ou hachuré', 'donne R ou S, expliqué ici'],
];

function Empty() {
  return (
    <section class="analysis" aria-label={tr('Analyse')}>
      <div class="scroll">
        <h2>{tr('Les gestes utiles')}</h2>
        <dl class="gestures">{GESTURES.map(([k, v]) => <div key={k}><dt>{tr(k)}</dt><dd>{tr(v)}</dd></div>)}</dl>
      </div>
      <SmilesField />
    </section>
  );
}

function SmilesField() {
  const draft = useSignal<string | null>(null);
  const value = draft.value ?? smiles.value;
  const submit = async (e: Event) => {
    e.preventDefault();
    if (draft.value === null) return;
    if (await loadSmiles(draft.value, 'here')) draft.value = null;
  };
  return (
    <form class="smiles" onSubmit={submit}>
      <label for="smiles">SMILES</label>
      <input
        id="smiles" value={value} spellcheck={false} autocomplete="off" autocapitalize="off" maxLength={5000}
        placeholder={symbols.value ? tr('Impossible avec {s}', { s: symbols.value }) : 'CC(=O)O'} title={symbols.value ? trMessage(REASONS.smiles(symbols.value)) : undefined}
        onInput={(e) => (draft.value = e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') draft.value = null; }}
        onBlur={() => { if (draft.value?.trim() === smiles.value || draft.value === '') draft.value = null; }}
      />
      {draft.value !== null && draft.value !== smiles.value
        ? <button class="primary" type="submit">{tr('Dessiner')}</button>
        : (
          <button
            class="tool" type="button" title={tr('Copier le SMILES')} aria-label={tr('Copier le SMILES')} disabled={!smiles.value}
            onClick={() => navigator.clipboard.writeText(smiles.value).then(() => notify('SMILES copié'), () => notify('Copie refusée par le navigateur', 'error'))}
          ><Icon name="copy" size={18} /></button>
        )}
    </form>
  );
}

function Stereo() {
  const c = cip.value;
  if (c.state === 'error') return <p class="warn">{trMessage(c.message)}</p>;
  if (c.state !== 'ok') return null;
  const { labels, undefinedSites, notStereogenic, tooComplex } = c.value;
  return (
    <>
      {!labels.length && !undefinedSites.length && <p class="muted">{tr('Aucun centre stéréogénique ni double liaison Z/E.')}</p>}
      {labels.length > 0 && <Sites />}
      {undefinedSites.length > 0 && (
        <p class="warn">
          <Icon name="triangle-alert" size={16} />
          {undefinedSites.some((u) => u.kind !== 'CT')
            ? tr('Clique sur un « ? » pour fixer son relief.')
            : tr('La géométrie Z ou E marquée « ? » n’est pas précisée.')}
        </p>
      )}
      {notStereogenic.length > 0 && (
        <p class="muted">
          {notStereogenic.length === 1
            ? tr('Un relief dessiné ne crée pas de centre stéréogénique : deux substituants sont identiques.')
            : tr('{n} reliefs dessinés ne créent pas de centre stéréogénique : deux substituants sont identiques.', { n: notStereogenic.length })}
        </p>
      )}
      {tooComplex && <p class="warn">{tr('Un centre est trop complexe pour être classé.')}</p>}
      {activeLabel.value && <Explanation label={activeLabel.value} />}
    </>
  );
}

/** Un bouton par centre, axe ou double liaison ; il oriente aussi la 3D. */
function Sites() {
  const c = cip.value;
  if (c.state !== 'ok') return null;
  const m = c.mol;
  return (
    <div class="sites" role="group" aria-label={tr('Centres étudiés')}>
      {c.value.labels.map((l) => {
        const s = siteOf(m, l);
        const ids = s.kind === 'atom' ? [s.id] : l.unit.kind === 'TH' ? [] : l.unit.path.map((i) => m.atoms[i].id);
        return (
          <button
            key={`${s.kind}${s.id}`} class={`site tag-${l.descriptor}`} aria-pressed={sameSite(s, site.value)}
            title={l.unit.kind === 'TH' ? tr('Centre désigné par son groupe prioritaire') : l.unit.kind === 'AX' ? tr('Axe chiral') : tr('Double liaison')}
            onClick={() => { site.value = s; aim.value++; }}
            onPointerEnter={() => (hoverAtoms.value = new Set(ids))} onPointerLeave={() => (hoverAtoms.value = new Set())}
          ><strong>{l.descriptor}</strong><span>{s.kind === 'atom' ? <Name r={l.rankings[0].order[0]} /> : l.unit.kind === 'AX' ? tr('axe') : 'C=C'}</span></button>
        );
      })}
    </div>
  );
}

/** En plein écran, l'analyse est cachée : ce volet garde les centres, leur classement et le bouton d'orientation. */
export function CentersPanel() {
  const l = activeLabel.value;
  const box = useRef<HTMLDetailsElement>(null);
  const some = cip.value.state === 'ok' && cip.value.value.labels.length > 0;
  // Le volet ouvert prend sa place à côté de la molécule au lieu de la cacher.
  useLayoutEffect(() => (some ? makeRoom(box.current!.closest<HTMLElement>('.view3d')!, box.current!) : undefined), [some]);
  if (!some) return null;
  const ends = l && l.unit.kind !== 'TH';
  return (
    <details class="centers" open ref={box}>
      <summary>{tr('Stéréochimie')}</summary>
      <Sites />
      {l && (
        <>
          <div class="verdict"><strong class={`tag-${l.descriptor}`}>{l.descriptor}</strong><p>{tr(MEANING[l.descriptor])}</p></div>
          {l.rankings.map((r, k) => (
            <p key={k} class="order">{ends && <small>{k === 0 ? tr('Première extrémité') : tr('Seconde extrémité')}</small>}
              {r.order.map((x, n) => <Side key={n} r={x} rank={(l.unit.kind === 'AX' && k === 1 ? 2 : 0) + n} />)}</p>
          ))}
          <button class="secondary" onClick={() => aim.value++}><Icon name="eye" size={18} />{tr('S’orienter dessus')}</button>
        </>
      )}
    </details>
  );
}

const MEANING: Readonly<Record<string, string>> = {
  R: 'de a vers c, on tourne dans le sens horaire', S: 'de a vers c, on tourne dans le sens antihoraire',
  r: 'sens horaire, centre pseudo-asymétrique', s: 'sens antihoraire, centre pseudo-asymétrique',
  Z: 'les deux groupes prioritaires sont du même côté', E: 'les deux groupes prioritaires sont opposés',
  aR: 'vu le long de l’axe, a, b puis c tournent dans le sens horaire (hélicité M)', aS: 'vu le long de l’axe, a, b puis c tournent dans le sens antihoraire (hélicité P)',
  ar: 'axe pseudo-asymétrique, sens horaire (m)', as: 'axe pseudo-asymétrique, sens antihoraire (p)',
  z: 'même côté, priorités fondées sur R et S', e: 'côtés opposés, priorités fondées sur R et S',
};

function Explanation({ label }: { label: Label }) {
  const th = label.unit.kind === 'TH';
  const axis = label.unit.kind === 'AX';
  const m = mol.value;
  return (
    <div class="explain">
      <div class="verdict">
        <strong class={`tag-${label.descriptor}`}>{label.descriptor}</strong>
        <p>{tr(MEANING[label.descriptor])}</p>
        <button class="secondary" title={axis ? tr('Oriente la 3D dans l’axe') : th ? tr('Oriente la 3D à l’opposé du groupe d') : tr('Pose la double liaison à plat, de face')} onClick={() => { aim.value++; tab.value = 'model'; }}><Icon name="eye" size={18} />{tr('Voir en 3D')}</button>
      </div>
      {label.rankings.map((r, k) => {
        const open = duel.value.ranking === k ? duel.value.pair : 0;
        const c = r.comparisons[open];
        // Sur un axe, les deux substituants éloignés sont c et d.
        const from = axis && k === 1 ? 2 : 0;
        const i = label.unit.kind === 'TH' ? label.unit.focus : label.unit.foci[k];
        return (
          <div key={k}>
            {!th && <h3>{k === 0 ? tr('Première extrémité') : tr('Seconde extrémité')}</h3>}
            {r.comparisons.length > 0 && (
              <div class="pairs" role="group" aria-label={tr('Couples comparés')}>
                {r.comparisons.map((_, n) => (
                  <button key={n} aria-pressed={n === open} title={tr('Pourquoi {a} passe avant {b}', { a: RANKS[from + n], b: RANKS[from + n + 1] })} onClick={() => (duel.value = { ranking: k, pair: n })}>
                    <Side r={r.order[n]} rank={from + n} /><b>&gt;</b><Side r={r.order[n + 1]} rank={from + n + 1} />
                  </button>
                ))}
              </div>
            )}
            {r.order.length === 3 && th && <p class="muted">{tr('Le groupe d est un doublet non liant.')}</p>}
            {c && <Duel c={c} pair={from + open} center={m.atoms[i]?.el ?? 'C'} />}
          </div>
        );
      })}
    </div>
  );
}

/** Nom court d'un substituant, d'après son premier atome : CH₃, OH, C… */
function Name({ r }: { r: Ref }) {
  if (r.atom === null) return <>H</>;
  const m = mol.value;
  const g = graphOf(m);
  const i = g.atomIndex.get(r.atom);
  const h = i === undefined || r.duplicate ? 0 : g.implicitH[i];
  return <>{r.isotope > 0 && <sup>{r.isotope}</sup>}{r.el}{h > 0 && 'H'}{h > 1 && <sub>{h}</sub>}</>;
}

const point = (r: Ref) => ({
  onPointerEnter: () => { if (r.atom !== null) hoverAtoms.value = new Set([r.atom]); },
  onPointerLeave: () => { hoverAtoms.value = new Set(); },
});

const Side = ({ r, rank }: { r: Ref; rank: number }) => (
  <span class="who" {...point(r)}><span class={`rank rank-${RANKS[rank]}`}>{RANKS[rank]}</span><span><Name r={r} /></span></span>
);
