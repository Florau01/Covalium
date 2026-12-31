// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { activity, align, CARBONYL_SHAPES, displacements, orbits, type Part, permutation, planeNormal, productOf, reduce, salcs, stretches, totallySymmetric, vibrations } from '../../src/core/represent';
import { SHAPES } from '../../src/core/shapes';
import { findSymmetry, GROUPS, groupNamed, matrixOf, RARE_GROUPS, rotation, apply } from '../../src/core/symmetry';
import { v3 } from '../../src/core/space';

const text = (p: readonly Part[]) => p.map((x) => (x.n > 1 ? x.n : '') + x.irrep.name).join(' + ');
const named = (n: string) => SHAPES.find((s) => s.name === n)!;
const finite = [...GROUPS, ...RARE_GROUPS].filter((g) => !g.linear);

describe('réduction', () => {
  it('retrouve toute somme de représentations, et refuse le reste', () => {
    for (const g of finite) {
      const n = g.irreps.map((_, i) => (i * 7 + 3) % 4);
      const chi = g.classes.map((_, k) => g.irreps.reduce((s, r, i) => s + n[i] * r.chi[k], 0));
      const { parts } = reduce(g, chi);
      expect(g.irreps.map((r) => parts!.find((p) => p.irrep === r)?.n ?? 0), g.name).toEqual(n);
      if (g.order > 1) expect(reduce(g, chi.map((x, k) => (k ? x : x + 0.5))).parts, g.name).toBeNull();
    }
  });
  it('produits directs des livres', () => {
    const prod = (g: string, ...names: string[]) => { const G = groupNamed(g)!; return text(reduce(G, productOf(names.map((n) => G.irreps.find((r) => r.name === n)!))).parts!); };
    expect(prod('C3v', 'E', 'E')).toBe('A1 + A2 + E'); expect(prod('Oh', 'T1u', 'T1u')).toBe('A1g + Eg + T1g + T2g'); expect(prod('C2v', 'B1', 'B2')).toBe('A2'); expect(prod('Td', 'T2', 'E')).toBe('T1 + T2'); expect(prod('Ih', 'T1u', 'T1u')).toBe('Ag + T1g + Hg');
    // Le produit d'une représentation par elle-même contient toujours la totalement symétrique.
    for (const g of finite) for (const r of g.irreps) expect(reduce(g, productOf([r, r])).parts!.some((p) => p.irrep === totallySymmetric(g)), `${g.name} ${r.name}`).toBe(true);
  });
});
describe('vibrations', () => {
  it.each([
    ['Eau', '2A1 + B2'], ['Ammoniac', '2A1 + 2E'], ['Méthanal', '3A1 + B1 + 2B2'], ['Méthane', 'A1 + E + 2T2'], ['Trifluorure de bore', 'A1′ + 2E′ + A2″'], ['Tétrafluorure de xénon', 'A1g + B1g + B2g + A2u + B2u + 2Eu'],
    ['Hexafluorure de soufre', 'A1g + Eg + T2g + 2T1u + T2u'], ['Benzène', '2A1g + A2g + 2B2g + E1g + 4E2g + A2u + 2B1u + 2B2u + 3E1u + 2E2u'], ['Dioxyde de carbone', 'Σg⁺ + Σu⁺ + Πu'], ['Cyanure d’hydrogène', '2Σ⁺ + Π'], ['Phosphore blanc', 'A1 + E + T2'],
  ])('%s', (name, want) => { const s = named(name); const g = groupNamed(s.group)!; expect(text(vibrations(g, align(s.atoms, g, 0.1)!).modes)).toBe(want); });
  it('toutes les molécules ont 3N − 6 ou 3N − 5 modes', () => {
    for (const s of SHAPES) { const g = groupNamed(s.group)!; const m = vibrations(g, align(s.atoms, g, 0.1)!).modes; expect(m.every((p) => p.n > 0)).toBe(true); expect(m.reduce((t, p) => t + p.n * p.irrep.chi[0], 0), s.name).toBe(3 * s.atoms.length - (g.linear ? 5 : 6)); }
  });
  it('une molécule tournée au hasard donne le même résultat', () => {
    for (const name of ['Ammoniac', 'Benzène', 'Allène', 'Méthane', 'trans-1,2-Dichloroéthène', 'Cyclopropane', 'Eau', 'Hexafluorure de soufre']) {
      const s = named(name); const g = groupNamed(s.group)!;
      const m = rotation(v3(1, 2, -0.7), 73);
      const turned = s.atoms.map((a) => { const p = apply(m, a); return { el: a.el, x: p.x + 1.3, y: p.y - 2, z: p.z + 0.4 }; });
      expect(findSymmetry(turned).group).toBe(s.group);
      const posed = align(turned, g, 0.1)!;
      expect(posed, name).not.toBeNull();
      expect([...vibrations(g, posed).modes].reduce((t, p) => t + p.n * p.irrep.chi[0], 0)).toBe(3 * s.atoms.length - 6);
      for (const c of g.classes) for (const op of c.ops) expect(permutation(posed, matrixOf(op), 0.3), `${name} ${c.label}`).not.toBeNull();
    }
  });
  it('les caractères 3N de l’eau', () => { const g = groupNamed('C2v')!; const c = displacements(g, named('Eau').atoms); expect(c.chi.map((x) => Math.round(x))).toEqual([9, -1, 1, 3]); });
});
describe('bandes CO en infrarouge : le tableau du cours', () => {
  it.each([['M(CO)6', 1], ['LM(CO)5', 3], ['trans-L2M(CO)4', 1], ['cis-L2M(CO)4', 4], ['fac-L3M(CO)3', 2], ['mer-L3M(CO)3', 3], ['M(CO)5', 2], ['ax-LM(CO)4', 3], ['éq-LM(CO)4', 4], ['trans-L2M(CO)3', 1], ['M(CO)4', 1], ['LM(CO)3', 2], ['L2M(CO)2', 2]])('%s : %i', (name, bands) => {
    const s = CARBONYL_SHAPES.find((x) => x.name === name)!; const g = groupNamed(s.group)!;
    expect(findSymmetry(s.atoms).group).toBe(s.group);
    const co = s.bonds.filter((b) => s.atoms[b.a].el === 'C').map((b) => [b.a, b.b] as const);
    const parts = reduce(g, stretches(g, align(s.atoms, g, 0.1)!, co).chi).parts!;
    expect(parts.filter((p) => activity(g).ir.has(p.irrep)).reduce((t, p) => t + p.n, 0)).toBe(bands);
  });
});
describe('orbitales adaptées', () => {
  it('le système π du benzène est celui de Hückel', () => {
    const s = named('Benzène'); const g = groupNamed('D6h')!;
    expect(planeNormal(s.atoms)).toEqual(v3(0, 0, 1));
    const out = salcs(g, s.atoms, orbits(g, s.atoms)[0], 'pi');
    expect(out.map((x) => x.irrep.name).sort()).toEqual(['A2u', 'B2g', 'E1g', 'E2u']);
    expect(out.find((x) => x.irrep.name === 'A2u')!.functions).toEqual([[1, 1, 1, 1, 1, 1]]);
    expect(out.find((x) => x.irrep.name === 'B2g')!.functions).toEqual([[1, -1, 1, -1, 1, -1]]);
  });
  it('autant de fonctions que d’orbitales, toutes orthogonales', () => {
    for (const s of SHAPES) {
      const g = groupNamed(s.group)!; if (g.linear) continue;
      const atoms = align(s.atoms, g, 0.1)!;
      for (const set of orbits(g, atoms)) for (const kind of planeNormal(atoms) ? (['sigma', 'pi'] as const) : (['sigma'] as const)) {
        const f = salcs(g, atoms, set, kind).flatMap((x) => x.functions);
        expect(f.length, `${s.name} ${kind}`).toBe(set.length);
        f.forEach((a, i) => f.slice(i + 1).forEach((b) => expect(Math.abs(a.reduce((t, x, k) => t + x * b[k], 0)), s.name).toBeLessThan(1e-6)));
      }
    }
  });
});
