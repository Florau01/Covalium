// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Un test par montage corrigé dans la 1.0.1. Les sources sont listées dans docs/CODE.md. */
import { expect, it } from 'vitest';
import type { PieceKind } from '../../src/bench/pieces';
import { PRESETS } from '../../src/bench/presets';
import { extent, fillBelow, paint, PAPER } from '../../src/bench/render';
import { geometry, links, newPiece, nozzlesOf, parseScheme, type Piece, place, portsOf, type Scheme } from '../../src/bench/scheme';

const words = { cold: 'eau froide', drain: 'sortie d’eau', from: '', back: '', vacuum: '', air: '' };
const build = (name: string): Scheme => PRESETS.find((p) => p.name === name)!.build((t) => t);
const all = (s: Scheme, kind: PieceKind): Piece[] => s.pieces.filter((p) => p.kind === kind);
const the = (s: Scheme, kind: PieceKind): Piece => { const l = all(s, kind); expect(l, kind).toHaveLength(1); return l[0]; };
/** Les deux pièces sont-elles emboîtées ? */
const joined = (s: Scheme, a: Piece, b: Piece): boolean => links(s).some((l) => (l.a.piece === a.id && l.b.piece === b.id) || (l.a.piece === b.id && l.b.piece === a.id));
const free = (s: Scheme, p: Piece, port: string): boolean => { const q = portsOf(p).find((x) => x.name === port)!; return !links(s).some((l) => [l.a, l.b].some((x) => x.piece === p.id && x.index === q.index)); };
/** Hauteurs de la surface et du fond du liquide, dans le repère de la feuille. */
const liquid = (p: Piece) => { const ys = geometry(p).cavity!.map((q) => place(p, q).y); const [top, bottom] = [Math.min(...ys), Math.max(...ys)]; return { surface: bottom - p.level * (bottom - top), bottom }; };
const inLiquid = (p: Piece, tip: { x: number; y: number }) => {
  const { surface, bottom } = liquid(p);
  expect(tip.y).toBeGreaterThan(surface); expect(tip.y).toBeLessThan(bottom);
  const xs = geometry(p).cavity!.map((q) => place(p, q).x); expect(tip.x).toBeGreaterThan(Math.min(...xs)); expect(tip.x).toBeLessThan(Math.max(...xs));
};
const floorOf = (s: Scheme) => the({ ...s, pieces: s.pieces.filter((p) => p.kind === 'jack').slice(0, 1) }, 'jack');

it('agitation mécanique chauffée : un réfrigérant ouvert en haut, le moteur au-dessus, la pale dans le ballon', () => {
  const s = build('Agitation mécanique');
  const flask = the(s, 'flask3p'); const cooler = the(s, 'allihnSide'); const motor = the(s, 'overhead');
  for (const p of [cooler, motor, the(s, 'dropping')]) expect(joined(s, p, flask), p.kind).toBe(true);
  expect(joined(s, the(s, 'mantle'), flask)).toBe(true);
  expect(free(s, cooler, 'haut')).toBe(true);
  // L'eau entre par le bas ; les deux tuyaux partent à l'opposé de l'agitateur.
  const texts = paint(cooler, PAPER, words).texts;
  expect(texts.map((t) => t.text)).toEqual(['eau froide', 'sortie d’eau']); expect(texts[0].at.y).toBeGreaterThan(texts[1].at.y);
  for (const n of nozzlesOf(cooler)) expect(n.x).toBeGreaterThan(cooler.x);
  expect(place(motor, { x: 0, y: -motor.size }).y).toBeLessThan(place(cooler, { x: 0, y: 0 }).y);
  inLiquid(flask, place(motor, { x: 0, y: 84 }));
  // Le ballon, le moteur et le réfrigérant sont tenus chacun par une pince.
  for (const p of [flask, motor, cooler]) expect(all(s, 'clamp').some((c) => joined(s, c, p)), p.kind).toBe(true);
});

it('ampoule à décanter : le bouchon est ôté et posé sur la paillasse', () => {
  const s = build('Extraction liquide-liquide');
  const funnel = the(s, 'decanter'); const cap = the(s, 'stopper');
  expect(free(s, funnel, 'haut')).toBe(true); expect(links(s).some((l) => l.a.piece === cap.id || l.b.piece === cap.id)).toBe(false);
  const e = extent(cap); const b = extent(the(s, 'beaker'));
  expect(e.y + e.h).toBeCloseTo(b.y + b.h); expect(e.x).toBeGreaterThan(b.x + b.w);
});

it('calorimètre : un couvercle, et la sonde le traverse jusque dans le liquide', () => {
  const s = build('Calorimétrie');
  const jar = the(s, 'dewar'); const lid = the(s, 'lid'); const probe = the(s, 'probe');
  expect(joined(s, lid, jar)).toBe(true); expect(joined(s, probe, lid)).toBe(true);
  const [a, b] = [extent(lid), extent(jar)]; expect(a.x).toBeLessThanOrEqual(b.x); expect(a.x + a.w).toBeGreaterThanOrEqual(b.x + b.w);
  inLiquid(jar, place(probe, { x: 0, y: 116 }));
});

it('voltampérométrie : le diazote barbote dans la solution, et la cellule a un évent', () => {
  const s = build('Voltampérométrie à trois électrodes');
  const cell = the(s, 'cell5'); const gas = the(s, 'sparger');
  expect(joined(s, gas, cell)).toBe(true); inLiquid(cell, place(gas, { x: 0, y: gas.size }));
  expect(paint(gas, PAPER, words).texts.map((t) => t.text)).toEqual(['N₂']);
  for (const [k, y] of [['rotating', 108], ['reference', 106], ['counter', 105]] as const) { expect(joined(s, the(s, k), cell), k).toBe(true); inLiquid(cell, place(the(s, k), { x: 0, y })); }
  expect(s.notes.some((n) => n.text.startsWith('Évent'))).toBe(true);
});

it('évaporateur rotatif : un tuyau relie le haut du réfrigérant à la pompe', () => {
  const s = build('Évaporateur rotatif');
  const hose = the(s, 'hose'); const ends = [place(hose, { x: 0, y: 0 }), place(hose, { x: hose.size, y: 0 })];
  [the(s, 'rotavap'), the(s, 'vacuumPump')].forEach((p, i) => { const n = nozzlesOf(p)[0]; expect(Math.hypot(n.x - ends[i].x, n.y - ends[i].y), p.kind).toBeLessThan(13); });
});

it('gamme d’étalonnage : du blanc incolore à la solution la plus foncée', () => {
  const s = build('Dosage par étalonnage UV-visible');
  const row = [...all(s, 'volumetric')].sort((a, b) => a.x - b.x);
  expect(row.map((p) => p.strength)).toEqual([0, 0.25, 0.5, 0.75, 1]); expect(new Set(row.map((p) => p.tint)).size).toBe(1);
  const shown = row.map((p) => paint(p, PAPER, words).marks.find((m) => m.fill === PAPER.tints[p.tint])!.opacity!);
  for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThan(shown[i - 1]);
  expect(shown[0]).toBe(0);
});
it('l’intensité se garde, se borne, et les dessins d’avant la 1.0.1 restent pareils', () => {
  const p = newPiece('volumetric', 1, { strength: 0.4 }); const read = (x: unknown) => parseScheme({ pieces: [x], notes: [] }).pieces[0].strength;
  const { strength: _, ...old } = p;
  expect([read(p), read(old), read({ ...p, strength: 7 })]).toEqual([0.4, 1, 1]);
  expect(() => read({ ...p, strength: 'x' })).toThrow('abîmé');
  // L'agitateur mécanique n'avait pas de hauteur réglable : sa taille valait 0, il garde sa forme.
  expect(parseScheme({ pieces: [{ ...newPiece('overhead', 1), size: 0 }], notes: [] }).pieces[0].size).toBe(88);
});

it('distillation sous vide, plusieurs fractions : trois ballons tenus par des clips, libres de tourner, reliés à la pompe', () => {
  const s = build('Distillation sous pression réduite, plusieurs fractions');
  const cow = the(s, 'cow'); const cuts = all(s, 'flask1').filter((p) => joined(s, p, cow));
  expect(cuts).toHaveLength(3); expect(joined(s, the(s, 'liebig'), cow)).toBe(true);
  expect(all(s, 'keck').filter((c) => joined(s, c, cow))).toHaveLength(3);
  for (const a of cuts) for (const b of cuts) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(74);
  const jack = extent(floorOf(s)); for (const p of cuts) expect(p.y + 36).toBeLessThan(jack.y + jack.h - 20);
  const n = nozzlesOf(cow)[0]; expect(all(s, 'hose').some((h) => Math.hypot(h.x - n.x, h.y - n.y) < 1)).toBe(true);
  for (const k of ['trap', 'gauge', 'vacuumPump', 'claisen'] as const) the(s, k);
  // Le liquide d'un ballon penché reste horizontal.
  for (const p of cuts.filter((x) => x.level > 0)) { const poly = geometry(p).cavity!.map((q) => place(p, q)); for (const [a, b] of fillBelow(poly, liquid(p).surface).surface) expect(a.y).toBe(b.y); }
});
