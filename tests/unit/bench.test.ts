// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { afterEach, describe, expect, it } from 'vitest';
import { lang, tr } from '../../src/app/i18n';
import { KINDS, type PieceKind } from '../../src/bench/pieces';
import { PRESETS } from '../../src/bench/presets';
import { extent, fillBelow, inOrder, paint, paintNote, PAPER, sceneBox, schemeSvg } from '../../src/bench/render';
import { addPiece, assembly, attach, duplicateItems, EMPTY_SCHEME, geometry, links, newPiece, parseScheme, place, portsOf, removeItems, rotateAround, type Scheme, shiftPieces, snap, unplace } from '../../src/bench/scheme';

const kinds = Object.keys(KINDS) as PieceKind[];
const words = () => ({ cold: tr('eau froide'), drain: tr('sortie d’eau'), from: tr('eau du thermostat'), back: tr('retour'), vacuum: tr('vers la trompe à vide'), air: tr('air libre') });
const one = (kind: PieceKind, patch = {}): Scheme => ({ pieces: [newPiece(kind, 1, patch)], notes: [], nextId: 2 });
afterEach(() => { lang.value = 'fr'; });

describe('pièces', () => {
  it.each(kinds)('%s : géométrie saine, traduite', (k) => {
    const g = geometry(newPiece(k, 1));
    for (const s of [...g.shapes, ...g.over]) for (const p of s.pts) expect(Number.isFinite(p.x + p.y)).toBe(true);
    expect(g.shapes.length).toBeGreaterThan(0);
    lang.value = 'en';
    const kd: { name: string; size?: { label: string }; text?: { label: string } } = KINDS[k];
    for (const t of [kd.name, kd.size?.label, kd.text?.label]) if (t && !['Dean-Stark', 'Type', 'Ion', 'Potentiostat'].includes(t)) expect(tr(t), t).not.toBe(t);
  });
  it('au moins 120 pièces, noms tous différents, repères d’emboîtement uniques', () => {
    expect(kinds.length).toBeGreaterThanOrEqual(120);
    expect(new Set(kinds.map((k) => KINDS[k].name)).size).toBe(kinds.length);
    for (const k of kinds) { const g = geometry(newPiece(k, 1)); expect(new Set(g.ports.map((p) => p.name)).size, k).toBe(g.ports.length); }
  });
  it('les outils se posent où il faut', () => {
    for (const [base, to, tool, end] of [['beaker', 'col', 'spatula', 'tige'], ['balance', 'plateau', 'boat', 'pied'], ['graduated', 'haut', 'pump', 'embout'], ['tripod', 'plateau', 'beaker', 'fond'], ['flask1', 'centre', 'claisen', 'bas'], ['flask2', 'droite', 'septum', 'rodage'], ['tube', 'pince', 'woodclamp', 'mors'], ['flask1', 'centre', 'soxhlet', 'bas']] as const) {
      const { scheme } = attach(one(base), tool, end, 1, to);
      expect(links(scheme), `${tool} sur ${base}`).toHaveLength(1);
    }
  });
  it('un repère local se retrouve après placement, rotation et retournement', () => {
    for (const flip of [true, false]) for (const angle of [0, 37, -160]) {
      const p = newPiece('head', 1, { x: 12, y: -40, angle, flip });
      const q = unplace(p, place(p, { x: 7, y: 21 }));
      expect(q.x).toBeCloseTo(7); expect(q.y).toBeCloseTo(21);
    }
  });
});

describe('emboîtement', () => {
  it('deux rodages s’alignent : même point, directions opposées', () => {
    const { scheme, id } = attach(one('flask3', { angle: 15 }), 'dropping', 'bas', 1, 'droite');
    const [l] = links(scheme);
    expect(l.a.x).toBeCloseTo(l.b.x); expect(l.a.y).toBeCloseTo(l.b.y);
    expect(Math.cos(((l.a.dir - l.b.dir) * Math.PI) / 180)).toBeCloseTo(-1);
    expect(assembly(scheme, id)).toEqual(new Set([1, id]));
  });
  it('refuse deux mâles, deux femelles et les genres étrangers', () => {
    expect(() => attach(one('liebig'), 'stopper', 'rodage', 1, 'bas')).toThrow();
    expect(() => attach(one('flask1'), 'stirrer', 'plateau', 1, 'fond')).toThrow();
  });
  it('aimante une pièce proche, la tourne si elle est seule, et laisse les loin tranquilles', () => {
    const base = one('flask2');
    const near = { ...base, pieces: [...base.pieces, newPiece('stopper', 2, { x: 52, y: -50 })], nextId: 3 };
    const s = snap(near, new Set([2]), 20)!;
    expect(links(s.scheme)).toHaveLength(1);
    expect(s.scheme.pieces[1].angle).toBeCloseTo(42);
    expect(snap({ ...near, pieces: [near.pieces[0], newPiece('stopper', 2, { x: 300, y: 0 })] }, new Set([2]), 20)).toBeNull();
  });
  it('un col occupé n’accepte pas une seconde pièce', () => {
    let s = attach(one('flask1'), 'stopper', 'rodage', 1, 'centre').scheme;
    const rim = portsOf(s.pieces[0]).find((p) => p.name === 'centre')!;
    s = { ...s, pieces: [...s.pieces, newPiece('stopper', 9, { x: rim.x + 3, y: rim.y })], nextId: 10 };
    expect(snap(s, new Set([9]), 20)).toBeNull();
  });
  it('la noix d’une pince vient sur la tige de la potence', () => {
    let s = attach(one('flask1'), 'clamp', 'mors', 1, 'col').scheme;
    s = { ...s, pieces: [...s.pieces, newPiece('stand', 8, { x: -88, y: 200 })], nextId: 9 };
    const r = snap(s, new Set([8]), 20)!;
    expect(r.scheme.pieces.at(-1)!.x).toBeCloseTo(-80);
  });
  it('ajouter une pièce sur la sélection choisit un col libre', () => {
    let s = one('flask3');
    const used = new Set<string>();
    for (let i = 0; i < 3; i++) { const r = addPiece(s, 'stopper', { x: 0, y: 0 }, 1); expect(r.joined).toBe(true); s = r.scheme; used.add(JSON.stringify([s.pieces.at(-1)!.x, s.pieces.at(-1)!.y])); }
    expect(used.size).toBe(3);
    expect(addPiece(s, 'stopper', { x: 5, y: 5 }, 1).joined).toBe(false);
  });
  it('déplacer, tourner, copier et retirer gardent les emboîtements et les légendes', () => {
    const s = PRESETS.find((p) => p.name === 'Distillation simple')!.build((t) => t);
    const n = links(s).length;
    const all = new Set(s.pieces.map((p) => p.id));
    expect(links(shiftPieces(s, all, 31, -7))).toHaveLength(n);
    expect(links(rotateAround(s, all, { x: 3, y: 9 }, 25))).toHaveLength(n);
    expect(links(duplicateItems(s, all).scheme)).toHaveLength(2 * n);
    const first = s.pieces[0].id;
    expect(removeItems(s, new Set([first])).notes.every((x) => x.to?.piece !== first)).toBe(true);
  });
});

describe('liquides', () => {
  it('l’aire remplie d’un carré vaut le niveau, et la surface reste horizontale', () => {
    const { body, surface } = fillBelow([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], 4);
    const area = Math.abs(body.reduce((s, p, i) => { const q = body[(i + 1) % body.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2);
    expect(area).toBeCloseTo(60);
    expect(surface).toEqual([[{ x: 0, y: 4 }, { x: 10, y: 4 }]]);
  });
});

/** Les règles que l'on contrôle au premier coup d'œil dans un compte rendu. */
describe('montages de départ', () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))('%s : tout tient ensemble', (_, p) => {
    const s = p.build((t) => t);
    expect(parseScheme(JSON.parse(JSON.stringify(s)))).toEqual({ ...s, nextId: Math.max(...s.pieces.map((x) => x.id), ...s.notes.map((x) => x.id)) + 1 });
    // Tout ce qui repose sur la paillasse est au même niveau.
    const floors = s.pieces.filter((x) => x.kind === 'stand').map((x) => x.y + 9);
    for (const y of floors) expect(y).toBeCloseTo(floors[0], 5);
  });
  it.each(['fr', 'en'] as const)('aucun texte n’en recouvre un autre (%s)', (l) => {
    lang.value = l;
    for (const p of PRESETS) {
      const s = p.build((t) => tr(t));
      const boxes = [
        ...s.notes.map((n) => ({ t: n.text, ...paintNote(s, n, n.text).box })),
        ...s.pieces.flatMap((x) => paint(x, PAPER, words()).texts.map((t) => { const w = t.text.length * 6.6; return { t: t.text, x: t.anchor === 'start' ? t.at.x : t.anchor === 'end' ? t.at.x - w : t.at.x - w / 2, y: t.at.y - 11, w, h: 14 }; })),
      ];
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
        const over = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
        expect(over, `${p.name} : « ${a.t} » et « ${b.t} »`).toBe(false);
      }));
    }
  });
  it('distillation : le réservoir du thermomètre est au niveau de la tubulure latérale', () => {
    const stills = PRESETS.filter((p) => /istillation/.test(p.name));
    expect(stills).toHaveLength(6);
    for (const p of stills) {
      const s = p.build((t) => t);
      const th = s.pieces.find((p) => p.kind === 'thermometer')!; const head = s.pieces.find((p) => p.kind === 'head')!;
      expect(place(th, { x: 0, y: th.size }).y).toBeCloseTo(place(head, { x: 0, y: -34 }).y);
    }
  });
  it('l’eau entre toujours par le bas du réfrigérant, même incliné ou retourné', () => {
    for (const [angle, flip] of [[0, false], [0, true], [-70, true], [-70, false], [70, false], [180, false]] as const) {
      const p = newPiece('liebig', 1, { angle, flip, flow: true });
      const t = paint(p, PAPER, words()).texts;
      const g = geometry(p).nozzles.map((n) => place(p, { x: 0, y: n.along }).y);
      // Le premier embout est celui du bas de la pièce droite.
      expect(t[0].text).toBe(g[0] > g[1] ? 'eau froide' : 'sortie d’eau');
      expect(t[1].text).toBe(g[0] > g[1] ? 'sortie d’eau' : 'eau froide');
    }
  });
  it('un montage chauffé n’est jamais fermé hermétiquement', () => {
    for (const p of PRESETS) {
      const s = p.build((t) => t);
      if (!s.pieces.some((x) => ['mantle', 'stirrer'].includes(x.kind)) || !s.pieces.some((x) => x.kind.startsWith('flask'))) continue;
      const busy = new Set(links(s).flatMap((l) => [`${l.a.piece}:${l.a.index}`, `${l.b.piece}:${l.b.index}`]));
      const open = s.pieces.some((x) => x.kind === 'bend' || (x.kind === 'cow' && s.pieces.some((y) => y.kind === 'vacuumPump')) || x.kind === 'guard' || x.kind === 'balloon' || portsOf(x).some((q) => q.fit === 'cone' && !q.male && !busy.has(`${x.id}:${q.index}`)));
      expect(open, p.name).toBe(true);
    }
  });
});

describe('export et fichiers', () => {
  it('SVG bien formé, cadré, sans balise injectée', () => {
    const s = { ...PRESETS[0].build((t) => t), notes: [{ id: 99, text: '<script>alert(1)</script> & "x"', x: 0, y: 0, to: null, reagent: null }] };
    const { svg, width, height } = schemeSvg(s, (n) => n.text, words(), { inks: PAPER, background: '#fff' });
    expect(svg).not.toContain('<script');
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(width).toBeGreaterThan(100); expect(height).toBeGreaterThan(100);
    const b = sceneBox(s, inOrder(s).map((p) => paint(p, PAPER, words())), []);
    for (const p of s.pieces) { const e = extent(p); expect(e.x).toBeGreaterThanOrEqual(b.x - 1e-9); expect(e.y + e.h).toBeLessThanOrEqual(b.y + b.h + 1e-9); }
  });
  it('refuse les schémas abîmés ou piégés', () => {
    const p = { ...newPiece('flask1', 1) };
    const bad: unknown[] = [
      5, {}, { pieces: [], notes: 3 }, { pieces: [null], notes: [] }, { pieces: [{ ...p, kind: '__proto__' }], notes: [] }, { pieces: [{ ...p, kind: 'toString' }], notes: [] }, { pieces: [{ ...p, x: NaN }], notes: [] }, { pieces: [{ ...p, x: null }], notes: [] },
      { pieces: [p, p], notes: [] }, { pieces: [{ ...p, tint: 'url(x)' }], notes: [] }, { pieces: Array(500).fill(p), notes: [] }, { pieces: [p], notes: [{ id: 2, text: 'a', x: 0, y: 0, to: { piece: 7, x: 0, y: 0 } }] },
    ];
    for (const b of bad) expect(() => parseScheme(b), JSON.stringify(b)?.slice(0, 60)).toThrow('abîmé');
    expect(parseScheme(undefined)).toBe(EMPTY_SCHEME);
    expect(parseScheme({ pieces: [{ ...newPiece('stand', 1), size: 1e9 }], notes: [] }).pieces[0].size).toBe(620);
  });
});
