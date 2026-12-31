// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it, vi } from 'vitest';
import { LINES } from '../../src/core/atoms';
import { covered, type Fonts, toPdf, write } from '../../src/draw/pdf';
import raw from '../../src/data/police-pdf.json';

vi.hoisted(() => { (globalThis as Record<string, unknown>).matchMedia = () => ({ matches: false, addEventListener() {} }); });
const { loadElements } = await import('../../src/app/atoms');
const { setSetting } = await import('../../src/app/state');
const { poster, TINTS } = await import('../../src/app/poster');
const { heat } = await import('../../src/app/tints');
const fonts = raw as unknown as Fonts;
beforeAll(loadElements);

const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

it('chaque page tient dans la feuille, sans caractère absent ni texte minuscule', () => {
  for (const lang of ['fr', 'en'] as const) {
    setSetting('lang', lang);
    for (const line of LINES) for (const tint of TINTS) for (const names of [true, false]) for (const a3 of [false, true]) {
      const p = poster(line, { tint, names, a3 }, fonts);
      const at = `${lang} ${line} ${tint}`;
      for (const m of p.marks) {
        expect(m.x > 0 && m.y > 0 && m.x < p.width && m.y < p.height, at).toBe(true);
        if (m.kind === 'box') expect(m.x + m.w < p.width && m.y + m.h < p.height, at).toBe(true);
        else if (m.kind === 'text') { expect(covered(m.bold ? fonts.bold : fonts.regular, m.text), `${at} : ${m.text}`).toBe(true); expect(m.size, `${at} : ${m.text}`).toBeGreaterThan(m.text.length < 3 ? 3.5 : 4.4); }
      }
    }
  }
  setSetting('lang', 'fr');
});
it('le texte reste lisible sur tous les dégradés', () => {
  for (let t = 0; t <= 1; t += 0.02) {
    expect(contrast(heat(t, 'light'), '#14232b')).toBeGreaterThan(4.5);
    expect(contrast(heat(t, 'dark'), '#eaf1f1')).toBeGreaterThan(4.5);
  }
});
it('tendance bleue : plus la valeur est grande, plus la case est foncée', () => {
  const p = poster('mass', { tint: 'trend', names: true, a3: false }, fonts);
  const boxes = p.marks.filter((m) => m.kind === 'box' && m.r === 2.5).map((m) => (m.kind === 'box' ? lum(m.fill) : 0));
  expect(boxes).toHaveLength(118);
  expect(boxes[0]).toBeGreaterThan(boxes[54]); expect(boxes[54]).toBeGreaterThan(boxes[91]); expect(boxes[91]).toBeGreaterThan(boxes[117]);
});
it('réduit un texte trop long à la largeur demandée', () => {
  const [m] = write(fonts, 'rutherfordium', 0, 0, { size: 10, max: 30 });
  expect(m.kind === 'text' && m.size).toBeLessThan(10);
});
it('le PDF est valide, polices comprises, et son texte se relit', async () => {
  const pages = LINES.map((l) => poster(l, { tint: 'heat', names: true, a3: l === 'mass' }, fonts));
  const file = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'tableau.pdf');
  writeFileSync(file, new Uint8Array(await (await toPdf(pages, fonts, 'Tableau périodique', 'fr')).arrayBuffer()));
  const run = (cmd: string, ...a: string[]) => { try { return execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { if ((e as { code?: string }).code === 'ENOENT') return null; throw e; } };
  const check = run('qpdf', '--check', file);
  if (check !== null) expect(check).toMatch(/No syntax or stream encoding errors/);
  const info = run('pdffonts', file);
  if (info !== null) expect(info.split('\n').filter((l) => /CID TrueType.*yes\s+yes\s+yes/.test(l))).toHaveLength(2);
  const text = run('pdftotext', '-layout', file, '-');
  if (text !== null) { for (const t of ['Tableau périodique des éléments', 'Béryllium', 'Masse molaire', '55,845']) expect(text).toContain(t); expect(text.split('\f').length - 1).toBe(LINES.length); }
});

const { dossier } = await import('../../src/app/dossier');
const { sheetOf, setPref } = await import('../../src/app/atoms');
const { PERIODIC } = await import('../../src/core/periodic');
import iso from '../../src/data/isotopes.json';
import type { Isotope } from '../../src/core/atoms';
const nuclides = iso as unknown as Record<string, Isotope[]>;
it('la fiche des 118 éléments tient dans ses pages, dans les deux langues, sans texte ni caractère perdu', () => {
  for (const lang of ['fr', 'en'] as const) {
    setSetting('lang', lang); setPref('euro', lang === 'en');
    for (const c of PERIODIC) {
      const pages = dossier(sheetOf(c.z), c, nuclides[c.symbol], true, fonts);
      const facts = dossier(sheetOf(c.z), c, nuclides[c.symbol], false, fonts);
      expect(facts.length, c.symbol).toBeLessThan(4);
      pages.forEach((p, i) => {
        const at = `${lang} ${c.symbol} page ${i + 1}`;
        for (const m of p.marks) {
          expect(m.x >= 20 && m.y > 0 && m.x < p.width - 20 && m.y < p.height, `${at} ${JSON.stringify(m)}`).toBe(true);
          if (m.kind === 'text') {
            expect(covered(m.bold ? fonts.bold : fonts.regular, m.text), `${at} : ${m.text}`).toBe(true); expect(m.text, at).not.toMatch(/undefined|NaN|null/);
            const [w] = [write(fonts, m.text, 0, 0, { size: m.size, bold: m.bold, anchor: 'end' })[0]?.x ?? 0];
            expect(m.x - w, `${at} : ${m.text}`).toBeLessThan(p.width - 30);
          }
          if (m.kind === 'link') expect(m.url, at).toMatch(/^https:\/\//);
        }
      });
    }
  }
  setSetting('lang', 'fr'); setPref('euro', false);
});
