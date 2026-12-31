// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EMPTY, formulaOf, formulaText, graphOf, parseMolecule, updateAtom, type Molecule } from '../../src/core/molecule';
import { readMolfile, writeMolfile } from '../../src/core/molfile';
import { smilesError } from '../../src/core/smiles';
import { addChain, addRing, applyBondTool } from '../../src/draw/edit';
import { attachGroup, dropGroup, dropSpecies, graftGroup, GROUP_FAMILIES, REAGENT_FAMILIES, SOLVENT_FAMILIES } from '../../src/draw/groups';
import { GROUPS, SPECIES } from '../../scripts/groupes/liste';
import { buildScene, LIGHT, toSvg } from '../../src/draw/scene';
import { chem, labels, MOLECULES } from './helpers';

const formula = (s: string) => formulaText(formulaOf(chem.fromSmiles(s)));
const O = { x: 0, y: 0 };

describe('valences et formules', () => {
  it.each([
    ['O', 'H2O'], ['CC(=O)O', 'C2H4O2'], ['[NH4+]', 'H4N +'], ['CC(=O)[O-]', 'C2H3O2 −'], ['OS(=O)(=O)O', 'H2O4S'],
    ['OP(=O)(O)O', 'H3O4P'], ['C[N+](=O)[O-]', 'CH3NO2'], ['CN1C=NC2=C1C(=O)N(C(=O)N2C)C', 'C8H10N4O2'], ['[13CH4]', '[13C]H4'],
    ['[Na+].[Cl-]', 'ClNa'], ['CS(C)=O', 'C2H6OS'], ['c1ccccc1', 'C6H6'], ['[BH4-]', 'BH4 −'], ['C[Mg]Br', 'CH3BrMg'],
  ])('%s → %s', (s, f) => expect(formula(s)).toBe(f));
  it('masse molaire de l’aspirine', () => expect(formulaOf(chem.fromSmiles(MOLECULES.aspirine)).mass).toBeCloseTo(180.16, 1));
  it('détecte un carbone pentavalent', () => {
    const m = attachGroup(dropGroup(EMPTY, O, 'tBu'), 2, 'Me');
    expect(graphOf(m).valenceError.filter(Boolean)).toHaveLength(1);
  });
});

describe('Molfile', () => {
  it.each(Object.entries(MOLECULES))('%s : aller-retour exact', (_, s) => {
    const m = chem.fromSmiles(s);
    const back = readMolfile(writeMolfile(m, 'essai\nsur deux lignes'));
    expect(back.bonds.map((b) => [b.a, b.b, b.order, b.stereo])).toEqual(m.bonds.map((b) => [b.a, b.b, b.order, b.stereo]));
    expect(back.atoms.map((a) => [a.el, a.charge, a.isotope])).toEqual(m.atoms.map((a) => [a.el, a.charge, a.isotope]));
    expect(graphOf(back).implicitH).toEqual(graphOf(m).implicitH);
    expect(labels(back)).toEqual(labels(m));
  });
  it.each(['', 'bonjour', '\n\n\n  5  4  0  0  0  0  0  0  0  0999 V2000\n', '\n\n\n  1  1  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0\n  1  9  1  0\nM  END'])(
    'refuse un fichier abîmé', (t) => expect(() => readMolfile(t)).toThrow());
  it('lit aussi le V3000', () => {
    const v3 = '\n  test\n\n  0  0  0     0  0            999 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 2 1 0 0 0\nM  V30 BEGIN ATOM\nM  V30 1 C 0 0 0 0\nM  V30 2 O 1 0 0 0\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 1 1 1 2\nM  V30 END BOND\nM  V30 END CTAB\nM  END\n';
    expect(chem.fromMolfile(v3).atoms.map((a) => a.el)).toEqual(['C', 'O']);
  });
});

describe('syntaxe SMILES', () => {
  it.each(Object.values(MOLECULES))('accepte %s', (s) => expect(smilesError(s)).toBeNull());
  it.each(['', 'CC(', 'CC)', 'C1CC', 'C==C', '(C)C', 'C()C', '[Xx]', '[C', 'C>>O', 'C*', 'C-', '-C', 'C..C', 'C%1C', 'hello', '<script>', 'C'.repeat(2000)])(
    'refuse « %s »', (s) => expect(smilesError(s)).toBeTypeOf('string'));
});

describe('données externes', () => {
  const ok = { atoms: [{ id: 1, el: 'C', x: 0, y: 0 }, { id: 2, el: 'O', x: 1, y: 0 }], bonds: [{ id: 3, a: 1, b: 2, order: 2, stereo: 'none' }] };
  it('accepte un document valide et ignore les champs inconnus', () => {
    const m = parseMolecule({ ...ok, atoms: [{ ...ok.atoms[0], __proto__: { x: 9 }, html: '<img>' }, ok.atoms[1]] });
    expect(Object.keys(m.atoms[0]).sort()).toEqual(['charge', 'el', 'hydrogens', 'id', 'isotope', 'x', 'y']);
  });
  it.each([
    null, 4, [], {}, { atoms: 'x', bonds: [] },
    { ...ok, atoms: [{ ...ok.atoms[0], el: '<b>' }, ok.atoms[1]] },
    { ...ok, atoms: [{ ...ok.atoms[0], x: NaN }, ok.atoms[1]] },
    { ...ok, atoms: [{ ...ok.atoms[0], x: 1e9 }, ok.atoms[1]] },
    { ...ok, atoms: [ok.atoms[0], { ...ok.atoms[1], id: 1 }] },
    { ...ok, atoms: [{ ...ok.atoms[0], charge: 99 }, ok.atoms[1]] },
    { ...ok, bonds: [{ ...ok.bonds[0], b: 7 }] },
    { ...ok, bonds: [{ ...ok.bonds[0], b: 1 }] },
    { ...ok, bonds: [ok.bonds[0], { ...ok.bonds[0], id: 4 }] },
    { ...ok, bonds: [{ ...ok.bonds[0], order: 1.5 }] },
    { ...ok, bonds: [{ ...ok.bonds[0], order: 1, stereo: 'x"onload="' }] },
    { atoms: Array.from({ length: 1001 }, (_, i) => ({ id: i + 1, el: 'C', x: i, y: 0 })), bonds: [] },
  ])('refuse le document abîmé n° %#', (v) => expect(() => parseMolecule(v)).toThrow());
});

describe('outils de dessin', () => {
  it('benzène, naphtalène, anthracène', () => {
    let m = addRing(EMPTY, { kind: 'point', at: O }, 6, true);
    expect(formulaText(formulaOf(m))).toBe('C6H6');
    const far = (x: typeof m) => x.bonds.map((b, i) => [Math.max(...graphOf(x).ends[i].map((k) => x.atoms[k].x)) + Math.min(...graphOf(x).ends[i].map((k) => x.atoms[k].x)), b.id] as const).sort((p, q) => q[0] - p[0])[0][1];
    m = addRing(m, { kind: 'bond', id: far(m) }, 6, true);
    expect(formulaText(formulaOf(m))).toBe('C10H8');
    m = addRing(m, { kind: 'bond', id: far(m) }, 6, true);
    expect(formulaText(formulaOf(m))).toBe('C14H10');
    expect(graphOf(m).valenceError.some(Boolean)).toBe(false);
  });
  it('un benzène accolé à n’importe quelle liaison reste valide', () => {
    const base = addRing(EMPTY, { kind: 'point', at: O }, 6, true);
    for (const b of base.bonds) {
      const m = addRing(base, { kind: 'bond', id: b.id }, 6, true);
      expect(formulaText(formulaOf(m))).toBe('C10H8');
    }
  });
  it.each([3, 4, 5, 6, 7, 8])('cycle à %i', (n) => {
    expect(formulaText(formulaOf(addRing(EMPTY, { kind: 'point', at: O }, n, false)))).toBe(`C${n}H${2 * n}`);
  });
  /** Formules écrites à la main dans la liste ; on les compare au dessin posé dans l'application. */
  const listed = (t: Readonly<Record<string, string>>) => Object.values(t).flatMap((x) => x.trim().split('\n').map((l) => l.split(';')));
  const count = (m: Molecule) => Object.fromEntries(formulaOf(m).parts.map((p) => [p.el, p.count]));
  const parse = (f: string) => { const o: Record<string, number> = {}; for (const [, el, n] of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) o[el] = (o[el] ?? 0) + Number(n || 1); return o; };
  it('chaque groupe greffé sur le benzène a la bonne formule', () => {
    const ring = addRing(EMPTY, { kind: 'point', at: O }, 6, true);
    const all = listed(GROUPS);
    expect(all.length).toBeGreaterThan(80);
    expect(GROUP_FAMILIES.flatMap((f) => f.list).map((x) => x.key)).toEqual(all.map(([k]) => k));
    for (const [key, , , , f] of all) {
      const m = attachGroup(ring, ring.atoms[0].id, key);
      expect(graphOf(m).valenceError.some(Boolean), key).toBe(false);
      const want = parse(f); want.C = (want.C ?? 0) + 6; want.H = (want.H ?? 0) + 5;
      expect(count(m), key).toEqual(want);
    }
  });
  it('chaque solvant et réactif a la bonne formule, sans atomes superposés', () => {
    const all = [...listed(SPECIES.solvents), ...listed(SPECIES.reagents)];
    expect([...SOLVENT_FAMILIES, ...REAGENT_FAMILIES].flatMap((f) => f.list).map((x) => x.key)).toEqual(all.map(([k]) => k));
    for (const [key, , , , f] of all) {
      const m = dropSpecies(EMPTY, O, key);
      expect(count(m), key).toEqual(parse(f));
      expect(graphOf(m).valenceError.some(Boolean), key).toBe(false);
      m.atoms.forEach((p, i) => m.atoms.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y), key).toBeGreaterThan(0.45)));
    }
  });
  it('iPr : au bout d’une liaison il remplace le carbone, sur la feuille vide il montre sa liaison', () => {
    const y = dropGroup(EMPTY, O, 'iPr');
    expect(formulaText(formulaOf(y))).toBe('C4H10');
    expect(graphOf(y).neighbors.map((n) => n.length).sort()).toEqual([1, 1, 1, 3]);
    const ring = attachGroup(addRing(EMPTY, { kind: 'point', at: O }, 6, true), 1, 'Me');
    const end = ring.atoms.at(-1)!;
    const cumene = graftGroup(ring, end.id, 'iPr');
    expect(formulaText(formulaOf(cumene))).toBe('C9H12');
    // Le premier atome du groupe est exactement là où était le carbone.
    expect(cumene.atoms.some((a) => Math.hypot(a.x - end.x, a.y - end.y) < 1e-9 && graphOf(cumene).neighbors[graphOf(cumene).atomIndex.get(a.id)!].length === 3)).toBe(true);
    // Un hétéroatome, une charge ou une double liaison ne sont pas des bouts à remplacer.
    const acetone = chem.fromSmiles('CC(C)=O');
    expect(formulaText(formulaOf(graftGroup(chem.fromSmiles('CO'), 2, 'iPr')))).toBe('C4H10O');
    expect(graftGroup(acetone, acetone.atoms.find((a) => a.el === 'O')!.id, 'Me').atoms).toHaveLength(5);
  });
  it('chaîne', () => expect(formulaText(formulaOf(addChain(EMPTY, O, { x: 5 * Math.cos(Math.PI / 6), y: 0 }).mol))).toBe('C6H14'));
  it('l’outil liaison parcourt simple, double, triple', () => {
    let m = addChain(EMPTY, O, { x: 0.9, y: 0 }).mol;
    const orders = [2, 3, 1].map(() => { m = applyBondTool(m, m.bonds[0], 1, 'none'); return m.bonds[0].order; });
    expect(orders).toEqual([2, 3, 1]);
  });
  it('un coin part de l’atome le plus substitué, et un second clic le retourne', () => {
    let m = dropGroup(EMPTY, O, 'iPr');
    m = applyBondTool(m, m.bonds[0], 1, 'up');
    const { a } = m.bonds[0];
    expect(graphOf(m).neighbors[graphOf(m).atomIndex.get(a)!].length).toBe(3);
    m = applyBondTool(m, m.bonds[0], 1, 'up');
    expect(m.bonds[0].b).toBe(a);
  });
});

describe('rendu SVG', () => {
  const o = { color: LIGHT, terminal: true, mode: 'skeletal' as const, background: '#ffffff', tags: [{ text: '<script>&"', at: O, color: '#000000' }] };
  it.each(Object.entries(MOLECULES))('%s : nombres finis, aucun contenu actif', (_, s) => {
    const { svg, width, height } = toSvg(chem.fromSmiles(s), o);
    expect(svg).not.toMatch(/NaN|Infinity|undefined|<script|href|on\w+=/);
    expect(width * height).toBeGreaterThan(0);
  });
  it('étiquettes des hydrogènes', () => {
    const text = (s: string) => buildScene(chem.fromSmiles(s), { color: null, terminal: false, mode: 'skeletal' as const }).shapes.flatMap((x) => (x.t === 'text' ? [x.text] : [])).join('');
    expect(text('O')).toContain('H');
    expect(text('CC')).toBe('');
    expect(text('C[NH3+]')).toBe('NH3+');
  });
  it('un hydrogène imposé est affiché', () => {
    const m = updateAtom(chem.fromSmiles('CC'), 1, { hydrogens: 2 });
    expect(buildScene(m, { color: null, terminal: false, mode: 'skeletal' as const }).shapes.filter((x) => x.t === 'text')).not.toHaveLength(0);
  });
});

describe('architecture', () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  const src = new URL('../../src', import.meta.url).pathname;
  it('le moteur chimique ne dépend ni de l’interface ni d’une bibliothèque', () => {
    for (const f of files(join(src, 'core'))) {
      for (const [, from] of readFileSync(f, 'utf8').matchAll(/from '([^']+)'/g)) expect(from, f).toMatch(/^\.\.?\/(?!\.\.\/)(?!draw|app|worker|view3d)|^\.\.\/\.\.\/marque\/marque\.json$/);
    }
  });
  it('aucune injection de HTML, évaluation de code ni appel réseau distant', () => {
    for (const f of files(src)) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|dangerouslySet|WebSocket|sendBeacon|XMLHttpRequest/);
      // Les adresses des sources sont toutes dans links.ts, et ne servent qu'à des liens suivis d'un clic.
      if (!f.endsWith('app/links.ts')) expect(t.replace(/^.*github\.com\/Florau01\/.*$/m, '').replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''), f).not.toMatch(/https?:\/\//);
      else expect(t, f).not.toMatch(/fetch|import\(|new URL|src=|http:\/\//);
      if (/target=/.test(t)) expect(t, f).toMatch(/rel="noopener noreferrer"/);
    }
  });
});
