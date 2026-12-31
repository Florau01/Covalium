// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { type Isotope, lifeScale, type Sheet, superscript } from '../../core/atoms';
import { type Cell, PERIODIC } from '../../core/periodic';
import { cellOf, loadNuclides, Named, nuclides, openSheet, write10 } from '../atoms';
import { lifeShort, lifeText } from '../fields';
import { colon, lang, percent, semicolon, tr } from '../i18n';
import { SOURCES } from '../links';
import { dark, settings } from '../state';
import { Icon } from './Icon';
import { Out } from './ElementSheet';
import { Up } from './Up';

const MODES: Readonly<Record<string, string>> = {
  'β⁻': 'Émission d’un électron', 'β⁺/ε': 'Émission d’un positon ou capture d’un électron', 'β⁺': 'Émission d’un positon', ε: 'Capture d’un électron', α: 'Émission d’un noyau d’hélium', FS: 'Fission spontanée',
  n: 'Émission d’un neutron', p: 'Émission d’un proton', '2n': 'Émission de deux neutrons', '2p': 'Émission de deux protons', '2β⁻': 'Double émission d’électrons', '2ε': 'Double capture d’électrons',
};
export const modeText = (x: Isotope) => (x[5] ?? []).map(([m, p]) => `${m === 'FS' ? tr('FS') : m}${p < 99.95 ? ` ${percent(write10(p))}` : ''}`).join(', ');
const modeHelp = (x: Isotope) => (x[5] ?? []).map(([m]) => (MODES[m] ? tr(MODES[m]) : '')).filter(Boolean).join(semicolon());

/** Part de chaque isotope naturel. */
export function NuclideStrip({ list, symbol }: { list: readonly Isotope[]; symbol: string }) {
  const natural = list.filter((x) => x[2] > 0).sort((a, b) => b[2] - a[2]);
  if (!natural.length) return null;
  return (
    <div class="strip" role="img" aria-label={tr('Isotopes naturels : {l}', { l: natural.map((x) => `${symbol} ${x[0]} ${percent(write10(x[2]))}`).join(', ') })}>
      {natural.map((x) => <i key={x[0]} style={{ flexGrow: x[2] }} title={`${superscript(x[0])}${symbol}${colon()}${percent(write10(x[2], 4))}`}>{x[2] > 9 && <><span><sup>{x[0]}</sup>{symbol}</span><small>{percent(write10(x[2]))}</small></>}</i>)}
    </div>
  );
}

const onlyLong = signal(false);
export function Nuclides({ s, c }: { s: Sheet; c: Cell }) {
  const list = nuclides.value?.[c.symbol];
  if (!list) return <p class="muted loading">{tr('Chargement des données…')}</p>;
  const shown = onlyLong.value ? list.filter((x) => x[3] < 0 || x[3] >= 60) : list;
  const stable = list.filter((x) => x[3] < 0).length;
  return (
    <div class="nuclides">
      <div class="nuclides-head">
        <p>{tr('{n} isotopes connus, dont {k} stables.', { n: list.length, k: stable })} {tr('Tous ont {z} protons ; seul le nombre de neutrons change.', { z: c.z })}</p>
        <label class="switch"><input type="checkbox" role="switch" checked={onlyLong.value} onChange={(e) => (onlyLong.value = e.currentTarget.checked)} />{tr('Cacher ceux qui durent moins d’une minute')}</label>
      </div>
      <NuclideStrip list={list} symbol={c.symbol} />
      {shown.length === 0 ? <p class="muted">{tr('Aucun isotope de cet élément ne dure une minute.')}</p> : (
        <div class="wide-scroll" tabIndex={0} role="region" aria-label={tr('Liste des isotopes')}>
          <table class="nuclide-table">
            <thead><tr><th>{tr('Isotope')}</th><th>{tr('Neutrons')}</th><th>{tr('Masse (u)')}</th><th>{tr('Abondance naturelle')}</th><th>{tr('Demi-vie')}</th><th>{tr('Désintégration')}</th><th>{tr('Spin et parité')}</th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x[0]} class={x[3] < 0 ? 'steady' : undefined}>
                  <th scope="row"><sup>{x[0]}</sup>{c.symbol}</th><td>{x[0] - c.z}</td><td>{x[1].toFixed(4).replace('.', lang.value === 'fr' ? ',' : '.')}</td><td>{x[2] ? percent(write10(x[2], 5)) : ''}</td>
                  <td><i class="life" style={{ '--p': `${Math.round(lifeScale(x[3]) * 100)}%` }} />{x[3] === 0 ? <span class="muted">{tr('non mesurée')}</span> : <Up t={lifeText(x[3])} />}</td>
                  <td title={modeHelp(x) || undefined}>{x[3] < 0 ? '' : modeText(x) ? <Up t={modeText(x)} /> : <span class="muted">{tr('inconnue')}</span>}</td><td>{x[4].replace('-', '−')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p class="muted"><Up t={tr('État fondamental seulement. β⁻ : émission d’un électron ; β⁺ : d’un positon ; ε : capture d’un électron ; α : émission d’un noyau d’hélium ; FS : fission spontanée. β⁻n ou β⁺p : la particule est suivie d’un neutron ou d’un proton.')} />{s.radio && c.z > 103 && ` ${tr('Pour les superlourds, la demi-vie de l’isotope principal vient de mesures plus récentes que la base.')}`}</p>
      <p class="sources">{tr('Sources')}{colon()}<Out href={SOURCES.nubase[1]}>{SOURCES.nubase[0]}</Out>, <Out href={SOURCES.iaea[1]}>{SOURCES.iaea[0]}</Out>, <Out href={SOURCES.mendeleev[1]}>{SOURCES.mendeleev[0]}</Out></p>
    </div>
  );
}

// ---------------------------------------------------------------- carte

interface Look { readonly x: number; readonly y: number; readonly k: number }
const look = signal<Look>({ x: 0, y: 0, k: 1 });
const spotted = signal<{ readonly z: number; readonly a: number }>({ z: 26, a: 56 });
const NMAX = 178;
const ZMAX = 119;
/** De clair (éphémère) à foncé (stable) ; gris quand la demi-vie n'est pas mesurée. */
function shade(x: Isotope, night: boolean): readonly number[] {
  if (x[3] < 0) return night ? [255, 255, 255] : [16, 32, 42];
  if (x[3] === 0) return night ? [51, 66, 74] : [213, 220, 218];
  const t = lifeScale(x[3]);
  // Rose (bref) vers bleu (long), par un gris violet : lisible aussi sans distinguer le rouge du vert.
  const mix = (a: readonly number[], b: readonly number[], u: number) => a.map((v, i) => Math.round(v + (b[i] - v) * u));
  const [a, m, b] = night ? [[122, 58, 92], [160, 130, 190], [141, 180, 242]] : [[246, 205, 224], [176, 130, 190], [28, 79, 160]];
  return t < 0.5 ? mix(a, m, t * 2) : mix(m, b, t * 2 - 1);
}
const rgb = (c: readonly number[]) => `rgb(${c.join(' ')})`;
/** Encre claire ou foncée, selon ce qui se lit le mieux sur ce fond. */
const inkOn = (c: readonly number[]) => { const [r, g, b] = c.map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.19 ? '#10202a' : '#ffffff'; };
const MAGIC = [2, 8, 20, 28, 50, 82, 126];

export function NuclideMap() {
  useEffect(() => { void loadNuclides(); }, []);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useSignal({ w: 0, h: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const all = nuclides.value;
  const night = dark.value;
  void settings.value.theme;
  const { x, y, k } = look.value;
  const base = Math.max(0.1, Math.min(box.value.w / NMAX, box.value.h / ZMAX));
  const side = base * k;
  const left = (box.value.w - NMAX * base) / 2 + x;
  const bottom = box.value.h - (box.value.h - ZMAX * base) / 2 + y;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const o = new ResizeObserver(() => (box.value = { w: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { o.disconnect(); el.removeEventListener('wheel', wheel); };
  }, [all !== null]);

  /** Garde sous le pointeur le noyau qui s'y trouve. */
  const zoom = (f: number, px: number, py: number) => {
    const { x, y, k } = look.peek();
    const { w, h } = box.peek();
    const next = Math.min(16, Math.max(1, k * f));
    const b = Math.max(0.1, Math.min(w / NMAX, h / ZMAX));
    const x0 = (w - NMAX * b) / 2, y0 = h - (h - ZMAX * b) / 2;
    const q = next / k;
    look.value = hold({ x: px - x0 - (px - x0 - x) * q, y: py - y0 - (py - y0 - y) * q, k: next }, w, h, b);
  };
  const hold = (l: Look, w: number, h: number, b: number): Look => {
    if (l.k === 1) return { x: 0, y: 0, k: 1 };
    const x0 = (w - NMAX * b) / 2, y0 = h - (h - ZMAX * b) / 2;
    const s = b * l.k;
    return { k: l.k, x: Math.min(w / 2 - x0, Math.max(w / 2 - x0 - NMAX * s, l.x)), y: Math.max(h / 2 - y0, Math.min(h / 2 - y0 + ZMAX * s, l.y)) };
  };

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g || !all || !box.value.w) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    el.width = Math.round(box.value.w * ratio);
    el.height = Math.round(box.value.h * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const css = getComputedStyle(el);
    const ink = css.getPropertyValue('--encre-2').trim();
    // Nombres magiques : couches de protons ou de neutrons complètes.
    g.strokeStyle = css.getPropertyValue('--bord').trim();
    g.lineWidth = 1;
    g.fillStyle = ink;
    g.font = '12px "Atkinson Hyperlegible Next Variable", sans-serif';
    for (const m of MAGIC) {
      g.strokeRect(left + m * side, -5, side, box.value.h + 10);
      if (m <= 82) g.strokeRect(-5, bottom - (m + 1) * side, box.value.w + 10, side);
    }
    const gap = side > 7 ? 1 : side > 3.5 ? 0.5 : 0;
    PERIODIC.forEach((c) => {
      const row = bottom - (c.z + 1) * side;
      if (row > box.value.h || row + side < 0) return;
      for (const n of all[c.symbol]) {
        const px = left + (n[0] - c.z) * side;
        if (px > box.value.w || px + side < 0) continue;
        const back = shade(n, night);
        g.fillStyle = rgb(back);
        g.fillRect(px, row, side - gap, side - gap);
        if (side >= 26) {
          g.fillStyle = inkOn(back);
          // Nombre de masse en exposant, dessiné à la main : la police n'a pas ces chiffres.
          const big = Math.min(17, side * 0.32), small = big * 0.68;
          const face = (px: number) => `650 ${px}px "Atkinson Hyperlegible Next Variable", sans-serif`;
          g.textAlign = 'left';
          g.font = face(small);
          const w1 = g.measureText(String(n[0])).width;
          g.font = face(big);
          const from = px + (side - w1 - g.measureText(c.symbol).width) / 2;
          g.fillText(c.symbol, from + w1, row + side * 0.47);
          g.font = face(small);
          g.fillText(String(n[0]), from, row + side * 0.47 - big * 0.32);
          g.textAlign = 'center';
          g.font = `${Math.min(12, side * 0.2)}px "Atkinson Hyperlegible Next Variable", sans-serif`;
          g.fillText(n[3] < 0 ? tr('stable') : n[3] === 0 ? '?' : lifeShort(n[3]), px + side / 2, row + side * 0.75);
        }
      }
      if (side < 26 && side >= 9 || (side < 9 && c.z % 10 === 0)) {
        const first = all[c.symbol][0];
        g.fillStyle = ink;
        g.textAlign = 'right';
        g.font = '12px "Atkinson Hyperlegible Next Variable", sans-serif';
        const edge = left + (first[0] - c.z) * side - 4;
        if (edge > 44) g.fillText(side >= 9 ? c.symbol : `${c.symbol} ${c.z}`, edge, row + side / 2 + 4);
      }
    });
    const { z, a } = spotted.value;
    g.strokeStyle = css.getPropertyValue('--rang-a').trim();
    g.lineWidth = 2.5;
    g.strokeRect(left + (a - z) * side - 1.5, bottom - (z + 1) * side - 1.5, side + 3 - gap, side + 3 - gap);
  });

  if (!all) return <p class="muted loading">{tr('Chargement des données…')}</p>;
  const find = (px: number, py: number) => {
    const n = Math.floor((px - left) / side), z = Math.floor((bottom - py) / side);
    // Au doigt et de loin, on accepte la case la plus proche.
    let best: { z: number; a: number } | null = null, far = Math.max(2, 14 / side);
    for (let dz = -Math.ceil(far); dz <= far; dz++) {
      const list = all[PERIODIC[z + dz - 1]?.symbol];
      for (const x of list ?? []) { const d = Math.hypot(x[0] - (z + dz) - n, dz); if (d < far) { far = d; best = { z: z + dz, a: x[0] }; } }
    }
    if (best) spotted.value = best;
  };
  const at = (e: PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: PointerEvent) => { pointers.current.set(e.pointerId, at(e)); moved.current = 0; canvas.current!.setPointerCapture(e.pointerId); };
  const drag = (e: PointerEvent) => {
    const p = at(e);
    const old = pointers.current.get(e.pointerId);
    if (!old) { if (e.pointerType === 'mouse') find(p.x, p.y); return; }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) zoom(Math.hypot(p.x - other.x, p.y - other.y) / Math.max(8, Math.hypot(old.x - other.x, old.y - other.y)), (p.x + other.x) / 2, (p.y + other.y) / 2);
    else { const l = look.peek(); look.value = hold({ ...l, x: l.x + p.x - old.x, y: l.y + p.y - old.y }, box.peek().w, box.peek().h, base); }
    moved.current += Math.hypot(p.x - old.x, p.y - old.y);
    pointers.current.set(e.pointerId, p);
  };
  const up = (e: PointerEvent) => { const p = at(e); if (pointers.current.has(e.pointerId) && moved.current < 6) find(p.x, p.y); pointers.current.delete(e.pointerId); };
  const keys = (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 1], ArrowDown: [-1, -1] } as const)[e.key as 'ArrowUp'];
    if (e.key === '+' || e.key === '-') { zoom(e.key === '+' ? 1.4 : 1 / 1.4, box.value.w / 2, box.value.h / 2); e.preventDefault(); return; }
    if (!d) return;
    e.preventDefault();
    const { z, a } = spotted.value;
    const list = all[PERIODIC[z + d[0] - 1]?.symbol];
    if (!list) return;
    const goal = d[0] ? a - z : a - z + d[1];
    const next = list.reduce((p, q) => (Math.abs(q[0] - z - d[0] - goal) < Math.abs(p[0] - z - d[0] - goal) ? q : p));
    spotted.value = { z: z + d[0], a: next[0] };
  };
  const c = cellOf(spotted.value.z);
  const iso = all[c.symbol].find((n) => n[0] === spotted.value.a)!;
  return (
    <div class="map-lab">
      <div class="pane map-pane">
        <canvas
          ref={canvas} tabIndex={0} role="application" aria-label={tr('Carte des isotopes : neutrons en largeur, protons en hauteur. Flèches pour se déplacer, + et − pour zoomer.')}
          onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={(e) => pointers.current.delete(e.pointerId)} onKeyDown={keys}
        />
        <span class="axis-n">{tr('Neutrons')} →</span><span class="axis-z">{tr('Protons')} →</span>
        <div class="zoom">
          <button class="tool" aria-label={tr('Réduire')} title={tr('Réduire')} onClick={() => zoom(1 / 1.6, box.value.w / 2, box.value.h / 2)}><Icon name="minus" size={18} /></button>
          <button class="tool" aria-label={tr('Agrandir')} title={tr('Agrandir')} onClick={() => zoom(1.6, left + (iso[0] - c.z + 0.5) * side, bottom - (c.z + 0.5) * side)}><Icon name="plus" size={18} /></button>
          <button class="tool" aria-label={tr('Voir toute la carte')} title={tr('Voir toute la carte')} onClick={() => (look.value = { x: 0, y: 0, k: 1 })}><Icon name="focus" size={18} /></button>
        </div>
      </div>
      <div class="pane story" aria-live="polite">
        <h2 class="nuclide-name"><sup>{iso[0]}</sup>{c.symbol} <span>{Named(c)} {iso[0]}</span></h2>
        <dl class="rows">
          <div><dt>{tr('Protons')}</dt><dd>{c.z}</dd></div><div><dt>{tr('Neutrons')}</dt><dd>{iso[0] - c.z}</dd></div>
          <div><dt>{tr('Demi-vie')}</dt><dd><Up t={lifeText(iso[3])} /></dd></div>
          {iso[2] > 0 && <div><dt>{tr('Abondance naturelle')}</dt><dd>{percent(write10(iso[2], 4))}</dd></div>}
          {iso[3] >= 0 && iso[5] && <div><dt>{tr('Désintégration')}</dt><dd><Up t={modeText(iso)} /><small>{modeHelp(iso)}</small></dd></div>}
        </dl>
        <button class="secondary" onClick={() => openSheet(c.z, 'isotopes')}>{tr('Ouvrir la fiche')}</button>
        <h3>{tr('Couleurs')}</h3>
        <ul class="life-key">
          <li><i style={{ background: rgb(shade([1, 1, 1, -1, ''], night)) }} />{tr('stable')}</li>
          {([[1e17, 'des milliards d’années'], [1e9, 'des dizaines d’années'], [1, 'environ une seconde'], [1e-8, 'une fraction de microseconde'], [0, 'non mesurée']] as const).map(([t, n]) => <li key={n}><i style={{ background: rgb(shade([1, 1, 0, t, ''], night)) }} />{tr(n)}</li>)}
        </ul>
        <p class="muted">{tr('Les bandes marquent les nombres magiques (2, 8, 20, 28, 50, 82, 126) : ces noyaux ont une couche complète et sont plus stables.')}</p>
        <p class="sources">{tr('Sources')}{colon()}<Out href={SOURCES.nubase[1]}>{SOURCES.nubase[0]}</Out>, <Out href={SOURCES.iaea[1]}>{SOURCES.iaea[0]}</Out></p>
      </div>
    </div>
  );
}
