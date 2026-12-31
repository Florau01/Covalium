// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { barrierGap, excessOf, firstOf, KELVIN, shareFromGap, specificRotation } from '../../core/enantio';
import { dec, percent, tr } from '../i18n';
import { NumberField } from './Reagents';

/** Fraction de l'isomère R (ou du premier diastéréomère). */
const share = signal(0.95);
const optics = signal<{ readonly alpha: number | null; readonly l: number | null; readonly c: number | null; readonly pure: number | null }>({ alpha: null, l: 1, c: null, pure: null });
const celsius = signal(-78);
const r1 = (x: number, d = 1) => dec(x, d);

export function Excess() {
  const s = share.value;
  const e = excessOf(s);
  const T = celsius.value + KELVIN;
  const gap = barrierGap(Math.max(s, 1 - s), T);
  const o = optics.value;
  const specific = o.alpha !== null && o.l && o.c ? specificRotation(o.alpha, o.l, o.c) : null;
  const measured = specific !== null && o.pure ? specific / o.pure : null;
  const [big, small] = s >= 0.5 ? [s, 1 - s] : [1 - s, s];
  return (
    <div class="excess">
      <section class="pane">
        <h2>{tr('Composition')}</h2>
        <div class="split" aria-hidden="true"><span style={{ width: `${s * 100}%` }}>{s > 0.12 && 'R'}</span><span>{s < 0.88 && 'S'}</span></div>
        <input type="range" min="0" max="100" step="0.5" value={s * 100} aria-label={tr('Part de l’énantiomère R')} onInput={(ev) => (share.value = Number(ev.currentTarget.value) / 100)} />
        <dl class="numbers">
          <div><dt>{tr('Excès énantiomérique')}</dt><dd><b>{percent(r1(Math.abs(e) * 100))}</b> {Math.abs(e) > 1e-9 && tr('en faveur de {x}', { x: e > 0 ? 'R' : 'S' })}</dd></div>
          <div><dt>{tr('Proportions')}</dt><dd>{percent(r1(s * 100, 2))} R, {percent(r1((1 - s) * 100, 2))} S</dd></div>
          <div><dt>{tr('Rapport')}</dt><dd>{small > 0 ? `${r1(big / small, big / small < 10 ? 2 : 1)}:1` : '∞'}</dd></div>
        </dl>
        <p class="muted">{tr('ee = %R − %S. Le calcul est le même pour un excès diastéréomérique.')}</p>
      </section>
      <section class="pane">
        <h2>{tr('Pouvoir rotatoire')}</h2>
        <div class="fields">
          <NumberSigned label={tr('α mesuré')} unit="°" value={o.alpha} onValue={(alpha) => (optics.value = { ...o, alpha })} />
          <NumberField label="Longueur de cuve" unit="dm" value={o.l} given onValue={(l) => (optics.value = { ...o, l })} />
          <NumberField label="Concentration" unit="g/mL" value={o.c} given onValue={(c) => (optics.value = { ...o, c })} />
          <NumberSigned label={tr('[α] de l’énantiomère pur')} unit="°" value={o.pure} onValue={(pure) => (optics.value = { ...o, pure })} />
        </div>
        {specific === null ? <p class="muted">{tr('Donne α, la longueur et la concentration : [α] = α / (l × c).')}</p> : (
          <dl class="numbers">
            <div><dt>[α]</dt><dd><b>{r1(specific, 2)}°</b></dd></div>
            {measured !== null && <div><dt>{tr('Excès énantiomérique')}</dt><dd><b>{percent(r1(Math.abs(measured) * 100))}</b> {tr(measured >= 0 ? 'de l’énantiomère de référence' : 'de l’autre énantiomère')}</dd></div>}
            {measured !== null && Math.abs(measured) <= 1 && <div><dt>{tr('Proportions')}</dt><dd>{percent(r1(firstOf(Math.abs(measured)) * 100, 2))} / {percent(r1(firstOf(-Math.abs(measured)) * 100, 2))}</dd></div>}
          </dl>
        )}
        {measured !== null && Math.abs(measured) > 1.005 && <p class="warn">{tr('Plus de 100 % : vérifie les unités, le solvant et la longueur d’onde.')}</p>}
      </section>
      <section class="pane">
        <h2>{tr('Écart d’énergie entre les deux chemins')}</h2>
        <label class="field-line">{tr('Température (°C)')}<input type="number" min="-200" max="300" step="1" value={celsius.value} onInput={(ev) => { const v = ev.currentTarget.valueAsNumber; if (Number.isFinite(v) && v >= -200 && v <= 300) celsius.value = v; }} /></label>
        <dl class="numbers">
          <div><dt>ΔΔG‡</dt><dd><b>{gap === null ? '∞' : `${r1(gap, 1)} kJ/mol`}</b></dd></div>
          {gap !== null && celsius.value !== 25 && <div><dt>{tr('Même écart à 25 °C')}</dt><dd>ee = {percent(r1(excessOf(shareFromGap(gap, 25 + KELVIN)) * 100))}</dd></div>}
        </dl>
        <p class="muted">{tr('Pour la composition choisie à gauche, si la réaction est sous contrôle cinétique. Refroidir augmente la sélectivité.')}</p>
      </section>
    </div>
  );
}

/** Champ numérique qui accepte un signe, contrairement aux masses et aux volumes. */
function NumberSigned({ label, unit, value, onValue }: { label: string; unit: string; value: number | null; onValue: (v: number | null) => void }) {
  return <label class="cell signed"><span>{label} ({unit})</span><input inputMode="text" maxLength={12} defaultValue={value === null ? '' : dec(value, 6)} aria-label={`${label} (${unit})`} onInput={(e) => { const t = e.currentTarget.value.trim().replace(',', '.').replace('−', '-'); const v = Number(t); const ok = t === '' || (/^[-+]?\d*\.?\d+$/.test(t) && Math.abs(v) < 1e6); e.currentTarget.setAttribute('aria-invalid', String(!ok)); onValue(t === '' || !ok ? null : v); }} /></label>;
}
