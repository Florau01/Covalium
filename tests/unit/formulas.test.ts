// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { condensedFormula } from '../../src/core/condensed';
import { formulaOf, formulaText, graphOf } from '../../src/core/molecule';
import { buildScene, H_BOND, hydrogenAngles, MODES, toSvg } from '../../src/draw/scene';
import { straighten, straightObstacle } from '../../src/draw/straight';
import { chem, labels, MOLECULES } from './helpers';

describe('formule semi-développée sur une ligne', () => {
  it.each([
    ['C', 'CH4'], ['CC', 'CH3-CH3'], ['CCCC', 'CH3-CH2-CH2-CH3'], ['C=C', 'CH2=CH2'], ['C#C', 'CH≡CH'], ['CC#C', 'CH3-C≡CH'], ['CC=CC', 'CH3-CH=CH-CH3'],
    ['CO', 'CH3-OH'], ['CCO', 'CH3-CH2-OH'], ['CC(O)C', 'CH3-CH(OH)-CH3'], ['CCOCC', 'CH3-CH2-O-CH2-CH3'], ['CC(C)(C)O', 'CH3-C(CH3)2-OH'],
    ['CC(=O)C', 'CH3-CO-CH3'], ['CC=O', 'CH3-CHO'], ['C=O', 'HCHO'], ['OC=O', 'HCOOH'], ['CC(=O)O', 'CH3-COOH'], ['CC(O)C(=O)O', 'CH3-CH(OH)-COOH'],
    ['CC(=O)OCC', 'CH3-CO-O-CH2-CH3'], ['CC(N)=O', 'CH3-CONH2'], ['CCN', 'CH3-CH2-NH2'], ['CN(C)C', 'CH3-N(CH3)-CH3'], ['CC#N', 'CH3-C≡N'],
    ['ClC(Cl)Cl', 'CHCl3'], ['CCBr', 'CH3-CH2-Br'], ['CC(Br)C', 'CH3-CHBr-CH3'], ['C[N+](=O)[O-]', 'CH3-NO2'], ['CS(=O)(=O)O', 'CH3-SO3H'], ['OCC(O)CO', 'HO-CH2-CH(OH)-CH2-OH'],
    ['OC(=O)C(=O)O', 'HOOC-COOH'],
  ])('%s → %s', (s, want) => expect(condensedFormula(chem.fromSmiles(s))).toBe(want));
  it.each(['c1ccccc1', 'CC(=O)[O-].[Na+]', '[2H]C', 'O', 'C[Mg]Br', 'c1ccccc1.Cl', 'C1CCOC1.CC.O'])('%s : rien', (s) => expect(condensedFormula(chem.fromSmiles(s))).toBeNull());
  it('contient tous les atomes de la formule brute', () => {
    for (const s of ['CC(O)C(=O)O', 'CCOC(=O)CC(C)=O', 'CC(C)CC(N)C(=O)O', 'OC(=O)CC(O)(C(=O)O)CC(=O)O', 'CCN(CC)CC', 'FC(F)(F)C(=O)O', 'CC(C)(C)OC(=O)NCC(=O)O', 'O=CCCC(C)CC=C(C)C']) {
      const m = chem.fromSmiles(s);
      const count = new Map<string, number>();
      const read = (t: string): Map<string, number> => {
        const out = new Map<string, number>();
        const add = (x: Map<string, number>, k: number) => x.forEach((v, el) => out.set(el, (out.get(el) ?? 0) + v * k));
        let i = 0;
        while (i < t.length) {
          if (t[i] === '(') {
            let depth = 1, j = i + 1;
            while (depth) { if (t[j] === '(') depth++; if (t[j] === ')') depth--; j++; }
            const n = /^\d*/.exec(t.slice(j))![0];
            add(read(t.slice(i + 1, j - 1)), Number(n || 1));
            i = j + n.length;
          } else {
            const x = /^([A-Z][a-z]?)(\d*)/.exec(t.slice(i));
            if (x) { add(new Map([[x[1], 1]]), Number(x[2] || 1)); i += x[0].length; } else i++;
          }
        }
        return out;
      };
      read(condensedFormula(m)!).forEach((v, k) => count.set(k, v));
      const brute = Object.fromEntries(formulaOf(m).parts.map((p) => [p.el, p.count]));
      expect(Object.fromEntries(count), `${s} ${condensedFormula(m)}`).toEqual(brute);
    }
  });
});

describe('formules développées', () => {
  it.each(Object.entries(MOLECULES))('%s : chaque hydrogène est dessiné une fois', (_, s) => {
    const m = chem.fromSmiles(s);
    const g = graphOf(m);
    const total = g.implicitH.reduce((a, b) => a + b, 0);
    expect(m.atoms.flatMap((_, i) => hydrogenAngles(g, i))).toHaveLength(total);
    const drawn = buildScene(m, { color: null, terminal: false, mode: 'full' }).shapes.filter((x) => x.t === 'text' && x.text === 'H').length;
    expect(drawn).toBe(total + m.atoms.filter((a) => a.el === 'H').length);
  });
  it('les trois écritures donnent un SVG correct', () => {
    for (const s of Object.values(MOLECULES)) {
      for (const mode of MODES) expect(toSvg(chem.fromSmiles(s), { color: null, terminal: false, mode, background: null, tags: [] }).svg).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe('angles droits', () => {
  const list = ['CCO', 'CC(O)C', 'CC(C)(C)C', 'CC(=O)OCC', 'OC(=O)CC(O)(C(=O)O)CC(=O)O', 'CC(C)CC(N)C(=O)O', 'CC(C)C(C(C)C)C(C)C', 'CCN(CC)CC', 'CC(C)(C)OC(=O)NCC(=O)O', 'OS(=O)(=O)O', 'C[N+](=O)[O-]', 'CC(=O)[O-].[Na+]', 'CCC(CC)(CC)CCC(C)C', 'O'];
  it.each(list)('%s : même molécule, angles droits, étiquettes séparées', (s) => {
    const m = chem.fromSmiles(s);
    expect(straightObstacle(m)).toBeNull();
    for (const mode of ['semi', 'full'] as const) {
      const r = straighten(m, mode);
      expect(formulaText(formulaOf(r))).toBe(formulaText(formulaOf(m)));
      expect(r.bonds).toEqual(m.bonds);
      const g = graphOf(r);
      const spots: { x: number; y: number }[] = r.atoms.map((a) => ({ x: a.x, y: a.y }));
      g.ends.forEach(([i, j]) => {
        const [dx, dy] = [Math.abs(r.atoms[i].x - r.atoms[j].x), Math.abs(r.atoms[i].y - r.atoms[j].y)];
        expect(Math.min(dx, dy), s).toBeLessThan(1e-6);
        expect(Math.max(dx, dy), s).toBeGreaterThan(0.99);
      });
      if (mode === 'full') r.atoms.forEach((a, i) => hydrogenAngles(g, i).forEach((t) => spots.push({ x: a.x + H_BOND * Math.cos(t), y: a.y + H_BOND * Math.sin(t) })));
      spots.forEach((p, i) => spots.slice(i + 1).forEach((q) => expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)), `${s} ${mode}`).toBeGreaterThan(0.4)));
    }
  });
  it('refuse ce qui perdrait une information', () => {
    expect(straightObstacle(chem.fromSmiles('C1CCCCC1'))).toBe('ring');
    expect(straightObstacle(chem.fromSmiles('C/C=C/C'))).toBe('stereo');
    const r = chem.fromSmiles('C[C@@H](O)C(=O)O');
    expect(straighten(r, 'full')).toBe(r);
    expect(labels(r)).toEqual(['1:R']);
  });
});
