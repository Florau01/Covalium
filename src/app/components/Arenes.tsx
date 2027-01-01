// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { type Arene, arenes, type Group, neighbourSign, partialCharges, type Reason, TRAITS, type Traits, type Verdict, wheland } from '../../core/arene';
import { condensedGroup } from '../../core/condensed';
import { graphOf, type Molecule } from '../../core/molecule';
import { attachTree } from '../../draw/edit';
import { attachGroup } from '../../draw/groups';
import { colon, tr } from '../i18n';
import { SOURCES } from '../links';
import { Study } from '../study';
import { Icon } from './Icon';
import { MiniMol } from './MiniMol';
import { StudyBar } from './StudyBar';
import { Fx, SourceLink, Suggest } from './SubNav';

const EXAMPLES = [['Toluène', 'Cc1ccccc1'], ['Anisole', 'COc1ccccc1'], ['Nitrobenzène', 'O=[N+]([O-])c1ccccc1'], ['Chlorobenzène', 'Clc1ccccc1'], ['N-(4-Méthylphényl)éthanamide', 'CC(=O)Nc1ccc(C)cc1'], ['Acide 3-méthylbenzoïque', 'Cc1cccc(C(=O)O)c1'], ['1-Chloro-2-méthylbenzène', 'Cc1ccccc1Cl']] as const;
const EFFECTS: Readonly<Record<Traits['effect'], string>> = { strong: 'active fortement', medium: 'active', weak: 'active un peu', unsure: 'effet faible, activant ou désactivant selon le cas', 'off-weak': 'désactive un peu', off: 'désactive' };
const AIMS = { op: 'ortho et para', m: 'méta' } as const;
const VERDICTS: Readonly<Record<Verdict, string>> = { major: 'Favorisée', minor: 'Gênée', poor: 'Défavorisée' };
const REASONS: Readonly<Record<Reason, string>> = {
  governed: 'Le groupe qui commande envoie ici.', meta: 'Les groupes attracteurs laissent ici le moins mauvais carbocation.', ungoverned: 'Le groupe qui commande n’envoie pas ici.',
  between: 'Bonne position électroniquement, mais coincée entre deux groupes.', bulky: 'Bonne position électroniquement, mais voisine d’un groupe volumineux.',
};
const NOTES = { plain: null, donor: 'La charge touche le groupe donneur.', alkyl: 'Carbocation tertiaire, plus stable.', held: 'Carbocation tertiaire, mais affaibli par l’atome électronégatif voisin.', bad: 'La charge touche le groupe attracteur : très défavorable.', fourth: 'Quatrième forme : le doublet du groupe stabilise.' } as const;
/** Électrophiles usuels, avec le groupe posé, la réaction et le nom du produit. */
const PRODUCTS = [['NO2', 'NO2', 'Nitration', 'Produit nitré'], ['Br', null, 'Bromation', 'Produit bromé'], ['COCH3', 'Ac', 'Acylation', 'Produit acylé'], ['CH3', 'Me', 'Alkylation', 'Produit méthylé']] as const satisfies readonly (readonly [string, string | null, string, string])[];

export const areneStudy = new Study();
const ringAt = signal(0);
const chosen = signal<number | null>(null);
/** Montre δ+ et δ− ; même bouton pour l'addition sur C=O. */
export const showCharges = signal(false);
const bromine = (m: Molecule, atom: number): Molecule => attachTree(m, atom, ['Br', 1, 0])[0];

export function Arenes() {
  const m = areneStudy.molecule.value;
  const all = useMemo(() => arenes(m), [m]);
  const list = all.filter((a) => a.spots.length);
  const a = list[Math.min(ringAt.value, list.length - 1)];
  if (!a) return (
    <Suggest title="Où réagit ce noyau ?" examples={EXAMPLES} study={areneStudy}
      text={all.length ? 'Toutes les places de ce noyau sont prises. Essaie un autre dérivé du benzène.' : 'Dessine un dérivé du benzène : l’outil montre où ira le prochain groupe lors d’une substitution électrophile, et pourquoi.'} />
  );
  const spot = a.spots.find((s) => s.k === chosen.value) ?? a.spots.find((s) => s.verdict === 'major') ?? a.spots[0];
  const g = graphOf(m);
  const name = (x: Group) => condensedGroup(g, x.atom, a.ring[x.spot]);
  const symmetric = !a.groups.length;
  const charges = showCharges.value && !symmetric ? partialCharges(m, a) : null;
  return (
    <div class="bench2">
      <div class="pane">
        <h2>{tr('Noyau étudié')}{list.length > 1 && <button class="link" onClick={() => { ringAt.value = (ringAt.value + 1) % list.length; chosen.value = null; }}>{tr('Noyau suivant')}</button>}</h2>
        <MiniMol molecule={m} label={tr('Choisis une place du noyau')} deltas={charges?.signs} tints={new Map(a.spots.map((s) => [s.atom, `spot-${s.verdict}${s === spot ? ' spot-on' : ''}`]))} picks={a.spots.map((s) => s.atom)} onPick={(i) => { chosen.value = a.spots.find((s) => s.atom === i)!.k; }} atomName={(i) => { const s = a.spots.find((x) => x.atom === i)!; return `${tr('Place {n}', { n: s.k + 1 })}${colon()}${tr(VERDICTS[s.verdict])}${charges?.signs.has(i) ? `, ${charges.signs.get(i)}` : ''}`; }} />
        <StudyBar study={areneStudy} />
        <ul class="legend-spots">{(['major', 'minor', 'poor'] as const).filter((v) => a.spots.some((s) => s.verdict === v)).map((v) => <li key={v}><i class={`dot-${v}`} />{tr(VERDICTS[v])}</li>)}</ul>
        {a.groups.length > 0 && <ul class="facts">{a.groups.map((x) => <li key={x.spot}><b><Fx text={name(x)} /></b> {x.family === 'unknown' ? tr('groupe non classé, laissé de côté') : tr('{effet}, oriente en {place}', { effet: tr(EFFECTS[TRAITS[x.family].effect]), place: tr(AIMS[TRAITS[x.family].directs!]) })}</li>)}</ul>}
        {!symmetric && <ChargesSwitch />}
        {charges && <p class="muted">{tr(charges.signs.size ? 'L’électrophile, E⁺ ou pôle δ+ d’un réactif, va vers un carbone δ−. Un attracteur laisse les carbones ortho et para δ+ : le méta est seulement moins appauvri.' : charges.mixed ? 'Les groupes ont des effets opposés : aucun signe sûr.' : 'Pas d’effet mésomère à montrer sur ce noyau.')}{charges.signs.size > 0 && charges.mixed && ` ${tr('Sans signe : deux effets opposés s’y ajoutent.')}`}</p>}
        {a.groups.some((x) => x.family === 'halide' || x.family === 'benzylic') && <p class="muted small-note"><SourceLink of="areneGroups" />, <a href={SOURCES.areneRates[1]} target="_blank" rel="noopener noreferrer">{tr(SOURCES.areneRates[0])}</a></p>}
      </div>
      <div class="pane">
        <h2>{symmetric ? tr('Les six places se valent') : headline(a, name)}</h2>
        {a.mixture && <p>{tr('Deux groupes de force voisine envoient à des places différentes : attends-toi à un mélange.')}</p>}
        {!a.agree && !a.mixture && a.leaders.length > 0 && <p>{tr('Les groupes se contredisent : le plus activant l’emporte.')}</p>}
        {a.fused && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Noyau accolé à un autre cycle : ces règles sont faites pour le benzène seul. Sur le naphtalène, la place α réagit d’abord.')}</p>}
        {a.poor && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Noyau appauvri : réaction lente, et celle de Friedel-Crafts échoue si l’attracteur est fort.')}</p>}
        {a.groups.some((x) => x.basic) && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Une amine se protone en milieu acide et devient alors méta-directrice ; elle bloque aussi AlCl₃. On la protège souvent en amide.')}</p>}
        {!symmetric && (
          <section class="reading">
            <h3><i class={`dot-${spot.verdict}`} />{tr(VERDICTS[spot.verdict])}</h3>
            <p>{tr(REASONS[spot.reason])}</p>
            <div class="forms">
              {wheland(m, a, spot.k, bromine).map((w, i) => { const sign = charges && neighbourSign(m, a, w); return (
                <figure key={i} class={`form-${w.note}`}><MiniMol molecule={w.molecule} deltas={sign ? new Map([sign]) : undefined} label={tr('Forme {n} du complexe σ', { n: i + 1 })} />{NOTES[w.note] && <figcaption>{tr(NOTES[w.note]!)}</figcaption>}</figure>
              ); })}
            </div>
            <p class="muted">{tr('Complexe de Wheland pour cette place, avec Br comme exemple d’électrophile. Touche une autre pastille pour comparer.')}</p>
          </section>
        )}
        <div class="row"><span class="muted">{tr('Faire réagir cette place')}</span>{PRODUCTS.map(([label, key, what, product]) => <button key={label} class="chip" title={tr(what)} onClick={() => { const id = m.atoms[spot.atom].id; chosen.value = null; areneStudy.go(key ? attachGroup(m, id, key) : bromine(m, id), tr(product)); requestAnimationFrame(() => document.querySelector('.bench2 .mini')?.scrollIntoView({ block: 'nearest' })); }}><Fx text={label} /></button>)}</div>
      </div>
    </div>
  );
}

function headline(a: Arene, name: (x: Group) => string) {
  const lead = a.leaders[0];
  if (!lead) return tr('Aucun groupe classé sur ce noyau');
  const names = [...new Set(a.leaders.map(name))];
  return <>{names.map((n, i) => <span key={n}>{i > 0 && ', '}<Fx text={n} /></span>)} {tr(names.length > 1 ? 'commandent : {place}' : 'commande : {place}', { place: tr(AIMS[TRAITS[lead.family].directs!]) })}</>;
}

export const ChargesSwitch = () => <label class="switch"><input type="checkbox" role="switch" checked={showCharges.value} onChange={(e) => (showCharges.value = e.currentTarget.checked)} /><span>{tr('Charges partielles')}<small> δ+, δ−</small></span></label>;
