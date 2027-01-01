// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { EN } from '../../src/app/en';
import { FIELDS, type FieldLigand, likelySpin, SPECTRO } from '../../src/core/electrons';
import { LIGANDS } from '../../src/core/ligands';
import { dElectrons, ELEMENTS } from '../../src/core/metals';
import { fieldSvg } from '../../src/draw/field';

const of = (key: string): FieldLigand => SPECTRO.find((l) => l.key === key)!;
const spin = (el: string, q: number, key: string, shape: (typeof FIELDS)[number] = 'OC-6') => likelySpin(el, q, shape, dElectrons(el, q)!, of(key)).spin;

/** Retour n° 11 de la 1.0.0. */
describe('série spectrochimique', () => {
  it('suit l’ordre exact de la source citée', () => {
    // C. Schaller, https://employees.csbsju.edu/cschaller/reactivity/coordchem/coordchem%20spectrochem.htm, relevé le 31 décembre 2026.
    const source = 'I− < Br− < S2− < SCN− < Cl− < NO3− < N3− < F− < OH− < C2O42− < H2O < NCS− < CH3CN < py < NH3 < en < bipy < phen < NO2− < PPh3 < CN− < CO';
    const plain = (s: string) => s.replace(/²/g, '2').replace(/⁻/g, '−');
    expect(SPECTRO.map((l) => plain(l.symbol)).join(' < ')).toBe(source);
  });
  it('chaque ligand a un rôle, un nom traduit et une clé unique', () => {
    expect(new Set(SPECTRO.map((l) => l.key)).size).toBe(SPECTRO.length);
    for (const l of SPECTRO) { expect(['donor', 'sigma', 'acceptor'], l.key).toContain(l.role); expect(EN[l.name], l.name).toBeTypeOf('string'); }
    for (const l of SPECTRO) { const same = LIGANDS.find((x) => x.key === l.key); if (same) expect(same.name, l.key).toBe(l.name); }
    expect(SPECTRO.filter((l) => !LIGANDS.some((x) => x.key === l.key)).map((l) => l.key)).toEqual(['S', 'NO3']);
  });
  it('rôles donnés par LibreTexts 10.4.4 et par le retour', () => {
    for (const k of ['I', 'Br', 'Cl', 'F', 'OH', 'H2O']) expect(of(k).role, k).toBe('donor');
    for (const k of ['NH3', 'en']) expect(of(k).role, k).toBe('sigma');
    for (const k of ['py', 'bpy', 'phen', 'NO2', 'PPh3', 'CN', 'CO']) expect(of(k).role, k).toBe('acceptor');
    expect(SPECTRO.filter((l) => l.weak).map((l) => l.key)).toEqual(['H2O', 'NCMe', 'py']);
    expect([of('SCN').by, of('NCS').by, of('NO2').by]).toEqual(['S', 'N', 'N']);
  });
  it('spin probable aux deux bouts de la série, jamais au milieu', () => {
    for (const [el, q, key, want] of [['Fe', 3, 'F', 'high'], ['Co', 3, 'F', 'high'], ['Mn', 2, 'Cl', 'high'], ['Fe', 2, 'CN', 'low'], ['Fe', 3, 'CN', 'low'], ['Mn', 3, 'CN', 'low'], ['Fe', 2, 'H2O', 'unsure'], ['Co', 3, 'H2O', 'unsure'], ['Co', 3, 'NH3', 'unsure'], ['Fe', 2, 'phen', 'unsure'], ['Ni', 4, 'F', 'unsure'], ['Ru', 2, 'Cl', 'low'], ['Ir', 3, 'H2O', 'low'], ['Cr', 3, 'CN', 'only'], ['Ni', 2, 'Cl', 'only'], ['Zn', 2, 'CO', 'only']] as const) expect(spin(el, q, key), `${el}${q} ${key}`).toBe(want);
    expect(spin('Co', 2, 'Cl', 'T-4')).toBe('only');
    expect(spin('Fe', 2, 'CN', 'T-4')).toBe('high');
    expect(spin('Fe', 2, 'CN', 'SPY-5')).toBe('unsure');
    // Toute combinaison a une réponse, sans erreur.
    for (const g of ELEMENTS) for (const e of g.list.filter((x) => x.group)) for (const q of [...e.common, ...e.rare]) { const d = dElectrons(e.el, q); if (d !== null) for (const s of FIELDS) for (const l of SPECTRO) expect(likelySpin(e.el, q, s, d, l).why).toBeTypeOf('string'); }
  });
  it('l’image exportée porte les deux diagrammes, la série entière et ses rôles', () => {
    const picture = (color: boolean) => fieldSvg({ shape: 'OC-6', d: 6, title: 'Fe(II) <d6>', labels: ['t2g', 'eg'], sides: [{ strong: false, title: 'faible', facts: ['4'] }, { strong: true, title: 'fort', facts: ['0'] }], words: { series: 'Série', weak: 'petit', strong: 'grand', roles: { donor: 'donneurs', sigma: 'sigma', acceptor: 'accepteurs' }, faint: 'faibles' }, chosen: new Set(['Cl']), color, background: null });
    const { svg, width, height } = picture(true);
    expect(svg).toContain('Fe(II) &#60;d6&#62;');
    expect(svg.match(/font-size="15"/g)).toHaveLength(SPECTRO.length);
    for (const t of ['donneurs', 'sigma', 'accepteurs', '#b01b6c', '#1c4fa0']) expect(svg).toContain(t);
    expect(svg.match(/accepteurs/g)).toHaveLength(1);
    expect(svg).toContain('faibles');
    // Six électrons par remplissage : une ou deux flèches par case.
    expect([...svg.matchAll(/v-22m-4 6l4 -6l4 6(M[^"]*)?"/g)].reduce((n, m) => n + (m[1] ? 2 : 1), 0)).toBe(12);
    expect(width).toBeLessThan(1400); expect(height).toBeGreaterThan(400);
    expect(picture(false).svg).not.toContain('#b01b6c');
  });
});
