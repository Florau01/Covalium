// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, computed, signal, useComputed } from '@preact/signals';
import { align, activity, CARBONYL_SHAPES, displacements, orbitalCharacters, orbits, type Part, planeNormal, productOf, reduce, salcs, stretches, totallySymmetric, vibrations } from '../../core/represent';
import { type Shape3D, SHAPES } from '../../core/shapes';
import { length, v3 } from '../../core/space';
import { findSymmetry, GROUPS, groupNamed, type Irrep, type PointGroup, RARE_GROUPS } from '../../core/symmetry';
import { colon, num, tr } from '../i18n';
import { mol, model, title } from '../state';
import { Stage, type Scene3D } from './Stage';
import { basis, chiText, exact, Fn, framePlanes, GroupName, IrrepName, Label, PlaneChips, pose, showStage, waiting } from './Symmetry';

const FINITE = [...GROUPS, ...RARE_GROUPS].filter((g) => !g.linear);
/** Somme de représentations : 2A1 + E. */
const Sum = ({ parts }: { parts: readonly Part[] }) => <span class="irreps">{parts.length === 0 && '0'}{parts.map((p, i) => <span key={p.irrep.name}>{i > 0 && ' + '}{p.n > 1 && p.n}<IrrepName name={p.irrep.name} /></span>)}</span>;
const Head = ({ g }: { g: PointGroup }) => <thead><tr><th><GroupName name={g.name} /></th>{g.classes.map((c) => <th key={c.label}><Label text={c.label} /></th>)}</tr></thead>;

// ---------------------------------------------------------------- réduire et combiner

const chosen = signal('C3v');
/** Caractères saisis, sous leur forme écrite. */
const typed = signal<readonly string[]>(['3', '0', '1']);
const factors = signal<readonly string[]>(['E', 'E']);
const value = (s: string): number | null => {
  const t = s.trim().replace(/−/g, '-').replace(',', '.').replace(/\s/g, '');
  if (!/^[+-]?\d{1,3}(\.\d{1,6})?$/.test(t)) return null;
  return Number(t);
};
const groupMenu = (value: string, pick: (name: string) => void) => <label class="field"><span>{tr('Groupe ponctuel')}</span><select value={value} onChange={(e) => pick(e.currentTarget.value)}>{FINITE.map((g) => <option key={g.name}>{g.name}</option>)}</select></label>;

export function Reduce() {
  const g = groupNamed(chosen.value)!;
  const chi = typed.value.map(value);
  const full = chi.length === g.classes.length && chi.every((x) => x !== null);
  const result = full ? reduce(g, chi as number[]) : null;
  const change = (name: string) => { const n = groupNamed(name)!; batch(() => { chosen.value = name; typed.value = n.classes.map((_, k) => exact(n.irreps.reduce((s, r) => s + r.chi[k], 0))); factors.value = [n.irreps.at(-1)!.name, n.irreps.at(-1)!.name]; }); };
  const rows = factors.value.map((n) => g.irreps.find((r) => r.name === n)).filter((r): r is Irrep => !!r);
  const chiProduct = productOf(rows);
  const product = reduce(g, chiProduct).parts;
  const allowed = !!product?.some((p) => p.irrep === totallySymmetric(g));
  return (
    <div class="bench2 reps">
      <div class="pane">
        <h2>{tr('Réduire une représentation')}</h2>
        {groupMenu(g.name, change)}
        <div class="wide-scroll" tabIndex={0} role="region" aria-label={tr('Table de caractères')}><table class="chars"><Head g={g} /><tbody>
          {g.irreps.map((r, i) => <tr key={r.name} class={result?.parts?.some((p) => p.irrep === r) ? 'on' : ''}><th><IrrepName name={r.name} /></th>{r.chi.map((_, k) => <td key={k}>{chiText(g, i, k)}</td>)}</tr>)}
          <tr class="entry"><th>Γ</th>{g.classes.map((c, k) => <td key={k}><input inputMode="text" maxLength={8} aria-label={tr('Caractère pour {c}', { c: c.label })} value={typed.value[k] ?? ''} aria-invalid={chi[k] === null} onFocus={(e) => e.currentTarget.select()} onInput={(e) => { const v = e.currentTarget.value; typed.value = g.classes.map((_, j) => (j === k ? v : typed.value[j] ?? '0')); }} /></td>)}</tr>
        </tbody></table></div>
        <div role="status">
          {!result ? <p class="muted">{tr('Écris un nombre dans chaque case de la ligne Γ.')}</p> : result.parts ? <p class="gamma">Γ = <Sum parts={result.parts} /></p> : <p class="warn">{tr('Ce n’est pas une représentation de ce groupe : les coefficients ne sont pas tous entiers et positifs. Vérifie tes caractères.')}</p>}
          {result && <details><summary>{tr('Voir le calcul')}</summary><p class="muted">a = (1/{g.order}) Σ n·χ<sub>i</sub>·χ<sub>Γ</sub></p><ul class="facts sums">{g.irreps.map((r, i) => <li key={r.name}><IrrepName name={r.name} />{colon()}({g.classes.map((c, k) => `${k ? ' + ' : ''}${c.count}·${wrap(r.chi[k])}·${wrap(chi[k]!)}`).join('')}) / {g.order * (r.pair ? 2 : 1)} = <b>{exact(result.raw[i])}</b></li>)}</ul>{g.irreps.some((r) => r.pair) && <p class="muted">{tr('Une paire de représentations conjuguées est comptée d’un bloc : on divise par le double de l’ordre.')}</p>}</details>}
        </div>
      </div>
      <div class="pane">
        <h2>{tr('Produit direct')}</h2>
        <div class="field-line products">
          {factors.value.map((n, i) => <span key={i}>{i > 0 && '⊗ '}<select aria-label={tr('Facteur {n}', { n: i + 1 })} value={n} onChange={(e) => { const v = e.currentTarget.value; factors.value = factors.value.map((x, j) => (j === i ? v : x)); }}>{g.irreps.map((r) => <option key={r.name}>{r.name}</option>)}</select></span>)}
          {factors.value.length < 3 ? <button class="link" onClick={() => (factors.value = [...factors.value, g.irreps[0].name])}>{tr('Ajouter un facteur')}</button> : <button class="link" onClick={() => (factors.value = factors.value.slice(0, 2))}>{tr('Retirer le troisième')}</button>}
        </div>
        <div class="wide-scroll" tabIndex={0} role="region" aria-label={tr('Table de caractères')}><table class="chars"><Head g={g} /><tbody>{rows.map((r, i) => <tr key={i}><th><IrrepName name={r.name} /></th>{r.chi.map((x, k) => <td key={k}>{exact(x)}</td>)}</tr>)}<tr class="on"><th>{tr('produit')}</th>{chiProduct.map((x, k) => <td key={k}>{exact(x)}</td>)}</tr></tbody></table></div>
        <div role="status">
          {product && <p class="gamma">{rows.map((r, i) => <span key={i}>{i > 0 && ' ⊗ '}<IrrepName name={r.name} /></span>)} = <Sum parts={product} /></p>}
          <p>{allowed ? tr('Contient la représentation totalement symétrique : l’intégrale peut être non nulle.') : tr('Ne contient pas la représentation totalement symétrique : l’intégrale est nulle par symétrie.')}</p>
        </div>
        <details><summary>{tr('À quoi ça sert')}</summary><ul class="facts"><li>{tr('Recouvrement ⟨φa|φb⟩ : deux facteurs. Il n’est permis que si φa et φb ont la même symétrie.')}</li><li>{tr('Règle de sélection ⟨φa|A|φb⟩ : trois facteurs, avec au milieu l’opérateur. Pour une transition dipolaire, il se transforme comme x, y ou z.')}</li></ul></details>
      </div>
    </div>
  );
}
const wrap = (x: number) => (x < -1e-9 ? `(${exact(x)})` : exact(x));

// ---------------------------------------------------------------- vibrations et orbitales adaptées

const ALL: readonly Shape3D[] = [...SHAPES, ...CARBONYL_SHAPES];
const target = signal<number | 'drawing'>(ALL.findIndex((s) => s.formula === 'H2O'));
const mode = signal<'vib' | 'stretch' | 'orbital'>('vib');
const family = signal(0);
const row = signal(0);
const TOL = 0.2;
interface Study { readonly name: string; readonly g: PointGroup; readonly atoms: Shape3D['atoms']; readonly bonds: Shape3D['bonds']; readonly key: unknown }
const study = computed((): Study | string | null => {
  const make = (name: string, atoms: Shape3D['atoms'], bonds: Shape3D['bonds'], tol: number, key: unknown): Study | string => {
    const f = findSymmetry(atoms, tol);
    const g = groupNamed(f.group);
    const posed = g && align(atoms, g, tol);
    return g && posed ? { name, g, atoms: posed, bonds, key } : f.group;
  };
  if (target.value !== 'drawing') { const s = ALL[target.value]; return make(s.name, s.atoms, s.bonds, 0.1, s); }
  const m = model.value;
  return m.state === 'ok' && m.mol === mol.value && m.value.atoms.length <= 60 ? make('', m.value.atoms, m.value.bonds, TOL, m.value) : null;
});
/** Ordre d'écriture d'une liaison : le métal ou l'atome central, le carbone, les autres, puis H. */
const rank = (el: string) => (el === 'H' ? 3 : el === 'C' ? 1 : /^(N|O|F|P|S|Cl|Br|I)$/.test(el) ? 2 : 0);
/** Familles de liaisons équivalentes ou d'atomes équivalents, avec leur nom. */
interface Family { readonly name: string; readonly bonds?: readonly (readonly [number, number])[]; readonly set?: readonly number[]; readonly kind?: 'sigma' | 'pi' }
const families = computed((): Family[] => {
  const s = study.value;
  if (!s || typeof s === 'string' || mode.value === 'vib') return [];
  if (mode.value === 'stretch') {
    const by = new Map<string, [number, number][]>();
    for (const b of s.bonds) { const n = [s.atoms[b.a].el, s.atoms[b.b].el].sort((x, y) => rank(x) - rank(y) || (x < y ? -1 : 1)).join('–'); (by.get(n) ?? by.set(n, []).get(n)!).push([b.a, b.b]); }
    return [...by].map(([name, bonds]) => ({ name, bonds })).sort((a, b) => Number(b.name === 'C–O') - Number(a.name === 'C–O'));
  }
  if (s.g.linear) return [];
  const flat = planeNormal(s.atoms);
  const sets = orbits(s.g, s.atoms).filter((o) => o.length > 1);
  const label = (o: number[]) => { const el = s.atoms[o[0]].el; const same = sets.filter((x) => s.atoms[x[0]].el === el); return `${o.length} ${el}${same.length > 1 ? ` (${same.indexOf(o) + 1})` : ''}`; };
  return [...(flat ? sets.filter((o) => s.atoms[o[0]].el !== 'H').map((o) => ({ name: `p⊥, ${label(o)}`, set: o, kind: 'pi' as const })) : []), ...sets.map((o) => ({ name: `σ, ${label(o)}`, set: o, kind: 'sigma' as const }))];
});

function study3d(s: Study): Scene3D {
  const f = families.value[Math.min(family.value, families.value.length - 1)];
  const list = f?.set ? salcs(s.g, s.atoms, f.set, f.kind!).flatMap((x) => x.functions) : [];
  const coefficients = list[Math.min(row.value, list.length - 1)];
  const size = Math.max(1.4, ...s.atoms.map(length)) + 0.6;
  const marked = new Set(f?.bonds ? f.bonds.flat() : []);
  return {
    model: { atoms: s.atoms.map((a, i) => ({ ...a, id: i })), bonds: s.bonds, energy: null }, key: s.key, radius: size, marked,
    tags: f?.set && coefficients ? f.set.flatMap((a, i) => (coefficients[i] ? [{ atom: a, text: signedExact(coefficients[i]), cls: `atom-number big ${coefficients[i] > 0 ? 'plus' : 'minus'}` }] : [])) : [],
    decor: { size, axes: [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)].map((dir) => ({ dir, color: '#8a9aa1', thin: true })), planes: framePlanes({ x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1) }), labels: (['x', 'y', 'z'] as const).map((n) => ({ text: n, at: { x: n === 'x' ? size : 0, y: n === 'y' ? size : 0, z: n === 'z' ? size : 0 } })) },
  };
}
const signedExact = (x: number) => { const t = exact(x); return x > 0 ? `+${t}` : t; };

function Modes({ g, modes, stretch }: { g: PointGroup; modes: readonly Part[]; stretch: boolean }) {
  const { ir, raman } = activity(g);
  const fn = basis(g);
  const bands = modes.filter((p) => ir.has(p.irrep)).reduce((s, p) => s + p.n, 0);
  const lines = modes.filter((p) => raman.has(p.irrep)).reduce((s, p) => s + p.n, 0);
  const centre = g.classes.some((c) => c.label === 'i');
  return (
    <>
      <table class="delta"><thead><tr><th>{tr('Mode')}</th><th>{tr('IR')}</th><th>Raman</th><th>{tr('fonctions')}</th></tr></thead><tbody>
        {modes.map((p) => <tr key={p.irrep.name}><th>{p.n > 1 && p.n} <IrrepName name={p.irrep.name} /></th><td class={ir.has(p.irrep) ? 'moves' : ''}>{ir.has(p.irrep) ? tr('actif') : '–'}</td><td class={raman.has(p.irrep) ? 'moves' : ''}>{raman.has(p.irrep) ? tr('actif') : '–'}</td><td class="fn"><Fn list={[...fn.get(p.irrep.name)!.linear.filter((x) => !x.includes('R')), ...fn.get(p.irrep.name)!.quadratic]} /></td></tr>)}
      </tbody></table>
      <p>{stretch ? tr('Bandes d’élongation attendues : {i} en IR, {r} en Raman.', { i: bands, r: lines }) : tr('Fréquences fondamentales attendues : {i} en IR, {r} en Raman.', { i: bands, r: lines })}</p>
      {centre && <p class="muted">{tr('Il y a un centre d’inversion : aucun mode n’est actif à la fois en IR et en Raman.')}</p>}
    </>
  );
}

const Name = ({ text }: { text: string }) => <>{text.split(/(?<=[A-Z)])(\d)/).map((t, k) => (k % 2 ? <sub key={k}>{t}</sub> : t))}</>;
export function Vibrations() {
  const s = study.value;
  const pick = (i: number | 'drawing') => { batch(() => { target.value = i; family.value = 0; row.value = 0; if (typeof i === 'number' && i >= SHAPES.length) mode.value = 'stretch'; }); showStage(); };
  const scene = useComputed((): Scene3D | null => (study.value && typeof study.value !== 'string' ? study3d(study.value) : null));
  const good = s && typeof s !== 'string' ? s : null;
  const list = families.value;
  const f = list[Math.min(family.value, list.length - 1)];
  const item = (x: Shape3D, i: number) => <li key={x.name}><button aria-pressed={target.value === i} onClick={() => pick(i)}><span class="plain"><Name text={tr(x.name)} /></span><span><GroupName name={x.group} /></span></button></li>;
  return (
    <div class="symlab">
      <div class="pane chooser">
        <details open={target.value !== 'drawing' && target.value < SHAPES.length}><summary>{tr('Molécules')}</summary><ul class="families shapes">{SHAPES.map(item)}</ul></details>
        <details open={target.value !== 'drawing' && target.value >= SHAPES.length}><summary>{tr('Carbonyles métalliques')}</summary><ul class="families shapes">{CARBONYL_SHAPES.map((x, i) => item(x, SHAPES.length + i))}</ul></details>
        {mol.value.atoms.length > 0 && <ul class="families shapes"><li><button aria-pressed={target.value === 'drawing'} onClick={() => pick('drawing')}>{tr('Ma molécule dessinée')}</button></li></ul>}
      </div>
      <div class="pane solid3d"><Stage scene={scene} label={tr('Vue 3D')} idle={waiting(target.value === 'drawing')} ready={(v) => pose(v, v3(0, 0, 1), false)} /></div>
      <div class="pane story reps">
        <div class="segments" role="group" aria-label={tr('Étudier')}>{([['vib', 'Vibrations'], ['stretch', 'Élongations'], ['orbital', 'Orbitales']] as const).map(([k, n]) => <button key={k} aria-pressed={mode.value === k} onClick={() => batch(() => { mode.value = k; family.value = 0; row.value = 0; })}>{tr(n)}</button>)}</div>
        {!good ? <p class="muted">{typeof s === 'string' ? tr('Le groupe {g} n’a pas de table ici, ou la géométrie est trop approchée.', { g: s }) : target.value === 'drawing' && model.value.state === 'error' ? waiting(true) : tr('Dessine une molécule d’au plus 60 atomes, ou choisis un exemple.')}</p> : (
          <div role="status">
            <p class="verdict"><strong class="big-group"><GroupName name={good.g.name} /></strong> {target.value === 'drawing' ? title.value : <Name text={tr(good.name)} />}</p>
            {list.length > 0 && <div class="chips" role="group" aria-label={tr('Famille étudiée')}>{list.map((x, i) => <button key={x.name} class="chip" aria-pressed={x === f} onClick={() => batch(() => { family.value = i; row.value = 0; })}>{x.name}</button>)}</div>}
            <Result s={good} f={f} />
            <details><summary>{tr('Plans du repère')}</summary><PlaneChips /></details>
          </div>
        )}
      </div>
    </div>
  );
}
function Result({ s, f }: { s: Study; f: Family | undefined }) {
  const { g, atoms } = s;
  if (mode.value === 'vib') {
    const v = vibrations(g, atoms);
    const n = v.modes.reduce((t, p) => t + p.n * p.irrep.chi[0], 0);
    const c = g.linear ? null : displacements(g, atoms);
    return (
      <>
        {c && <div class="wide-scroll" tabIndex={0} role="region" aria-label={tr('Table de caractères')}><table class="chars"><Head g={g} /><tbody><tr><th class="long">{tr('atomes en place')}</th>{c.fixed.map((x, k) => <td key={k}>{x}</td>)}</tr><tr><th class="long">{tr('par atome')}</th>{c.each.map((x, k) => <td key={k}>{exact(x)}</td>)}</tr><tr class="on"><th>χ(3N)</th>{c.chi.map((x, k) => <td key={k}>{exact(x)}</td>)}</tr></tbody></table></div>}
        <dl class="numbers"><div><dt>Γ(3N)</dt><dd><Sum parts={v.all} /></dd></div><div><dt>− {tr('translations')}</dt><dd><Sum parts={v.moves} /></dd></div><div><dt>− {tr('rotations')}</dt><dd><Sum parts={v.turns} /></dd></div><div><dt>Γ(vib), {n} {tr('modes')}</dt><dd><b><Sum parts={v.modes} /></b></dd></div></dl>
        <Modes g={g} modes={v.modes} stretch={false} />
      </>
    );
  }
  if (!f) return <p class="muted">{g.linear ? tr('Pour une molécule linéaire, seules les vibrations sont traitées ici.') : tr('Aucune famille d’atomes équivalents dans cette molécule.')}</p>;
  if (f.bonds) {
    if (g.linear) return <p class="muted">{tr('Pour une molécule linéaire, seules les vibrations sont traitées ici.')}</p>;
    const c = stretches(g, atoms, f.bonds);
    const { parts } = reduce(g, c.chi);
    return (
      <>
        <div class="wide-scroll" tabIndex={0} role="region" aria-label={tr('Table de caractères')}><table class="chars"><Head g={g} /><tbody><tr class="on"><th class="long">{tr('liaisons en place')}</th>{c.chi.map((x, k) => <td key={k}>{exact(x)}</td>)}</tr></tbody></table></div>
        {parts && <><p class="gamma">Γ({f.name}) = <Sum parts={parts} /></p><Modes g={g} modes={parts} stretch /></>}
        {typeof target.value === 'number' && target.value >= SHAPES.length && <p class="muted">{tr('L est dessiné comme un seul atome. Compter les bandes ν(CO) permet de distinguer cis et trans, fac et mer.')}</p>}
      </>
    );
  }
  const c = orbitalCharacters(g, atoms, f.set!, f.kind!);
  const { parts } = reduce(g, c.chi);
  const list = salcs(g, atoms, f.set!, f.kind!).flatMap((x) => x.functions.map((fn, i) => ({ irrep: x.irrep, fn, i, of: x.functions.length })));
  const at = Math.min(row.value, list.length - 1);
  return (
    <>
      <div class="wide-scroll" tabIndex={0} role="region" aria-label={tr('Table de caractères')}><table class="chars"><Head g={g} /><tbody><tr class="on"><th>χ</th>{c.chi.map((x, k) => <td key={k}>{exact(x)}</td>)}</tr></tbody></table></div>
      {parts && <p class="gamma">Γ = <Sum parts={parts} /></p>}
      <h3>{tr('Combinaisons adaptées à la symétrie')}</h3>
      <div class="salcs" role="group" aria-label={tr('Combinaisons adaptées à la symétrie')}>{list.map((x, i) => <button key={i} class="chip" aria-pressed={i === at} onClick={() => { row.value = i; showStage(); }}><IrrepName name={x.irrep.name} /><span>{x.fn.flatMap((k, j) => (k ? [`${k > 0 ? '+' : '−'}${Math.abs(k) === 1 ? '' : Number.isInteger(k) ? Math.abs(k) : num(Math.abs(k), 2)}φ${sub(j + 1)}`] : [])).join(' ').replace(/^\+/, '')}</span></button>)}</div>
      <p class="muted">{tr('Obtenues par projection. Les coefficients affichés sur la 3D ne sont pas normés ; φ1, φ2… suivent l’ordre des atomes. Des fonctions d’une même représentation peuvent encore se combiner entre elles.')}</p>
    </>
  );
}
const sub = (n: number) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
