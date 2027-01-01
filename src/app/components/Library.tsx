// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useComputed, useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import raw from '../../data/exemples.json';
import { type Card, search, typedFormulas } from '../../core/library';
import { type Formula, type Molecule, parseMolecule } from '../../core/molecule';
import { buildScene, DARK, LABEL_FONT, LIGHT } from '../../draw/scene';
import { lang, num, tr } from '../i18n';
import { written } from '../../core/generic';
import { dark, library, loadLibrary, openOnce, panel, searchFocus, tab } from '../state';
import { shapeNodes } from './Canvas';
import { Chem } from './Chem';
import { Icon } from './Icon';

const EXAMPLES = raw.map((e) => ({ name: e.name, why: e.why, molecule: parseMolecule(e.molecule) }));

function Thumb({ molecule }: { molecule: Molecule }) {
  const palette = dark.value ? DARK : LIGHT;
  const scene = useMemo(() => buildScene(molecule, { color: palette, terminal: false, mode: 'skeletal' }), [molecule, palette]);
  // Les petites molécules gardent une taille raisonnable au lieu de remplir la vignette.
  const [w, h] = [Math.max(scene.box.w + 12, 150), Math.max(scene.box.h + 12, 90)];
  const [x, y] = [scene.box.x + scene.box.w / 2 - w / 2, scene.box.y + scene.box.h / 2 - h / 2];
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} font-family={LABEL_FONT} aria-hidden="true">
      <g class="ink" stroke-width={scene.line}>{shapeNodes(scene)}</g>
    </svg>
  );
}

export const cardName = (c: Card) => (lang.value === 'fr' ? c.name : c.english);

/** Au bout de la case de recherche : la formule comprise, avec ses vrais indices. */
export function Typed({ q }: { q: string }) {
  const list = typedFormulas(library.value, q);
  return list.length ? <span class="typed" aria-hidden="true">{list.map((r, i) => <span key={r.text}>{i > 0 && <i>{tr('ou')}</i>}<Chem text={r.text} /></span>)}</span> : null;
}

export function FormulaText({ f }: { f: Formula }) {
  return (
    <>
      {f.parts.map((p) => (
        <span key={`${p.el}${p.isotope}`}>{p.isotope > 0 && <sup>{p.isotope}</sup>}{written(p.el)}{p.count > 1 && <sub>{p.count}</sub>}</span>
      ))}
      {f.charge !== 0 && <sup>{Math.abs(f.charge) > 1 ? Math.abs(f.charge) : ''}{f.charge > 0 ? '+' : '−'}</sup>}
    </>
  );
}

function open(molecule: Molecule, name: string): void {
  openOnce(molecule, name);
  panel.value = 'why';
  tab.value = 'draw';
}

function Row({ card }: { card: Card }) {
  const other = lang.value === 'fr' ? card.aliases[0] : undefined;
  return (
    <li>
      <button onClick={() => open(card.molecule, cardName(card))}>
        <Thumb molecule={card.molecule} />
        <span><strong>{cardName(card)}</strong>{other && <small>{other}</small>}<small><FormulaText f={card.formula} />, {num(card.formula.mass, 2)} g/mol</small></span>
      </button>
    </li>
  );
}

export function Library() {
  const query = useSignal('');
  const category = useSignal<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { void loadLibrary(); }, []);
  useEffect(() => { if (searchFocus.value) input.current?.focus(); }, [searchFocus.value]);
  const results = useComputed(() => search(library.value, query.value));
  const categories = useComputed(() => {
    const count = new Map<string, number>();
    for (const c of library.value) count.set(c.category, (count.get(c.category) ?? 0) + 1);
    return [...count];
  });
  const q = query.value.trim();
  const inside = category.value ? library.value.filter((c) => c.category === category.value) : [];
  useEffect(() => list.current?.scrollTo(0, 0), [q, category.value]);
  return (
    <section class="library" aria-label={tr('Bibliothèque')}>
      <div class="search">
        <input
          ref={input} type="search" value={query.value} placeholder={tr('Nom, formule ou numéro CAS')} aria-label={tr('Chercher une molécule')} spellcheck={false} autocomplete="off" maxLength={100}
          onInput={(e) => (query.value = e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.value[0]) open(results.value[0].molecule, cardName(results.value[0]));
            if (e.key === 'Escape') { query.value = ''; e.currentTarget.blur(); }
          }}
        />
        <Typed q={query.value} />
      </div>
      <div class="scroll" ref={list}>
        {q ? (
          <>
            <p class="muted" role="status">
              {results.value.length === 0 ? tr('Aucune fiche. Tu peux dessiner la molécule ou coller son SMILES.')
                : results.value.length === 1 ? tr('1 fiche') : tr('{n} fiches', { n: results.value.length === 60 ? '60+' : results.value.length })}
            </p>
            <ul class="examples">{results.value.map((c) => <Row key={c.identity} card={c} />)}</ul>
          </>
        ) : category.value ? (
          <>
            <button class="back" onClick={() => (category.value = null)}><Icon name="chevron-down" size={16} />{tr('Toutes les familles')}</button>
            <h2>{tr(category.value)}</h2>
            <ul class="examples">{inside.map((c) => <Row key={c.identity} card={c} />)}</ul>
          </>
        ) : (
          <>
            <h2>{tr('Pour commencer')}</h2>
            <ul class="examples">
              {EXAMPLES.map((e) => (
                <li key={e.name}>
                  <button onClick={() => open(e.molecule, tr(e.name))}><Thumb molecule={e.molecule} /><span><strong>{tr(e.name)}</strong><small>{tr(e.why)}</small></span></button>
                </li>
              ))}
            </ul>
            <h2>{tr('Familles')}</h2>
            <ul class="families">
              {categories.value.map(([c, n]) => <li key={c}><button onClick={() => (category.value = c)}>{tr(c)}<span>{n}</span></button></li>)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
