// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { arrhenius, conductivity, convert, diffusionFromLevich, diffusionFromRandles, discArea, FARADAY, type Fit, IONS, isPipette, kinetics, levich, line, massFor, nernst, type Order, PIPETTES, R, randles, readBack, readTable, REFERENCES, stockOf, takeFor } from '../../core/lab';
import { molarMass, parseFormula } from '../../core/formula';
import { colon, num, tr } from '../i18n';
import { Icon } from './Icon';
import { Ion } from './Paths';
import { NumberField, sig } from './Reagents';
import { SourceLink } from './SubNav';

type Num = number | null;
/** Nombre lisible, avec un vrai signe moins et des puissances de dix écrites. */
export const Val = ({ x, digits = 4 }: { x: Num; digits?: number }) => {
  const t = sig(x, digits).replace(/^-/, '−');
  const m = /^(.*)e([+-])(\d+)$/.exec(t);
  return <>{m ? <>{m[1]} × 10<sup>{m[2] === '-' ? '−' : ''}{m[3]}</sup></> : t || '…'}</>;
};
/** Valeur et écart-type, arrondis ensemble sur l'incertitude. */
const PlusMinus = ({ x, s }: { x: number; s: Num }) => {
  if (s === null || !(s > 0)) return <Val x={x} />;
  const e = x ? Math.floor(Math.log10(Math.abs(x))) : 0;
  if (e > 4 || e < -3) return <>(<PlusMinus x={x / 10 ** e} s={s / 10 ** e} />) × 10<sup>{e < 0 ? `−${-e}` : e}</sup></>;
  const places = Math.min(8, Math.max(0, 1 - Math.floor(Math.log10(s))));
  return <><Val x={Number(x.toFixed(places))} digits={12} /> ± <Val x={Number(s.toFixed(places))} digits={2} /></>;
};
const Result = ({ label, unit, children }: { label: ComponentChildren; unit?: ComponentChildren; children: ComponentChildren }) => <div><dt>{label}</dt><dd><b>{children}</b>{unit && <> {unit}</>}</dd></div>;

/** Nuage de points et sa droite. */
function Plot({ points, fit, x, y, mark }: { points: readonly (readonly [number, number])[]; fit: Fit | null; x: string; y: string; mark?: readonly [number, number] | null }) {
  const [W, H, L, B] = [520, 330, 66, 46];
  const all = mark ? [...points, mark] : points;
  if (!all.length) return <div class="plot empty"><p class="muted">{tr('Le graphique apparaît dès que deux points sont lus.')}</p></div>;
  const span = (k: 0 | 1) => { const v = all.map((p) => p[k]); const [lo, hi] = [Math.min(...v), Math.max(...v)]; const pad = (hi - lo || Math.abs(hi) || 1) * 0.08; return lo >= 0 && lo < (hi - lo) * 0.35 ? [0, hi + pad] : [lo - pad, hi + pad]; };
  const [[x0, x1], [y0, y1]] = [span(0), span(1)];
  const px = (v: number) => L + ((v - x0) * (W - L - 14)) / (x1 - x0); const py = (v: number) => H - B - ((v - y0) * (H - B - 14)) / (y1 - y0);
  const ticks = (a: number, b: number) => { const raw = (b - a) / 5; const p = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!; const out: number[] = []; for (let v = Math.ceil(a / step) * step; v <= b + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v); return out; };
  const shown = (v: number) => sig(Number(v.toPrecision(6)), 6).replace(/^-/, '−').replace(/e-?\+?(\d+)/, (t) => `·10${t.includes('-') ? '⁻' : ''}${[...t.replace(/\D/g, '')].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('')}`);
  return (
    <svg class="plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${y} / ${x}`}>
      {ticks(x0, x1).map((v) => <g key={v}><line class="grid" x1={px(v)} x2={px(v)} y1="14" y2={H - B} /><text x={px(v)} y={H - B + 17} text-anchor="middle">{shown(v)}</text></g>)}
      {ticks(y0, y1).map((v) => <g key={v}><line class="grid" y1={py(v)} y2={py(v)} x1={L} x2={W - 14} /><text x={L - 7} y={py(v) + 4} text-anchor="end">{shown(v)}</text></g>)}
      <text class="axis" x={(L + W) / 2} y={H - 8} text-anchor="middle">{x}</text><text class="axis" transform={`translate(13 ${(H - B) / 2}) rotate(-90)`} text-anchor="middle">{y}</text>
      <clipPath id="plot-area"><rect x={L} y="14" width={W - L - 14} height={H - B - 14} /></clipPath>
      {fit && <line class="fit" clip-path="url(#plot-area)" x1={px(x0)} x2={px(x1)} y1={py(fit.slope * x0 + fit.intercept)} y2={py(fit.slope * x1 + fit.intercept)} />}
      {points.map(([a, b], i) => <circle key={i} cx={px(a)} cy={py(b)} r="4.2" />)}
      {mark && <path class="read" d={`M${L} ${py(mark[1])}H${px(mark[0])}V${H - B}`} />}
    </svg>
  );
}
function Data({ label, text, onText, hint, example }: { label: string; text: string; onText: (t: string) => void; hint: string; example: () => void }) {
  const { points, bad } = readTable(text);
  return (
    <div class="data-box">
      <label class="field"><span>{tr(label)}</span><textarea rows={8} maxLength={40000} spellcheck={false} value={text} onInput={(e) => onText(e.currentTarget.value)} /></label>
      <p class="muted" role="status">{points.length === 0 ? tr(hint) : points.length === 1 ? tr('1 point lu.') : tr('{n} points lus.', { n: points.length })}{bad.length > 0 && <span class="bad"> {bad.length > 1 ? tr('Lignes illisibles') : tr('Ligne illisible')}{colon()}{bad.slice(0, 6).join(', ')}{bad.length > 6 && '…'}</span>}</p>
      {!text.trim() && <button class="link" onClick={example}>{tr('Mettre un exemple')}</button>}
    </div>
  );
}

// ---------------------------------------------------------------- solutions

const powder = signal<{ c: Num; v: Num; m: Num; p: Num; f: string }>({ c: 0.1, v: 100, m: null, p: 100, f: 'NaCl' });
const dilution = signal<{ c0: Num; c: Num; v: Num }>({ c0: 0.1, c: 0.01, v: 100 });
const stock = signal<{ p: Num; d: Num; m: Num }>({ p: 37, d: 1.19, m: 36.46 });
/** Concentrations saisies ; au départ, un exemple écrit dans la langue choisie. */
const series = signal<string | null>(null);
export function Solutions() {
  const s = powder.value; const d = dilution.value; const k = stock.value;
  const mm = s.m ?? (() => { const c = parseFormula(s.f); return c && molarMass(c); })();
  const mass = massFor(s.c, s.v, mm, s.p);
  const v0 = takeFor(d.c0, d.c, d.v);
  const factor = d.c0 && d.c ? d.c0 / d.c : null;
  const c = stockOf(k.p, k.d, k.m);
  const wanted = series.value ?? [0.01, 0.02, 0.05].map((x) => sig(x)).join(' ');
  const steps = wanted.split(/[;\s]+/).map((t) => Number(t.replace(',', '.'))).filter((x) => Number.isFinite(x) && x > 0).slice(0, 12);
  const setS = (p: Partial<typeof s>) => (powder.value = { ...s, ...p }); const setD = (p: Partial<typeof d>) => (dilution.value = { ...d, ...p }); const setK = (p: Partial<typeof k>) => (stock.value = { ...k, ...p });
  return (
    <div class="bench2 lab">
      <section class="pane">
        <h2>{tr('Dissoudre un solide')}</h2>
        <div class="fields">
          <label class="cell"><span>{tr('Formule')}</span><input class="text" aria-label={tr('Formule')} value={s.f} maxLength={80} spellcheck={false} autocapitalize="off" onInput={(e) => setS({ f: e.currentTarget.value, m: null })} /></label>
          <NumberField label="Masse molaire" unit="g/mol" value={mm} given={s.m !== null} digits={5} onValue={(m) => setS({ m })} />
          <NumberField label="Concentration" unit="mol/L" value={s.c} onValue={(x) => setS({ c: x })} /><NumberField label="Volume de la fiole" unit="mL" value={s.v} onValue={(v) => setS({ v })} /><NumberField label="Pureté" unit="%" value={s.p} onValue={(p) => setS({ p })} />
        </div>
        <dl class="numbers" aria-live="polite"><Result label={tr('Masse à peser')} unit="g"><Val x={mass} /></Result></dl>
        <details><summary>{tr('Mode opératoire')}</summary><ol class="facts steps-list"><li>{tr('Peser {m} g dans une coupelle, noter la valeur exacte lue.', { m: sig(mass) || '…' })}</li><li>{tr('Verser dans une fiole jaugée de {v} mL avec un entonnoir, rincer la coupelle et l’entonnoir.', { v: sig(s.v) || '…' })}</li><li>{tr('Remplir aux deux tiers, boucher, agiter jusqu’à dissolution complète.')}</li><li>{tr('Compléter jusqu’au trait de jauge à la pipette compte-gouttes, boucher, retourner plusieurs fois.')}</li></ol></details>
      </section>
      <section class="pane">
        <h2>{tr('Diluer une solution')}</h2>
        <div class="fields"><NumberField label="Solution mère" unit="mol/L" value={d.c0} onValue={(c0) => setD({ c0 })} /><NumberField label="Solution fille" unit="mol/L" value={d.c} onValue={(x) => setD({ c: x })} /><NumberField label="Volume de la fiole" unit="mL" value={d.v} onValue={(v) => setD({ v })} /></div>
        <dl class="numbers" aria-live="polite"><Result label={tr('Volume à prélever')} unit="mL"><Val x={v0} /></Result><Result label={tr('Facteur de dilution')}><Val x={factor} /></Result></dl>
        {factor !== null && factor < 1 ? <p class="warn"><Icon name="triangle-alert" size={16} />{tr('La solution fille serait plus concentrée que la mère : une dilution ne peut pas le faire.')}</p> : v0 !== null && !isPipette(v0) && <p class="muted">{tr('Pas de pipette jaugée de ce volume ({l} mL existent) : prends une pipette graduée ou une burette, ou change le volume de la fiole.', { l: PIPETTES.join(', ') })}</p>}
        <details><summary>{tr('Gamme étalon')}</summary>
          <label class="field"><span>{tr('Concentrations voulues (mol/L), séparées par un espace')}</span><input class="text wide" value={wanted} maxLength={200} onInput={(e) => (series.value = e.currentTarget.value)} /></label>
          <table class="delta"><thead><tr><th>C (mol/L)</th><th>{tr('Volume de mère')} (mL)</th><th>{tr('compléter à')} (mL)</th></tr></thead><tbody>{steps.map((x, i) => { const v = takeFor(d.c0, x, d.v); return <tr key={i}><th>{sig(x)}</th><td class={v !== null && d.v !== null && v > d.v ? 'bad' : ''}>{v !== null && d.v !== null && v > d.v ? tr('impossible') : <Val x={v} />}</td><td><Val x={d.v} /></td></tr>; })}</tbody></table>
        </details>
      </section>
      <section class="pane">
        <h2>{tr('Solution commerciale')}</h2>
        <div class="fields"><NumberField label="Titre massique" unit="%" value={k.p} onValue={(p) => setK({ p })} /><NumberField label="Masse volumique" unit="g/mL" value={k.d} onValue={(x) => setK({ d: x })} /><NumberField label="Masse molaire" unit="g/mol" value={k.m} onValue={(m) => setK({ m })} /></div>
        <dl class="numbers" aria-live="polite"><Result label={tr('Concentration')} unit="mol/L"><Val x={c} /></Result></dl>
        {c !== null && <button class="secondary" onClick={() => setD({ c0: Number(c.toPrecision(4)) })}>{tr('Diluer cette solution')}</button>}
        <p class="muted">{tr('Acide concentré : verser l’acide dans l’eau, jamais l’inverse, sous hotte, avec gants et lunettes.')}</p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- étalonnage

const cal = signal(''); const axes = signal({ x: 'C (mol/L)', y: 'A' }); const measured = signal<Num>(null);
export function Calibration() {
  const { points } = readTable(cal.value);
  const f = line(points);
  const back = f && measured.value !== null ? readBack(f, measured.value) : null;
  const [lo, hi] = [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))];
  return (
    <div class="bench2 lab">
      <section class="pane">
        <h2>{tr('Points de mesure')}</h2>
        <div class="fields"><label class="cell"><span>{tr('Axe x')}</span><input class="text" value={axes.value.x} maxLength={40} onInput={(e) => (axes.value = { ...axes.value, x: e.currentTarget.value })} /></label><label class="cell"><span>{tr('Axe y')}</span><input class="text" value={axes.value.y} maxLength={40} onInput={(e) => (axes.value = { ...axes.value, y: e.currentTarget.value })} /></label></div>
        <Data label="x puis y, une mesure par ligne" text={cal.value} onText={(t) => (cal.value = t)} hint="Colle deux colonnes d’un tableur, ou tape « x espace y »." example={() => { cal.value = '0\t0,002\n0,0002\t0,121\n0,0004\t0,243\n0,0006\t0,358\n0,0008\t0,481\n0,001\t0,602'; measured.value = 0.3; }} />
      </section>
      <section class="pane">
        <h2>{tr('Droite des moindres carrés')}</h2>
        <Plot points={points} fit={f} x={axes.value.x} y={axes.value.y} mark={back && measured.value !== null ? [back.x, measured.value] : null} />
        {f && <div role="status">
          <dl class="numbers"><Result label={tr('Pente')}><PlusMinus x={f.slope} s={f.sSlope} /></Result><Result label={tr('Ordonnée à l’origine')}><PlusMinus x={f.intercept} s={f.sIntercept} /></Result><Result label="R²">{sig(Math.floor(f.r2 * 1e5) / 1e5, 5)}</Result></dl>
          <div class="fields"><NumberField label="Mesure de l’inconnue (y)" value={measured.value} onValue={(v) => (measured.value = v)} /></div>
          {back && <dl class="numbers"><Result label={tr('Valeur lue (x)')}><PlusMinus x={back.x} s={back.s} /></Result></dl>}
          {back && (back.x < lo || back.x > hi) && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Hors de la gamme étalon : dilue l’échantillon, ou ajoute un étalon.')}</p>}
        </div>}
        <p class="muted small-note">{tr('± : un écart-type, tiré de la dispersion des points. Un R² proche de 1 ne prouve pas que la loi est linéaire : regarde si les points s’écartent toujours du même côté.')}</p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- cinétique

const kin = signal(''); const followed = signal<'c' | 'y'>('c'); const start = signal<{ c0: Num; y0: Num; yInf: Num }>({ c0: 0.05, y0: null, yInf: null }); const order = signal<Order | null>(null); const arr = signal('');
const ORDERS: Readonly<Record<Order, readonly [string, string, string]>> = { 0: ['[A] = [A]₀ − kt', '[A]', 'mol/L/s'], 1: ['ln[A] = ln[A]₀ − kt', 'ln[A]', 's⁻¹'], 2: ['1/[A] = 1/[A]₀ + kt', '1/[A]', 'L/mol/s'] };
export function Kinetics() {
  const s = start.value; const set = (p: Partial<typeof s>) => (start.value = { ...s, ...p });
  const { points } = readTable(kin.value);
  const direct = followed.value === 'c';
  const c0 = s.c0 ?? 0;
  const [y0, yInf] = direct ? [c0, 0] : [s.y0 ?? points[0]?.[1] ?? 0, s.yInf ?? NaN];
  const list = Number.isFinite(yInf) ? kinetics(points, c0, y0, yInf) : [];
  const best = list.reduce<(typeof list)[number] | null>((b, x) => (x.k > 0 && (!b || x.fit.r2 > b.fit.r2) ? x : b), null);
  const now = list.find((x) => x.order === order.value) ?? best ?? list[0];
  const a = arrhenius(readTable(arr.value).points);
  return (
    <div class="bench2 lab">
      <section class="pane">
        <h2>{tr('Suivi d’une réaction')}</h2>
        <div class="segments" role="group" aria-label={tr('Grandeur suivie')}><button aria-pressed={direct} onClick={() => (followed.value = 'c')}>{tr('Concentration')}</button><button aria-pressed={!direct} onClick={() => (followed.value = 'y')}>{tr('Conductivité, absorbance…')}</button></div>
        <div class="fields"><NumberField label="Concentration initiale" unit="mol/L" value={s.c0} onValue={(v) => set({ c0: v })} />{!direct && <><NumberField label="Valeur au départ" value={y0} given={s.y0 !== null} onValue={(v) => set({ y0: v })} /><NumberField label="Valeur à la fin" value={s.yInf} onValue={(v) => set({ yInf: v })} /></>}</div>
        <Data label="Temps (s) puis mesure, un point par ligne" text={kin.value} onText={(t) => (kin.value = t)} hint="Colle deux colonnes d’un tableur, ou tape « temps espace mesure »." example={() => batch(() => { followed.value = 'y'; start.value = { c0: 0.01, y0: 2.492, yInf: 0.91 }; order.value = null; kin.value = '60\t2,393\n120\t2,310\n240\t2,153\n480\t1,943\n720\t1,785\n960\t1,671\n1200\t1,593\n1800\t1,435\n2400\t1,339'; })} />
        {!direct && s.yInf === null && points.length > 0 && <p class="warn">{tr('Donne la valeur à la fin de la réaction (temps infini) pour relier la mesure à la concentration.')}</p>}
        <p class="muted small-note">{tr('Un seul réactif, ou deux réactifs introduits à la même concentration : c’est le cas de la saponification suivie par conductimétrie.')}</p>
      </section>
      <section class="pane">
        <h2>{tr('Quel ordre ?')}</h2>
        {now ? <>
          <div class="chips" role="group" aria-label={tr('Ordre')}>{list.map((x) => <button key={x.order} class="chip" aria-pressed={x === now} onClick={() => (order.value = x.order)}>{tr('Ordre {n}', { n: x.order })}, R² = {sig(Math.floor(x.fit.r2 * 1e4) / 1e4, 4)}</button>)}</div>
          <Plot points={now.points} fit={now.fit} x="t (s)" y={ORDERS[now.order][1]} />
          <div role="status">
            <p>{best && best === now ? tr('Meilleur alignement : ordre {n}.', { n: best.order }) : tr('L’ordre {n} s’aligne moins bien que l’ordre {m}.', { n: now.order, m: best?.order ?? '?' })} <span class="muted">{ORDERS[now.order][0]}</span></p>
            <dl class="numbers"><Result label="k" unit={ORDERS[now.order][2]}><PlusMinus x={now.k} s={now.fit.sSlope} /></Result><Result label={<>t<sub>1/2</sub></>} unit="s"><Val x={now.half} /></Result></dl>
          </div>
        </> : <p class="muted">{tr('Il faut au moins trois points.')}</p>}
        <details><summary>{tr('Loi d’Arrhenius')}</summary>
          <Data label="Température (°C) puis k, une mesure par ligne" text={arr.value} onText={(t) => (arr.value = t)} hint="Au moins deux températures." example={() => (arr.value = '20\t0,085\n25\t0,112\n30\t0,151\n35\t0,197\n40\t0,261')} />
          {a && <><Plot points={a.points} fit={a.fit} x="1/T (K⁻¹)" y="ln k" /><dl class="numbers"><Result label={<>E<sub>a</sub></>} unit="kJ/mol"><PlusMinus x={a.ea / 1000} s={a.sEa === null ? null : a.sEa / 1000} /></Result><Result label="ln A"><Val x={a.lnA} /></Result></dl></>}
        </details>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- électrochimie

const pot = signal<{ e: Num; from: number; to: number }>({ e: 0.4, from: 1, to: 0 });
const nern = signal<{ e0: Num; n: Num; r: Num; t: Num }>({ e0: 0.34, n: 2, r: 0.01, t: 25 });
const cell = signal<{ n: Num; d: Num; D: Num; c: Num; v: Num; w: Num; nu: Num }>({ n: 1, d: 3, D: 2.4e-5, c: 0.001, v: 0.1, w: 1000, nu: 0.0045 });
const slope = signal<{ kind: 'v' | 'w'; a: Num }>({ kind: 'v', a: null });
const ions = signal<Readonly<Record<string, number>>>({ 'Na⁺': 10, 'OH⁻': 10 });
export function Electrochemistry() {
  const p = pot.value; const q = nern.value; const x = cell.value;
  const area = x.d ? discArea(x.d) : null;
  const full = area !== null && x.n && x.D && x.c;
  const peak = full && x.v ? randles(x.n!, area!, x.D!, x.v, x.c!) * 1e6 : null;
  const limit = full && x.w && x.nu ? levich(x.n!, area!, x.D!, x.nu, x.w, x.c!) * 1e6 : null;
  const fromSlope = full && slope.value.a ? (slope.value.kind === 'v' ? diffusionFromRandles(slope.value.a * 1e-6, x.n!, area!, x.c!) : x.nu ? diffusionFromLevich(slope.value.a * 1e-6, x.n!, area!, x.nu, x.c!) : null) : null;
  const k = conductivity(ions.value);
  const set = (y: Partial<typeof x>) => (cell.value = { ...x, ...y });
  const refs = (value: number, pick: (i: number) => void, name: string) => <label class="field"><span>{tr(name)}</span><select value={value} onChange={(e) => pick(Number(e.currentTarget.value))}>{REFERENCES.map((r, i) => <option key={r.key} value={i}>{r.name === 'ESH' || r.name === 'ECS' ? tr(r.name) : r.name}</option>)}</select></label>;
  return (
    <div class="bench2 lab">
      <section class="pane">
        <h2>{tr('Changer de référence')}</h2>
        <div class="fields"><NumberField label="Potentiel lu" unit="V" value={p.e} signed onValue={(e) => (pot.value = { ...p, e })} />{refs(p.from, (from) => (pot.value = { ...p, from }), 'par rapport à')}{refs(p.to, (to) => (pot.value = { ...p, to }), 'le vouloir par rapport à')}</div>
        <dl class="numbers" aria-live="polite"><Result label={<>E / {tr(REFERENCES[p.to].name)}</>} unit="V">{p.e === null ? '…' : <Val x={Number(convert(p.e, REFERENCES[p.from].e, REFERENCES[p.to].e).toFixed(4))} />}</Result></dl>
        <details><summary>{tr('Potentiels des références à 25 °C')}</summary><table class="delta"><tbody>{REFERENCES.map((r) => <tr key={r.key}><th>{tr(r.long)}</th><td>{sig(r.e)} V</td></tr>)}<tr><th><Ion text="[FeCp2]+/[FeCp2], CH3CN" /></th><td>≈ {sig(0.4)} V / {tr('ECS')}</td></tr></tbody></table><p class="muted small-note"><SourceLink of="electrodes" /></p></details>
      </section>
      <section class="pane">
        <h2>{tr('Loi de Nernst')}</h2>
        <div class="fields"><NumberField label="E°" unit="V" value={q.e0} signed onValue={(e0) => (nern.value = { ...q, e0 })} /><NumberField label="Électrons échangés" value={q.n} onValue={(n) => (nern.value = { ...q, n })} /><NumberField label="[Ox]/[Red]" value={q.r} onValue={(r) => (nern.value = { ...q, r })} /><NumberField label="Température" unit="°C" value={q.t} onValue={(t) => (nern.value = { ...q, t })} /></div>
        <dl class="numbers" aria-live="polite"><Result label="E" unit="V">{q.e0 === null || !q.n || !q.r || q.t === null ? '…' : <Val x={Number(nernst(q.e0, q.n, q.r, q.t)?.toFixed(4))} />}</Result><Result label={tr('Pente par décade')} unit="mV">{q.n && q.t !== null ? <Val x={(1000 * Math.LN10 * R * (q.t + 273.15)) / (q.n * FARADAY)} /> : '…'}</Result></dl>
        <p class="muted">{tr('Pour un métal et son ion, [Red] vaut 1 : écris la concentration de l’ion. Une électrode spécifique doit donner la même pente par décade.')}</p>
      </section>
      <section class="pane">
        <h2>{tr('Voltampérométrie')}</h2>
        <div class="fields"><NumberField label="Électrons échangés" value={x.n} onValue={(n) => set({ n })} /><NumberField label="Diamètre du disque" unit="mm" value={x.d} onValue={(d) => set({ d })} /><NumberField label="Concentration" unit="mol/L" value={x.c} onValue={(c) => set({ c })} /><NumberField label="D" unit="cm²/s" value={x.D} onValue={(D) => set({ D })} /><NumberField label="Balayage" unit="V/s" value={x.v} onValue={(v) => set({ v })} /><NumberField label="Rotation" unit="tr/min" value={x.w} onValue={(w) => set({ w })} /><NumberField label="Viscosité cinématique" unit="cm²/s" value={x.nu} onValue={(nu) => set({ nu })} /></div>
        <dl class="numbers" aria-live="polite"><Result label={tr('Courant de pic (Randles-Ševčík)')} unit="µA"><Val x={peak} /></Result><Result label={tr('Courant limite (Levich)')} unit="µA"><Val x={limit} /></Result></dl>
        <details><summary>{tr('Trouver D à partir d’une pente')}</summary><div class="fields"><label class="field"><span>{tr('Droite tracée')}</span><select value={slope.value.kind} onChange={(e) => (slope.value = { ...slope.value, kind: e.currentTarget.value as 'v' | 'w' })}><option value="v">{tr('Ip en fonction de √v')}</option><option value="w">{tr('Il en fonction de √ω (rad/s)')}</option></select></label><NumberField label="Pente" unit={slope.value.kind === 'v' ? 'µA·V⁻¹ᐟ²·s¹ᐟ²' : 'µA·s¹ᐟ²'} value={slope.value.a} onValue={(a) => (slope.value = { ...slope.value, a })} /></div><dl class="numbers" aria-live="polite"><Result label="D" unit="cm²/s"><Val x={fromSlope} /></Result></dl></details>
        <details><summary>{tr('Formules et repères')}</summary><ul class="facts"><li>I<sub>p</sub> = {num(2.69, 2)}·10⁵ n<sup>3/2</sup> A D<sup>1/2</sup> v<sup>1/2</sup> C ({tr('25 °C, cm et mol/cm³')})</li><li>I<sub>l</sub> = {num(0.62, 3)} n F A D<sup>2/3</sup> ν<sup>−1/6</sup> ω<sup>1/2</sup> C ({tr('ω en rad/s')})</li><li>{tr('Système rapide : |Epa − Epc| ≈ 57/n mV à 25 °C, |Ipa/Ipc| ≈ 1, et E1/2 = (Epa + Epc)/2.')}</li><li><SourceLink of="levich" /></li></ul></details>
      </section>
      <section class="pane">
        <h2>{tr('Conductivité d’une solution')}</h2>
        <div class="chips">{IONS.map(([f]) => <button key={f} class="chip" aria-pressed={f in ions.value} onClick={() => { const n = { ...ions.value }; if (f in n) delete n[f]; else n[f] = 10; ions.value = n; }}>{f.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])}</button>)}</div>
        <div class="fields">{IONS.filter(([f]) => f in ions.value).map(([f]) => <NumberField key={f} label={`[${f.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])}]`} unit="mmol/L" value={ions.value[f]} onValue={(v) => (ions.value = { ...ions.value, [f]: v ?? 0 })} />)}</div>
        <dl class="numbers" aria-live="polite"><Result label="κ = Σ λᵢ Cᵢ" unit="mS/cm"><Val x={k.kappa / 100} /></Result></dl>
        {Math.abs(k.balance) > 1e-6 * Math.max(1, k.kappa) && <p class="warn"><Icon name="triangle-alert" size={16} />{tr('Les charges ne s’équilibrent pas : il manque un ion.')}</p>}
        <p class="muted small-note">{tr('Loi de Kohlrausch avec les conductivités limites à 25 °C : valable pour une solution diluée.')} <SourceLink of="ions" /></p>
      </section>
    </div>
  );
}
