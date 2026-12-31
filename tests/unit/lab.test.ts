// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { arrhenius, conductivity, convert, diffusionFromLevich, diffusionFromRandles, discArea, isPipette, kinetics, levich, line, massFor, MAX_POINTS, nernst, randles, readBack, readTable, REFERENCES, stockOf, takeFor } from '../../src/core/lab';

describe('solutions', () => {
  it('masse, dilution, acide commercial', () => {
    expect(massFor(0.1, 250, 58.44, 100)).toBeCloseTo(1.461); expect(massFor(0.1, 250, 58.44, 50)).toBeCloseTo(2.922); expect(massFor(null, 250, 58, 100)).toBeNull(); expect(massFor(1, 1, 1, 0)).toBeNull();
    expect(takeFor(0.1, 0.01, 100)).toBeCloseTo(10); expect(takeFor(0, 0.01, 100)).toBeNull();
    expect(stockOf(37, 1.19, 36.46)).toBeCloseTo(12.08, 2); expect(stockOf(96, 1.84, 98.08)).toBeCloseTo(18.01, 2);
    expect([10, 25, 12.5].map(isPipette)).toEqual([true, true, false]);
  });
});
describe('lecture de colonnes', () => {
  it('tabulation, point-virgule, espaces, virgule décimale, titres', () => {
    expect(readTable('t\tA\n0\t1,5\n1;2.5\n 2   −3e-2 \n\n').points).toEqual([[0, 1.5], [1, 2.5], [2, -0.03]]);
    expect(readTable('0 1\nabc\n2 3\n4').bad).toEqual([2, 4]);
  });
  it('un texte hostile ne bloque rien', () => {
    const t0 = performance.now();
    expect(readTable('1 2\n'.repeat(1e5)).points).toHaveLength(MAX_POINTS);
    expect(readTable('9'.repeat(1e5)).points).toEqual([]);
    for (const s of ['Infinity NaN', '1e999 2', '=cmd|calc 1', '<b>1</b> 2', '0x10 5', '1e30 1']) expect(readTable(s).points, s).toEqual([]);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
describe('droite', () => {
  it('pente, écart-type, lecture inverse', () => {
    // Exemple classique de Miller : fluorescence, pente 1,930 ± 0,0409, ordonnée 1,518 ± 0,2949.
    const f = line([[0, 2.1], [2, 5], [4, 9], [6, 12.6], [8, 17.3], [10, 21], [12, 24.7]])!;
    expect(f.slope).toBeCloseTo(1.9304, 3); expect(f.intercept).toBeCloseTo(1.5179, 3); expect(f.sSlope!).toBeCloseTo(0.0409, 3); expect(f.sIntercept!).toBeCloseTo(0.2949, 3); expect(f.r2).toBeCloseTo(0.9978, 3);
    expect(readBack(f, 13.5)!.x).toBeCloseTo(6.21, 2); expect(readBack(f, 13.5)!.s!).toBeCloseTo(0.24, 2);
    expect(line([[1, 1], [1, 2]])).toBeNull(); expect(line([[1, 1]])).toBeNull(); expect(line([[0, 1], [1, 3]])!.sSlope).toBeNull();
  });
});
describe('cinétique', () => {
  const t = [0, 100, 200, 400, 800, 1200];
  it.each([[0, (x: number) => 0.1 - 5e-5 * x], [1, (x: number) => 0.1 * Math.exp(-1e-3 * x)], [2, (x: number) => 0.1 / (1 + 0.1 * 0.02 * x)]] as const)('reconnaît l’ordre %i', (order, law) => {
    const all = kinetics(t.map((x) => [x, law(x)] as const), 0.1, 0.1, 0);
    const best = all.reduce((a, b) => (b.fit.r2 > a.fit.r2 ? b : a));
    expect(best.order).toBe(order); expect(best.k).toBeCloseTo([5e-5, 1e-3, 0.02][order], 6);
    // Vérifie la demi-vie sur la loi elle-même.
    expect(law(best.half!)).toBeCloseTo(0.05, 6);
  });
  it('par conductimétrie : saponification de l’éthanoate d’éthyle', () => {
    const [c0, k] = [0.01, 0.112];
    const k0 = conductivity({ 'Na⁺': 10, 'OH⁻': 10 }).kappa; const kInf = conductivity({ 'Na⁺': 10, 'CH3COO⁻': 10 }).kappa;
    expect(k0).toBeCloseTo(249.2); expect(kInf).toBeCloseTo(91);
    const r = kinetics([60, 300, 900, 1800].map((x) => [x, kInf + (k0 - kInf) / (1 + k * c0 * x)] as const), c0, k0, kInf).find((x) => x.order === 2)!;
    expect(r.k).toBeCloseTo(k, 6); expect(r.fit.r2).toBeCloseTo(1, 9);
    expect(kinetics([[0, 1]], 0, 1, 0)).toEqual([]); expect(kinetics([[0, 1], [1, 1], [2, 1]], 1, 1, 1)).toEqual([]);
  });
  it('Arrhenius', () => {
    const [ea, a] = [48000, 1e7];
    const r = arrhenius([15, 25, 35, 45].map((x) => [x, a * Math.exp(-ea / (8.314462618 * (x + 273.15)))] as const))!;
    expect(r.ea).toBeCloseTo(ea, 3); expect(r.lnA).toBeCloseTo(Math.log(a), 6);
    expect(arrhenius([[20, 0], [30, -1]])).toBeNull();
  });
});
describe('électrochimie', () => {
  it('références, Nernst, Levich, Randles-Ševčík', () => {
    const e = (k: string) => REFERENCES.find((r) => r.key === k)!.e;
    expect(convert(0.4, e('ecs'), e('esh'))).toBeCloseTo(0.641); expect(convert(0.641, e('esh'), e('ecs'))).toBeCloseTo(0.4);
    expect(nernst(0.34, 2, 0.01)).toBeCloseTo(0.2808, 4); expect(nernst(0, 1, 10)! * 1000).toBeCloseTo(59.16, 2); expect(nernst(0, 0, 1)).toBeNull(); expect(nernst(0, 1, 0)).toBeNull();
    expect(discArea(3)).toBeCloseTo(0.07069, 5);
    // La pente rend le coefficient de diffusion de départ.
    const [A, D, nu, C] = [discArea(3), 2.4e-5, 4.5e-3, 1e-3];
    expect(diffusionFromRandles(randles(1, A, D, 0.25, C) / 0.5, 1, A, C)).toBeCloseTo(D, 10);
    expect(diffusionFromLevich(levich(1, A, D, nu, 1000, C) / Math.sqrt((1000 * 2 * Math.PI) / 60), 1, A, nu, C)).toBeCloseTo(D, 10);
    // Forme avec la vitesse en tours par seconde : 1,554 au lieu de 0,620 (IUPAC).
    expect(0.62 * Math.sqrt(2 * Math.PI)).toBeCloseTo(1.554, 3);
  });
  it('l’électroneutralité', () => { expect(conductivity({ 'Ba²⁺': 1, 'OH⁻': 2 }).balance).toBe(0); expect(conductivity({ 'Na⁺': 1 }).balance).toBe(1); });
});
