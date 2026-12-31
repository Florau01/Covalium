// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import * as OCL from 'openchemlib';
import { describe, expect, it } from 'vitest';
import { acidBase, deprotonated, PAIRS } from '../../src/core/acidity';
import { arenes, wheland } from '../../src/core/arene';
import { attack, modelFor, targets } from '../../src/core/attack';
import { assignCip } from '../../src/core/cip';
import { barrierGap, excessOf, firstOf, KELVIN, shareFromGap, specificRotation } from '../../src/core/enantio';
import { graphOf, type Molecule } from '../../src/core/molecule';
import { prochiralSites } from '../../src/core/prochiral';
import { AGENTS, type Fn, FUNCTIONS, reachable, routes } from '../../src/core/redox';
import { zigzags } from '../../src/core/relative';
import { adduct, type NucleophileKey } from '../../src/draw/attack';
import { attachTree, mirror } from '../../src/draw/edit';
import { createChemistry } from '../../src/worker/chemistry';

const chem = createChemistry(OCL as never, async () => '');
const read = (s: string): Molecule => chem.fromSmiles(s) as unknown as Molecule;
const load = async (s: string) => await read(s);
const spot = (a: ReturnType<typeof arenes>[number], from = 0) => Object.fromEntries(a.spots.map((s) => [`${'-ompmo'[(s.k - a.groups[from].spot + 6) % 6]}${(s.k - a.groups[from].spot + 6) % 6}`, s.verdict]));

describe('orientation sur un benzène substitué', () => {
  it('donneurs en ortho-para, attracteurs en méta', async () => {
    for (const s of ['Cc1ccccc1', 'COc1ccccc1', 'Oc1ccccc1', 'Nc1ccccc1', 'Clc1ccccc1', 'CC(=O)Nc1ccccc1', 'CC(=O)Oc1ccccc1', '[O-]c1ccccc1', 'c1ccc(cc1)C=C']) expect(spot(arenes(await load(s)).find((a) => a.groups.length === 1)!), s).toEqual({ o1: 'major', m2: 'poor', p3: 'major', m4: 'poor', o5: 'major' });
    for (const s of ['O=[N+]([O-])c1ccccc1', 'O=Cc1ccccc1', 'CC(=O)c1ccccc1', 'OC(=O)c1ccccc1', 'COC(=O)c1ccccc1', 'N#Cc1ccccc1', 'OS(=O)(=O)c1ccccc1', 'FC(F)(F)c1ccccc1', 'C[N+](C)(C)c1ccccc1', 'NC(=O)c1ccccc1']) expect(spot(arenes(await load(s))[0]), s).toEqual({ o1: 'poor', m2: 'major', p3: 'poor', m4: 'major', o5: 'poor' });
  });
  it('les cas du cours : m-xylène, anilide, acide 3-méthylbenzoïque, 2-chlorotoluène', async () => {
    const [xylene, anilide, acid, mixed] = await Promise.all(['Cc1cccc(C)c1', 'CC(=O)Nc1ccc(C)cc1', 'Cc1cccc(C(=O)O)c1', 'Cc1ccccc1Cl'].map(load));
    expect(arenes(xylene)[0].spots.map((s) => s.verdict).sort()).toEqual(['major', 'major', 'minor', 'poor']);
    const a = arenes(anilide)[0];
    expect(a.leaders.map((x) => x.family)).toEqual(['amide']);
    expect(spot(a, a.groups.findIndex((x) => x.family === 'amide'))).toMatchObject({ o1: 'major', o5: 'major' });
    const b = arenes(acid)[0];
    expect(b.spots.filter((s) => s.verdict === 'major')).toHaveLength(2);
    expect(b.spots.filter((s) => s.reason === 'between')).toHaveLength(1);
    // Les quatre dérivés nitrés se forment (19, 17, 43 et 21 %).
    expect(arenes(mixed)[0]).toMatchObject({ mixture: true });
    expect(arenes(mixed)[0].spots.every((s) => s.verdict === 'major')).toBe(true);
  });
  it('un groupe volumineux gêne ses ortho, un noyau accolé est signalé, pas de benzène dans la pyridine', async () => {
    expect(spot(arenes(await load('CC(C)(C)c1ccccc1'))[0])).toMatchObject({ o1: 'minor', p3: 'major' });
    expect(arenes(await load('c1ccc2ccccc2c1'))[0].fused).toBe(true);
    expect(arenes(await load('c1ccncc1'))).toEqual([]);
    expect(arenes(await load('C1CCCCC1'))).toEqual([]);
  });
  it('complexe de Wheland : formule de Lewis juste, charge +1, trois ou quatre formes', async () => {
    const forms = async (s: string, verdict: string) => { const m = await load(s); const a = arenes(m)[0]; return wheland(m, a, a.spots.find((x) => x.verdict === verdict)!.k, (q, id) => attachTree(q, id, ['Br', 1, 0])[0]); };
    for (const [s, v, notes] of [['COc1ccccc1', 'major', ['donor', 'fourth']], ['O=[N+]([O-])c1ccccc1', 'poor', ['bad']], ['O=[N+]([O-])c1ccccc1', 'major', []], ['Cc1ccccc1', 'major', ['alkyl']]] as const) {
      const list = await forms(s, v);
      expect(list.map((w) => w.note).filter((n) => n !== 'plain').sort(), s + v).toEqual([...notes].sort());
      for (const w of list) {
        expect(graphOf(w.molecule).valenceError.some(Boolean)).toBe(false);
        expect(w.molecule.atoms.reduce((t, a) => t + a.charge, 0)).toBe(1);
      }
    }
  });
});

describe('addition sur un C=O chiral', () => {
  const run = async (s: string, metal: boolean, nu: NucleophileKey, swap = false) => {
    const m = await load(s);
    const t = targets(m)[0];
    const model = modelFor(m, t, metal);
    const a = attack(m, t, model, swap)!;
    const out = [adduct(m, t, a, nu), adduct(m, t, a, nu, true)];
    const read1 = (x: Molecule) => [t.carbonyl, t.alpha].map((i) => assignCip(x).labels.find((l) => l.unit.kind === 'TH' && x.atoms[l.unit.focus].id === m.atoms[i].id)?.descriptor ?? '-').join('');
    return { model, major: read1(out[0]), minor: read1(out[1]), relation: zigzags(out[0])[0]?.pairs[0]?.relation, a };
  };
  it('redonne les trois cas du cours', async () => {
    expect(await run('O=C[C@@H](C)c1ccccc1', false, 'me')).toMatchObject({ model: 'felkin', major: 'SS', minor: 'RS', relation: 'syn' });
    expect(await run('O=C[C@H](N(C)C)CCC', false, 'bu')).toMatchObject({ model: 'polar', major: 'SR', minor: 'RR', relation: 'anti' });
    expect(await run('O=C[C@H](OC)C', true, 'me')).toMatchObject({ model: 'chelate', major: 'RR', minor: 'SR', relation: 'syn' });
  });
  it('l’énantiomère du substrat donne l’énantiomère du produit', async () => {
    const flip = (s: string) => s.replace(/[RS]/g, (c) => (c === 'R' ? 'S' : 'R'));
    for (const [s, r] of [['O=C[C@@H](C)c1ccccc1', 'O=C[C@H](C)c1ccccc1'], ['CC(=O)[C@H](C)c1ccccc1', 'CC(=O)[C@@H](C)c1ccccc1'], ['O=C[C@H](OC)C', 'O=C[C@@H](OC)C'], ['CCC(=O)[C@H](Cl)C', 'CCC(=O)[C@@H](Cl)C']]) for (const metal of [false, true]) for (const nu of ['me', 'ph', 'allyl', 'cn', 'h'] as const) {
      const [x, y] = [await run(s, metal, nu), await run(r, metal, nu)];
      expect(y.major, `${s} ${nu}`).toBe(flip(x.major));
    }
  });
  it('échanger deux groupes inverse la prévision ; les acides et les centres sans relief sont écartés', async () => {
    const [x, y] = [await run('O=C[C@@H](C)c1ccccc1', false, 'me'), await run('O=C[C@@H](C)c1ccccc1', false, 'me', true)];
    expect(y.major).toBe(x.minor);
    for (const s of ['OC(=O)[C@@H](C)c1ccccc1', 'O=CC(C)c1ccccc1', 'CC=O', 'COC(=O)[C@H](O)C']) expect(targets(await load(s)), s).toEqual([]);
  });
  it('un éther silylé ne chélate pas', async () => {
    expect((await run('O=C[C@H](O[Si](C)(C)C)C', true, 'me')).model).toBe('polar');
  });
});

describe('faces et groupes prochiraux', () => {
  const sites = async (s: string) => { const m = await load(s); return prochiralSites(m).map((x) => ({ ...x, i: m.atoms.findIndex((a) => a.id === x.atom), m })); };
  it('topicité des faces', async () => {
    const face = async (s: string) => (await sites(s)).filter((x) => x.kind === 'face').map((x) => x.topicity);
    expect(await face('CC(C)=O')).toEqual(['homotopic']);
    expect(await face('CC=O')).toEqual(['enantiotopic']);
    expect(await face('CC(=O)c1ccccc1')).toEqual(['enantiotopic']);
    expect(await face('O=C[C@@H](C)c1ccccc1')).toEqual(['diastereotopic']);
    expect(await face('c1ccccc1')).toEqual([]);
    expect(await face('CC(=O)OC')).toEqual([]);
  });
  it('Re : a, b, c tournent dans le sens horaire vu du lecteur', async () => {
    for (const s of ['CC=O', 'CC(=O)CC', 'CC=C', 'O=C(C)c1ccccc1']) for (const x of await sites(s)) {
      if (x.kind !== 'face' || !x.toward) continue;
      const m = x.m;
      const c = m.atoms[x.i];
      const known = x.ranking!.order.map((r) => m.atoms.find((a) => a.id === r.atom));
      const seen = known.filter((a) => a !== undefined).map((a) => ({ x: a.x - c.x, y: a.y - c.y }));
      const hidden = { x: -seen.reduce((t, p) => t + p.x, 0), y: -seen.reduce((t, p) => t + p.y, 0) };
      let k = 0;
      const [p, q, r] = known.map((a) => (a ? seen[k++] : hidden));
      const turn = (u: typeof p, v: typeof p) => Math.sign(u.x * v.y - u.y * v.x);
      expect(turn(p, q) + turn(q, r) + turn(r, p) < 0 ? 'Re' : 'Si', s).toBe(x.toward);
    }
  });
  it('une image dans un miroir échange Re et Si', async () => {
    const m = await load('CC=O');
    const [a] = prochiralSites(m);
    const [b] = prochiralSites(mirror(m, { x: 0, y: 0 }));
    expect(a.kind === 'face' && b.kind === 'face' && [a.toward, b.toward].sort()).toEqual(['Re', 'Si']);
  });
  it('groupes : éthanol, citrate, valine, propane', async () => {
    const pair = async (s: string) => (await sites(s)).filter((x) => x.kind === 'pair').map((x) => [x.kind === 'pair' && x.group, x.topicity, x.kind === 'pair' && [...(x.labels ?? [])].sort().join()]);
    expect(await pair('CCO')).toEqual([['H', 'enantiotopic', 'pro-R,pro-S']]);
    expect(await pair('CCC')).toEqual([['H', 'homotopic', '']]);
    expect(await pair('OC(=O)CC(O)(CC(=O)O)C(=O)O')).toEqual([['H', 'diastereotopic', 'pro-R,pro-S'], ['CH2-COOH', 'enantiotopic', 'pro-R,pro-S'], ['H', 'diastereotopic', 'pro-R,pro-S']].map((x, i) => (i === 1 ? [expect.any(String), x[1], x[2]] : x)));
    expect((await pair('CC(C)[C@H](N)C(=O)O'))[0]).toEqual(['CH3', 'diastereotopic', 'pro-R,pro-S']);
  });
  it('éthanol : remplacer le H pro-R par D donne le (1R)', async () => {
    const m = await load('CCO');
    const [x] = prochiralSites(m);
    if (x.kind !== 'pair') throw new Error('attendu : un CH2');
    const id = x.labels![0] === 'pro-R' ? x.near : x.far;
    const d = { ...x.drawing, atoms: x.drawing.atoms.map((a) => (a.id === id ? { ...a, isotope: 2 } : a)) };
    expect(assignCip(d).labels.map((l) => l.descriptor)).toEqual(['R']);
  });
});

describe('syn et anti', () => {
  const relation = async (s: string) => zigzags(await load(s))[0]?.pairs.map((p) => p.relation);
  it('tartriques, thréonine, triols', async () => {
    expect(await relation('O[C@@H](C(=O)O)[C@@H](O)C(=O)O')).toEqual(['syn']);
    expect(await relation('O[C@H](C(=O)O)[C@H](O)C(=O)O')).toEqual(['syn']);
    expect(await relation('O[C@@H](C(=O)O)[C@H](O)C(=O)O')).toEqual(['anti']);
    expect(await relation('C[C@@H](O)[C@H](N)C(=O)O')).toEqual(['syn']);
    expect(await relation('CCO')).toBeUndefined();
    expect(await relation('O[C@@H]1CCCC[C@@H]1O')).toBeUndefined();
  });
});

describe('acides et bases', () => {
  it('triés, sans doublon, cohérents', () => {
    expect(PAIRS.map((p) => p.pKa)).toEqual(PAIRS.map((p) => p.pKa).sort((a, b) => a - b));
    expect(new Set(PAIRS.map((p) => p.name)).size).toBe(PAIRS.length);
    // Hors de l'échelle de l'eau, une valeur n'est jamais présentée comme mesurée.
    for (const p of PAIRS) if (p.pKa < 0 || p.pKa > 14) expect(p.exact, p.name).toBe(false);
  });
  it('conjugués : un H et une charge de différence', () => {
    // Les abréviations (Ar, DMAP, H4Y…) gardent leurs H à elles : seul le H écrit compte.
    const bare = (s: string) => s.replace(/[²³⁴]?[⁺⁻]/g, '').replace(/Ar|DMAP|DBU|DABCO|HEPES|·/g, '');
    const hydrogens = (t: string): number => {
      let n = 0;
      for (let i = 0; i < t.length; i++) {
        const k = (at: number) => /^\d+/.exec(t.slice(at))?.[0] ?? '';
        if ('(['.includes(t[i])) {
          let d = 0; let j = i;
          do { if ('(['.includes(t[j])) d++; if (')]'.includes(t[j])) d--; j++; } while (d);
          n += hydrogens(t.slice(i + 1, j - 1)) * Number(k(j) || 1); i = j + k(j).length - 1;
        } else if (t[i] === 'H') n += Number(k(i + 1) || 1);
      }
      return n;
    };
    const charge = (s: string) => [...s.matchAll(/([²³⁴]?)([⁺⁻])/g)].reduce((q, [, n, sign]) => q + (sign === '⁺' ? 1 : -1) * ({ '²': 2, '³': 3, '⁴': 4 }[n] ?? 1), 0);
    for (const p of PAIRS) { expect(hydrogens(bare(p.acid)) - hydrogens(bare(p.base)), p.name).toBe(1); expect(charge(p.acid) - charge(p.base), p.name).toBe(1); }
  });
  it('sens et avancement', () => {
    const by = (n: string) => PAIRS.find((p) => p.name === n)!;
    expect(acidBase(by('Cétone (H en α)'), by('Diisopropylamine'))).toMatchObject({ reach: 'complete', rough: true });
    expect(acidBase(by('Cétone (H en α)'), by('Eau')).reach).toBe('backward');
    expect(acidBase(by('Phénol'), by('Eau')).reach).toBe('complete');
    expect(acidBase(by('Phénol'), by('Acide carbonique')).reach).toBe('backward');
    expect(acidBase(by('Acide éthanoïque'), by('Acide éthanoïque')).reach).toBe('balanced');
    expect(deprotonated(0)).toBe(0.5);
    expect(deprotonated(4)).toBeCloseTo(100 / 101, 6);
  });
});

describe('oxydants et réducteurs', () => {
  const names = (f: Fn, t: Fn) => routes(f, t).map((r) => r.agent.key);
  it('redonne le tableau du cours', () => {
    expect(names('primary', 'aldehyde')).toEqual(['pcc', 'tpap', 'dmp', 'swern']);
    expect(names('primary', 'acid')).toEqual(['kmno4', 'jones']);
    expect(names('secondary', 'ketone')).toEqual(['kmno4', 'jones', 'pcc', 'tpap', 'dmp', 'swern']);
    expect(names('ester', 'primary')).toEqual(['lialh4', 'bh3', 'dibal']);
    expect(routes('ester', 'aldehyde')).toMatchObject([{ agent: { key: 'dibal' }, mode: 'cold' }]);
    expect(names('nitrile', 'aldehyde')).toEqual(['dibal']);
    expect(names('weinreb', 'aldehyde')).toEqual(['lialh4', 'dibal']);
    for (const f of ['acid', 'ester', 'amide', 'nitrile'] as const) expect(AGENTS.find((a) => a.key === 'nabh4')!.does[f], f).toBeUndefined();
  });
  it('chaque transformation proposée a au moins un réactif', () => {
    for (const f of Object.keys(FUNCTIONS) as Fn[]) for (const t of reachable(f)) expect(routes(f, t).length, `${f} ${t}`).toBeGreaterThan(0);
  });
});

describe('excès énantiomérique', () => {
  it('exemples du cours : 60/40 donne 20 %, et 109,0/123 donne 88,6 %', () => {
    expect(excessOf(0.6)).toBeCloseTo(0.2, 12);
    expect((109 / 123) * 100).toBeCloseTo(88.6, 1);
    expect(firstOf(0.2)).toBeCloseTo(0.6, 12);
    expect(specificRotation(-1.23, 1, 0.01)).toBeCloseTo(-123, 9);
    expect(specificRotation(1, 0, 1)).toBeNull();
  });
  it('écart d’énergie : aller et retour', () => {
    expect(barrierGap(0.95, 195.15)).toBeCloseTo(4.777, 2);
    expect(shareFromGap(barrierGap(0.95, 195.15)!, 195.15)).toBeCloseTo(0.95, 12);
    expect(barrierGap(1, 300)).toBeNull();
    expect(KELVIN).toBe(273.15);
  });
});
