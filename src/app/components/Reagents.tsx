// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { remember } from '../spaces';
import { signal, useComputed, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { search, type Card } from '../../core/library';
import { formulaOf, formulaText, graphOf } from '../../core/molecule';
import { parseFormula, usualFormula } from '../../core/formula';
import { balance, imbalance, type Line, MAX_ROWS, newReagent, type Reagent, report, type Role } from '../../core/stoichiometry';
import { lang, percent, tr } from '../i18n';
import { saveFile } from '../platform';
import { known, library, loadLibrary, mol, notify, reagents, symbols, title } from '../state';
import { Icon } from './Icon';
import { Calibration, Electrochemistry, Kinetics, Solutions } from './Lab';
import { cardName } from './Library';
import { SubNav } from './SubNav';

/** Nombre à quatre chiffres significatifs, sans zéros inutiles. */
export function sig(x: number | null, digits = 4): string {
  if (x === null || !Number.isFinite(x)) return '';
  const s = x !== 0 && (Math.abs(x) >= 1e6 || Math.abs(x) < 1e-4) ? x.toExponential(digits - 1).replace(/\.?0+e/, 'e') : String(Number(x.toPrecision(digits)));
  return lang.value === 'fr' ? s.replace('.', ',') : s;
}
const read = (s: string, signed = false): number | null | undefined => {
  const t = s.trim().replace(/[\s\u202f\u00a0]/g, '').replace(',', '.').replace(/−/g, '-');
  // Un potentiel peut être négatif ; une masse ou un volume, jamais.
  if (signed && t.startsWith('-')) { const v = read(t.slice(1)); return t === '-' ? undefined : v && -v; }
  if (!t) return null;
  return /^\d*\.?\d*(e[+-]?\d{1,2})?$/i.test(t) && Number.isFinite(Number(t)) && Number(t) < 1e9 ? Number(t) : undefined;
};

export function NumberField({ label, unit, value, given, onValue, digits = 4, disabled, signed }: { label: string; unit?: string; value: number | null; given?: boolean; digits?: number; disabled?: boolean; signed?: boolean; onValue: (v: number | null) => void }) {
  const draft = useSignal<string | null>(null);
  const bad = draft.value !== null && read(draft.value, signed) === undefined;
  const full = `${tr(label)}${unit ? ` (${unit})` : ''}`;
  return (
    <label class="cell">
      <span>{full}</span>
      <input
        aria-label={full}
        inputMode="decimal" autocomplete="off" class={given === false ? 'derived' : ''} aria-invalid={bad} value={draft.value ?? sig(value, given === false ? digits : 10).replace(/^-/, '−')} disabled={disabled} maxLength={16}
        onFocus={(e) => e.currentTarget.select()}
        onInput={(e) => { draft.value = e.currentTarget.value; const v = read(e.currentTarget.value, signed); if (v !== undefined) onValue(v); }}
        onBlur={() => (draft.value = null)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </label>
  );
}

export const Chem = ({ text }: { text: string }) => {
  // « CH2… » : premier atome d'un groupe qui se referme en cycle.
  if (text.endsWith('…')) return <><Chem text={text.slice(0, -1)} />…</>;
  const c = parseFormula(text);
  if (!c) return <>{text}</>;
  // Les indices suivent un élément ou une parenthèse ; un nombre en tête (·5H₂O) reste sur la ligne.
  const m = /(?:\^(\d*[+-])|([+-]+))$/.exec(text.replace(/−/g, '-'));
  const body = m ? text.slice(0, m.index) : text;
  return <>{body.split(/(?<=[A-Za-z)\]])(\d+)/).map((p, i) => (i % 2 ? <sub key={i}>{p}</sub> : p.replace('*', '·')))}{m && <sup>{(m[1] ?? m[2]).replace('-', '−')}</sup>}</>;
};

const patch = (id: number, p: Partial<Reagent>, key = '') => reagents.commit(reagents.value.value.map((r) => (r.id === id ? { ...r, ...p } : r)), key && `${id}:${key}`);
const nextId = () => Math.max(0, ...reagents.value.value.map((r) => r.id)) + 1;
/** Ligne ajoutée à l'instant, pour y placer le curseur. */
const fresh = signal(0);

function add(role: Role, p: Partial<Reagent>): void {
  if (reagents.value.value.length >= MAX_ROWS) return notify('Le tableau est plein (60 lignes au maximum)', 'error');
  const id = nextId();
  fresh.value = id;
  reagents.commit([...reagents.value.value, newReagent(id, { role, ...p })]);
}
/** Formule brute sans la charge, écrite comme l'usage le veut. */
const cardFormula = (c: Card) => usualFormula(formulaText(c.formula).replace(/ .*$/, ''));
const fromCard = (c: Card): Partial<Reagent> => ({
  name: cardName(c), formula: cardFormula(c),
  // Un liquide à température ambiante se mesure en volume.
  density: c.density, given: c.density !== null && (c.melting === null || c.melting < 20) ? 'volume' : 'mass',
});

function AddRow({ role, label }: { role: Role; label: string }) {
  const q = useSignal('');
  const at = useSignal(0);
  const list = useComputed(() => (q.value.trim() ? search(library.value, q.value, 7) : []));
  const close = () => { q.value = ''; at.value = 0; };
  const pick = (c: Card) => { add(role, fromCard(c)); close(); };
  const free = () => { const t = q.value.trim(); add(role, parseFormula(t) && /\d|^[A-Z][a-z]?[A-Z]/.test(t) ? { formula: t } : { name: t }); close(); };
  const drawn = mol.value.atoms.length > 0 && graphOf(mol.value).neighbors.length > 0;
  return (
    <div class="add">
      <div class="combo">
        <Icon name="plus" size={18} />
        <input
          type="text" value={q.value} placeholder={tr(label)} aria-label={tr(label)} role="combobox" aria-expanded={q.value.trim() !== ''} aria-controls={`choix-${role}`} aria-autocomplete="list"
          aria-activedescendant={q.value.trim() ? `choix-${role}-${at.value}` : undefined} spellcheck={false} autocomplete="off" maxLength={100}
          onFocus={() => void loadLibrary()} onBlur={() => setTimeout(close, 150)}
          onInput={(e) => { q.value = e.currentTarget.value; at.value = 0; }}
          onKeyDown={(e) => {
            const n = list.value.length + 1;
            if (e.key === 'ArrowDown') { at.value = (at.value + 1) % n; e.preventDefault(); }
            else if (e.key === 'ArrowUp') { at.value = (at.value + n - 1) % n; e.preventDefault(); }
            else if (e.key === 'Escape') close();
            else if (e.key === 'Enter' && q.value.trim()) { const c = list.value[at.value]; if (c) pick(c); else free(); }
          }}
        />
        {q.value.trim() && (
          <ul id={`choix-${role}`} role="listbox" aria-label={tr(label)}>
            {list.value.map((c, i) => (
              <li key={c.identity} id={`choix-${role}-${i}`} role="option" aria-selected={at.value === i} onPointerDown={(e) => { e.preventDefault(); pick(c); }}>
                <strong>{cardName(c)}</strong><small><Chem text={cardFormula(c)} /></small>
              </li>
            ))}
            <li id={`choix-${role}-${list.value.length}`} role="option" aria-selected={at.value === list.value.length} onPointerDown={(e) => { e.preventDefault(); free(); }}>
              <em>{tr('Ajouter « {q} » tel quel', { q: q.value.trim() })}</em>
            </li>
          </ul>
        )}
      </div>
      {drawn && (
        <button class="secondary" disabled={!!symbols.value} title={symbols.value ? tr('Impossible : masse inconnue pour {s}', { s: symbols.value }) : undefined} onClick={() => add(role, known.value ? fromCard(known.value) : { name: title.value === tr('Sans titre') ? '' : title.value, formula: formulaText(formulaOf(mol.value)).replace(/ .*$/, '') })}>
          <Icon name="hexagon" size={16} />{tr('La molécule dessinée')}
        </button>
      )}
    </div>
  );
}

function Name({ r }: { r: Reagent }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (fresh.value === r.id && !r.name) input.current?.focus(); if (fresh.value === r.id) fresh.value = 0; }, []);
  return (
    <label class="cell name"><span>{tr('Nom')}</span>
      <input ref={input} aria-label={tr('Nom')} value={r.name} maxLength={120} spellcheck={false} autocomplete="off" onInput={(e) => patch(r.id, { name: e.currentTarget.value }, 'name')} />
    </label>
  );
}
function FormulaCell({ r }: { r: Reagent }) {
  const bad = r.formula !== '' && !parseFormula(r.formula);
  return (
    <label class="cell"><span>{tr('Formule')}</span>
      <input aria-label={tr('Formule')} value={r.formula} maxLength={200} spellcheck={false} autocomplete="off" autocapitalize="off" aria-invalid={bad} title={bad ? tr('Formule illisible') : undefined} onInput={(e) => patch(r.id, { formula: e.currentTarget.value }, 'formula')} />
    </label>
  );
}
const Remove = ({ r }: { r: Reagent }) => (
  <button class="tool" aria-label={tr('Retirer {name}', { name: r.name || r.formula || '…' })} title={tr('Retirer la ligne')} onClick={() => reagents.commit(reagents.value.value.filter((x) => x.id !== r.id))}><Icon name="x" size={17} /></button>
);

function Row({ l }: { l: Line }) {
  const r = l.reagent;
  const set = (given: Reagent['given']) => (value: number | null) => patch(r.id, { given, value }, given);
  const reacts = r.role === 'reactant';
  return (
    <div class={`line${l.limiting ? ' limiting' : ''}`} role="group" aria-label={r.name || r.formula || tr('Ligne sans nom')}>
      <Name r={r} />
      <FormulaCell r={r} />
      <NumberField label="Masse molaire" unit="g/mol" value={l.molarMass} given={r.customMass !== null} digits={5} onValue={(v) => patch(r.id, { customMass: v }, 'M')} />
      {reacts ? <NumberField label="Coefficient" value={r.coefficient} onValue={(v) => patch(r.id, { coefficient: v ?? 0 }, 'k')} /> : <span class="cell void" />}
      <NumberField label="Masse" unit="g" value={l.mass} given={r.given === 'mass'} onValue={set('mass')} />
      <NumberField label="Volume" unit="mL" value={l.volume} given={r.given === 'volume'} onValue={set('volume')} />
      <NumberField label="Quantité" unit="mmol" value={l.amount} given={r.given === 'amount'} onValue={set('amount')} />
      <div class="cell equiv"><span>{tr('Équivalents')}</span><output>{l.equivalents === null ? '' : sig(l.equivalents, 3)}{l.limiting && <strong class="badge">{tr('limitant')}</strong>}</output></div>
      <NumberField label="Masse volumique" unit="g/mL" value={r.density} onValue={(v) => patch(r.id, { density: v }, 'd')} />
      <NumberField label="Concentration" unit="mol/L" value={r.concentration} onValue={(v) => patch(r.id, { concentration: v }, 'C')} />
      <NumberField label="Pureté" unit="%" value={r.purity} disabled={r.concentration !== null} onValue={(v) => patch(r.id, { purity: Math.min(100, v ?? 100) }, 'p')} />
      <Remove r={r} />
    </div>
  );
}

function Product({ l }: { l: Line }) {
  const r = l.reagent;
  return (
    <div class="line product" role="group" aria-label={r.name || r.formula || tr('Ligne sans nom')}>
      <Name r={r} />
      <FormulaCell r={r} />
      <NumberField label="Masse molaire" unit="g/mol" value={l.molarMass} given={r.customMass !== null} digits={5} onValue={(v) => patch(r.id, { customMass: v }, 'M')} />
      <NumberField label="Coefficient" value={r.coefficient} onValue={(v) => patch(r.id, { coefficient: v ?? 0 }, 'k')} />
      <div class="cell"><span>{tr('Quantité attendue')} (mmol)</span><output>{sig(l.expected?.amount ?? null)}</output></div>
      <div class="cell"><span>{tr('Masse attendue')} (g)</span><output>{sig(l.expected?.mass ?? null)}</output></div>
      <NumberField label="Masse obtenue" unit="g" value={r.value} onValue={(v) => patch(r.id, { given: 'mass', value: v }, 'mass')} />
      <div class="cell yield"><span>{tr('Rendement')}</span><output class={l.yield !== null && l.yield > 100 ? 'over' : ''}>{l.yield === null ? '' : percent(sig(l.yield, 3))}</output></div>
      <Remove r={r} />
    </div>
  );
}

const HEAD = ['Nom', 'Formule', 'M (g/mol)', 'Coeff.', 'm (g)', 'V (mL)', 'n (mmol)', 'Équiv.', 'ρ (g/mL)', 'C (mol/L)', 'Pureté (%)', ''];
const HEAD_PRODUCT = ['Nom', 'Formule', 'M (g/mol)', 'Coeff.', 'n attendue (mmol)', 'm attendue (g)', 'm obtenue (g)', 'Rendement', ''];

const label = (r: Reagent) => r.formula || r.name || '?';
function Equation() {
  const list = reagents.value.value;
  const rep = report(list);
  const [left, right] = (['reactant', 'product'] as const).map((k) => list.filter((r) => r.role === k));
  const over = list.filter((r) => r.role === 'catalyst').map(label);
  const fix = rep.balance === 'unbalanced' ? balance(list) : null;
  if (!left.length && !right.length) return null;
  const side = (rs: Reagent[]) => rs.map((r, i) => <span key={r.id}>{i > 0 && ' + '}{r.coefficient !== 1 && <b>{sig(r.coefficient)} </b>}<Chem text={label(r)} /></span>);
  return (
    <section class="equation" aria-label={tr('Équation de la réaction')}>
      <p>
        <span>{left.length ? side(left) : '…'}</span>
        <span class="arrow">{over.length > 0 && <small>{over.map((t, i) => <span key={i}>{i > 0 && ', '}<Chem text={t} /></span>)}</small>}
          <svg width="64" height="12" viewBox="0 0 64 12" role="img" aria-label={tr('donne')}><path d="M2 6H61M54 1.500 61 6 54 10.500" /></svg>
        </span>
        <span>{right.length ? side(right) : '…'}</span>
      </p>
      <div class="status" role="status">
        {rep.balance === 'balanced' && <span class="good"><Icon name="check" size={17} />{tr('Équation équilibrée')}</span>}
        {rep.balance === 'unbalanced' && (
          <>
            <span class="bad"><Icon name="triangle-alert" size={17} />{tr('Pas équilibrée :')} {imbalance(list).map((d, i) => <span key={d.what}>{i > 0 && ', '}<b>{d.what === 'charge' ? tr('charge') : d.what}</b> {sig(d.left)} ≠ {sig(d.right)}</span>)}</span>
            {fix ? <button class="secondary" onClick={() => reagents.commit(list.map((r) => (fix.has(r.id) ? { ...r, coefficient: fix.get(r.id)! } : r)))}>{tr('Équilibrer')}</button>
              : <span class="muted">{tr('Il manque sans doute une espèce, comme l’eau ou un sel.')}</span>}
          </>
        )}
        {rep.balance === 'unknown' && left.length > 0 && <span class="muted">{right.length ? tr('Donne la formule de chaque espèce pour vérifier l’équilibre.') : tr('Ajoute un produit pour vérifier l’équilibre et calculer le rendement.')}</span>}
      </div>
    </section>
  );
}

const ROLE_NAMES: Readonly<Record<Role, string>> = { reactant: 'Réactifs', catalyst: 'Catalyseurs', solvent: 'Solvants', product: 'Produits' };

/** Le tableau en lignes de texte, pour le presse-papiers et le fichier CSV. */
function rows(): string[][] {
  const { lines } = report(reagents.value.value);
  const out = [['Rôle', 'Nom', 'Formule', 'M (g/mol)', 'Coeff.', 'm (g)', 'V (mL)', 'n (mmol)', 'Équiv.', 'm attendue (g)', 'Rendement'].map((t) => tr(t))];
  for (const role of ['reactant', 'catalyst', 'solvent', 'product'] as const) for (const l of lines.filter((x) => x.reagent.role === role)) {
    const r = l.reagent;
    out.push([
      tr(ROLE_NAMES[role]), r.name, r.formula, sig(l.molarMass, 5), role === 'reactant' || role === 'product' ? sig(r.coefficient) : '', sig(l.mass), sig(l.volume), sig(l.amount), sig(l.equivalents, 3), sig(l.expected?.mass ?? null), l.yield === null ? '' : percent(sig(l.yield, 3)),
    ]);
  }
  return out;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Un tableur exécute une case qui commence par = + - ou @ : on la neutralise. Les sauts de ligne et tabulations changeraient de case. */
export const plainCell = (s: string): string => { const t = s.replace(/[\t\r\n]+/g, ' '); return /^\s*[=+\-@]/.test(t) ? `'${t}` : t; };
const separator = () => (lang.value === 'fr' ? ';' : ',');
/** Case d'un fichier CSV ; le séparateur est le point-virgule en français, la virgule en anglais, comme dans les tableurs. */
export const csvCell = (s: string): string => { const t = plainCell(s); return t.includes('"') || t.includes(separator()) ? `"${t.replace(/"/g, '""')}"` : t; };

async function copyTable(): Promise<void> {
  const t = rows().map((r) => r.map(plainCell));
  const text = t.map((r) => r.join('\t')).join('\n');
  try {
    if ('ClipboardItem' in globalThis) {
      const html = `<table>${t.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')}</table>`;
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
    } else await navigator.clipboard.writeText(text);
    notify('Tableau copié : colle-le dans Word, LibreOffice ou un tableur');
  } catch {
    notify('La copie a été refusée par le navigateur', 'error');
  }
}
async function saveCsv(): Promise<void> {
  const name = `${title.value}.csv`;
  try {
    if (await saveFile(name, new Blob(['\ufeff', rows().map((r) => r.map(csvCell).join(separator())).join('\r\n')], { type: 'text/csv' }))) notify(`${name} enregistré`);
  } catch {
    notify('Le fichier n’a pas pu être enregistré', 'error');
  }
}

const VIEWS = [['table', 'Tableau de réactifs'], ['solutions', 'Solutions'], ['line', 'Étalonnage'], ['kinetics', 'Cinétique'], ['electro', 'Électrochimie']] as const;
const view = signal<(typeof VIEWS)[number][0]>('table');
remember('reagents', { get: () => view.value, set: (v) => { view.value = v as typeof view.value; } });
export function Reagents() {
  const v = view.value;
  return (
    <main class="workshop">
      <SubNav label="Réactifs" views={VIEWS} shown={3} view={view} />
      {v === 'table' ? <Table /> : <div class="work">{v === 'solutions' ? <Solutions /> : v === 'line' ? <Calibration /> : v === 'kinetics' ? <Kinetics /> : <Electrochemistry />}</div>}
    </main>
  );
}
function Table() {
  const list = reagents.value.value;
  const { lines, missing, extent } = report(list);
  const of = (role: Role) => lines.filter((l) => l.reagent.role === role);
  const table = (role: Role, head: readonly string[], add: string) => (
    <section class={`table ${role === 'product' ? 'products' : ''}`} aria-label={tr(ROLE_NAMES[role])}>
      <h2>{tr(ROLE_NAMES[role])}</h2>
      {of(role).length > 0 && <div class={`line head${role === 'product' ? ' product' : ''}`} aria-hidden="true">{head.map((h) => <span key={h}>{tr(h)}</span>)}</div>}
      {of(role).map((l) => (role === 'product' ? <Product key={l.reagent.id} l={l} /> : <Row key={l.reagent.id} l={l} />))}
      <AddRow role={role} label={add} />
    </section>
  );
  return (
    <div class="reagents">
      <div class="page">
        {list.length === 0 && (
          <div class="intro">
            <h2>{tr('Tableau de réactifs')}</h2>
            <p>{tr('Cherche tes réactifs par nom, formule ou numéro CAS : la masse molaire et la masse volumique se remplissent. Donne une masse, un volume ou une quantité, le reste est calculé.')}</p>
          </div>
        )}
        <Equation />
        {table('reactant', HEAD, 'Ajouter un réactif')}
        {missing > 0 && extent === null && of('reactant').length > 1 && of('reactant').some((l) => l.amount !== null) && (
          <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Il manque une quantité : le réactif limitant et le rendement ne peuvent pas encore être calculés.')}</p>
        )}
        {table('catalyst', HEAD, 'Ajouter un catalyseur')}
        {table('solvent', HEAD, 'Ajouter un solvant')}
        {table('product', HEAD_PRODUCT, 'Ajouter un produit')}
        {of('product').some((l) => l.yield !== null && l.yield > 100) && (
          <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Un rendement supérieur à 100 % signale un produit humide ou impur, ou une valeur à vérifier.')}</p>
        )}
        {list.length > 0 && (
          <div class="actions">
            <button class="secondary" onClick={copyTable}><Icon name="copy" size={17} />{tr('Copier le tableau')}</button>
            <button class="secondary" onClick={saveCsv}><Icon name="download" size={17} />{tr('Enregistrer en CSV')}</button>
          </div>
        )}
        <p class="muted note">{tr('Les valeurs en gras sont celles que tu as saisies ; les autres sont calculées. Pour une solution, la masse est celle du soluté.')}</p>
      </div>
    </div>
  );
}
