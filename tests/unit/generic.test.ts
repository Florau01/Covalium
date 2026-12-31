// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import * as ocl from 'openchemlib';
import { EN } from '../../src/app/en';
import { lang, trMessage } from '../../src/app/i18n';
import { assignCip } from '../../src/core/cip';
import { condensedFormula } from '../../src/core/condensed';
import { isElement } from '../../src/core/elements';
import { GENERICS, genericsIn, isGeneric, REASONS, refuseGenerics, written } from '../../src/core/generic';
import { applyArrows, freeElectrons, landing, stepOf } from '../../src/core/mechanism';
import { addAtom, addBond, EMPTY, formulaOf, formulaText, graphOf, type Molecule, parseMolecule } from '../../src/core/molecule';
import { readMolfile, writeMolfile } from '../../src/core/molfile';
import { settle, stepScene } from '../../src/draw/mechanism';
import { buildScene } from '../../src/draw/scene';
import { createChemistry } from '../../src/worker/chemistry';

const M = (atoms: [string, number, number, number?][], bonds: [number, number, (1 | 2)?][] = []): Molecule => {
  let m = EMPTY;
  for (const [el, x, y, charge = 0] of atoms) [m] = addAtom(m, { el, x, y, charge });
  for (const [a, b, o = 1] of bonds) m = addBond(m, a, b, o);
  return m;
};
const texts = (m: Molecule) => buildScene(m, { color: null, terminal: false, mode: 'skeletal' }).shapes.flatMap((s) => (s.t === 'text' ? [s.text] : [])).join('');

describe('symboles génériques', () => {
  it('aucun code ne se confond avec un élément ; Ar s’écrit Ar sans être l’argon', () => {
    for (const x of GENERICS) { expect(isElement(x.el), x.el).toBe(false); expect(x.name.split('|')).toHaveLength(2); }
    expect(isGeneric('Ar')).toBe(false); expect(written('Aryl')).toBe('Ar');
    for (const k of ['constructor', '__proto__', '', 'C', 'toString']) expect(isGeneric(k)).toBe(false);
  });
  it('ne reçoivent jamais d’hydrogène, et une liaison de trop se voit', () => {
    for (const x of GENERICS) expect(graphOf(M([[x.el, 0, 0]])).implicitH, x.el).toEqual([0]);
    const m = M([['C', 0, 0], ['R', 1, 0], ['C', 2, 0]], [[1, 2], [2, 3]]);
    expect(graphOf(m).valenceError).toEqual([false, true, false]);
    expect(graphOf(m).implicitH).toEqual([3, 0, 3]);
    expect(texts(M([['Mg', 0, 0], ['R1', 1, 0]], [[1, 2]]))).toBe('MgR′');
  });
  it('formule : les symboles en dernier, sans argon ni masse inventée', () => {
    const m = M([['C', 0, 0], ['Aryl', 1, 0], ['O', 0, 1]], [[1, 2], [1, 3]]);
    expect(formulaText(formulaOf(m))).toBe('CH3OAr');
    expect(formulaOf(m).mass).toBeCloseTo(12.011 + 3 * 1.008 + 15.999, 3);
    expect(condensedFormula(m)).toBeNull();
  });
  it('refus motivés, traduits, et silence quand il n’y a rien à refuser', () => {
    const m = M([['R', 0, 0], ['X', 1, 0]], [[1, 2]]);
    expect(genericsIn(m)).toBe('R, X');
    for (const k of Object.keys(REASONS) as (keyof typeof REASONS)[]) {
      expect(() => refuseGenerics(m, k)).toThrow(/impossible.*R, X/i);
      expect(() => refuseGenerics(M([['C', 0, 0]]), k)).not.toThrow();
      lang.value = 'en';
      expect(trMessage(REASONS[k]('R, X'))).toMatch(/not possible.*R, X/);
      lang.value = 'fr';
    }
    expect(EN['Impossible avec {s}']).toBeTruthy();
  });
  it('aucun R/S ni position « ? » annoncé quand un groupe est inconnu', () => {
    const m = M([['C', 0, 0], ['R', 1, 0], ['Cl', 0, 1], ['Br', -1, 0]], [[1, 2], [1, 3], [1, 4]]);
    expect(assignCip(m)).toEqual({ labels: [], undefinedSites: [], notStereogenic: [], tooComplex: false });
  });
  it('fichier et Molfile : aller-retour fidèle', () => {
    const m = M([['R', 0, 0], ['Mg', 1, 0], ['X', 2, 0], ['Nu', 4, 0, -1], ['Aryl', 5, 0]], [[1, 2], [2, 3]]);
    expect(parseMolecule(JSON.parse(JSON.stringify(m)))).toEqual(m);
    const back = readMolfile(writeMolfile(m));
    expect(back.atoms.map((a) => [a.el, a.charge])).toEqual(m.atoms.map((a) => [a.el, a.charge]));
    expect(back.bonds).toHaveLength(2);
    expect(() => readMolfile(writeMolfile(m).replace(/^A .*\n.*\n/gm, ''))).toThrow(/non pris en charge/);
    expect(() => readMolfile(writeMolfile(m).replace('\nNu\n', '\n<script>\n'))).toThrow(/non pris en charge/);
    expect(() => parseMolecule({ atoms: [{ id: 1, el: 'Zz', x: 0, y: 0 }], bonds: [] })).toThrow();
  });
  it('« Aligner » range le dessin sans toucher aux symboles', () => {
    const chem = createChemistry(ocl, async () => '');
    const m = M([['R', 0, 0], ['C', 0.3, 0.2], ['O', 0.5, 0.9], ['R1', 0.9, 0.1]], [[1, 2], [2, 3, 2], [2, 4]]);
    const c = chem.clean(m);
    expect(c.atoms.map((a) => [a.id, a.el])).toEqual(m.atoms.map((a) => [a.id, a.el]));
    for (const b of c.bonds) { const [p, q] = [b.a, b.b].map((id) => c.atoms.find((a) => a.id === id)!); expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(1, 1); }
  });
});

describe('mécanismes généraux', () => {
  it('doublets : un sur Nu⁻, trois sur R–X, quatre sur X⁻, aucun sur R⁺ ou E⁺', () => {
    const free = (m: Molecule) => freeElectrons(m);
    expect(free(M([['Nu', 0, 0, -1], ['X', 2, 0, -1], ['R', 4, 0, 1], ['E', 6, 0, 1], ['R', 8, 0, -1], ['M', 10, 0]]))).toEqual([2, 8, 0, 0, 2, null]);
    expect(free(M([['R', 0, 0], ['X', 1, 0]], [[1, 2]]))).toEqual([0, 6]);
  });
  const sn2 = M([['Nu', 0, 0, -1], ['R', 3, 0], ['X', 4, 0]], [[2, 3]]);
  const A = (id: number, from: number[], to: number[]) => ({ id, from, to, half: false, bend: null });
  it('SN2 : Nu⁻ + R–X donne Nu–R + X⁻', () => {
    const r = applyArrows({ mol: sn2, arrows: [A(1, [1], [2]), A(2, [2, 3], [3])] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.mol.atoms.map((a) => a.charge)).toEqual([0, 0, -1]);
    const drawn = settle(sn2, r.mol, r.touched);
    expect(stepScene(stepOf(drawn), { color: null, terminal: false, pairs: true }).lone.filter((l) => l.pair)).toHaveLength(5);
  });
  it('sans départ de X, l’étape est refusée', () => {
    const r = applyArrows({ mol: sn2, arrows: [A(1, [1], [2])] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0].vars).toMatchObject({ el: 'R', n: 2 });
  });
  it('R–MgX : c’est R qui attaque', () => {
    const m = M([['R', 0, 0], ['Mg', 1, 0], ['X', 1, 1], ['C', 2, 0], ['O', 3, 0]], [[1, 2], [2, 3], [4, 5, 2]]);
    expect(landing(m, { from: [1, 2], to: [4] })).toEqual({ pair: [1, 4] });
  });
});
