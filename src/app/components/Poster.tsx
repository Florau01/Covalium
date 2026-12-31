// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useComputed, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { type Line, LINES } from '../../core/atoms';
import { type Fonts, type Page, toPdf } from '../../draw/pdf';
import { cellOf, chosen, elementData, loadElements, loadNuclides, Named, nuclides, prefs, sheetOf, sheetTab } from '../atoms';
import { dossier } from '../dossier';
import { LINE_NAMES } from '../fields';
import { lang, tr } from '../i18n';
import { saveFile } from '../platform';
import { type PaperTint, poster } from '../poster';
import { notify } from '../state';
import { Icon } from './Icon';
import { Modal } from './Modal';

const TINT_NAMES: readonly (readonly [PaperTint, string])[] = [['block', 'Blocs'], ['family', 'Familles'], ['trend', 'Tendance en bleu'], ['heat', 'Tendance multicolore'], ['phase', 'États'], ['none', 'Sans couleur']];

/** Aperçu fidèle d'une page : les mêmes tracés que le PDF. */
export function Paper({ page, label }: { page: Page; label: string }) {
  return (
    <svg viewBox={`0 0 ${page.width} ${page.height}`} role="img" aria-label={label}>
      {page.marks.map((m, i) => (m.kind === 'box' ? <rect key={i} x={m.x} y={m.y} width={m.w} height={m.h} rx={m.r} fill={m.fill} stroke={m.stroke ?? 'none'} stroke-width="0.5" />
        : m.kind === 'line' ? <line key={i} x1={m.x} y1={m.y} x2={m.x2} y2={m.y2} stroke={m.color} stroke-width={m.width} stroke-linecap="round" />
        : m.kind === 'disc' ? <circle key={i} cx={m.x} cy={m.y} r={m.r} fill={m.fill ?? 'none'} stroke={m.stroke ?? 'none'} stroke-width={m.width ?? 0.5} />
        : m.kind === 'link' ? null
        : <text key={i} transform={`translate(${m.x} ${m.y})${m.italic ? ' skewX(-11.3)' : ''}`} font-size={m.size} font-weight={m.bold ? 700 : 400} fill={m.color}>{m.text}</text>))}
    </svg>
  );
}

/** Export du tableau périodique en PDF : une page par ligne choisie. */
export function PosterDialog({ close }: { close: () => void }) {
  const p = prefs.peek();
  const fonts = useSignal<Fonts | null>(null);
  const lines = useSignal<readonly Line[]>([p.line]);
  const shown = useSignal<Line>(p.line);
  const tint = useSignal<PaperTint>(p.trend ? (p.heat ? 'heat' : 'trend') : p.temperature ? 'phase' : p.tint);
  const names = useSignal(true);
  const a3 = useSignal(false);
  const busy = useSignal(false);
  useEffect(() => {
    void loadElements();
    import('../../data/police-pdf.json').then((m) => { fonts.value = m.default as unknown as Fonts; }, () => { notify('Export impossible', 'error'); close(); });
  }, []);
  const o = useComputed(() => ({ tint: tint.value, names: names.value, a3: a3.value }));
  const page = useComputed(() => (lang.value && fonts.value && elementData.value ? poster(shown.value, { ...o.value, a3: false }, fonts.value) : null));
  const toggle = (l: Line) => {
    const on = lines.value.includes(l);
    if (on && lines.value.length === 1) return;
    lines.value = on ? lines.value.filter((x) => x !== l) : LINES.filter((x) => x === l || lines.value.includes(x));
    shown.value = on ? lines.value[0] : l;
  };
  const all = lines.value.length === LINES.length;
  const save = async () => {
    busy.value = true;
    try {
      const title = tr('Tableau périodique des éléments');
      const blob = await toPdf(lines.value.map((l) => poster(l, o.value, fonts.value!)), fonts.value!, title, lang.value);
      const name = `${tr('Tableau périodique')}${lines.value.length === 1 ? ` - ${tr(LINE_NAMES[lines.value[0]][0])}` : ''}.pdf`;
      if (await saveFile(name, blob)) notify(`${name} enregistré`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Export impossible', 'error');
    } finally { busy.value = false; }
  };
  const v = page.value;
  return (
    <Modal title={tr('Exporter le tableau en PDF')} wide onClose={close}>
      <div class="paper">
        {v ? (
          <Paper page={v} label={`${tr('Aperçu de l’export')}, ${tr(LINE_NAMES[shown.value][0])}`} />
        ) : <p>{tr('Chargement des données…')}</p>}
      </div>
      <div class="paper-set">
        <span>{tr('Tableaux')}</span>
        <div class="row" role="group" aria-label={tr('Tableaux')}>
          {LINES.map((l) => <button key={l} class="chip" aria-pressed={lines.value.includes(l)} onClick={() => toggle(l)}>{tr(LINE_NAMES[l][0])}</button>)}
          <button class="link" onClick={() => { lines.value = all ? [shown.value] : LINES; }}>{tr(all ? 'Garder seulement celui affiché' : 'Tout choisir')}</button>
        </div>
        <span>{tr('Couleurs')}</span>
        <div class="row" role="group" aria-label={tr('Couleurs')}>{TINT_NAMES.filter(([k]) => k !== 'phase' || p.temperature).map(([k, t]) => <button key={k} class="chip" aria-pressed={tint.value === k} onClick={() => (tint.value = k)}>{tr(t)}</button>)}</div>
        <span>{tr('Papier')}</span>
        <div class="row">
          <div class="row" role="group" aria-label={tr('Papier')}>{[false, true].map((big) => <button key={String(big)} class="chip" aria-pressed={a3.value === big} onClick={() => (a3.value = big)}>{big ? 'A3' : 'A4'}</button>)}</div>
          <label class="check"><input type="checkbox" checked={names.value} onChange={(e) => (names.value = e.currentTarget.checked)} />{tr('Nom de l’élément sur chaque case')}</label>
        </div>
      </div>
      <div class="actions">
        <button class="primary" disabled={!v || busy.value} onClick={save}>{lines.value.length === 1 ? tr('Enregistrer en PDF') : tr('Enregistrer en PDF ({n} pages)', { n: lines.value.length })}</button>
      </div>
      <p class="muted">{tr('Le PDF est vectoriel : il reste net à toutes les tailles, et son texte se copie.')}</p>
    </Modal>
  );
}

/** Export de la fiche ouverte, une ou plusieurs pages A4. */
export function DossierDialog({ close }: { close: () => void }) {
  const fonts = useSignal<Fonts | null>(null);
  const isotopes = useSignal(sheetTab.peek() === 'isotopes');
  const at = useSignal(0);
  const busy = useSignal(false);
  useEffect(() => {
    void loadNuclides();
    import('../../data/police-pdf.json').then((m) => { fonts.value = m.default as unknown as Fonts; }, () => { notify('Export impossible', 'error'); close(); });
  }, []);
  const c = cellOf(chosen.value);
  const pages = useComputed(() => (lang.value && fonts.value && nuclides.value && elementData.value ? dossier(sheetOf(chosen.value), cellOf(chosen.value), nuclides.value[cellOf(chosen.value).symbol], isotopes.value, fonts.value) : null));
  const list = pages.value;
  const i = Math.min(at.value, (list?.length ?? 1) - 1);
  const save = async () => {
    busy.value = true;
    try {
      const name = `${Named(c)}.pdf`;
      if (await saveFile(name, await toPdf(list!, fonts.value!, Named(c), lang.value))) notify(`${name} enregistré`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Export impossible', 'error');
    } finally { busy.value = false; }
  };
  return (
    <Modal title={tr('Exporter la fiche en PDF')} wide onClose={close}>
      <div class="paper upright">{list ? <Paper page={list[i]} label={`${tr('Aperçu de l’export')}, ${list[i].name}`} /> : <p>{tr('Chargement des données…')}</p>}</div>
      {list && <div class="pages"><button class="tool" disabled={i === 0} aria-label={tr('Page précédente')} title={tr('Page précédente')} onClick={() => (at.value = i - 1)}><Icon name="chevron-left" /></button><span>{tr('Page {i} sur {n}', { i: i + 1, n: list.length })}</span><button class="tool" disabled={i === list.length - 1} aria-label={tr('Page suivante')} title={tr('Page suivante')} onClick={() => (at.value = i + 1)}><Icon name="chevron-right" /></button></div>}
      <label class="check"><input type="checkbox" checked={isotopes.value} onChange={(e) => (isotopes.value = e.currentTarget.checked)} />{tr('Ajouter le tableau de tous les isotopes')}</label>
      <div class="actions"><button class="primary" disabled={!list || busy.value} onClick={save}>{tr('Enregistrer en PDF')}</button></div>
      <p class="muted">{tr('Les liens vers les sources restent cliquables dans le PDF.')}</p>
    </Modal>
  );
}
