// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  boxes, crystalBlock, crystalSystem, type ElementData, FAMILY_NAMES, family, type Isotope, isException, klechkowski, LATTICES, lifeScale, lifetime, LINES, magnitude, matches, NO_FILTER, phaseAt, type Sheet, shells, short, subshells, trend, unpaired,
  valenceElectrons, valences, wavelengthColor,
} from '../../src/core/atoms';
import { atomicMass } from '../../src/core/elements';
import { ELEMENTS } from '../../src/core/metals';
import { PERIODIC } from '../../src/core/periodic';
import raw from '../../src/data/elements.json';
import rawIsotopes from '../../src/data/isotopes.json';
import { cleanPrefs, elementData, RATE, write10 } from '../../src/app/atoms';
import { SOURCES, wikipedia } from '../../src/app/links';
import { type Field, FIELDS, LINE_NAMES, lifeShort, lifeText, cellLines, lineText, MAGNETISM, massText } from '../../src/app/fields';
import { EN } from '../../src/app/en';
import { lang } from '../../src/app/i18n';
import { ask } from '../../src/app/components/ElementQuiz';
import { neighbour } from '../../src/app/components/Periodic';

vi.hoisted(() => { (globalThis as Record<string, unknown>).matchMedia = () => ({ matches: false, addEventListener: () => {} }); });

const data = raw as unknown as ElementData;
const isotopes = rawIsotopes as unknown as Record<string, Isotope[]>;
const F = (s: string): Sheet => data.fiches.find((f) => f.s === s)!;
elementData.value = data;
afterEach(() => { lang.value = 'fr'; });

describe('électrons', () => {
  it('chaque configuration a autant d’électrons que de protons, et respecte les capacités', () => {
    data.fiches.forEach((f, i) => {
      const s = subshells(f.conf);
      expect(s.reduce((t, x) => t + x.e, 0), f.s).toBe(i + 1);
      expect(shells(f.conf).reduce((t, x) => t + x, 0), f.s).toBe(i + 1);
      for (const x of s) expect(x.e, f.s).toBeLessThanOrEqual(4 * x.l + 2);
    });
  });
  it('couches connues', () => {
    expect(shells(F('Fe').conf)).toEqual([2, 8, 14, 2]);
    expect(shells(F('Pd').conf)).toEqual([2, 8, 18, 18]);
    expect(shells(F('U').conf)).toEqual([2, 8, 18, 32, 21, 9, 2]);
    expect(shells(F('Og').conf)).toEqual([2, 8, 18, 32, 32, 18, 8]);
  });
  it('électrons de valence : numéro de la colonne pour les blocs s, p et d incomplets', () => {
    for (const c of PERIODIC) {
      if (!c.group) continue;
      const v = valenceElectrons(F(c.symbol).conf);
      if (c.group <= 2) expect(v, c.symbol).toBe(c.group);
      else if (c.z === 2) expect(v).toBe(2);
      else if (c.group >= 13) expect(v, c.symbol).toBe(c.group - 10);
      else if (c.group <= 10) expect(v, c.symbol).toBe(c.group);
      // Roentgenium : [Rn] 5f14 6d9 7s2 est prévu, contrairement à l’or.
      else expect(v, c.symbol).toBe(c.symbol === 'Rg' ? 11 : c.group - 10);
    }
    expect(valenceElectrons(F('Ce').conf)).toBe(4);
    expect(valenceElectrons(F('Yb').conf)).toBe(2);
  });
  it('exceptions à la règle de Klechkowski : la liste des cours', () => {
    const list = PERIODIC.filter((c) => isException(c.z, F(c.symbol).conf)).map((c) => c.symbol);
    expect(list).toEqual(['Cr', 'Cu', 'Nb', 'Mo', 'Ru', 'Rh', 'Pd', 'Ag', 'La', 'Ce', 'Gd', 'Pt', 'Au', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Cm', 'Lr']);
    expect(klechkowski(26).map((s) => `${s.n}${'spdf'[s.l]}${s.e}`).join(' ')).toBe('1s2 2s2 2p6 3s2 3p6 4s2 3d6');
  });
  it('règle de Hund', () => {
    expect(boxes({ n: 2, l: 1, e: 4 })).toEqual([2, 1, 1]);
    expect(boxes({ n: 3, l: 2, e: 6 })).toEqual([2, 1, 1, 1, 1]);
    expect([['O', 2], ['N', 3], ['Cr', 6], ['Fe', 4], ['Cu', 1], ['Gd', 8], ['Eu', 7], ['Ne', 0]].every(([s, n]) => unpaired(F(s as string).conf) === n)).toBe(true);
  });
});

describe('données', () => {
  it('118 fiches complètes, dans l’ordre, avec les mêmes masses que le reste de l’application', () => {
    expect(data.fiches.map((f) => f.s)).toEqual(PERIODIC.map((c) => c.symbol));
    for (const f of data.fiches) {
      expect(f.m, f.s).toBeCloseTo(atomicMass(f.s), 3);
      for (const p of [f.texte, f.fait, f.look, f.qui]) { expect(p[0].length, f.s).toBeGreaterThan(5); expect(p[1].length, f.s).toBeGreaterThan(5); expect(p[1], f.s).not.toMatch(/’|\|/); }
      expect(f.texte[0]).toMatch(/\.$/); expect(f.fait[1]).toMatch(/\.$/);
    }
    expect(new Set(data.fiches.map((f) => f.cas)).size).toBe(118);
  });
  it('les numéros CAS ont leur bonne clé de contrôle', () => {
    for (const f of data.fiches) { const d = f.cas.replace(/-/g, ''); const sum = [...d.slice(0, -1)].reverse().reduce((t, c, i) => t + Number(c) * (i + 1), 0); expect(sum % 10, `${f.s} ${f.cas}`).toBe(Number(d.at(-1))); }
  });
  it('fusion avant ébullition, ionisations croissantes, rayons plausibles', () => {
    for (const f of data.fiches) {
      if (f.mp && f.bp) expect(f.mp, f.s).toBeLessThan(f.bp);
      f.ei.forEach((e, i) => { if (i) expect(e, `${f.s} ${i}`).toBeGreaterThan(f.ei[i - 1]); });
      if (f.rc && f.rw) expect(f.rw, f.s).toBeGreaterThan(f.rc);
      for (const n of f.oxc ?? []) expect(f.ox, `${f.s} ${n}`).toContain(n);
      expect(f.ox).toContain(0);
      expect(Math.max(...f.ox), f.s).toBeLessThanOrEqual(9); expect(Math.min(...f.ox), f.s).toBeGreaterThanOrEqual(-5);
    }
    // Un ion ne peut pas perdre plus d'électrons que l'atome n'en a.
    data.fiches.forEach((f, i) => expect(f.ei.length).toBeLessThanOrEqual(i + 1));
  });
  it('l’état à 25 °C s’accorde avec les températures de changement d’état', () => {
    for (const f of data.fiches) if (!f.pred?.includes('mp')) { const p = phaseAt(f, 298.15); if (p !== '?') expect(p, f.s).toBe(f.ph); }
    expect(data.fiches.filter((f) => f.ph === 'l').map((f) => f.s)).toEqual(['Br', 'Hg', 'Cn', 'Fl']);
    expect(data.fiches.filter((f) => f.ph === 'g').map((f) => f.s)).toEqual(['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn']);
  });
  it('la maille redonne la masse volumique mesurée', () => {
    let n = 0;
    for (const f of data.fiches) {
      if (!f.cr?.rho || f.cr.T || f.pred?.includes('rho') || ['P', 'Pm'].includes(f.s)) continue;
      // Bore : la valeur usuelle est celle de la forme β ; plutonium, thallium et césium varient d'une source à l'autre.
      expect(Math.abs(f.cr.rho / f.rho! - 1), `${f.s} ${f.cr.rho} ${f.rho}`).toBeLessThan(f.s === 'B' ? 0.06 : 0.035);
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(78);
  });
  it('les abondances de l’Univers font 100 % en tout, et celles du corps humain presque', () => {
    const sum = (k: 'u' | 'h' | 'c') => data.fiches.reduce((t, f) => t + (f.ab?.[k] ?? 0), 0);
    expect(sum('u')).toBeCloseTo(1, 2);
    expect(sum('h')).toBeGreaterThan(0.97); expect(sum('h')).toBeLessThan(1.01);
    expect(sum('c')).toBeGreaterThan(0.97); expect(sum('c')).toBeLessThan(1.03);
  });
  it('dangers : chaque code a sa phrase dans les deux langues', () => {
    for (const f of data.fiches) for (const [, l] of f.clp ?? []) for (const c of l) { const p = data.h[c.startsWith('EUH') ? c : `H${c}`]; expect(p?.[0], c).toMatch(/\.$/); expect(p?.[1], c).toMatch(/\.$/); }
    expect(F('Pb').clp!.flatMap((x) => x[1])).toContain('360FD');
    expect(data.h.H220).toEqual(['Gaz extrêmement inflammable.', 'Extremely flammable gas.']);
  });
  it('valeurs repères, vérifiées une à une', () => {
    expect(F('W').mp).toBeCloseTo(3687, -1); expect(F('Hg').mp).toBeCloseTo(234.3, 0); expect(F('Ga').mp).toBeCloseTo(302.9, 0);
    expect(F('Os').rho).toBeCloseTo(22.59, 1); expect(F('Li').rho).toBeCloseTo(0.534, 2); expect(F('Au').rho).toBeCloseTo(19.3, 1);
    expect(F('F').en).toBe(3.98); expect(F('Cl').ea! * 96.485).toBeCloseTo(348.6, 0); expect(F('H').ei[0]).toBeCloseTo(13.598, 2); expect(F('He').ei[1]).toBeCloseTo(54.418, 2);
    expect(F('Cu').res).toBeCloseTo(1.68e-8, 9); expect(F('Fe').tc).toBe(1043); expect(F('Pb').sc).toBeCloseTo(7.19, 2);
    expect(F('Li').pot![0]).toEqual(['Li+', 'Li', -3.0401]); expect(F('F').pot![0][2]).toBe(2.87);
    expect(F('K').hf).toBeCloseTo(2.335, 2); expect(F('K').hv).toBeCloseTo(76.9, 1);
    expect(F('Ne').ena).toBeCloseTo(4.79, 1); expect(F('F').ena).toBeCloseTo(4.19, 1);
  });
  it('spectres : les raies célèbres sont là', () => {
    const near = (s: string, w: number) => F(s).raies!.some((r) => Math.abs(r[0] - w) < 0.1);
    for (const [s, w] of [['H', 656.28], ['H', 486.13], ['H', 434.05], ['Na', 589.0], ['Na', 589.59], ['He', 587.56], ['Hg', 546.07], ['Hg', 435.83], ['Tl', 535.05], ['In', 451.13], ['Li', 670.78], ['Ne', 640.22], ['Ca', 422.67], ['Sr', 460.73], ['Cs', 455.53], ['Rb', 780.0]] as const) expect(near(s, w), `${s} ${w}`).toBe(true);
    for (const f of data.fiches) for (const [w, i, ion] of f.raies ?? []) { expect(w).toBeGreaterThanOrEqual(380); expect(w).toBeLessThanOrEqual(790); expect(i).toBeGreaterThan(0); expect(i).toBeLessThanOrEqual(100); expect([1, 2]).toContain(ion); }
  });
});

describe('isotopes', () => {
  it('251 isotopes stables, abondances de somme 100 %', () => {
    expect(Object.values(isotopes).flat().filter((x) => x[3] < 0)).toHaveLength(251);
    for (const [s, l] of Object.entries(isotopes)) { const sum = l.reduce((t, x) => t + x[2], 0); if (sum) expect(sum, s).toBeCloseTo(100, 0); }
    expect(isotopes.Sn.filter((x) => x[3] < 0)).toHaveLength(10);
    expect(PERIODIC.filter((c) => F(c.symbol).radio).map((c) => c.symbol).slice(0, 3)).toEqual(['Tc', 'Pm', 'Bi']);
  });
  it('la masse molaire est la moyenne des isotopes naturels', () => {
    for (const f of data.fiches) {
      const l = isotopes[f.s].filter((x) => x[2] > 0);
      // Lithium, plomb… : la composition varie d'un gisement à l'autre, la masse aussi.
      if (l.length && !['Th', 'Pa', 'U'].includes(f.s)) expect(Math.abs(l.reduce((t, x) => t + (x[1] * x[2]) / 100, 0) - f.m), f.s).toBeLessThan(['Pb', 'Li', 'Se', 'S', 'Ge', 'Zn', 'Mo', 'Kr', 'Os'].includes(f.s) ? 0.15 : 0.06);
    }
  });
  it('demi-vies connues et écriture lisible', () => {
    const life = (s: string, a: number) => isotopes[s].find((x) => x[0] === a)!;
    expect(life('C', 14)[3] / 31556926).toBeCloseTo(5700, -2); expect(life('Tc', 99)[3] / 31556926).toBeCloseTo(211100, -3);
    expect(life('U', 238)[5]![0][0]).toBe('α'); expect(life('C', 14)[5]![0][0]).toBe('β⁻'); expect(life('K', 40)[5]!.map((m) => m[0])).toEqual(['β⁻', 'β⁺/ε']);
    expect(lifetime(3600 * 6)).toEqual(['6', 'h']); expect(lifetime(0.0007)).toEqual(['700', 'µs']); expect(lifetime(31556926)).toEqual(['1', 'an']);
    expect(lifeText(-1)).toBe('stable'); expect(lifeText(life('U', 238)[3])).toBe('4,46 × 10⁹\u00a0ans'); expect(lifeShort(life('U', 238)[3])).toBe('4,46\u00a0Ga');
    expect(lifeScale(-1)).toBe(1); expect(lifeScale(0)).toBe(0); expect(lifeScale(1)).toBeCloseTo(1 / 3, 2);
  });
});

describe('cristaux', () => {
  it('maille, sommets partagés et plus proches voisins', () => {
    const fe = crystalBlock(F('Fe').cr!, 1);
    expect(fe.atoms).toHaveLength(9); expect(fe.near).toBeCloseTo(2.482, 2); expect(fe.bonds).toHaveLength(8); expect(fe.edges).toHaveLength(12);
    const cu = crystalBlock(F('Cu').cr!, 1);
    expect(cu.atoms).toHaveLength(14); expect(cu.near).toBeCloseTo(2.556, 2);
    expect(crystalBlock(F('Si').cr!, 1).atoms).toHaveLength(18); expect(crystalBlock(F('Po').cr!, 2).atoms).toHaveLength(27); expect(crystalBlock(F('Fe').cr!, 2).edges).toHaveLength(27);
    // Distances de liaison des molécules dans leur cristal.
    for (const [s, d] of [['Cl', 1.994], ['Br', 2.27], ['I', 2.68], ['S', 2.04]] as const) expect(crystalBlock(F(s).cr!, 1).near, s).toBeCloseTo(d, 1);
  });
  it('les molécules d’un cristal moléculaire sont entières', () => {
    for (const s of ['N', 'O', 'F', 'Cl', 'Br', 'I', 'S']) for (const n of [1, 2]) {
      const b = crystalBlock(F(s).cr!, n);
      const degree = b.atoms.map(() => 0);
      for (const [i, j] of b.bonds) { degree[i]++; degree[j]++; }
      expect(new Set(degree), s).toEqual(new Set([s === 'S' ? 2 : 1])); expect(b.atoms.length, s).toBeGreaterThanOrEqual(F(s).cr!.at!.length * n ** 3);
      if (s === 'S') break;
    }
  });
  it('coordinence comptée dans un grand bloc', () => {
    for (const f of data.fiches) {
      if (!f.cr?.cn || !f.cr.at) continue;
      const b = crystalBlock(f.cr, f.cr.at.length > 4 ? 3 : 4);
      const d = (i: number, j: number) => Math.hypot(b.atoms[i].x - b.atoms[j].x, b.atoms[i].y - b.atoms[j].y, b.atoms[i].z - b.atoms[j].z);
      const mid = b.atoms.map((a, i) => [Math.hypot(a.x, a.y, a.z), i]).sort((x, y) => x[0] - y[0])[0][1];
      const near = b.atoms.map((_, j) => (j === mid ? Infinity : d(mid, j))).filter((x) => x < b.near * 1.14).length;
      // Zinc et cadmium : six voisins proches et six plus loin, la structure reste hexagonale compacte.
      if (!['Zn', 'Cd'].includes(f.s)) expect(near, `${f.s} ${f.cr.k}`).toBe(f.cr.cn);
    }
  });
  it('chaque structure a son texte et son système', () => {
    for (const f of data.fiches) if (f.cr) expect(LATTICES[f.cr.k], f.s).toBeDefined();
    expect([225, 194, 141, 64, 11, 166].map(crystalSystem)).toEqual(['Cubique', 'Hexagonal', 'Quadratique', 'Orthorhombique', 'Monoclinique', 'Trigonal']);
  });
});

describe('tableau', () => {
  it('chaque ligne du bas s’écrit pour les 118 éléments, dans les deux langues', () => {
    for (const l of ['fr', 'en'] as const) { lang.value = l; for (const line of LINES) for (const c of PERIODIC) { const t = lineText(c, line); expect(t, `${c.symbol} ${line}`).toBeTruthy(); expect(t, `${c.symbol} ${line}`).not.toMatch(/undefined|NaN|null/); for (const part of cellLines(c, line)) expect(part.length, `${c.symbol} ${line} ${part}`).toBeLessThan(16); } }
    lang.value = 'fr';
    const at = (z: number, l: (typeof LINES)[number]) => lineText(PERIODIC[z - 1], l);
    expect([at(26, 'mass'), at(43, 'mass'), at(92, 'mass'), at(26, 'valence'), at(17, 'en'), at(26, 'year'), at(6, 'isotope'), at(104, 'isotope'), at(26, 'halflife'), at(1, 'density'), at(26, 'melting')])
      .toEqual(['55,845', '[97]', '238,03', '2, 3', '3,16', 'Préhistoire', '¹²C 99\u00a0%', '²⁶⁷Rf', 'stable', '0,082', '1538']);
  });
  it('tendances et valences', () => {
    const t = trend(data.fiches, 'en');
    expect(t.get('F')).toBe(1); expect(t.has('He')).toBe(false); expect(t.get('Cs')! < t.get('Li')!).toBe(true);
    expect(trend(data.fiches, 'name').size).toBe(0); expect(magnitude(F('Ar'), 'radius')).toBe(71);
    expect([valences(F('C')), valences(F('Fe')), valences(F('Ne')), valences(F('S'))]).toEqual([[2, 4], [2, 3], [0], [2, 4, 6]]);
  });
  it('états selon la température', () => {
    expect([phaseAt(F('N'), 77), phaseAt(F('N'), 60), phaseAt(F('He'), 1), phaseAt(F('C'), 4000), phaseAt(F('C'), 4200), phaseAt(F('Fe'), 2000), phaseAt(F('Sg'), 300), phaseAt(F('Sg'), 290)]).toEqual(['l', 's', 'l', 's', 'g', 'l', '?', 's']);
  });
  it('recherche et filtres', () => {
    const found = (f: Partial<typeof NO_FILTER>) => PERIODIC.filter((c) => matches(c, F(c.symbol), { ...NO_FILTER, ...f })).map((c) => c.symbol);
    expect(found({ text: 'fer' })).toEqual(['Fe', 'Fm']); expect(found({ text: 'iron' })).toEqual(['Fe']); expect(found({ text: 'Étain' })).toEqual(['Sn']); expect(found({ text: 'etain' })).toEqual(['Sn']); expect(found({ text: '79' })).toEqual(['Au']); expect(found({ text: '7440-5' }).length).toBeGreaterThan(5);
    expect(found({ kind: 'metalloid' })).toEqual(['B', 'Si', 'Ge', 'As', 'Sb', 'Te']); expect(found({ state: 'l' })).toEqual(['Br', 'Hg', 'Cn', 'Fl']); expect(found({ block: 'f' })).toHaveLength(28); expect(found({ radio: true, block: 's' })).toEqual(['Fr', 'Ra']);
    expect(found({ text: 'xyz(' })).toEqual([]);
  });
  it('les flèches mènent à une case voisine, sans jamais sortir', () => {
    expect(neighbour(26, 0, 1)).toBe(44); expect(neighbour(26, 0, -1)).toBe(26); expect(neighbour(1, -1, 0)).toBe(1); expect(neighbour(118, 1, 0)).toBe(118); expect(neighbour(5, 0, 1)).toBe(13);
    for (const c of PERIODIC) for (const [x, y] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const z = neighbour(c.z, x, y); expect(z >= 1 && z <= 118, `${c.symbol}`).toBe(true); }
    // Toutes les cases restent accessibles au clavier.
    const seen = new Set([26]); const todo = [26];
    while (todo.length) { const z = todo.pop()!; for (const [x, y] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const n = neighbour(z, x, y); if (!seen.has(n)) { seen.add(n); todo.push(n); } } }
    expect(seen.size).toBe(118);
  });
  it('familles', () => {
    const list = (f: string) => PERIODIC.filter((c) => family(c.z) === f).map((c) => c.symbol).join(' ');
    expect(list('alkali')).toBe('Li Na K Rb Cs Fr'); expect(list('halogen')).toBe('F Cl Br I At'); expect(list('noble')).toBe('He Ne Ar Kr Xe Rn'); expect(list('nonmetal')).toBe('H C N O P S Se'); expect(list('lanthanide').split(' ')).toHaveLength(15); expect(list('actinide').split(' ')).toHaveLength(15);
  });
});

describe('écriture, réglages et liens', () => {
  it('nombres', () => {
    expect([short(0.000123), short(123456), short(1234567), short(0.0042), short(5.3e-4, 3), short(1e-6)]).toEqual(['1.23 × 10⁻⁴', '123456', '1.23 × 10⁶', '0.0042', '5.3 × 10⁻⁴', '10⁻⁶']);
    expect([write10(1.5), write10(75430, 4), write10(-3.2), write10(1043, 4), write10(1.23e7)]).toEqual(['1,5', '75\u202f430', '−3,2', '1043', '1,23 × 10⁷']);
    lang.value = 'en'; expect([write10(1.5), write10(75430, 4), write10(1.23e7)]).toEqual(['1.5', '75,430', '1.23 × 10⁷']);
  });
  it('masses entre crochets sans composition naturelle', () => { expect([massText(F('Po')), massText(F('Bi')), massText(F('Lr'))]).toEqual(['[209]', '208,98', '[262]']); });
  it('réglages abîmés remis d’aplomb, tout éteint au départ', () => {
    const p = cleanPrefs(null);
    expect([p.trend, p.temperature, p.search, p.compare, p.map, p.quiz, p.boxes, p.euro]).toEqual(Array(8).fill(false)); expect(p.line).toBe('name'); expect(p.rate).toBe(RATE);
    expect(cleanPrefs({ line: '__proto__', rate: -4, quiz: 'oui', trend: true, temperature: true })).toMatchObject({ line: 'name', rate: RATE, quiz: false, trend: false, temperature: true });
    expect(cleanPrefs([1, 2])).toMatchObject({ line: 'name' });
  });
  it('liens en https vers des sources connues', () => {
    for (const [, u] of Object.values(SOURCES)) expect(new URL(u).protocol).toBe('https:');
    const w = (z: number) => wikipedia(PERIODIC[z - 1]);
    expect([w(26), w(80), w(73), w(50)]).toEqual(['https://fr.wikipedia.org/wiki/Fer', 'https://fr.wikipedia.org/wiki/Mercure_(chimie)', 'https://fr.wikipedia.org/wiki/Tantale_(chimie)', 'https://fr.wikipedia.org/wiki/%C3%89tain']);
    lang.value = 'en'; expect([w(26), w(80), w(13)]).toEqual(['https://en.wikipedia.org/wiki/Iron', 'https://en.wikipedia.org/wiki/Mercury_(element)', 'https://en.wikipedia.org/wiki/Aluminium']);
  });
  it('l’application native n’ouvre que les sites cités, et tous les sites cités', () => {
    const at = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    const cited = [...new Set([...at('src/app/links.ts').matchAll(/https:\/\/([a-z0-9.-]+)/g)].map((m) => m[1]))].sort();
    const allowed = [...at('src-tauri/src/lib.rs').match(/const SOURCES[^=]*= \[([^\]]+)\]/)![1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(allowed).toEqual(cited);
  });
  it('chaque libellé est traduit', () => {
    const labels = [...(Object.values(FIELDS).flat() as Field[]).flatMap((f) => [f.label, f.help ?? f.label]), ...Object.values(LINE_NAMES).flat(), ...Object.values(MAGNETISM).flat(), ...Object.values(LATTICES).flat(), ...Object.values(FAMILY_NAMES), ...Object.values(SOURCES).map((s) => s[0]).filter((n) => /[éèô ]/.test(n) && !/^(NIST|Cordero|Tolman)/.test(n)), ...[1, 10, 50, 100, 150, 180, 200].map(crystalSystem)];
    for (const l of labels) expect(EN[l], l).toBeTypeOf('string');
  });
  it('les champs ne se répètent pas', () => { const k = Object.values(FIELDS).flat().map((f) => f.key); expect(new Set(k).size).toBe(k.length); const l = Object.values(FIELDS).flat().map((f) => f.label); expect(new Set(l).size).toBe(l.length); });
  it('couleurs des raies', () => { expect(wavelengthColor(589)).toMatch(/^rgb\(255 \d+ 0\)$/); expect(wavelengthColor(450)).toMatch(/^rgb\(0 \d+ 255\)$/); });
  it('tous les métaux du module Complexes ont une fiche', () => { for (const m of ELEMENTS.flatMap((g) => g.list)) expect(F(m.el)).toBeDefined(); });
  it('quiz : une bonne réponse parmi des choix différents', () => {
    const sheet = (z: number) => data.fiches[z - 1];
    for (const kind of ['name', 'symbol', 'conf', 'en', 'place'] as const) for (const level of ['36', 'main', 'all'] as const) for (let i = 0; i < 60; i++) {
      const q = ask(kind, level, 26, sheet);
      if (kind === 'place') { expect(q.options).toEqual([]); continue; }
      expect(q.options).toContain(q.z); expect(new Set(q.options).size).toBe(q.options.length); expect(q.options).toHaveLength(kind === 'en' ? 2 : 4);
      if (kind === 'en') expect(sheet(q.z).en!).toBeGreaterThan(sheet(q.options.find((z) => z !== q.z)!).en!);
      if (level === '36') expect(Math.max(...q.options)).toBeLessThanOrEqual(36);
    }
  });
});
