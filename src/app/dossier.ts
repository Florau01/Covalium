// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { crystalBlock, crystalSystem, type Isotope, isException, LATTICES, seriesOf, type Sheet, SHELLS, shells, superscript, unpaired, valenceShells, wavelengthColor } from '../core/atoms';
import type { Cell } from '../core/periodic';
import { type Fonts, type Mark, measure, type Page, type TextStyle, wrap, write } from '../draw/pdf';
import { elementData, Named, prefs, RATE_DATE, say, write10 } from './atoms';
import { NAME } from './brand';
import { crystalForm, FORMS, fraction, PLACES, SIGNS } from './components/ElementSheet';
import { modeText } from './components/Nuclides';
import { familyName, type Field, FIELDS, isPredicted, lifeText, MAGNETISM, massText, money, oxShort } from './fields';
import { colon, lang, percent, tr } from './i18n';
import { crystalSource, pubchemCompound, pubchemElement, rsc, SOURCES, wikipedia, type Source } from './links';
import { FAMILY_INKS } from './poster';
import { family } from '../core/atoms';

const [W, H, SIDE, GAP] = [595.28, 841.89, 38, 24];
const COL = (W - 2 * SIDE - GAP) / 2;
const [INK, GREY, BLUE, RULE] = ['#14232b', '#4c5f67', '#1c4fa0', '#c3ced2'];
const FOOT = H - 34;

/** Morceau insécable d'une colonne : sa hauteur, et de quoi le dessiner à sa place. */
interface Block { readonly h: number; readonly draw: (x: number, y: number) => Mark[]; readonly head?: boolean }
const rgb = (c: string) => (c.startsWith('#') ? c : `#${c.match(/\d+/g)!.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`);

/** Fiche imprimable d'un élément : A4 en deux colonnes, liens compris. */
export function dossier(s: Sheet, c: Cell, isotopes: readonly Isotope[], withIsotopes: boolean, fonts: Fonts): Page[] {
  const T = (t: string, x: number, y: number, o: TextStyle) => write(fonts, t, x, y, { color: INK, ...o });
  const guess = tr('prédit');

  // ---------------------------------------------------------------- briques
  const heading = (t: string): Block => ({ h: 27, head: true, draw: (x, y) => [...T(t, x, y + 19, { size: 12.5, bold: true, color: BLUE }), { kind: 'line', x, y: y + 23.5, x2: x + COL, y2: y + 23.5, width: 0.8, color: BLUE }] });
  const sub = (t: string): Block => ({ h: 15, head: true, draw: (x, y) => T(t, x, y + 11, { size: 9, bold: true }) });
  const para = (t: string, o: { size?: number; color?: string; width?: number } = {}): Block => {
    const size = o.size ?? 8.6;
    const lines = wrap(fonts, t, o.width ?? COL, size);
    return { h: lines.length * size * 1.34 + 4, draw: (x, y) => lines.flatMap((l, i) => T(l, x, y + size + 1 + i * size * 1.34, { size, color: o.color ?? INK })) };
  };
  const note = (t: string) => para(t, { size: 7.8, color: GREY });
  const row = (label: string, value: string, predicted = false): Block => {
    const size = 8.8;
    const lab = Math.min(COL * 0.52, measure(fonts, label, size));
    const lines = wrap(fonts, value, COL - lab - 10 - (predicted ? 30 : 0), size);
    const names = wrap(fonts, label, COL * 0.52, size);
    const n = Math.max(lines.length, names.length);
    return {
      h: n * 11 + 3.4,
      draw: (x, y) => [
        ...names.flatMap((l, i) => T(l, x, y + 10 + i * 11, { size, color: GREY })),
        ...lines.flatMap((l, i) => T(l, x + COL - (predicted ? 30 : 0), y + 10 + i * 11, { size, anchor: 'end' })),
        ...(predicted ? T(guess, x + COL, y + 10, { size: 7, color: '#9a5200', italic: true, anchor: 'end' }) : []),
        { kind: 'line', x, y: y + n * 11 + 2.6, x2: x + COL, y2: y + n * 11 + 2.6, width: 0.3, color: RULE },
      ],
    };
  };
  const rows = (fields: readonly Field[]): Block[] => fields.flatMap((f) => { const t = f.text(s); return t === null ? [] : [row(tr(f.label), t, isPredicted(s, f.key))]; });
  const linked = (t: string, url: string, x: number, y: number, size: number): Mark[] => [...T(t, x, y, { size, color: BLUE }), { kind: 'link', x, y: y - size, w: measure(fonts, t, size), h: size * 1.35, url }];
  const sources = (list: readonly Source[], extra: readonly (readonly [string, string])[] = []): Block => {
    const all: (readonly [string, string])[] = [...list.map((k): readonly [string, string] => [tr(SOURCES[k][0]), SOURCES[k][1]]), ...extra];
    const size = 7.2;
    const lead = `${tr('Sources')}${colon()}`;
    // Chaque source reste entière sur sa ligne.
    const spots: { t: string; url: string; dx: number; line: number }[] = [];
    let dx = measure(fonts, lead, size); let line = 0;
    for (const [t, url] of all) {
      const w = measure(fonts, t, size);
      if (dx + w > COL) { dx = 0; line++; }
      spots.push({ t, url, dx, line });
      dx += w + 8;
    }
    return { h: (line + 1) * 10 + 5, draw: (x, y) => [...T(lead, x, y + 8.5, { size, color: GREY }), ...spots.flatMap((p) => linked(p.t, p.url, x + p.dx, y + 8.5 + p.line * 10, size))] };
  };

  // ---------------------------------------------------------------- rubriques
  const blocks: Block[] = [];
  const count = shells(s.conf);
  const val = new Map<number, number>();
  for (const v of valenceShells(s.conf)) val.set(v.n, (val.get(v.n) ?? 0) + v.e);
  const odd = unpaired(s.conf);
  blocks.push(heading(tr('Électrons')));
  blocks.push({
    h: 126,
    draw: (x, y) => {
      const [cx, cy] = [x + 58, y + 60];
      const step = 42 / count.length;
      const marks: Mark[] = [{ kind: 'disc', x: cx, y: cy, r: 13, fill: '#f8dfec', stroke: '#b01b6c' }, ...T(String(c.z), cx, cy + 3.5, { size: 10, bold: true, anchor: 'middle' })];
      count.forEach((n, i) => {
        const r = 14 + step * (i + 1);
        const outer = val.get(i + 1) ?? 0;
        const size = Math.min(2.1, (Math.PI * r) / n / 1.25);
        marks.push({ kind: 'disc', x: cx, y: cy, r, fill: null, stroke: RULE });
        for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n - Math.PI / 2; marks.push({ kind: 'disc', x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), r: size, fill: k < outer ? '#b01b6c' : BLUE }); }
      });
      const tx = x + 132;
      const N = s.iso[0] - c.z;
      const lines = [`${c.z} ${tr(c.z > 1 ? 'protons' : 'proton')}`, `${c.z} ${tr(c.z > 1 ? 'électrons' : 'électron')}`, `${N} ${tr(N > 1 ? 'neutrons' : 'neutron')} (${superscript(s.iso[0])}${s.s})`];
      lines.forEach((l, i) => marks.push(...T(l, tx, y + 24 + i * 13, { size: 9.2 })));
      count.forEach((n, i) => marks.push(...T(SHELLS[i], tx + i * 17 + 7, y + 76, { size: 8, color: GREY, anchor: 'middle' }), ...T(String(n), tx + i * 17 + 7, y + 88, { size: 9.2, bold: true, anchor: 'middle' })));
      return marks;
    },
  });
  blocks.push(...rows(FIELDS.electrons), note(`${odd === 0 ? tr('Tous les électrons sont appariés.') : odd === 1 ? tr('Un électron célibataire.') : tr('{n} électrons célibataires.', { n: odd })}${isException(c.z, s.conf) ? ` ${tr('La configuration s’écarte de la règle de Klechkowski.')}` : ''}`), sources(['asd']));

  blocks.push(heading(tr('Réactivité')));
  const oxGuess = !!s.pred?.includes('ox');
  if (s.ox.length > 1) {
    if (s.oxc) blocks.push(row(tr('Degrés d’oxydation courants'), oxShort(s.oxc), oxGuess));
    const rare = s.ox.filter((n) => n !== 0 && !s.oxc?.includes(n));
    if (rare.length) blocks.push(row(tr(s.oxc ? 'Plus rares' : 'Degrés d’oxydation'), oxShort(rare), oxGuess));
  } else blocks.push(note(tr('Aucun composé chimique stable connu.')));
  blocks.push(...rows(FIELDS.reactivity));
  if (s.ei.length > 1) {
    const list = s.ei.slice(1, 6).map((e, i) => `${i + 2}${lang.value === 'fr' ? 'e' : ['nd', 'rd'][i] ?? 'th'}${colon()}${write10(e, 4)}${s.eic !== undefined && i + 1 >= s.eic ? '*' : ''}`);
    blocks.push(row(tr('Ionisations suivantes (eV)'), list.map((t) => t.replace(/ /g, '\u00a0')).join(', ')));
    if (list.some((t) => t.endsWith('*'))) blocks.push(note(`* ${tr('Calculé ou extrapolé : jamais mesuré')}`));
  }
  if (s.pot) {
    blocks.push(sub(tr('Potentiels standard à 25 °C')));
    const pretty = (t: string) => {
      const m = /^(.*?)(?:\^?(\d*[+-]))?$/.exec(t.includes('^') || /^[A-Z][a-z]?\d*[+-]$/.test(t) ? t : t.replace(/([+-])$/, '^$1'))!;
      return m[1].replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]) + (m[2] ?? '').replace(/[\d+-]/g, (d) => (d === '+' ? '⁺' : d === '-' ? '⁻' : superscript(Number(d))));
    };
    for (const [a, b, v] of s.pot) blocks.push(row(`${pretty(a)} / ${pretty(b)}`, `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.')}\u00a0V`));
  }
  blocks.push(sources(['ox', 'asd', 'pymatgen', ...(s.pot ? (['redox'] as const) : [])]));

  const radii = rows(FIELDS.radii);
  if (radii.length) blocks.push(heading(tr('Rayons')), ...radii, sources(['mendeleev', 'cordero', 'pymatgen']));
  blocks.push(heading(tr('Matière')), ...rows(FIELDS.matter), ...(s.s === 'He' ? [note(tr('L’hélium ne gèle à aucune température sous une atmosphère : il lui faut environ 25 atmosphères.'))] : []), sources(['mendeleev', 'pymatgen']));

  const cr = s.cr;
  blocks.push(heading(tr('Cristal')));
  if (!cr) blocks.push(note(tr('Structure cristalline inconnue.')));
  else {
    if (cr.at) {
      const lump = crystalBlock(cr, 1);
      // Vue fixe, légèrement plongeante ; les atomes du fond passent d'abord.
      const [ca, sa, cb, sb] = [Math.cos(0.42), Math.sin(0.42), Math.cos(-1.22), Math.sin(-1.22)];
      const turn = (p: { x: number; y: number; z: number }) => { const [u, v] = [p.x * ca - p.y * sa, p.x * sa + p.y * ca]; return { x: u, y: -(v * cb - p.z * sb), z: v * sb + p.z * cb }; };
      const atoms = lump.atoms.map(turn);
      const edges = lump.edges.map(([a, b]) => [turn(a), turn(b)] as const);
      const all = [...atoms, ...edges.flat()];
      const span = (k: 'x' | 'y') => { const l = all.map((p) => p[k]); return [Math.min(...l), Math.max(...l)] as const; };
      const [[x0, x1], [y0, y1]] = [span('x'), span('y')];
      const k = Math.min((COL - 60) / (x1 - x0 || 1), 118 / (y1 - y0 || 1));
      const r = Math.min(7.5, lump.near * 0.2 * k);
      blocks.push({
        h: (y1 - y0) * k + 2 * r + 10,
        draw: (x, y) => {
          const at = (p: { x: number; y: number }) => [x + COL / 2 + (p.x - (x0 + x1) / 2) * k, y + r + 5 + (p.y - y0) * k] as const;
          const line = (a: { x: number; y: number }, b: { x: number; y: number }, width: number, color: string): Mark => { const [p, q] = [at(a), at(b)]; return { kind: 'line', x: p[0], y: p[1], x2: q[0], y2: q[1], width, color }; };
          return [
            ...edges.map(([a, b]) => line(a, b, 0.7, '#8fa0a8')), ...lump.bonds.map(([a, b]) => line(atoms[a], atoms[b], 2, '#8fb0de')),
            ...[...atoms].sort((a, b) => a.z - b.z).map((p): Mark => { const [px, py] = at(p); return { kind: 'disc', x: px, y: py, r, fill: '#6f97d6', stroke: BLUE, width: 0.6 }; }),
          ];
        },
      });
    }
    const [name, text] = LATTICES[cr.k];
    const form = crystalForm(cr);
    const L = (v: number) => v.toFixed(3).replace('.', lang.value === 'fr' ? ',' : '.');
    blocks.push(para(`${tr(name)}${form ? ` (${form})` : ''}${cr.src === 'prédit' ? ` (${guess})` : ''}. ${tr(text)}`));
    if (cr.a && cr.sg) {
      const [a, b, d] = cr.a;
      const cubic = a === b && b === d && cr.g!.every((v) => v === 90);
      const tilt = cr.g!.find((v) => v !== 90 && v !== 120);
      blocks.push(row(tr('Système cristallin'), tr(crystalSystem(cr.n!))), row(tr('Groupe d’espace'), `${cr.sg.replace(/_(\d)/g, (_, v: string) => '₀₁₂₃₄₅₆₇₈₉'[Number(v)]).replace(/-/g, '−')} (n° ${cr.n})`));
      blocks.push(row(tr('Paramètres de maille'), cubic ? `a = ${L(a)} Å` : `${Math.abs(a - b) < 1e-6 ? `a = ${L(a)}` : `a = ${L(a)}, b = ${L(b)}`}, c = ${L(d)} Å${tilt ? `, β = ${write10(tilt, 4)}°` : ''}`));
      if (cr.cn) blocks.push(row(tr('Coordinence'), String(cr.cn)));
      if (cr.T) blocks.push(row(tr('Mesuré à'), `${cr.T} K`));
    }
    if (s.s === 'Cl') blocks.push(note(tr('Maille et longueur de liaison mesurées ; orientation des molécules reprise du brome, de même structure.')));
    const from = crystalSource(cr.src);
    if (from.length || cr.src === 'CRC') blocks.push(sources(cr.src === 'CRC' ? ['mendeleev'] : [], from));
  }

  const field = rows(FIELDS.field);
  blocks.push(heading(tr('Électricité, magnétisme, lumière')), ...(field.length ? [...field, ...(s.mag ? [note(tr(MAGNETISM[s.mag][1]))] : []), sources(['pymatgen', 'supra'])] : [note(tr('Rien n’a encore été mesuré.'))]));

  blocks.push(heading(tr('Spectre d’émission')));
  if (!s.raies) blocks.push(note(tr('Aucune raie visible n’a été mesurée pour cet élément.')));
  else {
    const lines = s.raies;
    const nm = (v: number) => v.toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.');
    blocks.push({
      h: 50,
      draw: (x, y) => {
        const X = (w: number) => x + ((w - 380) / 410) * COL;
        return [
          { kind: 'box', x, y: y + 4, w: COL, h: 32, r: 0, fill: '#0b1115' },
          ...lines.map(([w, i]): Mark => ({ kind: 'line', x: X(w), y: y + 4.6, x2: X(w), y2: y + 35.4, width: 0.35 + i / 150, color: rgb(wavelengthColor(w)) })),
          ...[400, 500, 600, 700].flatMap((w) => T(`${w} nm`, X(w), y + 45, { size: 7, color: GREY, anchor: 'middle' })),
        ];
      },
    }, row(tr('Raies les plus intenses'), [...lines].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w]) => nm(w)).join(lang.value === 'fr' ? '\u00a0; ' : ', ') + '\u00a0nm'));
  }
  blocks.push(sources(['handbook']));

  const stable = isotopes.filter((x) => x[3] < 0).length;
  blocks.push(heading(tr('Noyau')), row(tr('Radioactivité'), s.radio ? tr('Tous ses isotopes sont radioactifs') : stable === 1 ? tr('1 isotope stable') : tr('{n} isotopes stables', { n: stable })));
  blocks.push(row(tr(s.radio ? 'Isotope le plus stable' : 'Isotope le plus abondant'), `${superscript(s.radio ? s.viea : s.iso[0])}${s.s}${s.radio ? '' : `, ${percent(write10(s.iso[1], 4))}`}`));
  if (s.radio) blocks.push(row(tr('Sa demi-vie'), lifeText(s.vie)));
  blocks.push(sources(['nubase']));

  blocks.push(heading(tr('Abondance')));
  if (s.ab) {
    for (const [k, n] of PLACES) if (s.ab[k]) blocks.push(row(tr(n), fraction(s.ab[k]!)));
    blocks.push(note(tr('En masse, sauf l’air, en volume.')), sources(['abundance', ...(s.ab.h ? (['body'] as const) : [])]));
  } else blocks.push(note(tr(['Tc', 'Pm', 'Np', 'Pu', 'At', 'Fr'].includes(s.s) ? 'Seulement à l’état de traces dans la nature.' : 'Élément artificiel : il n’existe pas dans la nature en quantité mesurable.')));

  blocks.push(heading(tr('Prix')));
  if (s.prix) {
    const p = s.prix;
    blocks.push(row(tr('par kilogramme, en {y}', { y: p[2] }), p[0] === p[1] ? money(p[0]) : tr('{a} à {b}', { a: money(p[0]), b: money(p[1]) })));
    if (prefs.value.euro) blocks.push(note(`1 € = ${String(prefs.value.rate).replace('.', lang.value === 'fr' ? ',' : '.')} $${prefs.value.rate === 1.0704 ? ` (${say(RATE_DATE)})` : ''}`));
    blocks.push(note(tr('Ordre de grandeur : le prix change avec la pureté, la quantité et l’année.')), sources(prefs.value.euro ? ['price', 'ecb'] : ['price']));
  } else blocks.push(note(tr('Pas de prix : l’élément n’est pas vendu.')));

  blocks.push(heading(tr('Dangers')));
  const code = (h: string) => (h.startsWith('EUH') ? h : `H${h}`);
  const hazards = [...new Set(s.clp?.flatMap(([, l]) => l.map(code)))];
  const signs = [...(s.radio ? [tr('Radioactif')] : []), ...SIGNS.filter(([, , r]) => hazards.some((h) => r.test(h))).map(([, n]) => tr(n))];
  if (signs.length) blocks.push(para(signs.join(', '), { size: 9.2, color: '#b3261e' }));
  if (s.clp) {
    const words = elementData.value!.h;
    for (const [form, l] of s.clp) { if (form) blocks.push(sub(tr(FORMS[form]))); for (const h of l) blocks.push(para(`${code(h)}${colon()}${say(words[code(h)])}`)); }
    blocks.push(note(tr('Classification européenne de l’élément seul ; ses composés peuvent être plus ou moins dangereux. Lis toujours la fiche de sécurité du produit utilisé.')));
  } else blocks.push(para(tr(s.radio ? 'Le danger principal est son rayonnement : pas de classification chimique harmonisée en Europe.' : ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'N'].includes(s.s) ? 'Pas de classification harmonisée. Un gaz non toxique, mais il peut asphyxier dans un local fermé en remplaçant l’oxygène.' : 'Pas de classification harmonisée en Europe pour l’élément seul. Beaucoup de métaux en poudre fine sont inflammables, et certains de ses composés peuvent être dangereux.')));
  blocks.push(sources(['clp']));

  // ---------------------------------------------------------------- en-tête
  const top: Mark[] = [];
  const full = W - 2 * SIDE;
  top.push({ kind: 'box', x: SIDE, y: 34, w: 92, h: 92, r: 6, fill: FAMILY_INKS[family(c.z)], stroke: '#9fb0b7' }, ...T(String(c.z), SIDE + 8, 49, { size: 12 }), ...T(c.symbol, SIDE + 46, 92, { size: 42, bold: true, anchor: 'middle' }), ...T(`${massText(s)} g/mol`, SIDE + 46, 116, { size: 10.5, anchor: 'middle' }));
  const tx = SIDE + 108;
  top.push(...T(Named(c), tx, 58, { size: 26, bold: true }), ...T(`${familyName(c.z)}, ${tr('période {p}', { p: c.period })}${c.group ? `, ${tr('groupe {g}', { g: c.group })}${seriesOf(c) ? ` (${say(seriesOf(c)!)})` : ''}` : ''}, ${tr('bloc {b}', { b: c.block })}`, tx, 75, { size: 10.5, color: GREY }));
  const look = say(s.look);
  top.push(...T(look[0].toUpperCase() + look.slice(1), tx, 90, { size: 10.5, color: GREY, max: full - 108 }));
  const facts = [`${tr('Découverte')}${colon()}${typeof s.an === 'number' ? s.an : say(s.an)}, ${say(s.qui)}`, `CAS ${s.cas}${s.cid ? `, PubChem ${s.cid}` : ''}, SMILES ${s.smi}`];
  facts.forEach((t, i) => top.push(...T(t, tx, 105 + i * 13, { size: 9, max: full - 108 })));
  if (s.cid) { const at = tx + measure(fonts, `CAS ${s.cas}, `, 9); top.push({ kind: 'link', x: at, y: 109, w: measure(fonts, `PubChem ${s.cid}`, 9), h: 12, url: pubchemCompound(s.cid) }); }
  let y0 = 138;
  for (const [t, size] of [[say(s.texte), 10], [`${tr('Le savais-tu ?')} ${say(s.fait)}`, 9.4]] as const) for (const l of wrap(fonts, t, full, size)) { y0 += size * 1.36; top.push(...T(l, SIDE, y0, { size })); }
  y0 += 16;
  let lx = SIDE;
  for (const [n, u] of [[tr('Wikipédia'), wikipedia(c)], ['PubChem', pubchemElement(c)], ['RSC', rsc(c)], [SOURCES.ciaaw[0], SOURCES.ciaaw[1]], [tr(SOURCES.discovery[0]), SOURCES.discovery[1]]] as const) { top.push(...linked(n, u, lx, y0, 9)); lx += measure(fonts, n, 9) + 16; }
  y0 += 6;

  // ---------------------------------------------------------------- mise en colonnes
  const pages: Mark[][] = [];
  /** Range des morceaux dans deux colonnes hautes de `room` ; renvoie le nombre de morceaux placés. */
  const flow = (list: readonly Block[], from: number, room: number) => {
    const marks: Mark[] = []; let i = 0;
    for (const x of [SIDE, SIDE + COL + GAP]) {
      let y = from;
      while (i < list.length) {
        // Un titre ne reste jamais seul au bas d'une colonne.
        let need = 0; let j = i;
        while (list[j]?.head) need += list[j++].h;
        need += list[j]?.h ?? 0;
        // Les deux lignes qui suivent un titre l'accompagnent.
        if (j > i) for (let k = 0; k < 2 && list[j + 1] && !list[j + 1].head; k++) need += list[++j].h;
        if (y + need > from + room && y > from) break;
        for (; i <= j && i < list.length; i++) { marks.push(...list[i].draw(x, y)); y += list[i].h; }
      }
    }
    return { marks, done: i };
  };
  let rest: readonly Block[] = blocks;
  let from = y0;
  while (rest.length) {
    const room = FOOT - from;
    let r = flow(rest, from, room);
    // Dernière page : on rapproche le bas des deux colonnes.
    if (r.done === rest.length) { let [lo, hi] = [40, room]; for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (flow(rest, from, mid).done === rest.length) hi = mid; else lo = mid; } r = flow(rest, from, hi); }
    pages.push(pages.length ? r.marks : [...top, ...r.marks]);
    rest = rest.slice(r.done);
    from = 40;
  }

  if (withIsotopes) {
    const cols = [[tr('Isotope'), 0, 'start'], [tr('Neutrons'), 92, 'end'], [tr('Abondance'), 168, 'end'], [tr('Demi-vie'), 186, 'start'], [tr('Désintégration'), 300, 'start'], [tr('Spin et parité'), full, 'end']] as const;
    const line = 13;
    const per = Math.floor((FOOT - 96) / line);
    for (let k = 0; k < isotopes.length; k += per) {
      const m: Mark[] = [...T(`${tr('Isotopes')}${colon()}${Named(c)}`, SIDE, 56, { size: 15, bold: true, color: BLUE }), ...linked(SOURCES.nubase[0], SOURCES.nubase[1], W - SIDE - measure(fonts, SOURCES.nubase[0], 8), 56, 8)];
      for (const [t, dx, anchor] of cols) m.push(...T(t, SIDE + dx, 78, { size: 8.4, bold: true, anchor }));
      isotopes.slice(k, k + per).forEach((x, i) => {
        const y = 93 + i * line;
        if (i % 2 === 0) m.push({ kind: 'box', x: SIDE - 4, y: y - 9.5, w: full + 8, h: line, r: 0, fill: x[3] < 0 ? '#dbe6f7' : '#f3f6f7' });
        else if (x[3] < 0) m.push({ kind: 'box', x: SIDE - 4, y: y - 9.5, w: full + 8, h: line, r: 0, fill: '#e6eefa' });
        const cells = [`${superscript(x[0])}${c.symbol}`, String(x[0] - c.z), x[2] > 0 ? percent(write10(x[2], 4)) : '', x[3] === 0 ? tr('non mesurée') : lifeText(x[3]), x[3] < 0 ? '' : modeText(x) || tr('inconnue'), x[4].replace('-', '−')];
        cells.forEach((t, j) => { if (t) m.push(...T(t, SIDE + cols[j][1], y, { size: 8.6, anchor: cols[j][2], max: [80, 60, 70, 106, 150, 60][j] })); });
      });
      pages.push(m);
    }
  }
  return pages.map((marks, i) => ({ name: i ? `${Named(c)} ${i + 1}` : Named(c), width: W, height: H, marks: [...marks, ...T(NAME, SIDE, H - 18, { size: 7.5, bold: true, color: GREY }), ...T(`${Named(c)}, ${i + 1}/${pages.length}`, W - SIDE, H - 18, { size: 7.5, color: GREY, anchor: 'end' })] }));
}
