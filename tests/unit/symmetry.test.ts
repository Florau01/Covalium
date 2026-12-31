// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { SHAPES } from '../../src/core/shapes';
import { cross, dot, length, minus, unit, v3 } from '../../src/core/space';
import {
  apply, close, findSymmetry, formalChi, GROUPS, groupNamed, irrepOf, matrixOf, type Op, opOf, type Orbital, ORBITALS, orbitalValue, partners, progress, represent, rotation, rotationsIn, sameMatrix, RARE_GROUPS, shellOf, times, trace,
} from '../../src/core/symmetry';
import { chem } from './helpers';

const finite = [...GROUPS, ...RARE_GROUPS].filter((g) => !g.linear);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

describe('opérations', () => {
  it('chaque opération se retrouve à partir de sa matrice, et l’animation finit dessus', () => {
    const ops: Op[] = [{ kind: 'E' }, { kind: 'i' }, { kind: 'σ', axis: v3(1, 2, 3) }, ...[60, 90, 120, 180, 200].flatMap((deg): Op[] => [{ kind: 'C', axis: v3(1, -1, 2), deg }, { kind: 'S', axis: v3(0, 1, 1), deg: deg === 180 ? 72 : deg }])];
    for (const op of ops) {
      expect(sameMatrix(matrixOf(opOf(matrixOf(op))), matrixOf(op))).toBe(true);
      expect(sameMatrix(progress(op, 0), matrixOf({ kind: 'E' }))).toBe(true);
      expect(near(Math.abs(dot(matrixOf(op)[0], cross(matrixOf(op)[1], matrixOf(op)[2]))), 1)).toBe(true);
    }
  });
});

describe('tables de caractères', () => {
  it('contient les groupes usuels', () => expect(GROUPS.map((g) => g.name)).toEqual(expect.arrayContaining(['C2v', 'C3v', 'D3h', 'D4h', 'D6h', 'D2d', 'D3d', 'Td', 'Oh', 'C∞v', 'D∞h'])));
  it.each(finite.map((g) => [g.name, g] as const))('%s : groupe fermé, classes justes, lignes et colonnes orthogonales', (_, g) => {
    const all = close(g.classes.flatMap((c) => c.ops.map(matrixOf)));
    expect(all).toHaveLength(g.order);
    expect(g.classes.reduce((s, c) => s + c.count, 0)).toBe(g.order);
    // L'étiquette annonce le bon nombre d'opérations, et le bon genre.
    for (const c of g.classes) {
      expect(c.count, c.label).toBe(Number(/^(\d+) /.exec(c.label)?.[1] ?? 1));
      const kind = /^(?:\d+ )?(E|C|S|σ|i)/.exec(c.label)![1];
      for (const op of c.ops) expect(opOf(matrixOf(op)).kind, c.label).toBe(kind);
      const n = Number(/[CS](\d+)/.exec(c.label)?.[1] ?? 0);
      const power = { '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁷': 7, '⁹': 9 }[/[²³⁴⁵⁷⁹]/.exec(c.label)?.[0] ?? ''] ?? 1;
      if (n) for (const op of c.ops) { const o = opOf(matrixOf(op)); if ('deg' in o) { const want = kind === 'S' && power % 2 === 0 ? NaN : ((360 / n) * power) % 360; expect(near(Math.min(want, 360 - want), Math.min(o.deg, 360 - o.deg), 1e-3), `${c.label} ${o.deg}`).toBe(true); } }
    }
    const h = g.order;
    g.irreps.forEach((r, i) => g.irreps.forEach((q, j) => {
      const s = g.classes.reduce((t, c, k) => t + c.count * r.chi[k] * q.chi[k], 0);
      expect(near(s, i === j ? (r.pair ? 2 * h : h) : 0), `${r.name} · ${q.name} = ${s}`).toBe(true);
    }));
    // Somme des carrés des dimensions : une paire conjuguée compte pour deux représentations de dimension 1.
    expect(g.irreps.reduce((s, r) => s + (r.pair ? 2 : r.chi[0] ** 2), 0)).toBe(h);
    expect(g.irreps.reduce((s, r) => s + (r.pair ? 2 : 1), 0)).toBe(g.classes.length);
  });
  it.each([
    ['C2v', { s: 'A1', pz: 'A1', px: 'B1', py: 'B2', dxy: 'A2', dxz: 'B1', dyz: 'B2' }], ['C3v', { px: 'E', pz: 'A1', dz2: 'A1', dxy: 'E', dxz: 'E' }], ['D3h', { px: 'E′', pz: 'A2″', dz2: 'A1′', dxy: 'E′', dxz: 'E″' }],
    ['D4h', { px: 'Eu', pz: 'A2u', dz2: 'A1g', 'dx2-y2': 'B1g', dxy: 'B2g', dxz: 'Eg' }], ['D6h', { px: 'E1u', pz: 'A2u', dxz: 'E1g', dxy: 'E2g' }], ['Td', { px: 'T2', dz2: 'E', dxy: 'T2' }], ['Oh', { px: 'T1u', dz2: 'Eg', dxy: 'T2g' }],
    ['D2d', { px: 'E', pz: 'B2', 'dx2-y2': 'B1', dxy: 'B2' }], ['D∞h', { px: 'Πu', pz: 'Σu⁺', dz2: 'Σg⁺', dxz: 'Πg', dxy: 'Δg' }], ['C∞v', { px: 'Π', pz: 'Σ⁺', dxy: 'Δ' }], ['C2h', { px: 'Bu', pz: 'Au', dxy: 'Ag', dxz: 'Bg' }], ['D2h', { px: 'B3u', py: 'B2u', pz: 'B1u', dxy: 'B1g' }],
  ] as [string, Partial<Record<Orbital, string>>][])('%s : orbitales dans les représentations des livres', (name, want) => {
    const g = groupNamed(name)!;
    for (const [o, irrep] of Object.entries(want) as [Orbital, string][]) expect(irrepOf(g, partners(g, o))?.name, o).toBe(irrep);
  });
  it('chaque orbitale de chaque groupe trouve sa représentation, et la trace vaut le caractère', () => {
    for (const g of [...GROUPS, ...RARE_GROUPS]) for (const o of ORBITALS) {
      const set = partners(g, o);
      const r = irrepOf(g, set);
      expect(r, `${g.name} ${o}`).toBeDefined();
      for (const [k, c] of g.classes.entries()) for (const op of c.ops) expect(near(represent(op, set).reduce((s, row, i) => s + row[i], 0), r!.chi[k])).toBe(true);
    }
  });
  it('rotations : Rz en A2 pour C3v, Rx et Ry en E1g pour D6h', () => {
    const get = (n: string) => Object.fromEntries(rotationsIn(groupNamed(n)!).map((x) => [x.set.join(','), x.irrep?.name]));
    expect(get('C3v')).toEqual({ 'Rx,Ry': 'E', Rz: 'A2' });
    expect(get('D6h')).toEqual({ 'Rx,Ry': 'E1g', Rz: 'A2g' });
    expect(get('Oh')).toEqual({ 'Rx,Ry,Rz': 'T1g' });
    expect(get('C2v')).toEqual({ Rx: 'B2', Ry: 'B1', Rz: 'A2' });
  });
  it('angle φ écrit en toutes lettres pour les molécules linéaires', () => {
    const g = groupNamed('D∞h')!;
    expect(g.irreps.map((_, i) => formalChi(g, i, 1))).toEqual([null, null, '2 cos φ', '2 cos 2φ', null, null, '2 cos φ', '2 cos 2φ']);
    expect(g.irreps.map((_, i) => formalChi(g, i, 4))).toEqual([null, null, '−2 cos φ', '2 cos 2φ', null, null, '2 cos φ', '−2 cos 2φ']);
  });
});

describe('matrices des orbitales', () => {
  it('p se transforme comme un vecteur, et f(R⁻¹r) est bien la combinaison annoncée', () => {
    const dirs = [v3(1, 2, 3), v3(-1, 0.3, 0.7), v3(0.2, -1, 0.1)].map(unit);
    for (const op of [{ kind: 'C', axis: v3(0, 0, 1), deg: 90 }, { kind: 'S', axis: v3(1, 1, 0), deg: 60 }, { kind: 'σ', axis: v3(1, -1, 1) }] as Op[]) {
      const m = matrixOf(op);
      const inv = (p: typeof dirs[0]) => v3(m[0].x * p.x + m[1].x * p.y + m[2].x * p.z, m[0].y * p.x + m[1].y * p.y + m[2].y * p.z, m[0].z * p.x + m[1].z * p.y + m[2].z * p.z);
      expect(near(trace(m), represent(op, shellOf('px')).reduce((s, r, i) => s + r[i], 0))).toBe(true);
      for (const o of ORBITALS) { const set = shellOf(o); const r = represent(op, set); const j = set.indexOf(o); for (const d of dirs) expect(near(orbitalValue(o, inv(d)), set.reduce((s, q, i) => s + r[i][j] * orbitalValue(q, d), 0))).toBe(true); }
    }
  });
  it('C4 autour de z : px devient py, py devient −px, dxy change de signe', () => {
    const c4: Op = { kind: 'C', axis: v3(0, 0, 1), deg: 90 };
    const round = (m: number[][]) => m.map((r) => r.map((x) => Math.round(x * 1e6) / 1e6 || 0));
    expect(round(represent(c4, ['px', 'py']))).toEqual([[0, -1], [1, 0]]);
    expect(round(represent(c4, ['dxy']))).toEqual([[-1]]);
  });
});

describe('molécules et groupe ponctuel', () => {
  it.each(SHAPES.map((s) => [`${s.name} : ${s.group}`, s] as const))('%s', (_, s) => {
    const f = findSymmetry(s.atoms);
    expect(f.group).toBe(s.group);
    // L'orientation est celle de la table : chaque opération de la table laisse la molécule inchangée.
    const g = groupNamed(s.group)!;
    for (const c of g.classes) for (const op of c.ops) {
      const m = matrixOf(op);
      const mean = s.atoms.reduce((t, a) => v3(t.x + a.x / s.atoms.length, t.y + a.y / s.atoms.length, t.z + a.z / s.atoms.length), v3(0, 0, 0));
      for (const a of s.atoms) { const q = apply(m, minus(a, mean)); expect(s.atoms.some((b) => b.el === a.el && length(minus(minus(b, mean), q)) < 0.02), `${c.label}`).toBe(true); }
    }
    // Distances plausibles.
    for (const b of s.bonds) { const d = length(minus(s.atoms[b.a], s.atoms[b.b])); expect(d).toBeGreaterThan(0.7); expect(d).toBeLessThan(2.35); }
    const count = new Map<string, number>(); for (const a of s.atoms) count.set(a.el, (count.get(a.el) ?? 0) + 1);
  });
  it('même groupe dans n’importe quelle orientation, et après un léger bruit', () => {
    for (const s of SHAPES) {
      const r = times(rotation(v3(1, 2, 0.5), 77), rotation(v3(0.3, -1, 2), 141));
      const moved = s.atoms.map((a, i) => ({ el: a.el, ...apply(r, v3(a.x + 0.015 * Math.sin(i * 7), a.y + 0.015 * Math.cos(i * 5), a.z)) }));
      expect(findSymmetry(moved, 0.12).group, s.name).toBe(s.group);
    }
  });
  it('compte les éléments : benzène, méthane, SF6', () => {
    const count = (name: string) => { const c: Record<string, number> = {}; for (const e of findSymmetry(SHAPES.find((s) => s.name === name)!.atoms).elements) c[e.label] = (c[e.label] ?? 0) + 1; return c; };
    expect(count('Benzène')).toMatchObject({ C6: 1, 'C2′': 3, 'C2″': 3, 'σh': 1, i: 1, S6: 1 });
    expect(count('Méthane')).toMatchObject({ C3: 4, C2: 3, S4: 3, 'σd': 6 });
    expect(count('Hexafluorure de soufre')).toMatchObject({ C4: 3, C3: 4, C2: 6, 'σh': 3, 'σd': 6, i: 1, S6: 4, S4: 3 });
    expect(count('Tétrafluorure de xénon')).toMatchObject({ C4: 1, 'σh': 1, i: 1 });
    expect(count('Eau')).toEqual({ C2: 1, 'σv': 2 });
  });
  it.each([['c1ccccc1', 'D6h'], ['C', 'Td'], ['CC', 'D3d'], ['C=C', 'D2h'], ['C=C=C', 'D2d'], ['O', 'C2v'], ['N', 'C3v'], ['C1CCCCC1', 'D3d'], ['C#C', 'D∞h'], ['O=C=O', 'D∞h'], ['Clc1ccc(Cl)cc1', 'D2h'], ['Cl/C=C/Cl', 'C2h'], ['Cl/C=C\\Cl', 'C2v'], ['C1CC1', 'D3h'], ['FC(F)(F)F', 'Td'], ['C12C3C4C1C5C2C3C45', 'Oh'], ['C1C2CC3CC1CC(C2)C3', 'Td'], ['C[C@H](F)Cl', 'C1'], ['CO', 'Cs']])('molécule dessinée %s : %s', async (smiles, want) => {
    const m = await chem.model3d(chem.fromSmiles(smiles));
    expect(findSymmetry(m.atoms, 0.2).group).toBe(want);
  });
});
