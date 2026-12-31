// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Prépare les mécanismes d'exemple : npx tsx scripts/mecanismes/construit.ts
 * Chaque espèce est un SMILES dont les atomes utiles portent un numéro ; les flèches s'écrivent avec ces numéros.
 * « 1>2 » : doublet de 1 vers 2 ; « 1-2>2 » : doublet de liaison vers un atome ; « 1-2>2-3 » : vers une liaison ; « ~ » : un électron.
 * Toutes les étapes suivantes sont calculées par le moteur, jamais recopiées.
 */
import * as OCL from 'openchemlib';
import { writeFileSync } from 'node:fs';
import { applyArrows, type Arrow } from '../../src/core/mechanism';
import { bondBetween, EMPTY, graphOf, medianBondLength, merge, type Molecule, moveAtoms, type OrbitalKind, remove, updateAtom, updateBond, withOrbitals } from '../../src/core/molecule';
import { readMolfile } from '../../src/core/molfile';
import { addOrbital } from '../../src/draw/orbitals';
import { fragmentOf } from '../../src/draw/edit';
import { lineUp, settle } from '../../src/draw/mechanism';
import { CATALOGUE, type Spec } from './catalogue';

/** Lit une espèce ; renvoie aussi le numéro porté par chaque atome. */
function read(smiles: string, face?: readonly [number, number, number?]): { mol: Molecule; tags: number[] } {
  // OpenChemLib efface les H explicites : un élément absent des exemples tient leur place.
  const m = OCL.Molecule.fromSmiles(smiles.replace(/\[H(:\d+)?\]/g, '[At$1]'));
  m.ensureHelperArrays(OCL.Molecule.cHelperNeighbours);
  const tags = Array.from({ length: m.getAllAtoms() }, (_, i) => m.getAtomMapNo(i));
  tags.forEach((_, i) => m.setAtomMapNo(i, 0, false));
  let mol = readMolfile(m.toMolfile());
  mol = { ...mol, atoms: mol.atoms.map((a) => (a.el === 'At' ? { ...a, el: 'H', hydrogens: null } : a)) };
  // Une géométrie non précisée ne se dessine pas en traits croisés : l'exemple n'en dit rien.
  mol = { ...mol, bonds: mol.bonds.map((b) => (b.stereo === 'either' ? { ...b, stereo: 'none' } : b)) };
  // Les H écrits dans le SMILES font foi : radicaux, carbènes et métaux n'ont pas leur valence usuelle.
  const g = graphOf(mol);
  mol = { ...mol, atoms: mol.atoms.map((a, i) => (a.el === 'H' || g.implicitH[i] === m.getImplicitHydrogens(i) ? a : { ...a, hydrogens: m.getImplicitHydrogens(i) })) };
  const k = 1 / medianBondLength(mol);
  mol = moveAtoms(mol, (a) => ({ x: a.x * k, y: a.y * k }));
  if (face) {
    const [p, q] = [face[0], face[1]].map((t) => mol.atoms[tags.indexOf(t)]);
    if (p !== q) {
      const turn = ((face[2] ?? 0) * Math.PI) / 180 - Math.atan2(q.y - p.y, q.x - p.x);
      mol = moveAtoms(mol, (a) => ({ x: a.x * Math.cos(turn) - a.y * Math.sin(turn), y: a.x * Math.sin(turn) + a.y * Math.cos(turn) }));
    }
  }
  return { mol, tags };
}
export function build(specs: readonly Spec[]) {
  const id = new Map<number, number>();
  let mol: Molecule = EMPTY;
  const round = (m: Molecule) => moveAtoms(m, (a) => ({ x: Math.round(a.x * 1000) / 1000, y: Math.round(a.y * 1000) / 1000 }));
  return specs.map((s) => {
    for (const d of s.drop ?? []) mol = remove(mol, fragmentOf(mol, id.get(d)!));
    let list = (s.add ?? []).map(([x, f]) => read(x, f));
    if (s.first) list = [...list].reverse();
    for (const { mol: extra, tags } of list) {
      const xs = (m: Molecule) => m.atoms.map((a) => a.x);
      const dx = !mol.atoms.length ? 0 : s.first ? Math.min(...xs(mol)) - 3 - Math.max(...xs(extra)) : Math.max(...xs(mol)) + 3 - Math.min(...xs(extra));
      const [next, ids] = merge(mol, extra, dx, 0);
      mol = next;
      tags.forEach((t, i) => { if (t) id.set(t, ids[i]); });
    }
    for (const [p, q, deg] of s.turn ?? []) {
      const [a, b] = [p, q].map((t) => mol.atoms.find((x) => x.id === id.get(t))!);
      const w = (deg * Math.PI) / 180 - Math.atan2(b.y - a.y, b.x - a.x);
      mol = moveAtoms(mol, (x) => ({ x: a.x + (x.x - a.x) * Math.cos(w) - (x.y - a.y) * Math.sin(w), y: a.y + (x.x - a.x) * Math.sin(w) + (x.y - a.y) * Math.cos(w) }), fragmentOf(mol, a.id));
    }
    for (const t of s.left ?? []) { const x0 = Math.min(...mol.atoms.map((a) => a.x)); const part = fragmentOf(mol, id.get(t)!); const x1 = Math.max(...mol.atoms.filter((a) => part.has(a.id)).map((a) => a.x)); mol = moveAtoms(mol, (a) => ({ x: a.x + x0 - x1 - 3, y: a.y }), part); }
    for (const [p, q, stereo] of s.wedge ?? []) { const [a, b] = [id.get(p)!, id.get(q)!]; mol = updateBond(mol, bondBetween(mol, a, b)!.id, { a, b, stereo }); }
    if (s.at) for (const [t, [x, y]] of Object.entries(s.at)) mol = updateAtom(mol, id.get(Number(t))!, { x, y });
    else mol = lineUp(mol);
    mol = round(withOrbitals(mol, []));
    // « p:2@90,e2,- » : orbitale, atomes, angle, électrons, phase inversée, taille « x0.8 ».
    for (const w of (s.orb ?? '').split(' ').filter(Boolean)) {
      const [head, ...flags] = w.split(',');
      const [, kind, atoms, angle] = /^([a-z0-9*]+):([\d-]+)(?:@(-?\d+))?$/.exec(head)!;
      const electrons = flags.find((x) => x.startsWith('e')); const size = flags.find((x) => x.startsWith('x'));
      const r = addOrbital(mol, atoms.split('-').map((t) => id.get(Number(t))!), kind as OrbitalKind, { ...(angle ? { angle: (Number(angle) * Math.PI) / 180 } : {}), ...(electrons ? { electrons: Number(electrons[1]) as 0 | 1 | 2 } : {}), ...(size ? { size: Number(size.slice(1)) } : {}), ...(flags.includes('-') ? { phase: -1 as const } : {}) });
      if (!r) throw new Error(`orbitale ${w}`);
      mol = r[0];
    }
    const arrows: Arrow[] = (s.go ?? '').split(' ').filter(Boolean).map((w, i) => {
      const half = w.startsWith('~');
      const [from, to] = w.replace('~', '').split('>').map((e) => e.split('-').map((t) => { const v = id.get(Number(t)); if (v === undefined) throw new Error(`atome ${t} inconnu`); return v; }));
      return { id: i + 1, from, to, half, bend: null };
    });
    const step = { mol, arrows, title: s.title, over: s.over ?? '', link: s.link ?? 'forward' };
    if (arrows.length) {
      const r = applyArrows(step);
      if (!r.ok) throw new Error(`${s.title} : ${r.problems.map((p) => p.text + JSON.stringify(p.vars)).join(' ')}`);
      mol = settle(mol, r.mol, r.touched);
    }
    return step;
  });
}
/** Écriture courte : les valeurs par défaut sont rétablies à la lecture. */
function brief(steps: ReturnType<typeof build>) {
  const r = (x: number) => Math.round(x * 100) / 100;
  return steps.map((s) => ({
    mol: {
      atoms: s.mol.atoms.map((a) => ({ id: a.id, el: a.el, x: r(a.x), y: r(a.y), ...(a.charge ? { charge: a.charge } : {}), ...(a.hydrogens !== null ? { hydrogens: a.hydrogens } : {}) })),
      bonds: s.mol.bonds.map((b) => ({ id: b.id, a: b.a, b: b.b, order: b.order, ...(b.stereo !== 'none' ? { stereo: b.stereo } : {}) })),
      ...(s.mol.orbitals ? { orbitals: s.mol.orbitals.map((o) => ({ ...o, turn: Math.round(o.turn * 1e4) / 1e4 })) } : {}),
    },
    arrows: s.arrows.map((a) => ({ id: a.id, from: a.from, to: a.to, ...(a.half ? { half: true } : {}) })),
    title: s.title.split('|'), ...(s.over ? { over: s.over } : {}), ...(s.link !== 'forward' ? { link: s.link } : {}),
  }));
}
if (process.argv[1]?.endsWith('construit.ts')) {
  const bad: string[] = [];
  const out = Object.entries(CATALOGUE).map(([kind, list]) => ({ kind: kind.split('|'), list: Object.entries(list).flatMap(([name, specs]) => { try { return [{ name: name.split('|'), steps: brief(build(specs)) }]; } catch (e) { bad.push(`${name} — ${(e as Error).message}`); return []; } }) }));
  if (bad.length) { console.log(bad.join('\n')); process.exitCode = 1; }
  writeFileSync(new URL('../../src/data/mecanismes.json', import.meta.url), JSON.stringify(out));
  console.log(out.reduce((n, k) => n + k.list.length, 0), 'mécanismes', out.length, 'thèmes', JSON.stringify(out).length, 'octets');
}
