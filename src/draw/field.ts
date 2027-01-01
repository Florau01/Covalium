// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { fill, type Field, levels, type PiRole, SPECTRO } from '../core/electrons';

export interface FieldPicture {
  readonly shape: Field; readonly d: number;
  /** « Fe(II), octaèdre ». */
  readonly title: string;
  /** Titres des un ou deux remplissages, champ faible d'abord. */
  readonly sides: readonly { readonly strong: boolean; readonly title: string; readonly facts: readonly string[] }[];
  /** Noms des niveaux, du plus bas au plus haut. */
  readonly labels: readonly string[];
  readonly words: { readonly series: string; readonly weak: string; readonly strong: string; readonly roles: Readonly<Record<PiRole, string>>; /** Titre d'un groupe d'accepteurs tous faibles. */ readonly faint: string };
  readonly chosen: ReadonlySet<string>;
  readonly color: boolean; readonly background: string | null;
}
export const ROLE_COLORS: Readonly<Record<PiRole, string>> = { donor: '#b01b6c', sigma: '#4b5b63', acceptor: '#1c4fa0' };
const esc = (s: string) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Les chiffres qui suivent une lettre passent en indice. */
const chem = (s: string) => esc(s).split(/(?<=[A-Za-z)])(\d+)/).map((p, i) => (i % 2 ? `<tspan dy="4" font-size="0.72em">${p}</tspan><tspan dy="-4">\u200b</tspan>` : p)).join('');

/** Diagramme et série spectrochimique en une image, pour un compte rendu. */
export function fieldSvg(o: FieldPicture): { svg: string; width: number; height: number } {
  const ls = levels(o.shape);
  const [cell, top] = [330, 74];
  const y = (e: number) => top + (230 * (1.32 - e)) / 2.04;
  const out: string[] = [`<text x="24" y="32" font-size="20" font-weight="700">${esc(o.title)}</text>`];
  o.sides.forEach((side, k) => {
    const x0 = 24 + k * cell;
    const f = fill(ls, o.d, side.strong);
    out.push(`<text x="${x0}" y="60" font-size="16" font-weight="700">${esc(side.title)}</text><path d="M${x0} ${y(0)}h200" stroke="#9aa5a5" stroke-dasharray="4 5"/>`);
    // Deux niveaux presque à la même hauteur se rangent côte à côte.
    const rows: number[][] = [];
    ls.forEach((l, i) => { const last = rows.at(-1); if (last && y(ls[last.at(-1)!].e) - y(l.e) < 30) last.push(i); else rows.push([i]); });
    let label = Infinity;
    for (const r of rows) {
      let x = x0 + 100 - (r.reduce((s, i) => s + ls[i].orbitals.length, 0) * 39 - 7) / 2;
      for (const i of r) {
        const h = y(ls[i].e);
        ls[i].orbitals.forEach((_, n) => {
          const e = f.boxes[i][n];
          out.push(`<path d="M${x} ${h}h32" stroke="#10202a" stroke-width="2.6"/>`);
          if (e) out.push(`<path d="M${x + (e > 1 ? 11 : 16)} ${h + 11}v-22m-4 6l4 -6l4 6${e > 1 ? `M${x + 22} ${h - 11}v22m-4 -6l4 6l4 -6` : ''}" fill="none" stroke="${o.color ? ROLE_COLORS.donor : '#10202a'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
          x += 39;
        });
        label = Math.min(label - 34, h);
        out.push(`<text x="${x0 + 210}" y="${label - 2}" font-size="16">${esc(o.labels[i]).replace(/^(.)([^″′]*)(.*)$/u, '$1<tspan dy="4" font-size="11">$2</tspan><tspan dy="-4">$3\u200b</tspan>')}</text><text x="${x0 + 210}" y="${label + 15}" font-size="12" fill="#4b5b63">${esc(ls[i].orbitals.join(', '))}</text>`);
      }
    }
    side.facts.forEach((t, i) => out.push(`<text x="${x0}" y="${334 + i * 21}" font-size="14">${esc(t)}</text>`));
  });
  const facts = Math.max(...o.sides.map((s) => s.facts.length));
  const base = 334 + facts * 21 + 34;
  out.push(`<text x="24" y="${base}" font-size="16" font-weight="700">${esc(o.words.series)}</text>`);
  let x = 24;
  let from = x;
  SPECTRO.forEach((l, i) => {
    const w = 16 + [...l.symbol].reduce((s, c) => s + (/[\d²⁻il]/.test(c) ? 5.5 : 10), 0);
    const ink = o.color ? ROLE_COLORS[l.role] : '#10202a';
    if (o.chosen.has(l.key)) out.push(`<rect x="${x + 1}" y="${base + 30}" width="${w - 2}" height="26" rx="4" fill="none" stroke="${ink}" stroke-width="1.8"/>`);
    out.push(`<text x="${x + w / 2}" y="${base + 48}" font-size="15" text-anchor="middle" fill="${ink}">${chem(l.symbol)}</text>`);
    x += w;
    if (SPECTRO[i + 1]?.role !== l.role) { out.push(`<path d="M${from + 3} ${base + 26}H${x - 3}" stroke="${ink}" stroke-width="2.4"/><text x="${(from + x) / 2}" y="${base + 20}" font-size="12.5" text-anchor="middle" fill="${ink}">${esc(l.weak && l.role === 'acceptor' ? o.words.faint : o.words.roles[l.role])}</text>`); from = x; }
  });
  out.push(`<path d="M24 ${base + 72}H${x}m-9 -5l9 5l-9 5" fill="none" stroke="#4b5b63" stroke-width="1.6"/><text x="24" y="${base + 90}" font-size="13" fill="#4b5b63">${esc(o.words.weak)}</text><text x="${x}" y="${base + 90}" font-size="13" text-anchor="end" fill="#4b5b63">${esc(o.words.strong)}</text>`);
  const [width, height] = [Math.ceil(Math.max(x + 24, 24 + o.sides.length * cell)), base + 108];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, 'Liberation Sans', sans-serif" fill="#10202a">${o.background ? `<rect width="100%" height="100%" fill="${o.background}"/>` : ''}${out.join('')}</svg>`, width, height };
}
