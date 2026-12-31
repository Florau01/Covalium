// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { change, CYCLES, ELEMENTARY, EXPECTED, fits, formsOf, type Path, tally } from '../../src/core/catalysis';
import { cage, cluster, count, FIELDS, fill, jahnTeller, levels, ORG_EXAMPLES, ORG_LIGANDS, type OrgComplex, PHOSPHINES, possible, spinOnly, verdict } from '../../src/core/electrons';
import { sketch, widthOf } from '../../src/draw/species';

const c = (metal: string, charge: number, ...ligands: (string | [string, number])[]): OrgComplex => ({ metal, charge, mm: 0, ligands: ligands.flatMap((l) => (typeof l === 'string' ? [l] : Array.from({ length: l[1] }, () => l[0]))) });

describe('décompte des électrons', () => {
  it.each([
    // Exercices du cours : électrons, degré d'oxydation, électrons d.
    ['[Fe(NH3)4Br2]', c('Fe', 0, ['NH3', 4], ['Cl', 2]), 18, 2, 6], ['[PdCl4]2−', c('Pd', -2, ['Cl', 4]), 16, 2, 8], ['[Fe(H2O)5(OH)]+', c('Fe', 1, ['H2O', 5], 'OR'), 18, 2, 6],
    ['[FeCp2]', c('Fe', 0, ['Cp', 2]), 18, 2, 6], ['[MoH4(PR3)4]', c('Mo', 0, ['H', 4], ['PR3', 4]), 18, 4, 2], ['[Ni(allyl)2]', c('Ni', 0, ['allyl', 2]), 16, 2, 8], ['[Mo(C6H6)2]', c('Mo', 0, ['arene', 2]), 18, 0, 6],
    ['[TiCp2Cl2]', c('Ti', 0, ['Cp', 2], ['Cl', 2]), 16, 4, 0], ['[CoCp2]+', c('Co', 1, ['Cp', 2]), 18, 3, 6], ['[V(CO)6]', c('V', 0, ['CO', 6]), 17, 0, 5], ['[Mn(CO)6]+', c('Mn', 1, ['CO', 6]), 18, 1, 6], ['[Fe(CO)4]2−', c('Fe', -2, ['CO', 4]), 18, -2, 10],
    ['[Fe(CN)5NO]2−', c('Fe', -2, ['CN', 5], 'NOl'), 18, 2, 6], ['[Ni(H2O)6]2+', c('Ni', 2, ['H2O', 6]), 20, 2, 8], ['[CoCp2]', c('Co', 0, ['Cp', 2]), 19, 2, 7],
  ] as const)('%s', (_, complex, total, state, d) => {
    const n = count(complex);
    expect([n.total, n.state, n.d]).toEqual([total, state, d]);
    expect(possible(n)).toBe(true);
  });
  it('les deux modèles donnent toujours le même total', () => {
    for (const l of ORG_LIGANDS) for (const metal of ['Ti', 'Fe', 'Pt']) for (const charge of [-1, 0, 2]) for (const mm of [0, 2]) {
      const n = count({ metal, charge, mm, ligands: [l.key, l.key, 'CO', 'Cl'] });
      expect(n.d + n.rows.reduce((s, r) => s + r.ionic, 0) + mm, l.key).toBe(n.total);
      for (const r of n.rows) expect(r.ionic % 2, l.key).toBe(0);
    }
    for (const e of ORG_EXAMPLES) expect(possible(count(e.c)), e.name).toBe(true);
    expect(ORG_EXAMPLES.map((e) => verdict(count(e.c))).filter((v) => v === 'full').length).toBeGreaterThan(6);
  });
  it('les amas ont le bon nombre de liaisons métal–métal', () => {
    for (const [m, n, co, bonds] of [['Mn', 2, 10, 1], ['Co', 2, 8, 1], ['Fe', 2, 9, 1], ['Os', 3, 12, 3], ['Ir', 4, 12, 6], ['Fe', 3, 12, 3]] as const) expect(cluster(m, n, co, 0, 0).bonds, m).toBe(bonds);
    expect(cage(3, 3)).toBe('Triangle'); expect(cage(4, 6)).toBe('Tétraèdre'); expect(cage(9, 2)).toBeNull();
  });
});

describe('champ cristallin', () => {
  it('retrouve les niveaux publiés, sans déplacer le barycentre', () => {
    const want: Record<string, Record<string, number>> = {
      'OC-6': { 'z²': 0.6, xy: -0.4 }, 'T-4': { 'z²': -0.267, xy: 0.178 }, 'SP-4': { 'x²−y²': 1.228, xy: 0.228, 'z²': -0.428, xz: -0.514 }, 'SPY-5': { 'x²−y²': 0.914, 'z²': 0.086, xy: -0.086, xz: -0.457 },
      'TBPY-5': { 'z²': 0.707, xy: -0.082, xz: -0.272 }, 'TP-3': { xy: 0.546, 'z²': -0.321, xz: -0.386 }, 'L-2': { 'z²': 1.028, xz: 0.114, xy: -0.628 },
    };
    for (const f of FIELDS) {
      const ls = levels(f);
      for (const [o, e] of Object.entries(want[f])) expect(ls.find((l) => (l.orbitals as string[]).includes(o))!.e, `${f} ${o}`).toBeCloseTo(e, 2);
      expect(ls.reduce((s, l) => s + l.e * l.orbitals.length, 0)).toBeCloseTo(0, 2);
      expect(ls.flatMap((l) => l.orbitals)).toHaveLength(5);
      for (let d = 0; d <= 10; d++) for (const strong of [true, false]) expect(fill(ls, d, strong).boxes.flat().reduce((s, x) => s + x, 0)).toBe(d);
    }
  });
  it('remplit l’octaèdre comme dans les livres', () => {
    const o = levels('OC-6');
    const weak = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]; const strong = [0, 1, 2, 3, 2, 1, 0, 1, 2, 1, 0]; const energy = [0, -0.4, -0.8, -1.2, -0.6, 0, -0.4, -0.8, -1.2, -0.6, 0];
    for (let d = 0; d <= 10; d++) { expect(fill(o, d, false).unpaired).toBe(weak[d]); expect(fill(o, d, true).unpaired).toBe(strong[d]); expect(fill(o, d, false).energy).toBeCloseTo(energy[d]); }
    expect(fill(o, 6, true).energy).toBeCloseTo(-2.4);
    expect(spinOnly(4)).toBeCloseTo(4.899, 3);
    expect([4, 9].map((d) => jahnTeller(fill(o, d, false)))).toEqual(['strong', 'strong']); expect(jahnTeller(fill(o, 3, false))).toBeNull(); expect(jahnTeller(fill(o, 7, true))).toBe('strong'); expect(jahnTeller(fill(o, 6, true))).toBeNull();
    expect(fill(levels('SP-4'), 8, true).unpaired).toBe(0);
  });
});

describe('étapes et cycles', () => {
  const all: readonly Path[] = [...ELEMENTARY, ...CYCLES];
  // Chaque voie et chaque orientation d'un même cycle.
  const forms = all.flatMap(formsOf);
  it('chaque chemin est complet, chaque espèce possible', () => {
    expect(new Set(all.map((p) => p.key)).size).toBe(all.length);
    for (const p of forms) {
      expect(p.moves.length, p.key).toBe(p.species.length - (p.loop ? 0 : 1));
      for (const s of p.species) { const n = tally(s); expect(n.d >= 0 && n.d <= 10 && n.total <= 18, `${p.key} ${s.at}`).toBe(true); }
    }
  });
  it('les étapes types changent le métal comme prévu', () => {
    // Écarts voulus : H2 déjà lié, attaque SN2 en deux temps, chlorure qui revient pendant l'insertion du procédé Wacker.
    const except = new Set(['concerted 1', 'sn2 0', 'wacker 4']);
    for (const p of forms) p.moves.forEach((m, k) => {
      const want = EXPECTED.find((e) => e[0] === m.kind);
      const d = change(...fits(p, k));
      if (want && !except.has(`${p.key} ${k}`)) expect([d.state, d.electrons, d.sites], `${p.key} ${k}`).toEqual(want.slice(1));
      if (['transmetal', 'isomer', 'sigma', 'cyclo', 'retro'].includes(m.kind)) expect([d.state, d.electrons], `${p.key} ${k}`).toEqual([0, 0]);
    });
    // Un tour de cycle ramène le métal à son point de départ.
    for (const p of CYCLES.flatMap(formsOf)) expect(p.moves.reduce((s, _, k) => s + change(...fits(p, k)).electrons, 0)).toBe(0);
  });
  it('les décomptes sont ceux du cours', () => {
    const of = (k: string) => all.find((p) => p.key === k)!.species.map((s) => { const n = tally(s); return `${n.state} ${n.total}`; });
    expect(of('monsanto')).toEqual(['1 16', '3 18', '3 16', '3 18']);
    expect(of('co')).toEqual(['1 18', '1 16', '1 18']);
    expect(of('concerted')).toEqual(['1 16', '1 18', '3 18']);
    expect(of('reductive')).toEqual(['2 16', '0 14']);
    expect(of('associative')).toEqual(['1 16', '1 18', '1 16']);
  });
  it('chaque espèce se dessine dans son cadre', () => {
    for (const p of forms) for (const s of p.species) {
      const { marks, box } = sketch(s);
      for (const m of marks) if (m.t === 'text') { expect(m.x).toBeGreaterThanOrEqual(box.x - 0.01); expect(m.x + widthOf(m.text)).toBeLessThanOrEqual(box.x + box.w + 16); expect(m.text).not.toMatch(/undefined|:/); }
      const texts = marks.flatMap((m) => (m.t === 'text' ? [{ x: m.x, y: m.y, w: widthOf(m.text), t: m.text }] : []));
      texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => expect(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 3 && Math.abs(a.y - b.y) < 11, `${p.key} : ${a.t} sur ${b.t}`).toBe(false)));
    }
  });
  it('les textes doubles existent dans les deux langues, chacun avec sa typographie', () => {
    const texts = [...all.flatMap((p) => [p.name, ...(p.notes ?? []), ...p.moves.flatMap((m) => m.note ?? []), ...(p.variants ?? []).map((v) => v.note), ...(p.routes ?? []).flatMap((r) => [r.name, ...(r.notes ?? [])]), ...(p.choice ? [p.choice.why, p.choice.otherwise] : [])]), ...forms.flatMap((p) => p.moves.flatMap((m) => m.note ?? []))];
    for (const t of texts) {
      const [fr, en, extra] = t.split('|');
      expect(extra, t).toBeUndefined(); expect(en, t).toBeTruthy();
      expect(en, t).not.toMatch(/[\s\u00a0][:;!?](\s|$)|[«»’]|\d,\d(?!\d\d|-)/);
      expect(fr, t).not.toMatch(/[a-zà-ÿ]{2}[:;!?](\s|$)|\d\.\d|"/i);
    }
  });
});
it('phosphines : bornes et noms', () => {
  expect(new Set(PHOSPHINES.map((p) => p[0])).size).toBe(PHOSPHINES.length);
  for (const [n, cone, nu] of PHOSPHINES) { expect(cone >= 87 && cone <= 212, n).toBe(true); expect(nu > 2050 && nu < 2143, n).toBe(true); }
});
