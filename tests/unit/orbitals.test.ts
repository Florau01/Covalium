// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { applyArrows, parseMechanism, stepOf } from '../../src/core/mechanism';
import { addAtom, addBond, ATOM_ORBITALS, BOND_ORBITALS, EMPTY, MAX_ORBITALS, merge, type Molecule, parseMolecule, remove, subset } from '../../src/core/molecule';
import { loneMarks } from '../../src/draw/arrows';
import { mirror, rotate } from '../../src/draw/edit';
import { stepScene } from '../../src/draw/mechanism';
import { addOrbital, angleOf, changeOrbital, dropOrbital, lobesOf, orbitalName, overlapsOf } from '../../src/draw/orbitals';
import { buildScene, LIGHT, toSvg } from '../../src/draw/scene';
import catalogue from '../../src/data/mecanismes.json';

const M = (atoms: [string, number, number][], bonds: [number, number, 1 | 2 | 3][] = []): Molecule => {
  let m = EMPTY;
  for (const [el, x, y] of atoms) [m] = addAtom(m, { el, x, y });
  for (const [a, b, o] of bonds) m = addBond(m, a, b, o);
  return m;
};
const put = (m: Molecule, ...list: [number[], Parameters<typeof addOrbital>[2], Parameters<typeof addOrbital>[3]?][]) => list.reduce((x, [t, k, o]) => { const r = addOrbital(x, t, k, o); if (!r) throw new Error(k); return r[0]; }, m);
const UP = Math.PI / 2;
const ethene = M([['C', 0, 0], ['C', 1.2, 0]], [[1, 2, 2]]);
const verdict = (m: Molecule) => overlapsOf(m).map((x) => x.kind);

describe('recouvrement', () => {
  it('p et p parallèles : liant en phase, antiliant en opposition', () => {
    const m = put(ethene, [[1], 'p', { angle: UP }], [[2], 'p', { angle: UP }]);
    expect(verdict(m)).toEqual(['bonding']);
    expect(verdict(changeOrbital(m, m.orbitals![1].id, { phase: -1 }))).toEqual(['antibonding']);
    // Un demi-tour vaut un changement de phase.
    expect(verdict(changeOrbital(m, m.orbitals![1].id, { turn: m.orbitals![1].turn + Math.PI }))).toEqual(['antibonding']);
  });
  it('s et p : σ si p pointe vers s, nul par symétrie si p est perpendiculaire', () => {
    const h = M([['H', 0, 0], ['C', 1.3, 0]], [[1, 2, 1]]);
    expect(verdict(put(h, [[1], 's'], [[2], 'p', { angle: Math.PI }]))).toEqual(['bonding']);
    expect(verdict(put(h, [[1], 's'], [[2], 'p', { angle: UP }]))).toEqual(['none']);
  });
  it('p et p perpendiculaires : nul par symétrie', () => expect(verdict(put(ethene, [[1], 'p', { angle: UP }], [[2], 'p', { angle: 0 }]))).toEqual(['none']));
  it('hyperconjugaison : σ(C–H) et p voisine se recouvrent ; à angle droit, non', () => {
    const c = M([['C', 0, 0], ['C', 1.1, 0], ['H', 0, 1]], [[1, 2, 1], [1, 3, 1]]);
    expect(verdict(put(c, [[1, 3], 'sigma'], [[2], 'p', { angle: UP }]))).toEqual(['bonding']);
  });
  it('des orbitales du même atome, ou trop loin l’une de l’autre, ne comptent pas', () => {
    expect(verdict(put(ethene, [[1], 'p', { angle: UP }], [[1], 'p', { angle: 0 }]))).toEqual([]);
    expect(verdict(put(M([['C', 0, 0], ['C', 6, 0]]), [[1], 'p', { angle: UP }], [[2], 'p', { angle: UP }]))).toEqual([]);
  });
});

describe('pose et transformations', () => {
  it('chaque orbitale a des lobes finis et une phase de chaque signe là où il le faut', () => {
    for (const k of [...ATOM_ORBITALS, ...BOND_ORBITALS]) {
      const m = put(ethene, [(ATOM_ORBITALS as readonly string[]).includes(k) ? [1] : [1, 2], k]);
      const l = lobesOf(m, m.orbitals![0]);
      expect(l.map((x) => x.d).join('')).not.toMatch(/NaN|Infinity/);
      expect(l.length, k).toBe({ s: 1, sigma: 1, dz2: 3, d: 4, 'sigma*': 4, 'pi*': 4 }[k as string] ?? 2);
      expect(new Set(l.map((x) => x.sign)).size, k).toBe(k === 's' || k === 'sigma' ? 1 : 2);
    }
  });
  it('la même orbitale au même endroit n’est pas doublée ; une cible impossible est refusée', () => {
    const [m, id] = addOrbital(ethene, [1], 'p')!;
    expect(addOrbital(m, [1], 'p')).toEqual([m, id]);
    expect(addOrbital(ethene, [1, 2], 'p')).toBeNull();
    expect(addOrbital(M([['C', 0, 0]]), [1], 'pi')).toBeNull();
    // Un atome en bout de liaison désigne cette liaison.
    expect(addOrbital(ethene, [1], 'pi')![0].orbitals![0].atoms).toEqual([1, 2]);
  });
  it('l’orbitale tourne avec la molécule et se reflète avec elle', () => {
    const m = put(ethene, [[2], 'sp3', { angle: 0.4 }]);
    const turned = rotate(m, 1, { x: 3, y: -2 });
    expect(Math.cos(angleOf(turned, turned.orbitals![0]) - 1.4)).toBeCloseTo(1, 9);
    const seen = mirror(m, { x: 0, y: 0 });
    expect(Math.cos(angleOf(seen, seen.orbitals![0]))).toBeCloseTo(-Math.cos(0.4), 6);
    expect(Math.sin(angleOf(seen, seen.orbitals![0]))).toBeCloseTo(Math.sin(0.4), 6);
  });
  it('effacer, extraire et fusionner gardent des orbitales cohérentes', () => {
    const m = put(ethene, [[1], 'p'], [[1, 2], 'pi']);
    expect(remove(m, new Set([2])).orbitals!.map((o) => o.kind)).toEqual(['p']);
    expect(remove(m, new Set(), new Set([m.bonds[0].id])).orbitals!.map((o) => o.kind)).toEqual(['p']);
    expect(subset(m, new Set([2])).orbitals).toBeUndefined();
    const [twice, ids] = merge(m, m, 5, 0);
    expect(twice.orbitals).toHaveLength(4);
    expect(twice.orbitals![3].atoms).toEqual(ids);
    expect(new Set([...twice.atoms, ...twice.bonds, ...twice.orbitals!].map((x) => x.id)).size).toBe(4 + 2 + 4);
    expect(dropOrbital(dropOrbital(m, m.orbitals![0].id), m.orbitals![1].id)).not.toHaveProperty('orbitals');
  });
  it('un doublet placé dans une orbitale ne se dessine pas deux fois', () => {
    const w = M([['O', 0, 0]]);
    const all = loneMarks(w, buildScene(w, { color: null, terminal: false, mode: 'skeletal' }));
    const m = put(w, [[1], 'sp3', { electrons: 2 }]);
    const { lone } = stepScene(stepOf(m), { color: null, terminal: false, pairs: true });
    expect(all).toHaveLength(2);
    expect(lone).toHaveLength(1);
  });
  it('l’étape suivante repart sans orbitales : elles montraient le départ', () => {
    const m = put(M([['O', 0, 0], ['C', 1.4, 0], ['Br', 2.4, 0]], [[2, 3, 1]]), [[1], 'sp3', { electrons: 2 }], [[2, 3], 'sigma*']);
    const r = applyArrows({ mol: m, arrows: [{ id: 1, from: [1], to: [2], half: false, bend: null }, { id: 2, from: [2, 3], to: [3], half: false, bend: null }] });
    expect(r.ok && r.mol.orbitals).toBeUndefined();
  });
  it('noms lisibles', () => {
    const m = put(M([['H', 0, 0], ['C', 1, 0], ['O', 2, 0]], [[1, 2, 1], [2, 3, 2]]), [[1, 2], 'sigma'], [[2, 3], 'pi*'], [[3], 'sp2']);
    expect(m.orbitals!.map((o) => orbitalName(m, o))).toEqual(['σ(C–H)', 'π*(C=O)', 'sp²(O)']);
  });
});

describe('fichiers et exports', () => {
  const good = () => JSON.parse(JSON.stringify(put(ethene, [[1], 'p'], [[1, 2], 'pi']))) as { orbitals: Record<string, unknown>[] };
  it('aller-retour fidèle', () => { const m = put(ethene, [[1], 'p', { angle: 0.3, phase: -1, electrons: 1, size: 1.3 }], [[1, 2], 'pi']); expect(parseMolecule(JSON.parse(JSON.stringify(m)))).toEqual(m); });
  it('un ancien fichier, sans orbitales, se lit comme avant', () => expect(parseMolecule(JSON.parse(JSON.stringify(ethene)))).not.toHaveProperty('orbitals'));
  it('refuse des orbitales abîmées', () => {
    for (const spoil of [{ kind: 'f' }, { kind: '__proto__' }, { atoms: [9] }, { atoms: [1, 2] }, { atoms: 'x' }, { turn: 'a' }, { turn: 1e9 }, { size: 0 }, { size: 1e6 }, { electrons: 3 }, { id: 1 }, { id: -4 }]) {
      const g = good(); Object.assign(g.orbitals[0], spoil);
      expect(() => parseMolecule(g), JSON.stringify(spoil)).toThrow(/invalide/);
    }
    const many = good(); many.orbitals = Array.from({ length: MAX_ORBITALS + 1 }, (_, i) => ({ ...many.orbitals[0], id: 100 + i }));
    expect(() => parseMolecule(many)).toThrow(/invalide/);
    expect(() => parseMolecule({ ...good(), orbitals: {} })).toThrow(/invalide/);
    // Une liaison effacée emporte ses orbitales, sans rendre le fichier illisible.
    expect(parseMolecule({ ...good(), bonds: [] }).orbitals).toHaveLength(1);
    expect(() => parseMechanism({ steps: [{ mol: { ...good(), orbitals: [null] }, arrows: [] }] })).toThrow();
  });
  it('SVG : couleurs ou noir et blanc, sans rien d’actif', () => {
    const m = put(ethene, [[1], 'p', { angle: UP }], [[2], 'p', { angle: UP, electrons: 2 }]);
    const o = { terminal: false, mode: 'skeletal' as const, background: null, tags: [] };
    const [color, plain] = [LIGHT, null].map((c) => toSvg(m, { ...o, color: c }).svg);
    expect(color).toMatch(/#3b78c9/); expect(color).toMatch(/stroke-dasharray/);
    expect(plain).not.toMatch(/#3b78c9|#e98a3a/);
    expect(color + plain).not.toMatch(/NaN|<script|undefined/);
    expect(toSvg(m, { ...o, color: LIGHT, overlap: false }).svg).not.toMatch(/stroke-dasharray/);
  });
  it('les exemples montrent bien le recouvrement annoncé', () => {
    const list = (catalogue as unknown as { kind: string[]; list: { name: string[]; steps: { mol: unknown }[] }[] }[]).find((k) => k.kind[0] === 'Orbitales et recouvrement')!.list;
    const of = (name: string, k = 0) => verdict(parseMolecule(list.find((x) => x.name[0].startsWith(name))!.steps[k].mol));
    for (const n of ['Hyperconjugaison', 'Liaison π', 'SN2', 'Attaque nucléophile', 'E2', 'Effet anomère', 'Amide']) expect(of(n), n).toEqual(['bonding']);
    expect(of('Système allyle')).toEqual(['bonding', 'bonding']);
    expect(of('Système allyle', 2)).toEqual(['antibonding', 'antibonding']);
    expect(of('Diels-Alder')).toEqual(expect.arrayContaining(['bonding', 'bonding']));
    expect(of('Diels-Alder')).toContain('bonding');
    expect(of('Carbonyle')).toEqual(['bonding']); expect(of('Carbonyle', 1)).toEqual(['bonding']);
    expect(of('Recouvrement nul')).toEqual(['bonding']); expect(of('Recouvrement nul', 1)).toEqual(['none']);
  });
});
