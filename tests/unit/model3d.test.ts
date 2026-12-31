// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { formulaOf } from '../../src/core/molecule';
import { readMolfile } from '../../src/core/molfile';
import raw from '../../src/data/bibliotheque.json';
import { type RawCard, readLibrary } from '../../src/core/library';
import { perceiveStereo } from '../../src/core/stereo';
import { torsion } from '../../src/core/space';
import { checkChirality } from '../../src/worker/chemistry';
import { chem, entries, MOLECULES } from './helpers';

describe('modèles 3D', () => {
  // model3d vérifie lui-même que chaque centre a la configuration dessinée, et échoue sinon.
  it.each(Object.entries(MOLECULES))('%s : complet, sans collision, fidèle au dessin', async (_, s) => {
    const mol = chem.fromSmiles(s);
    const m = await chem.model3d(mol);
    const count = formulaOf(mol).parts.reduce((n, p) => n + p.count, 0);
    expect(m.atoms).toHaveLength(count);
    for (const a of m.atoms) if (a.id !== null) expect(a.el).toBe(mol.atoms.find((x) => x.id === a.id)!.el);
    let min = Infinity;
    m.atoms.forEach((a, i) => m.atoms.slice(i + 1).forEach((b) => (min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)))));
    if (m.atoms.length > 1) expect(min).toBeGreaterThan(0.85);
  }, 30_000);

  it('est reproductible', async () => {
    const m = chem.fromSmiles(MOLECULES.menthol);
    expect(await chem.model3d(m)).toEqual(await chem.model3d(m));
  });
  it('conserve la géométrie Z et E', async () => {
    const dihedral = async (s: string) => {
      const m = await chem.model3d(chem.fromSmiles(s));
      const [a, b, c, d] = [1, 2, 3, 4].map((id) => m.atoms.find((x) => x.id === id)!);
      return Math.hypot(a.x - d.x, a.y - d.y, a.z - d.z) > Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) * 2.5 ? 'E' : 'Z';
    };
    expect(await dihedral('C/C=C/C')).toBe('E');
    expect(await dihedral('C/C=C\\C')).toBe('Z');
  });
  it('le cyclohexane adopte la chaise', async () => {
    const m = await chem.model3d(chem.fromSmiles('C1CCCCC1'));
    const c = [1, 2, 3, 4, 5, 6].map((id) => m.atoms.find((a) => a.id === id)!);
    const sub = (p: typeof c[0], q: typeof c[0]) => [p.x - q.x, p.y - q.y, p.z - q.z];
    const cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const angles = c.map((_, i) => {
      const [p, q, r, s] = [0, 1, 2, 3].map((k) => c[(i + k) % 6]);
      const [b1, b2, b3] = [sub(q, p), sub(r, q), sub(s, r)];
      const [n1, n2] = [cross(b1, b2), cross(b2, b3)];
      return (Math.atan2(dot(cross(n1, n2), b2) / Math.sqrt(dot(b2, b2)), dot(n1, n2)) * 180) / Math.PI;
    });
    angles.forEach((a, i) => {
      expect(Math.abs(a)).toBeGreaterThan(50);
      expect(Math.abs(a)).toBeLessThan(62);
      expect(Math.sign(a)).toBe(-Math.sign(angles[(i + 1) % 6]));
    });
  });
  it('refuse une valence impossible avec un message clair', async () => {
    const m = chem.fromSmiles('CC(C)(C)C');
    const bad = { ...m, atoms: m.atoms.map((a, i) => (i === 1 ? { ...a, el: 'N' } : a)) };
    // N neutre à quatre liaisons : MMFF et OpenChemLib l'acceptent en N(V), le dessin aussi.
    await expect(chem.model3d({ ...bad, atoms: bad.atoms.map((a, i) => (i === 1 ? { ...a, el: 'O' } : a)) })).rejects.toThrow(/valence/);
  });
});

describe('axes chiraux en 3D', () => {
  it.each(['CC=[C@]=CC', 'CC=[C@@]=CC', 'ClC=[C@]=CCl', 'ClC=[C@@]=CCl', 'CC(Cl)=[C@@]=C(C)Br', 'C[C@H](O)C=[C@]=CC', 'C[C@H](O)C=[C@@]=CC'])('allène %s : géométrie finie et fidèle', async (s) => {
    const m = chem.fromSmiles(s);
    const d = await chem.model3d(m);
    for (const a of d.atoms) expect(Number.isFinite(a.x + a.y + a.z)).toBe(true);
    checkChirality(m, d);
    expect(d.energy === null || Number.isFinite(d.energy)).toBe(true);
  });
  const axial = entries.filter((e) => (e.units.includes('AT') || e.units.includes('TH3')) && readMolfile(e.mol).atoms.length < 40);
  it.each(axial.map((e) => [e.id, e] as const))('%s : la 3D garde la configuration de l’axe', async (_, e) => {
    const m = readMolfile(e.mol);
    checkChirality(m, await chem.model3d(m));
  });
});

describe('cumulènes', () => {
  const planes = async (s: string, path: number[]) => {
    const d = await chem.model3d(chem.fromSmiles(s));
    const other = (i: number, next: number) => d.bonds.flatMap((b) => (b.a === i && b.b !== next ? [b.b] : b.b === i && b.a !== next ? [b.a] : []))[0];
    const [X, Y] = [path[0], path.at(-1)!].map((k) => d.atoms.findIndex((a) => a.id === k));
    const [n, p] = [path[1], path.at(-2)!].map((k) => d.atoms.findIndex((a) => a.id === k));
    return Math.abs(torsion(d.atoms[other(X, n)], d.atoms[X], d.atoms[Y], d.atoms[other(Y, p)]));
  };
  it('les deux plans d’un allène sont perpendiculaires, ceux d’un butatriène confondus', async () => {
    const id = (s: string) => chem.fromSmiles(s).atoms.map((a) => a.id);
    const a = id('C=C=C');
    expect(await planes('C=C=C', a)).toBeCloseTo(90, 1);
    const b = id('CC=C=CC');
    expect(await planes('CC=C=CC', b.slice(1, 4))).toBeCloseTo(90, 1);
    const c = id('C=C=C=C');
    expect(Math.abs(Math.sin(((await planes('C=C=C=C', c)) * Math.PI) / 180))).toBeLessThan(0.01);
  });
  it('deux énantiomères ont la même énergie', async () => {
    const [p, q] = await Promise.all(['CC=[C@]=CC', 'CC=[C@@]=CC'].map((s) => chem.model3d(chem.fromSmiles(s))));
    expect(p.energy).not.toBeNull();
    expect(p.energy!).toBeCloseTo(q.energy!, 0);
  });
});

describe('doubles liaisons en 3D', () => {
  it.each(['Cl/C=C\\Cl', 'Cl/C=C/Cl', 'F/C=C\\F', 'C/C(Cl)=C(/C)Br', 'C/C(Cl)=C(\\C)Br', 'OC(=O)/C=C\\C(=O)O', 'C/C=C=C=C/C', 'C/C=C=C=C\\C'])('%s', async (s) => {
    const m = chem.fromSmiles(s);
    checkChirality(m, await chem.model3d(m));
  });
  it('toute la bibliothèque, jusqu’à 30 atomes', async () => {
    let n = 0;
    for (const c of readLibrary(raw as unknown as RawCard[])) {
      if (c.molecule.atoms.length > 30 || !perceiveStereo(c.molecule).units.some((u) => u.kind === 'CT')) continue;
      checkChirality(c.molecule, await chem.model3d(c.molecule));
      n++;
    }
    expect(n).toBeGreaterThan(20);
  }, 120_000);
});
