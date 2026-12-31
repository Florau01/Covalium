// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { assignCip } from '../../src/core/cip';
import {
  aldolTS, balanceOf, chairShape, type Conformer, eliminate, FACES, GROUPS, type GroupKey, halfChair, isAxial, openEpoxide, place, type Position, POSITIONS, pucker, type Ring, ringModel, ringShape, step, strain, substitute, verticality,
} from '../../src/core/chair';
import type { AnyGroup } from '../../src/core/chair';
import { condensedGroup } from '../../src/core/condensed';
import { compareMolecules } from '../../src/core/compare';
import { graphOf, type Molecule } from '../../src/core/molecule';
import { length, minus, torsion } from '../../src/core/space';
import { perceiveStereo, signedVolume } from '../../src/core/stereo';
import { aldolProduct, readRing, relationOf, ringMolecule } from '../../src/draw/chair';
import { chem } from './helpers';

const keys = Object.keys(GROUPS) as GroupKey[];
/** « 1u Cl, 4u tBu » : substituants en abrégé. */
const ring = (s: string): Ring => s.split(',').map((x) => /^\s*(\d)([ud]) (\w+)\s*$/.exec(x)!).reduce((r, [, at, f, g]) => place(r, Number(at) as Position, f === 'u' ? 'up' : 'down', g as GroupKey), [] as Ring);
const same = (a: Molecule, smiles: string) => compareMolecules(a, chem.fromSmiles(smiles)).relation;
const named = new Map(keys.map((k) => { const { mol, ring: ids } = ringMolecule([{ at: 1, face: 'up', group: k }]); const g = graphOf(mol); const i = g.atomIndex.get(ids[0])!; return [condensedGroup(g, g.neighbors[i].find((n) => !g.ringBond[n.bond])!.atom, i), k] as const; }));

describe('géométrie de la chaise', () => {
  it.each(['A', 'B'] as const)('chaise %s : liaisons, angles, axial et équatorial', (c) => {
    const s = chairShape(c);
    POSITIONS.forEach((p, i) => {
      const [a, b, d, e] = [0, 1, 2, 3].map((k) => s.atoms[(i + k) % 6]);
      expect(length(minus(b, a))).toBeCloseTo(1.53, 2);
      expect(Math.abs(torsion(a, b, d, e))).toBeGreaterThan(53); expect(Math.abs(torsion(a, b, d, e))).toBeLessThan(60);
      for (const f of FACES) {
        const v = verticality(s[f][i]);
        expect(isAxial(p, f, c) ? v > 0.97 : v < 0.45, `${p}${f}`).toBe(true);
        expect(Math.sign(s[f][i].z) === (f === 'up' ? 1 : -1)).toBe(true);
      }
      expect(isAxial(p, 'up', c)).not.toBe(isAxial(p, 'down', c));
      expect(isAxial(p, 'up', c)).not.toBe(isAxial(step(p, 1), 'up', c));
    });
  });
  it('l’inversion passe continûment de A à B et échange axial et équatorial', () => {
    pucker(0).forEach((z, i) => expect(z).toBeCloseTo(-pucker(180)[i]));
    for (let t = 0; t < 180; t += 5) pucker(t).forEach((z, i) => expect(Math.abs(z - pucker(t + 5)[i])).toBeLessThan(0.05));
    const h = ringShape(halfChair('A')).atoms;
    expect(Math.abs(torsion(h[5], h[0], h[1], h[2]))).toBeLessThan(10);
  });
  it('les H axiaux voisins sont antipériplanaires : 180°', () => {
    const s = chairShape('A');
    const at = (i: number, f: 'up' | 'down') => ({ x: s.atoms[i].x + s[f][i].x, y: s.atoms[i].y + s[f][i].y, z: s.atoms[i].z + s[f][i].z });
    expect(Math.abs(torsion(at(0, 'up'), s.atoms[0], s.atoms[1], at(1, 'down')))).toBeGreaterThan(173);
  });
  it.each(keys)('groupe %s : valences complètes, distances normales', (k) => {
    for (const c of ['A', 'B'] as const) {
      const m = ringModel([{ at: 1, face: 'up', group: k }], chairShape(c));
      const sum = m.atoms.map(() => 0);
      for (const b of m.bonds) { sum[b.a] += b.order; sum[b.b] += b.order; const d = length(minus(m.atoms[b.a], m.atoms[b.b])); expect(d).toBeGreaterThan(0.9); expect(d).toBeLessThan(2.3); }
      m.atoms.forEach((a, i) => { const want = { H: [1], C: [4], N: [1, 2, 3, 4], O: [1, 2], S: [2, 6] }[a.el]; if (want) expect(want, `${a.el}${i}`).toContain(sum[i]); });
      // Même composition que le dessin à plat.
      const flat = graphOf(ringMolecule([{ at: 1, face: 'up', group: k }]).mol);
      const count = flat.mol.atoms.length + flat.implicitH.reduce((s, h) => s + h, 0);
      expect(m.atoms).toHaveLength(count);
    }
  });
});

describe('dessin à plat et modèle 3D', () => {
  const samples = ['1u CH3, 2d OH, 4u iPr', '1u Cl, 2d iPr, 5u CH3', '1d OH, 3u CH3, 3d C2H5', '2u Br, 3u CH3, 6d tBu', '1u F, 2u Cl, 3d Br, 4u I'];
  it.each(samples)('%s : même configuration à plat et dans l’espace, dans les deux chaises', (text) => {
    const r = ring(text);
    const { mol, ring: ids } = ringMolecule(r);
    const g = graphOf(mol);
    let n = 0;
    for (const u of perceiveStereo(mol).units) {
      if (u.kind !== 'TH') continue;
      const k = ids.indexOf(mol.atoms[u.focus].id);
      for (const c of ['A', 'B'] as Conformer[]) {
        const s = chairShape(c);
        const own = g.neighbors[u.focus].filter((x) => !g.ringBond[x.bond]).map((x) => x.atom);
        const faces = own.map((i) => (mol.bonds[g.neighbors[u.focus].find((x) => x.atom === i)!.bond].stereo === 'up' ? 'up' : 'down') as 'up' | 'down');
        const points = u.carriers.map((i): [number, number, number] => {
          const j = i === u.focus ? -1 : ids.indexOf(mol.atoms[i].id);
          if (j >= 0) return [s.atoms[j].x, s.atoms[j].y, s.atoms[j].z];
          const f = i === u.focus ? (faces[0] === 'up' ? 'down' : 'up') : faces[own.indexOf(i)];
          return [s.atoms[k].x + s[f][k].x, s.atoms[k].y + s[f][k].y, s.atoms[k].z + s[f][k].z];
        });
        expect(signedVolume(points) > 0 ? 2 : 1).toBe(u.config);
        n++;
      }
    }
    expect(n).toBeGreaterThan(3);
  });
  it.each(samples)('%s : relu depuis le dessin', (text) => {
    const r = ring(text);
    const back = readRing(ringMolecule(r).mol, (l) => named.get(l) ?? `autre:${l}`)!;
    expect(back.unknown).toEqual([]);
    expect(back.open).toBe(0);
    expect(back.ring).toEqual(r);
  });
  it('lit un menthol venu d’un SMILES : tout équatorial', () => {
    const back = readRing(chem.fromSmiles('CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O'), (l) => named.get(l) ?? `autre:${l}`)!;
    const b = balanceOf(back.ring);
    expect(Math.min(b.A.energy, b.B.energy)).toBe(0);
    expect(back.ring).toHaveLength(3);
    expect(same(ringMolecule(back.ring).mol, 'CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O')).toBe('identical');
    expect(readRing(chem.fromSmiles('c1ccccc1'), () => 'autre:?')).toBeNull();
    expect(readRing(chem.fromSmiles('CC1CCCCC1'), (l) => named.get(l) ?? `autre:${l}`)!.open).toBe(1);
  });
});

describe('énergies', () => {
  it('méthylcyclohexane : environ 95 % équatorial à 25 °C', () => {
    const b = balanceOf(ring('1u CH3'));
    expect(b.A.energy).toBe(7.3); expect(b.B.energy).toBe(0);
    expect(1 - b.share!).toBeGreaterThan(0.94); expect(1 - b.share!).toBeLessThan(0.96);
    expect(b.favoured).toBe('B');
  });
  it('cis-1,3-diméthyle : le conformère diaxial est signalé', () => {
    const r = ring('1u CH3, 3u CH3');
    expect(strain(r, 'A').clashes).toHaveLength(1);
    expect(strain(r, 'B')).toMatchObject({ energy: 0, clashes: [] });
    expect(balanceOf(r).rough).toBe(true);
  });
  it('cis-1,2-diméthyle : deux chaises de même énergie', () => expect(balanceOf(ring('1u CH3, 2u CH3')).favoured).toBeNull());
});

describe('E2', () => {
  // Chlorures de menthyle et de néomenthyle, le cas d'école. C1 porte Cl, C2 l'isopropyle, C5 le méthyle.
  const menthyl = ring('1u Cl, 2d iPr, 5u CH3'); const neo = ring('1d Cl, 2d iPr, 5u CH3');
  it('menthyle : une seule voie, l’alcène le moins substitué, par la chaise la moins stable', () => {
    const e = eliminate(menthyl, 'small')!;
    expect(e.paths.map((p) => p.beta)).toEqual([6]);
    expect(e.antiZaitsev).toBe(true);
    expect(e.cost).toBeGreaterThan(15);
    expect(balanceOf(menthyl)[e.conformer].energy).toBeCloseTo(19);
  });
  it('néomenthyle : deux voies, Zaïtsev, depuis la chaise stable', () => {
    const e = eliminate(neo, 'small')!;
    expect(e.paths.map((p) => p.beta).sort()).toEqual([2, 6]);
    expect(e.major).toEqual([2]);
    expect(e.cost).toBe(0);
    expect(eliminate(neo, 'bulky')!.major).toEqual([6]);
  });
  it('les deux dessins sont bien ceux du menthyle et du néomenthyle', () => {
    const cl = { menthyl: 'CC(C)[C@@H]1CC[C@@H](C)C[C@H]1Cl', neo: 'CC(C)[C@@H]1CC[C@@H](C)C[C@@H]1Cl' };
    const m = ringMolecule(menthyl).mol; const n = ringMolecule(neo).mol;
    expect(['identical', 'enantiomers']).toContain(same(m, cl.menthyl));
    expect(['identical', 'enantiomers']).toContain(same(n, cl.neo));
  });
  it('aucun H en anti : pas d’E2', () => {
    const e = eliminate(ring('1u Br, 2d CH3, 6d CH3'), 'small')!;
    expect(e.paths).toEqual([]);
    expect([...e.blocked].sort()).toEqual([2, 6]);
  });
  it('H et groupe partant sont anti à 180° dans la chaise annoncée', () => {
    const e = eliminate(neo, 'small')!;
    const s = chairShape(e.conformer);
    for (const { beta } of e.paths) {
      const [i, j] = [e.leaving.at - 1, beta - 1];
      const tip = (k: number, f: 'up' | 'down') => ({ x: s.atoms[k].x + s[f][k].x, y: s.atoms[k].y + s[f][k].y, z: s.atoms[k].z + s[f][k].z });
      expect(Math.abs(torsion(tip(i, e.leaving.face), s.atoms[i], s.atoms[j], tip(j, e.leaving.face === 'up' ? 'down' : 'up')))).toBeGreaterThan(170);
    }
  });
});

describe('SN2 et époxydes', () => {
  it('SN2 : inversion, et R/S relus par le moteur CIP', () => {
    const r = ring('1u Br, 4u tBu');
    const s = substitute(r, 'N3')!;
    expect(s.product.find((x) => x.at === 1)).toEqual({ at: 1, face: 'down', group: 'N3' });
    // cis-4-tert-butyl : Br axial quand tBu est équatorial.
    expect(s.cost).toBe(0);
    expect(substitute(ring('1d Br, 4u tBu'), 'N3')!.cost).toBeGreaterThan(20);
    expect(substitute(ring('1u Br, 1d CH3'), 'N3')!.obstacle).toBe('tertiary');
    expect(substitute(ring('1u Br, 2u CH3, 2d CH3'), 'N3')!.obstacle).toBe('neopentyl');
    expect(substitute(ring('1u CH3'), 'N3')).toBeNull();
  });
  it('époxyde : produit trans, et ouverture trans-diaxiale quand la chaise est bloquée', () => {
    for (const face of FACES) for (const lock of ['4u tBu', '4d tBu', '3u CH3', '5d iPr']) {
      const r = ring(lock);
      const e = openEpoxide(r, face, 'N3', 'basic');
      expect(e.reason).toBe('chair');
      const o = e.openings[e.major! - 1];
      const [oh, nu] = ['OH', 'N3'].map((k) => o.product.find((x) => x.group === k)!);
      expect(oh.face).not.toBe(nu.face);
      expect(isAxial(oh.at, oh.face, o.diaxial) && isAxial(nu.at, nu.face, o.diaxial)).toBe(true);
      // Le verrou est équatorial dans cette chaise.
      const l = r[0];
      expect(isAxial(l.at, l.face, o.diaxial)).toBe(false);
    }
  });
  it('époxyde substitué : carbone libre en milieu basique, carbone substitué en milieu acide', () => {
    const r = ring('1d CH3');
    expect(openEpoxide(r, 'up', 'OMe', 'basic')).toMatchObject({ major: 2, reason: 'free' });
    expect(openEpoxide(r, 'up', 'OMe', 'acid')).toMatchObject({ major: 1, reason: 'substituted' });
    expect(openEpoxide([], 'up', 'OMe', 'basic').major).toBeNull();
  });
  it('dessins : époxyde cis, alcène sans relief', () => {
    expect(assignCip(ringMolecule([], { epoxide: 'up' }).mol).labels.map((l) => l.descriptor).sort()).toEqual(['R', 'S']);
    const p = ringMolecule(ring('2d iPr, 5u CH3'), { alkene: [1, 6] }).mol;
    expect(same(p, 'CC(C)C1CCC(C)C=C1')).toBe('undetermined');
    expect(assignCip(p).labels).toHaveLength(2);
  });
});

describe('Zimmerman et Traxler', () => {
  const parts = { aldehyde: null, alpha: GROUPS.CH3.tree, ketone: GROUPS.C2H5.tree };
  it.each([['Z', true, 'syn'], ['E', true, 'anti'], ['Z', false, 'anti'], ['E', false, 'syn']] as const)('énolate %s, R équatorial %s : %s', (e, eq, want) => {
    const ts = aldolTS(e, eq);
    expect(ts.outcome).toBe(want);
    // Second calcul : relief reporté centre par centre depuis la géométrie, puis lu sur le zigzag.
    expect(relationOf(aldolProduct(ts, parts))).toBe(want);
  });
  it('le groupe alpha est du côté attendu : cis à l’oxygène pour Z (gauche), trans pour E', () => {
    const s = chairShape('A');
    for (const [e, lo, hi] of [['Z', 50, 90], ['E', 160, 181]] as const) {
      const { alpha } = aldolTS(e);
      const tip = { x: s.atoms[3].x + s[alpha.face][3].x, y: s.atoms[3].y + s[alpha.face][3].y, z: s.atoms[3].z + s[alpha.face][3].z };
      const t = Math.abs(torsion(s.atoms[1], s.atoms[2], s.atoms[3], tip));
      expect(t).toBeGreaterThan(lo); expect(t).toBeLessThan(hi);
    }
  });
});

describe('dessin à plat : jamais deux atomes confondus', () => {
  const heavy = (k: AnyGroup) => ringMolecule([{ at: 1, face: 'up', group: k }]).mol.atoms.length - 6;
  const check = (r: Parameters<typeof ringMolecule>[0]) => {
    const { mol } = ringMolecule(r);
    const label = JSON.stringify(r);
    expect(mol.atoms.length, label).toBe(6 + r.reduce((s, x) => s + heavy(x.group), 0));
    expect(graphOf(mol).valenceError.some(Boolean), label).toBe(false);
  };
  it('toutes les paires de groupes sur un même carbone', () => { for (const p of keys) for (const q of keys) check([{ at: 1, face: 'up', group: p }, { at: 1, face: 'down', group: q }]); });
  it('cycles chargés au hasard, jusqu’à douze groupes', () => {
    let seed = 11;
    const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let t = 0; t < 250; t++) {
      const fill = rnd();
      check(([1, 2, 3, 4, 5, 6] as const).flatMap((at) => (['up', 'down'] as const).flatMap((face) => (rnd() < fill ? [{ at, face, group: keys[Math.floor(rnd() * keys.length)] }] : []))));
    }
  });
});
