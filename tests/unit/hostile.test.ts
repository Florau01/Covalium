// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import * as OCL from 'openchemlib';
import { expect, it } from 'vitest';
import { KINDS } from '../../src/bench/pieces';
import { schemeSvg, PAPER } from '../../src/bench/render';
import { parseScheme } from '../../src/bench/scheme';
import { arenes, wheland } from '../../src/core/arene';
import { attack, modelFor, targets } from '../../src/core/attack';
import { assignCip } from '../../src/core/cip';
import { chiralityOf, compareMolecules, mirrored } from '../../src/core/compare';
import { condensedFormula } from '../../src/core/condensed';
import { applyArrows, parseMechanism } from '../../src/core/mechanism';
import { graphOf, type Molecule, parseMolecule } from '../../src/core/molecule';
import { readMolfile, writeMolfile } from '../../src/core/molfile';
import { fischerOf, rotorBonds, rotorOf } from '../../src/core/projection';
import { prochiralSites } from '../../src/core/prochiral';
import { zigzags } from '../../src/core/relative';
import { smilesError, writeSmiles } from '../../src/core/smiles';
import { balance, checkBalance, parseReagents, report } from '../../src/core/stoichiometry';
import { adduct } from '../../src/draw/attack';
import { attachTree } from '../../src/draw/edit';
import { mechanismSvg } from '../../src/draw/mechanism';
import { straighten, straightObstacle } from '../../src/draw/straight';
import { LIGHT, MODES, toSvg } from '../../src/draw/scene';
import { createChemistry } from '../../src/worker/chemistry';

/** Hasard reproductible : un échec se rejoue avec la même graine. */
function dice(seed: number) {
  let s = seed;
  // Mulberry32 : un générateur congruentiel perd sa précision au-delà de 2⁵³ et finit par tourner en rond.
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { rnd, int: (n: number) => Math.floor(rnd() * n), pick: <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)] };
}
const NASTY: readonly unknown[] = [null, true, '', '<img src=x onerror=alert(1)>', '__proto__', 'constructor', -1, 0, 1.5, 1e308, -1e308, 2 ** 53, 'C'.repeat(3000), [], {}, [[]], { __proto__: null }, '\u202e\u0000\n', '</svg><script>', NaN, Infinity];
/** Abîme un document au hasard : valeurs remplacées, champs retirés, listes répétées. */
function damage(v: unknown, d: ReturnType<typeof dice>, odds: number): unknown {
  if (d.rnd() < odds) return d.pick(NASTY);
  if (Array.isArray(v)) { const l = v.map((x) => damage(x, d, odds)); if (l.length && d.rnd() < odds) l.push(l[d.int(l.length)]); return l; }
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(() => d.rnd() > odds / 2).map(([k, x]) => [k, damage(x, d, odds)]));
  return v;
}
const said = (f: () => unknown): string | null => { try { f(); return null; } catch (e) { return e instanceof Error ? e.message : `inattendu : ${String(e)}`; } };
const words = (s: string) => s;
const draw = (mode: (typeof MODES)[number]) => ({ terminal: false, mode, color: LIGHT, background: null, tags: [] }) as unknown as Parameters<typeof toSvg>[1];

it('documents abîmés : refusés avec un message prévu, ou lus sans dégât', () => {
  const d = dice(20261225);
  const molecule = { atoms: [1, 2, 3, 4].map((id) => ({ id, el: ['C', 'O', 'N', 'Cl'][id - 1], x: id, y: -id, charge: 0, isotope: 0, hydrogens: null })), bonds: [{ id: 5, a: 1, b: 2, order: 1, stereo: 'up' }, { id: 6, a: 2, b: 3, order: 2, stereo: 'none' }, { id: 7, a: 1, b: 4, order: 1, stereo: 'none' }] };
  const reagents = [{ id: 1, name: 'x', role: 'reactant', coefficient: 1, formula: 'C6H12O6', customMass: null, given: 'mass', value: 5, concentration: null, density: 1, purity: 100 }, { id: 2, name: 'y', role: 'product', coefficient: 2, formula: 'C2H6O', customMass: null, given: 'mass', value: 1, concentration: null, density: null, purity: 100 }];
  const bench = { pieces: Object.keys(KINDS).slice(0, 20).map((kind, i) => ({ id: i + 1, kind, x: i, y: 0, angle: 0, flip: false, level: 0.5, tint: 'water', level2: 0.1, tint2: 'yellow', inside: 'none', flow: false, size: 100, text: 'a|b:0,5' })), notes: [{ id: 50, text: 'n', x: 0, y: 0, to: { piece: 1, x: 0, y: 0 }, reagent: null }] };
  const mech = { steps: [{ mol: molecule, arrows: [{ id: 1, from: [1], to: [2], half: false, bend: null }, { id: 2, from: [2, 3], to: [3], half: true, bend: 0.5 }], title: 'a', link: 'forward', over: 'b' }, { mol: molecule, arrows: [], title: '', link: 'resonance', over: '' }] };
  let kept = 0; let read = 0;
  for (let i = 0; i < 4000; i++) {
    const odds = d.pick([0.005, 0.03, 0.15]);
    let m: Molecule | null = null, s: ReturnType<typeof parseScheme> | null = null, w: ReturnType<typeof parseMechanism> | null = null, r: ReturnType<typeof parseReagents> | null = null;
    const e = [said(() => (m = parseMolecule(damage(molecule, d, odds)))), said(() => (r = parseReagents(damage(reagents, d, odds)))), said(() => (s = parseScheme(damage(bench, d, odds)))), said(() => (w = parseMechanism(damage(mech, d, odds))))];
    for (const x of e) if (x) expect(x).toMatch(/^(Fichier invalide : |Le tableau de réactifs de ce fichier est abîmé|Le schéma de montage de ce fichier est abîmé|Le mécanisme de ce fichier est abîmé)/);
    if (m) { kept++; const svg = toSvg(m, draw('skeletal')).svg; expect(svg).not.toMatch(/NaN|Infinity|<script|onerror=a/); }
    if (w) { read++; for (const x of (w as ReturnType<typeof parseMechanism>).steps) applyArrows(x); expect(mechanismSvg(w, { color: LIGHT, terminal: false, pairs: true, background: null, titles: true, accent: '#000000' }).svg).not.toMatch(/NaN|Infinity|<script|<img/); }
    if (r) { report(r); checkBalance(r); balance(r); }
    if (s) expect(schemeSvg(s, (n) => n.text, words as never, { inks: PAPER, background: null }).svg).not.toMatch(/NaN|Infinity|<script|<img/);
  }
  expect(kept).toBeGreaterThan(500); expect(read).toBeGreaterThan(300);
  expect(({} as Record<string, unknown>).polluted).toBeUndefined();
});

it('Molfile et SMILES au hasard : jamais d’erreur imprévue, jamais de blocage', () => {
  const d = dice(99);
  const good = writeMolfile(parseMolecule({ atoms: [1, 2, 3].map((id) => ({ id, el: 'C', x: id, y: 0 })), bonds: [{ id: 4, a: 1, b: 2, order: 1 }, { id: 5, a: 2, b: 3, order: 2 }] }));
  const alphabet = [...'CNOPSFIclnos()[]=#123%/\\@H+-.*:$ \t<>'];
  const t0 = performance.now();
  for (let i = 0; i < 6000; i++) {
    const l = [...good];
    for (let k = d.int(12); k >= 0; k--) { const at = d.int(l.length); if (d.rnd() < 0.5) l[at] = d.pick([' ', '9', '-', 'M', '\n', 'é', '\u0000', 'X']); else l.splice(at, d.int(6)); }
    said(() => readMolfile(l.join('')));
    const s = Array.from({ length: d.int(40) }, () => d.pick(alphabet)).join('');
    const e = smilesError(s);
    expect(e === null || typeof e === 'string').toBe(true);
  }
  for (const s of ['('.repeat(5000), '['.repeat(5000), 'C1'.repeat(2500), '%'.repeat(5000), 'C(C'.repeat(1600), '[' + '1'.repeat(4000) + 'C]']) smilesError(s);
  expect(performance.now() - t0).toBeLessThan(8000);
});

it('benzènes et C=O décorés au hasard : prévisions sans erreur', async () => {
  const chem = createChemistry(OCL as never, async () => '');
  const d = dice(31);
  const parts = ['C', 'O', 'N', 'Cl', 'C(=O)O', 'C(C)(C)C', '[N+](=O)[O-]', 'OC', 'NC(C)=O', 'c9ccccc9', 'C#N', 'S(=O)(=O)O', 'B(O)O', '[Si](C)(C)C', 'C=C', 'N=O', '[NH3+]', 'F', 'P(=O)(O)O'];
  let additions = 0;
  for (let i = 0; i < 400; i++) {
    const g = () => (d.rnd() < 0.45 ? '' : `(${d.pick(parts)})`);
    const ring = await chem.fromSmiles(`c1${g()}c${g()}c${g()}c${g()}c${g()}c1${d.pick(parts)}`);
    for (const a of arenes(ring)) { expect(a.spots.length + a.groups.length).toBe(6); for (const x of a.spots) for (const w of wheland(ring, a, x.k, (q, id) => attachTree(q, id, ['Br', 1, 0])[0])) expect(graphOf(w.molecule).valenceError.some(Boolean)).toBe(false); }
    const chiral = await chem.fromSmiles(`O=C(${d.pick(['[H]', 'C', 'CC', 'c9ccccc9'])})[C@${d.pick(['', '@'])}H](${d.pick(parts)})${d.pick(parts)}`);
    const flipped = mirrored(chiral);
    prochiralSites(chiral);
    for (const t of targets(chiral)) for (const metal of [false, true]) {
      const [x, y] = [chiral, flipped].map((m) => adduct(m, t, attack(m, t, modelFor(m, t, metal))!, 'me'));
      additions++;
      expect(['enantiomers', 'identical']).toContain(compareMolecules(x, y).relation);
    }
  }
  expect(additions).toBeGreaterThan(300);
}, 30000);

it('graphes au hasard, même chimiquement absurdes : aucune analyse ne plante', () => {
  const d = dice(7);
  const known = (x: string | null, what: string) => { if (x) expect(x, what).toMatch(/Molécule trop grande|trop|impossible|limité/i); };
  for (let i = 0; i < 1500; i++) {
    const n = 1 + d.int(12);
    const atoms = Array.from({ length: n }, (_, k) => ({ id: k + 1, el: d.pick(['C', 'C', 'C', 'N', 'O', 'S', 'P', 'Fe', 'H', 'Cl', 'Og', 'B']), x: d.rnd() < 0.05 ? 0 : d.rnd() * 6, y: d.rnd() < 0.05 ? 0 : d.rnd() * 6, charge: d.pick([0, 0, 0, 1, -1, 4]), isotope: d.pick([0, 0, 0, 13, 400]), hydrogens: d.pick([null, null, null, 0, 3, 8]) }));
    const seen = new Set<string>();
    const bonds: unknown[] = [];
    for (let k = 0; k < n + d.int(6); k++) { const a = 1 + d.int(n), b = 1 + d.int(n), key = [Math.min(a, b), Math.max(a, b)].join(); if (a === b || seen.has(key)) continue; seen.add(key); bonds.push({ id: 100 + k, a, b, order: d.pick([1, 1, 1, 2, 3]), stereo: d.pick(['none', 'up', 'down', 'either']) }); }
    const m = parseMolecule({ atoms, bonds });
    const at = `graine ${i}`;
    known(said(() => assignCip(m)), at); known(said(() => writeSmiles(m)), at); known(said(() => condensedFormula(m)), at); known(said(() => chiralityOf(m)), at);
    for (const mode of MODES) known(said(() => { const s = toSvg(m, draw(mode)); if (/NaN|Infinity/.test(s.svg)) throw new Error('NaN dans le dessin'); }), at);
    known(said(() => { if (!straightObstacle(m)) straighten(m, 'full'); }), at);
    known(said(() => { for (const b of rotorBonds(m)) for (const f of [m.bonds[b]?.a, m.bonds[b]?.b]) rotorOf(m, b, m.atoms.findIndex((x) => x.id === f)); fischerOf(m); }), at);
    if (n < 8) known(said(() => compareMolecules(m, m)), at);
    known(said(() => { for (const a of arenes(m)) for (const x of a.spots) wheland(m, a, x.k, (q, id) => attachTree(q, id, ['Br', 1, 0])[0]); }), at);
    known(said(() => { for (const t of targets(m)) for (const metal of [false, true]) { const x = attack(m, t, modelFor(m, t, metal)); if (!x) throw new Error('modèle sans dessin'); for (const nu of ['me', 'ph', 'h'] as const) adduct(m, t, x, nu); } }), at);
    known(said(() => { zigzags(m); if (n < 9) prochiralSites(m); }), at);
  }
});
