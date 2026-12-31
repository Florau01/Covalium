// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import brand from '../../marque/marque.json';
/** Pages vectorielles : les mêmes tracés donnent l'aperçu à l'écran et le fichier PDF. */

export interface FontData {
  readonly data: string; readonly glyphs: Readonly<Record<string, readonly [number, number]>>;
  readonly box: readonly number[]; readonly ascent: number; readonly descent: number; readonly cap: number; readonly weight: number;
}
export interface Fonts { readonly regular: FontData; readonly bold: FontData }
export type Mark =
  | { readonly kind: 'box'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly r: number; readonly fill: string; readonly stroke?: string }
  | { readonly kind: 'line'; readonly x: number; readonly y: number; readonly x2: number; readonly y2: number; readonly width: number; readonly color: string }
  | { readonly kind: 'disc'; readonly x: number; readonly y: number; readonly r: number; readonly fill: string | null; readonly stroke?: string; readonly width?: number }
  /** Zone cliquable vers une page extérieure. */
  | { readonly kind: 'link'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly url: string }
  | { readonly kind: 'text'; readonly x: number; readonly y: number; readonly size: number; readonly text: string; readonly color: string; readonly bold: boolean; readonly italic: boolean };
export interface Page { readonly name: string; readonly width: number; readonly height: number; readonly marks: readonly Mark[] }
export interface TextStyle { readonly size: number; readonly color?: string; readonly bold?: boolean; readonly italic?: boolean; readonly anchor?: 'start' | 'middle' | 'end'; readonly max?: number }

const HIGH = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ᵐᵉ';
const LOW = '₀₁₂₃₄₅₆₇₈₉';
/** L'espace fine manque à la police : l'insécable la remplace. */
const glyphOf = (f: FontData, c: string) => (Object.hasOwn(f.glyphs, c) ? f.glyphs[c] : f.glyphs[c === '\u202f' ? '\u00a0' : '?']);
export const covered = (f: FontData, text: string): boolean => [...text].every((c) => c === '\u202f' || HIGH.includes(c) || LOW.includes(c) || Object.hasOwn(f.glyphs, c));
/** Chiffres ordinaires d'un exposant ou d'un indice. */
const flat = (t: string) => [...t].map((c) => (HIGH.includes(c) ? '0123456789+−me'[HIGH.indexOf(c)] : String(LOW.indexOf(c)))).join('');
const parts = (text: string) => text.split(/([⁰¹²³⁴-⁹⁺⁻ᵐᵉ]+|[₀-₉]+)/).filter(Boolean);
const advance = (f: FontData, text: string, size: number) => [...text].reduce((n, c) => n + glyphOf(f, c)[1], 0) * size / 1000;

/** Largeur d'un texte, exposants compris. */
export const measure = (fonts: Fonts, text: string, size: number, bold = false): number =>
  parts(text).reduce((w, t) => w + (HIGH.includes(t[0]) || LOW.includes(t[0]) ? advance(bold ? fonts.bold : fonts.regular, flat(t), size * 0.68) : advance(bold ? fonts.bold : fonts.regular, t, size)), 0);
/** Coupe un texte en lignes ; un mot trop long passe seul sur sa ligne. */
export function wrap(fonts: Fonts, text: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/[ \n]+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(fonts, next, size, bold) > width) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}

/** Écrit un texte, exposants et indices compris ; `max` réduit le corps pour tenir en largeur. */
export function write(fonts: Fonts, text: string, x: number, y: number, style: TextStyle): Mark[] {
  const f = style.bold ? fonts.bold : fonts.regular;
  const runs = parts(text).map((t) => {
    const up = HIGH.includes(t[0]); const down = LOW.includes(t[0]);
    return { t: up || down ? flat(t) : t, k: up || down ? 0.68 : 1, dy: up ? -0.34 : down ? 0.14 : 0 };
  });
  const natural = runs.reduce((n, r) => n + advance(f, r.t, style.size * r.k), 0);
  const size = style.max && natural > style.max ? style.size * style.max / natural : style.size;
  let at = x - (style.anchor === 'middle' ? 0.5 : style.anchor === 'end' ? 1 : 0) * natural * size / style.size;
  return runs.map((r): Mark => {
    const m: Mark = { kind: 'text', x: at, y: y + r.dy * size, size: size * r.k, text: r.t, color: style.color ?? '#14232b', bold: !!style.bold, italic: !!style.italic };
    at += advance(f, r.t, size * r.k);
    return m;
  });
}

// ---------------------------------------------------------------- fichier

const n = (x: number) => { if (!Number.isFinite(x)) throw new Error('Tracé impossible'); return String(Math.round(x * 1000) / 1000); };
const ink = (hex: string) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
const hex4 = (x: number) => x.toString(16).padStart(4, '0');
const utf16 = (t: string) => `<feff${[...Array(t.length).keys()].map((i) => hex4(t.charCodeAt(i))).join('')}>`;
const latin = (t: string) => Uint8Array.from(t, (c) => c.charCodeAt(0));

async function deflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (!('CompressionStream' in globalThis)) return null;
  const out = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function drawing(p: Page, fonts: Fonts): string {
  const out: string[] = [];
  const Y = (y: number) => n(p.height - y);
  for (const m of p.marks) {
    if (m.kind === 'box') {
      const { x, y, w, h } = m; const r = Math.min(m.r, w / 2, h / 2); const k = r * 0.4477;
      const [X, Z] = [x + w, y + h];
      out.push(`${ink(m.fill)} rg${m.stroke ? ` ${ink(m.stroke)} RG 0.5 w` : ''}`,
        `${n(x + r)} ${Y(y)} m ${n(X - r)} ${Y(y)} l ${n(X - k)} ${Y(y)} ${n(X)} ${Y(y + k)} ${n(X)} ${Y(y + r)} c ${n(X)} ${Y(Z - r)} l ${n(X)} ${Y(Z - k)} ${n(X - k)} ${Y(Z)} ${n(X - r)} ${Y(Z)} c`,
        `${n(x + r)} ${Y(Z)} l ${n(x + k)} ${Y(Z)} ${n(x)} ${Y(Z - k)} ${n(x)} ${Y(Z - r)} c ${n(x)} ${Y(y + r)} l ${n(x)} ${Y(y + k)} ${n(x + k)} ${Y(y)} ${n(x + r)} ${Y(y)} c h ${m.stroke ? 'B' : 'f'}`);
    } else if (m.kind === 'line') {
      out.push(`${ink(m.color)} RG ${n(m.width)} w 1 J ${n(m.x)} ${Y(m.y)} m ${n(m.x2)} ${Y(m.y2)} l S`);
    } else if (m.kind === 'disc') {
      const { x, y, r } = m; const k = r * 0.5523;
      out.push(`${m.fill ? `${ink(m.fill)} rg ` : ''}${m.stroke ? `${ink(m.stroke)} RG ${n(m.width ?? 0.5)} w ` : ''}${n(x + r)} ${Y(y)} m ${n(x + r)} ${Y(y + k)} ${n(x + k)} ${Y(y + r)} ${n(x)} ${Y(y + r)} c ${n(x - k)} ${Y(y + r)} ${n(x - r)} ${Y(y + k)} ${n(x - r)} ${Y(y)} c`,
        `${n(x - r)} ${Y(y - k)} ${n(x - k)} ${Y(y - r)} ${n(x)} ${Y(y - r)} c ${n(x + k)} ${Y(y - r)} ${n(x + r)} ${Y(y - k)} ${n(x + r)} ${Y(y)} c h ${m.fill && m.stroke ? 'B' : m.fill ? 'f' : 'S'}`);
    } else if (m.kind === 'text') {
      const f = m.bold ? fonts.bold : fonts.regular;
      out.push(`BT ${ink(m.color)} rg /${m.bold ? 'B' : 'R'} ${n(m.size)} Tf 1 0 ${m.italic ? '0.2' : '0'} 1 ${n(m.x)} ${Y(m.y)} Tm <${[...m.text].map((c) => hex4(glyphOf(f, c)[0])).join('')}> Tj ET`);
    }
  }
  return out.join('\n');
}

/** Une adresse ne garde que des caractères sans effet dans une chaîne PDF. */
const safeUrl = (u: string) => encodeURI(decodeURI(u)).replace(/[()\\<>\s]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`);
function annots(p: Page): string {
  const list = p.marks.flatMap((m) => (m.kind === 'link' && /^https:/.test(m.url) ? [`<< /Type /Annot /Subtype /Link /Rect [${n(m.x)} ${n(p.height - m.y - m.h)} ${n(m.x + m.w)} ${n(p.height - m.y)}] /Border [0 0 0] /A << /S /URI /URI (${safeUrl(m.url)}) >> >>`] : []));
  return list.length ? ` /Annots [${list.join(' ')}]` : '';
}

/** Assemble un PDF 1.7 : dessin vectoriel, police incluse, texte sélectionnable, un signet par page. */
export async function toPdf(pages: readonly Page[], fonts: Fonts, title: string, lang: string): Promise<Blob> {
  const objects: Uint8Array[][] = [];
  const add = (...parts: (string | Uint8Array)[]) => objects.push(parts.map((x) => (typeof x === 'string' ? latin(x) : x)));
  const stream = async (data: Uint8Array, extra = '') => {
    const small = await deflate(data);
    const body = small ?? data;
    add(`<< /Length ${body.length}${small ? ' /Filter /FlateDecode' : ''}${extra} >>\nstream\n`, body, '\nendstream');
  };
  // 1 catalogue, 2 pages, 3 informations, 4 signets, 5 à 14 polices, puis trois objets par page.
  const first = 15;
  const kid = (i: number) => first + i * 3;
  add(`<< /Type /Catalog /Pages 2 0 R /Outlines 4 0 R /Lang (${lang}) /ViewerPreferences << /DisplayDocTitle true >>${pages.length > 1 ? ' /PageMode /UseOutlines' : ''} >>`);
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${kid(i)} 0 R`).join(' ')}] >>`);
  add(`<< /Title ${utf16(title)} /Creator (${brand.name}) >>`);
  add(`<< /Type /Outlines /Count ${pages.length} /First ${kid(0) + 2} 0 R /Last ${kid(pages.length - 1) + 2} 0 R >>`);
  for (const [i, f] of [fonts.regular, fonts.bold].entries()) {
    const at = 5 + i * 5;
    const name = `COVALI+AtkinsonHyperlegibleNext-${i ? 'Bold' : 'Regular'}`;
    const glyphs = Object.entries(f.glyphs).sort((a, b) => a[1][0] - b[1][0]);
    add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${at + 1} 0 R] /ToUnicode ${at + 4} 0 R >>`);
    add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${at + 2} 0 R /CIDToGIDMap /Identity /DW 500 /W [${glyphs.map(([, [g, w]]) => `${g} [${w}]`).join(' ')}] >>`);
    add(`<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [${f.box.join(' ')}] /ItalicAngle 0 /Ascent ${f.ascent} /Descent ${f.descent} /CapHeight ${f.cap} /StemV ${i ? 140 : 80} /FontWeight ${f.weight} /FontFile2 ${at + 3} 0 R >>`);
    const bytes = latin(atob(f.data));
    await stream(bytes, ` /Length1 ${bytes.length}`);
    const chars: string[] = [];
    for (let k = 0; k < glyphs.length; k += 100) { const part = glyphs.slice(k, k + 100); chars.push(`${part.length} beginbfchar\n${part.map(([c, [g]]) => `<${hex4(g)}> <${hex4(c.charCodeAt(0))}>`).join('\n')}\nendbfchar`); }
    await stream(latin(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def /CMapType 2 def\n1 begincodespacerange <0000> <ffff> endcodespacerange\n${chars.join('\n')}\nendcmap CMapName currentdict /CMap defineresource pop end end`));
  }
  for (const [i, p] of pages.entries()) {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.width)} ${n(p.height)}] /Resources << /Font << /R 5 0 R /B 10 0 R >> >> /Contents ${kid(i) + 1} 0 R${annots(p)} >>`);
    await stream(latin(drawing(p, fonts)));
    add(`<< /Title ${utf16(p.name)} /Parent 4 0 R /Dest [${kid(i)} 0 R /Fit]${i ? ` /Prev ${kid(i - 1) + 2} 0 R` : ''}${i < pages.length - 1 ? ` /Next ${kid(i + 1) + 2} 0 R` : ''} >>`);
  }
  const parts: Uint8Array[] = [Uint8Array.of(...latin('%PDF-1.7\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10)];
  let size = parts[0].length;
  const put = (x: Uint8Array) => { parts.push(x); size += x.length; };
  const places = objects.map((o, i) => { const at = size; put(latin(`${i + 1} 0 obj\n`)); o.forEach(put); put(latin('\nendobj\n')); return at; });
  const table = size;
  put(latin(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`));
  return new Blob(parts as Uint8Array<ArrayBuffer>[], { type: 'application/pdf' });
}
