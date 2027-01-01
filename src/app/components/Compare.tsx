// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { computed, effect, signal, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { assignCip } from '../../core/cip';
import { mirrored, type Relation, sameMolecule } from '../../core/compare';
import { search } from '../../core/library';
import { graphOf, type Molecule } from '../../core/molecule';
import { invertCentre } from '../../core/projection';
import { smilesError } from '../../core/smiles';
import type { Ops } from '../../worker/protocol';
import { tr, trMessage } from '../i18n';
import { chemWorker, cipWorker, library, loadLibrary, mol, notify, openMolecules, title } from '../state';
import { Icon } from './Icon';
import { cardName, FormulaText, Typed } from './Library';
import { MiniMol } from './MiniMol';

interface Side {
  readonly molecule: Molecule;
  readonly name: string;
  /** Molécule de départ de cette case : tant qu'on ne l'a pas retrouvée, le nom dit « modifiée ». */
  readonly base: Molecule;
  /** Case partie du dessin ou du miroir de A : elle s'y relie de nouveau dès qu'elle lui redevient identique. */
  readonly from?: 'drawing' | 'mirror';
}
/** B suit le miroir de A. `drawing` garde le dessin que l'on vient de retoucher, tant que A est `of`. */
interface Mirror { readonly of: Molecule | null; readonly drawing: Molecule | null }
const MIRROR: Mirror = { of: null, drawing: null };
const isMirror = (b: Side | Mirror | null): b is Mirror => b !== null && 'of' in b;
/** `drawing` : A suit le dessin en cours. `null` : case vidée. */
const START = { a: 'drawing', b: null } as const;
const slots = signal<{ readonly a: Side | 'drawing' | null; readonly b: Side | Mirror | null }>(START);
/** Nom d'une case, avec « modifié » tant que la molécule n'est plus celle de départ. */
const nameOf = (s: Side): string => (sameMolecule(s.molecule, s.base) ? s.name : s.from === 'mirror' ? tr('Miroir de A, modifié') : tr(s.from ? '{name}, modifié' : '{name}, modifiée', { name: s.name }));
const left = computed((): Side | null => {
  const { a } = slots.value;
  return a === 'drawing' ? (mol.value.atoms.length ? { molecule: mol.value, name: title.value, base: mol.value } : null) : a && { ...a, name: nameOf(a) };
});
const right = computed((): Side | null => {
  const { b } = slots.value;
  if (!isMirror(b)) return b && { ...b, name: nameOf(b) };
  const a = left.value?.molecule;
  if (!a) return null;
  const molecule = b.drawing && b.of === a ? b.drawing : mirrored(a);
  return { molecule, name: tr('Miroir de A'), base: molecule };
});
/** Inverse un centre d'une case. Si l'on retrouve ainsi le dessin, ou le miroir de A, la case s'y relie. */
function turn(which: 'a' | 'b', focus: number): void {
  const side = (which === 'a' ? left : right).value!;
  const raw = slots.value[which];
  const molecule = invertCentre(side.molecule, focus);
  if (which === 'a') {
    const from = raw === 'drawing' ? { name: title.value, base: mol.value, from: 'drawing' as const } : (raw as Side);
    slots.value = { ...slots.value, a: from.from === 'drawing' && sameMolecule(molecule, mol.value) ? 'drawing' : { ...from, molecule } };
  } else slots.value = { ...slots.value, b: { ...(isMirror(raw as Side) ? { name: side.name, base: side.molecule, from: 'mirror' as const } : (raw as Side)), molecule } };
}
/** Après chaque changement de A ou de B, un miroir retouché est comparé au vrai miroir de A. */
effect(() => {
  const { b } = slots.value;
  const a = left.value?.molecule;
  if (!a || !b || isMirror(b) || b.from !== 'mirror') return;
  if (sameMolecule(b.molecule, mirrored(a))) slots.value = { ...slots.peek(), b: { of: a, drawing: b.molecule } };
});

const RELATIONS: Readonly<Record<Relation, readonly [string, string]>> = {
  different: ['Molécules différentes', 'Leurs formules brutes ne sont pas les mêmes.'],
  constitutional: ['Isomères de constitution', 'Même formule brute, mais les atomes ne sont pas reliés de la même façon.'],
  identical: ['Même molécule', 'Les deux dessins se superposent dans l’espace. S’ils diffèrent, ce n’est que par la mise en page ou la conformation.'],
  enantiomers: ['Énantiomères', 'Chaque élément stéréogénique est inversé : les deux molécules sont images l’une de l’autre dans un miroir, sans être superposables.'],
  diastereomers: ['Diastéréomères', 'Mêmes liaisons, mais une partie seulement des éléments stéréogéniques change : elles ne sont pas images dans un miroir.'],
  undetermined: ['Impossible de conclure', 'Mêmes liaisons, mais un relief « ? » n’est pas dessiné : fixe-le pour connaître la relation.'],
};
const CHIRALITY = { chiral: 'Chirale', achiral: 'Achirale', meso: 'Méso : achirale malgré ses centres' } as const;

export function Compare() {
  const result = useSignal<Ops['compare']['out'] | string | null>(null);
  const hover = useSignal<number | null>(null);
  const [a, b] = [left.value, right.value];
  useSignalEffect(() => {
    const [x, y] = [left.value?.molecule, right.value?.molecule];
    result.value = null;
    if (!x?.atoms.length || !y?.atoms.length) return;
    const still = () => left.peek()?.molecule === x && right.peek()?.molecule === y;
    cipWorker.call('compare', [x, y]).then((r) => { if (still()) result.value = r; }, (e: Error) => { if (still()) result.value = e.message; });
  });
  const r = typeof result.value === 'object' ? result.value : null;
  const pair = hover.value === null ? null : r?.verdict.pairs[hover.value];
  const mark = (s: Side, ids?: readonly number[]) => new Set((ids ?? []).map((id) => graphOf(s.molecule).atomIndex.get(id)!));
  const [name, why] = r ? RELATIONS[r.verdict.relation] : ['', ''];
  return (
    <div class="compare">
      <Slot which="a" side={a} marked={a ? mark(a, pair?.a) : undefined} chirality={r?.chirality[0]} />
      <Slot which="b" side={b} marked={b ? mark(b, pair?.b) : undefined} chirality={r?.chirality[1]} />
      <div class="pane outcome" role="status">
        {typeof result.value === 'string' && <p class="warn">{trMessage(result.value)}</p>}
        {!r && typeof result.value !== 'string' && <p class="muted">{tr(!a ? 'Dessine ou choisis la première molécule.' : !b ? 'Choisis la seconde molécule pour connaître leur relation.' : 'Comparaison en cours…')}</p>}
        {slots.value !== START && <button class="secondary reset" onClick={() => (slots.value = START)}><Icon name="rotate-ccw" size={16} />{tr('Tout remettre à zéro')}</button>}
        {r && (
          <>
            <h2 class={`relation ${r.verdict.relation}`}>{tr(name)}</h2>
            <p>{tr(why)}</p>
            {r.verdict.pairs.length > 0 && (
              <table>
                <thead><tr><th>{tr('Élément')}</th><th>A</th><th>B</th><th>{tr('Arrangement')}</th></tr></thead>
                <tbody>
                  {r.verdict.pairs.map((p, i) => (
                    <tr key={i} onPointerEnter={() => (hover.value = i)} onPointerLeave={() => (hover.value = null)}>
                      <td>{p.kind === 'TH' ? tr('Centre') : p.kind === 'AX' ? tr('Axe') : tr('Double liaison')}</td>
                      <td><b class={`tag-${p.descriptorA}`}>{p.descriptorA}</b></td><td><b class={`tag-${p.descriptorB}`}>{p.descriptorB}</b></td>
                      <td>{p.same ? tr('identique') : tr('inversé')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {r.verdict.pairs.some((p) => p.same !== (p.descriptorA === p.descriptorB)) && <p class="muted">{tr('Un descripteur peut changer alors que l’arrangement est conservé, ou l’inverse : il dépend aussi des priorités autour du centre.')}</p>}
          </>
        )}
      </div>
    </div>
  );
}

function Slot({ which, side, marked, chirality }: { which: 'a' | 'b'; side: Side | null; marked?: ReadonlySet<number>; chirality?: keyof typeof CHIRALITY | null }) {
  const q = useSignal('');
  useEffect(() => { void loadLibrary(); }, []);
  const put = (s: Omit<Side, 'base'> | 'drawing' | Mirror | null) => { slots.value = { ...slots.value, [which]: s && typeof s === 'object' && 'molecule' in s ? { ...s, base: s.molecule } : s }; q.value = ''; };
  const linked = which === 'b' && isMirror(slots.value.b);
  const filled = slots.value[which] !== null && (side !== null || linked);
  // Un SMILES valide, comme « CCO », n'est pas une formule en cours de frappe.
  const found = q.value.trim() ? search(library.value, q.value, 6, smilesError(q.value.trim()) === null) : [];
  const paste = async () => {
    const text = q.value.trim();
    if (smilesError(text)) { notify('Ni une fiche de la bibliothèque, ni un SMILES lisible', 'error'); return; }
    try { put({ molecule: await chemWorker.call('fromSmiles', text), name: text.slice(0, 40) }); } catch (e) { notify((e as Error).message, 'error'); }
  };
  const tabs = openMolecules.value.filter((t) => t.molecule !== side?.molecule);
  const labels = side ? assignCip(side.molecule).labels : [];
  return (
    <section class="pane slot" aria-label={tr('Molécule {x}', { x: which.toUpperCase() })}>
      <h2><span class="letter">{which.toUpperCase()}</span>{side ? side.name : tr(linked ? 'Miroir de A' : which === 'a' ? 'Première molécule' : 'Seconde molécule')}
        {filled && <button class="tool clear" title={tr('Vider cette case')} aria-label={tr('Vider la case {x}', { x: which.toUpperCase() })} onClick={() => put(null)}><Icon name="x" size={17} /></button>}
      </h2>
      {linked && <p class="muted">{tr(side ? 'Liée à A : elle change avec elle.' : 'Liée à A, qui est vide.')}</p>}
      {side && chirality && <p class="muted">{tr(CHIRALITY[chirality])}</p>}
      {side && (
        <MiniMol
          molecule={side.molecule} label={side.name} labels={labels} marked={marked}
          onLabel={(l) => { if (l.unit.kind === 'TH') turn(which, l.unit.focus); }}
        />
      )}
      {side && labels.some((l) => l.unit.kind === 'TH') && <p class="muted">{tr(linked ? 'Touche R ou S pour inverser ce centre : B ne suivra plus A, jusqu’à redevenir son miroir.' : 'Touche R ou S pour inverser ce centre, ici seulement.')}</p>}
      <div class="combo">
        <Icon name="search" size={17} />
        <input type="text" value={q.value} placeholder={tr('Nom, formule, CAS ou SMILES')} aria-label={tr('Choisir la molécule {x}', { x: which.toUpperCase() })} spellcheck={false} autocomplete="off" maxLength={2000}
          onInput={(e) => (q.value = e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { if (found[0]) put({ molecule: found[0].molecule, name: cardName(found[0]) }); else void paste(); } if (e.key === 'Escape') q.value = ''; }} />
        {found.length > 0 && <Typed q={q.value} />}
        {found.length > 0 && <ul>{found.map((c) => <li key={c.identity} onPointerDown={(e) => { e.preventDefault(); put({ molecule: c.molecule, name: cardName(c) }); }}><strong>{cardName(c)}</strong><small><FormulaText f={c.formula} /></small></li>)}</ul>}
      </div>
      <div class="actions">
        {which === 'b' && !linked && left.value && <button class="secondary" onClick={() => put(MIRROR)}><Icon name="flip-horizontal-2" size={16} />{tr('Miroir de A')}</button>}
        {which === 'a' && slots.value.a !== 'drawing' && <button class="secondary" onClick={() => put('drawing')}>{tr('Mon dessin')}</button>}
        {tabs.slice(0, 6).map((t) => <button key={t.id} class="secondary" onClick={() => put({ molecule: t.molecule, name: t.name })}>{t.name}</button>)}
      </div>
    </section>
  );
}
