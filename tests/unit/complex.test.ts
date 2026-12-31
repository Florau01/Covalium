// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { type Arrangement, buildComplex, configuration, helicity, isomers, metalOf, type Polyhedron, priorities, pucker, relations, SITES } from '../../src/core/complex';
import { dElectrons, ELEMENTS, usualShapes } from '../../src/core/metals';
import { LIGANDS, ligandOf } from '../../src/core/ligands';
import { cross, dot, length, minus, plus, scale, unit, v3 } from '../../src/core/space';
import { findSymmetry } from '../../src/core/symmetry';

const x = (...k: (string | [string, number])[]) => k.flatMap((t) => (typeof t === 'string' ? [t] : Array(t[1]).fill(t[0])));
const Co = metalOf('Co3');

describe('dénombrement des stéréoisomères', () => {
  // Nombre total et paires d'énantiomères : tables des manuels de chimie de coordination.
  const table: [string, string[], number, number][] = [
    ['Ma6', x(['Cl', 6]), 1, 0], ['Ma5b', x(['Cl', 5], 'Br'), 1, 0], ['Ma4b2', x(['Cl', 4], ['Br', 2]), 2, 0], ['Ma3b3', x(['Cl', 3], ['Br', 3]), 2, 0], ['Ma4bc', x(['Cl', 4], 'Br', 'F'), 2, 0],
    ['Ma3b2c', x(['Cl', 3], ['Br', 2], 'F'), 3, 0], ['Ma3bcd', x(['Cl', 3], 'Br', 'F', 'I'), 5, 1], ['Ma2b2c2', x(['Cl', 2], ['Br', 2], ['F', 2]), 6, 1], ['Ma2b2cd', x(['Cl', 2], ['Br', 2], 'F', 'I'), 8, 2],
    ['Ma2bcde', x(['Cl', 2], 'Br', 'F', 'I', 'NH3'), 15, 6], ['Mabcdef', x('Cl', 'Br', 'I', 'NO2', 'NH3', 'py'), 30, 15],
    ['M(aa)3', x(['en', 3]), 2, 1], ['M(aa)2b2', x(['en', 2], ['Cl', 2]), 3, 1], ['M(aa)2bc', x(['en', 2], 'Cl', 'Br'), 3, 1], ['M(aa)b4', x('en', ['Cl', 4]), 1, 0], ['M(aa)b2c2', x('en', ['Cl', 2], ['NH3', 2]), 4, 1],
    ['M(ab)3', x(['gly', 3]), 4, 2], ['M(aa)(bb)2', x('en', ['ox', 2]), 2, 1], ['M(ab)2cd', x(['gly', 2], 'Cl', 'Br'), 11, 5], ['edta', ['edta'], 2, 1], ['terpy2', x(['terpy', 2]), 1, 0], ['terpy bpy Cl', x('terpy', 'bpy', 'Cl'), 1, 0],
  ];
  it.each(table)('%s', (_, k, total, pairs) => {
    const l = isomers(k, 'OC-6');
    expect(l.length).toBe(total);
    expect(l.filter((i) => i.chiral).length).toBe(2 * pairs);
    l.forEach((i, n) => expect(l[i.mirror].mirror).toBe(n));
  });
  it('plan carré et tétraèdre', () => {
    const n = (k: string[], p: Polyhedron) => { const l = isomers(k, p); return [l.length, l.filter((i) => i.chiral).length]; };
    expect(n(x(['Cl', 2], ['NH3', 2]), 'SP-4')).toEqual([2, 0]);
    expect(n(x('Cl', 'Br', 'NH3', 'py'), 'SP-4')).toEqual([3, 0]);
    expect(n(x(['gly', 2]), 'SP-4')).toEqual([2, 0]);
    expect(n(x('Cl', 'Br', 'NH3', 'py'), 'T-4')).toEqual([2, 2]);
    expect(n(x(['Cl', 2], ['NH3', 2]), 'T-4')).toEqual([1, 0]);
    expect(n(x(['gly', 2]), 'T-4')).toEqual([2, 2]);
    expect(n(x(['en', 2]), 'T-4')).toEqual([1, 0]);
  });
  it('bipyramide trigonale et pyramide à base carrée', () => {
    const n = (k: string[], p: Polyhedron) => { const l = isomers(k, p); return [l.length, l.filter((i) => i.chiral).length]; };
    // Dénombrement de Pólya : 5!/|rotations|, avec 6 rotations pour D3h et 4 pour C4v.
    expect(n(x('Cl', 'Br', 'I', 'NH3', 'py'), 'TBPY-5')).toEqual([20, 20]);
    expect(n(x('Cl', 'Br', 'I', 'NH3', 'py'), 'SPY-5')).toEqual([30, 30]);
    expect(n(x(['CO', 4], 'PMe3'), 'TBPY-5')).toEqual([2, 0]);
    expect(n(x(['CO', 3], ['PMe3', 2]), 'TBPY-5')).toEqual([3, 0]);
    expect(n(x('O', ['acac', 2]), 'SPY-5')[0]).toBeGreaterThan(1);
    expect(n(x('tren', 'Cl'), 'TBPY-5')).toEqual([1, 0]);
    expect(n(x(['CN', 2]), 'L-2')).toEqual([1, 0]);
    expect(n(x('Cl', 'PMe3'), 'L-2')).toEqual([1, 0]);
    expect(n(x('Cl', 'Br', 'I'), 'TP-3')).toEqual([1, 0]);
    expect(n(['por', 'Cl'], 'SPY-5')).toEqual([1, 0]);
    expect(n(['por', 'Cl', 'im'], 'OC-6')).toEqual([1, 0]);
    expect(n(x(['tacn', 2]), 'OC-6')).toEqual([1, 0]);
  });
  it('indices TBPY-5 et SPY-5 (IUPAC, IR-9.3.3)', () => {
    const k = x(['CO', 3], ['PPh3', 2]);
    const l = isomers(k, 'TBPY-5').map((i) => configuration(priorities(metalOf('Fe0'), k, i.seats), 'TBPY-5')!.digits).sort();
    expect(l).toEqual(['11', '12', '22']);
    const v = x('O', ['acac', 2]);
    expect(isomers(v, 'SPY-5').map((i) => configuration(priorities(metalOf('V4'), v, i.seats), 'SPY-5')!.digits[0])).toContain('1');
    for (const p of ['TBPY-5', 'SPY-5'] as const) { const q = x('Cl', 'Br', 'I', 'NH3', 'py'); const all = isomers(q, p); const c = all.map((i) => configuration(priorities(Co, q, i.seats), p)!); all.forEach((i, n) => { expect(c[n].letter).not.toBeNull(); expect(c[i.mirror].letter).not.toBe(c[n].letter); expect(c[i.mirror].digits).toBe(c[n].digits); }); }
  });
  it('refuse une composition qui ne remplit pas les sommets', () => { expect(isomers(x(['en', 2]), 'OC-6')).toEqual([]); });
});

/** Place des ligands à une dent : haut, bas, puis le tour dans le sens horaire vu d'en haut. */
const put = (top: number, bottom: number, turn: number[]): number[] => [top, turn[0], turn[3], turn[2], turn[1], bottom];

describe('indice de configuration et symbole de chiralité', () => {
  const read = (p: number[]) => { const c = configuration(p, 'OC-6')!; return c.digits + (c.letter ? `-${c.letter}` : ''); };
  it('exemples du Livre rouge (IR-9.3)', () => {
    expect(read(put(1, 1, [1, 2, 2, 2]))).toBe('21'); // mer-[Co(NH3)3(NO2)3]
    expect(read(put(1, 2, [1, 1, 2, 2]))).toBe('22'); // fac-[Co(NH3)3(NO2)3]
    expect(read(put(1, 2, [1, 2, 2, 2]))).toBe('22'); // cis-[CoCl2(NH3)4]
    expect(read(put(1, 1, [2, 2, 2, 2]))).toBe('12'); // trans-[CoCl2(NH3)4]
  });
  it('C quand la suite la plus basse tourne dans le sens horaire', () => {
    expect(read(put(1, 6, [2, 3, 4, 5]))).toBe('64-C');
    expect(read(put(1, 6, [2, 5, 4, 3]))).toBe('64-A');
  });
  it('le miroir échange A et C sans changer l’indice, pour les 30 stéréoisomères de [M(abcdef)]', () => {
    const k = x('Cl', 'Br', 'I', 'NO2', 'NH3', 'py');
    const l = isomers(k, 'OC-6').map((i) => configuration(priorities(metalOf('Pt4'), k, i.seats), 'OC-6')!);
    isomers(k, 'OC-6').forEach((i, n) => { expect(l[n].letter).not.toBeNull(); expect(l[i.mirror].digits).toBe(l[n].digits); expect(l[i.mirror].letter).not.toBe(l[n].letter); });
    expect(new Set(l.map((c) => c.digits + c.letter)).size).toBe(30);
  });
  it('l’indice et le symbole ne dépendent pas de l’orientation', () => {
    const turn = (s: Arrangement) => { const map = [1, 2, 0, 4, 5, 3].map((_, i) => SITES['OC-6'].findIndex((v) => { const q = SITES['OC-6'][i]; return length(minus(v, v3(q.z, q.x, q.y))) < 1e-9; })); const o: Arrangement[number][] = []; s.forEach((q, i) => (o[map[i]] = q)); return o; };
    for (const k of [x('Cl', 'Br', 'I', 'NO2', 'NH3', 'py'), x(['gly', 2], 'Cl', 'Br'), x('en', ['Br', 2], ['NH3', 2])]) for (const i of isomers(k, 'OC-6')) {
      const [a, b] = [i.seats, turn(i.seats)].map((s) => configuration(priorities(Co, k, s), 'OC-6')!);
      expect([b.digits, b.letter]).toEqual([a.digits, a.letter]);
      expect(helicity(k, turn(i.seats), 'OC-6')?.name).toBe(helicity(k, i.seats, 'OC-6')?.name);
    }
  });
  it('un complexe achiral n’a jamais de symbole ; un symbole implique la chiralité', () => {
    for (const k of [x(['Cl', 2], 'Br', 'F', 'I', 'NH3'), x(['gly', 3]), x('en', ['Cl', 2], ['NH3', 2]), x(['gly', 2], 'Cl', 'Br')]) for (const i of isomers(k, 'OC-6')) {
      const c = configuration(priorities(Co, k, i.seats), 'OC-6')!;
      if (!i.chiral) { expect(c.letter).toBeNull(); expect(helicity(k, i.seats, 'OC-6')).toBeNull(); }
    }
  });
  it('[CoBr2(en)(NH3)2]+ : seul 32 est chiral (Livre rouge)', () => {
    const k = x(['Br', 2], 'en', ['NH3', 2]);
    const l = isomers(k, 'OC-6').map((i) => ({ i, c: configuration(priorities(Co, k, i.seats), 'OC-6')! }));
    expect(l.filter((t) => t.i.chiral).map((t) => t.c.digits + t.c.letter).sort()).toEqual(['32A', '32C']);
  });
  it('priorités : numéro atomique du donneur, puis ses voisins', () => {
    const k = x('Br', 'Cl', 'PMe3', 'NH3', 'CO', 'H');
    expect(priorities(Co, k, k.map((_, i) => ({ ligand: i, donor: 0 })))).toEqual([1, 2, 3, 4, 5, 6]);
    const n = x('NO2', 'py', 'NH3', 'H2O', 'CN', 'F');
    expect(priorities(Co, n, n.map((_, i) => ({ ligand: i, donor: 0 })))).toEqual([3, 4, 5, 2, 6, 1]);
  });
  it('plan carré : cisplatine SP-4-2, transplatine SP-4-1', () => {
    const k = x(['Cl', 2], ['NH3', 2]);
    const l = isomers(k, 'SP-4').map((i) => { const p = priorities(metalOf('Pt2'), k, i.seats); return configuration(p, 'SP-4')!.digits + relations(p, 'SP-4')[0].word; });
    expect(l.sort()).toEqual(['1trans', '2cis']);
  });
});

describe('Δ et Λ', () => {
  const of = (k: string[]) => isomers(k, 'OC-6').map((i) => helicity(k, i.seats, 'OC-6'));
  it('tris-chélates et bis-chélates cis', () => {
    for (const k of [x(['en', 3]), x('en', ['ox', 2]), x(['bpy', 2], ['Cl', 2])]) {
      const l = of(k).filter((h) => h);
      expect(l.map((h) => h!.name).sort()).toEqual(['Δ', 'Λ']);
      for (const h of l) expect(new Set(h!.pairs).size).toBe(1);
    }
  });
  it('Δ : hélice à droite vue selon l’axe C3', () => {
    const k = x(['en', 3]);
    const i = isomers(k, 'OC-6').find((s) => helicity(k, s.seats, 'OC-6')!.name === 'Δ')!;
    const ends = [0, 1, 2].map((j) => i.seats.flatMap((s, n) => (s.ligand === j ? [SITES['OC-6'][n]] : [])));
    // L'axe C3 est la diagonale dont les deux faces de donneurs sont reliées par chaque cycle.
    const axes = [v3(1, 1, 1), v3(1, 1, -1), v3(1, -1, 1), v3(-1, 1, 1)].map(unit).filter((a) => ends.every(([p, q]) => Math.abs(dot(plus(p, q), a)) < 1e-9));
    expect(axes.length).toBe(1);
    const [axis] = axes;
    for (const [p, q] of ends) {
      const [near, far] = dot(p, axis) > dot(q, axis) ? [p, q] : [q, p];
      // Pour un observateur placé du côté +axe, on s'éloigne en tournant dans le sens horaire.
      expect(dot(cross(near, far), axis)).toBeLessThan(0);
    }
  });
  it('edta : ΔΛΔ se résume à Δ', () => { expect(of(['edta']).map((h) => `${h!.name}:${[...h!.pairs].sort().join('')}`).sort()).toEqual(['Δ:ΔΔΛ', 'Λ:ΔΛΛ']); });
  it('aucun signe pour les formes achirales', () => { for (const k of [x(['terpy', 2]), x('en', ['Cl', 4])]) expect(of(k)).toEqual([null]); });
});

describe('géométrie idéalisée', () => {
  const group = (m: string, k: string[], p: Polyhedron, pick: (h: ReturnType<typeof helicity>, r: string) => boolean, twist?: (1 | -1)[]) => {
    const i = isomers(k, p).find((s) => pick(helicity(k, s.seats, p), relations(priorities(metalOf(m), k, s.seats), p).map((r) => r.word).join()))!;
    const c = buildComplex(metalOf(m), k, i.seats, p, twist);
    return { c, g: findSymmetry(c.atoms, 0.12).group };
  };
  it('retrouve le groupe ponctuel attendu', () => {
    expect(group('Ru2', x(['bpy', 3]), 'OC-6', (h) => h?.name === 'Δ').g).toBe('D3');
    expect(group('Co3', x(['ox', 3]), 'OC-6', (h) => h?.name === 'Λ').g).toBe('D3');
    expect(group('Ru2', x(['terpy', 2]), 'OC-6', () => true).g).toBe('D2d');
    expect(group('Co3', ['edta'], 'OC-6', (h) => h?.name === 'Δ').g).toBe('C2');
    expect(group('Ir3', x(['ppy', 3]), 'OC-6', (h, r) => h !== null && r.startsWith('fac')).g).toBe('C3');
    expect(group('Ru2', x(['bpy', 2], ['Cl', 2]), 'OC-6', (_, r) => r === 'trans').g).toMatch(/^D2h|^D2$/);
  });
  it('[Co(en)3] : lel3 correspond à Δ(λλλ) et à Λ(δδδ)', () => {
    for (const [name, want] of [['Δ', 'λ'], ['Λ', 'δ']] as const) for (const t of [1, -1] as const) {
      const { c, g } = group('Co3', x(['en', 3]), 'OC-6', (h) => h?.name === name, [t, t, t]);
      expect(g).toBe('D3');
      const s = c.rings.map((r) => pucker(c, r));
      expect(new Set(s).size).toBe(1);
      // lel : la liaison C–C est presque parallèle à l'axe C3, perpendiculaire aux deux faces de donneurs.
      const axis = findSymmetry(c.atoms, 0.12).principal!.axis;
      const cc = c.rings.map((r) => Math.abs(dot(unit(minus(c.atoms[r.next[0]], c.atoms[r.next[1]])), axis)));
      expect(cc.every((v) => (s[0] === want ? v > 0.9 : v < 0.6)), `${name} ${s[0]} ${cc}`).toBe(true);
    }
  });
  it.each(LIGANDS.map((l) => [l.key, l] as const))('%s : longueurs, angles et encombrement plausibles', (_, l) => {
    // Les gros ligands ne tiennent pas à six : on complète avec des chlorures.
    const n = l.atoms.length > 14 && l.donors.length < 6 && l.key !== 'terpy' ? 1 : Math.floor(6 / l.donors.length);
    const k = x([l.key, n], ['Cl', 6 - n * l.donors.length]);
    const i = isomers(k, 'OC-6')[0];
    const c = buildComplex(Co, k, i.seats, 'OC-6');
    for (const b of c.bonds) { const d = length(minus(c.atoms[b.a], c.atoms[b.b])); const [p, q] = [c.atoms[b.a].el, c.atoms[b.b].el]; if (b.a) expect(d, `${p}–${q}`).toBeGreaterThan(p === 'H' || q === 'H' ? 0.85 : 1.05); expect(d, `${p}–${q}`).toBeLessThan(b.a ? 1.95 : 2.7); }
    c.donors.forEach((d, s) => { const cos = dot(unit(c.atoms[d]), SITES['OC-6'][s]); expect(cos, `donneur ${s}`).toBeGreaterThan(['CO3', 'terpy', 'dtc', 'tren'].includes(l.key) ? 0.93 : 0.96); });
    const linked = new Set(c.bonds.flatMap((b) => [`${b.a},${b.b}`, `${b.b},${b.a}`]));
    for (let a = 1; a < c.atoms.length; a++) for (let b = a + 1; b < c.atoms.length; b++) if (!linked.has(`${a},${b}`)) expect(length(minus(c.atoms[a], c.atoms[b])), `${a}${c.atoms[a].el} ${b}${c.atoms[b].el}`).toBeGreaterThan(1.45);
  });
  it('les ligands conjugués restent plans', () => {
    for (const key of ['bpy', 'phen', 'ox', 'acac', 'CO3', 'terpy', 'ppy', 'cat', 'por']) {
      const l = ligandOf(key);
      const k = x([key, Math.floor(6 / l.donors.length)], ['Cl', 6 % l.donors.length]);
      const c = buildComplex(Co, k, isomers(k, 'OC-6')[0].seats, 'OC-6');
      const heavy = l.atoms.map((_, j) => c.atoms[1 + j]);
      const o = scale(heavy.reduce(plus, v3(0, 0, 0)), 1 / heavy.length);
      let normal = v3(0, 0, 0);
      for (let a = 0; a < heavy.length; a++) { const w = cross(minus(heavy[a], o), minus(heavy[(a + 1) % heavy.length], o)); normal = plus(normal, dot(w, normal) < 0 ? scale(w, -1) : w); }
      normal = unit(normal);
      for (const h of heavy) expect(Math.abs(dot(minus(h, o), normal)), key).toBeLessThan(0.12);
    }
  });
  it('se calcule vite, même à 60 atomes', () => {
    const k = x(['phen', 3]);
    const t = performance.now();
    for (let i = 0; i < 3; i++) buildComplex(metalOf('Fe2'), k, isomers(k, 'OC-6')[0].seats, 'OC-6');
    expect((performance.now() - t) / 3).toBeLessThan(1500);
  });
});

describe('métaux et degrés d’oxydation', () => {
  const all = ELEMENTS.flatMap((g) => g.list);
  it('38 métaux, sans doublon, degrés distincts et géométries connues', () => {
    expect(all).toHaveLength(38);
    expect(new Set(all.map((e) => e.el)).size).toBe(38);
    for (const e of all) { const s = [...e.common, ...e.rare]; expect(new Set(s).size, e.el).toBe(s.length); for (const c of s) { const m = metalOf(`${e.el}${c}`); expect(m.bond).toBeGreaterThan(1.5); for (const p of usualShapes(e.el, c)) expect(SITES[p]).toBeDefined(); if (e.group) expect(c).toBeLessThanOrEqual(e.group); } }
  });
  it('refuse un degré qui n’existe pas', () => { expect(() => metalOf('Zn4')).toThrow(); expect(() => metalOf('Sc7')).toThrow(); expect(() => metalOf('Xx2')).toThrow(); });
  it('électrons d', () => { for (const [el, c, n] of [['Fe', 2, 6], ['Fe', 3, 5], ['Co', 3, 6], ['Cu', 2, 9], ['Pt', 2, 8], ['Zn', 2, 10], ['Cr', 0, 6], ['Ti', 4, 0], ['Fe', -2, 10]] as const) expect(dElectrons(el, c)).toBe(n); expect(dElectrons('Al', 3)).toBeNull(); });
});
