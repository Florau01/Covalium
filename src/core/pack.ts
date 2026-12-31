// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { graphOf, type Molecule, parseMolecule } from './molecule';

const STEREO = { none: '', up: 'u', down: 'd', either: 'w' } as const;
const BACK: Readonly<Record<string, string>> = { u: 'up', d: 'down', w: 'either' };

/** Écrit une molécule en texte court : « C0,0;O1,0.5|1-2u,2=3 ». */
export function pack(mol: Molecule): string {
  const g = graphOf(mol);
  const r = (v: number) => String(Math.round(v * 100) / 100).replace(/^(-?)0\./, '$1.').replace(/^-0$/, '0');
  const atoms = mol.atoms.map((a) => {
    const extra = [a.charge, a.isotope, a.hydrogens ?? -1];
    const tail = a.hydrogens !== null ? extra : a.isotope ? extra.slice(0, 2) : a.charge ? extra.slice(0, 1) : [];
    return `${a.el}${[r(a.x), r(a.y), ...tail].join(',')}`;
  });
  const bonds = mol.bonds.map((b, k) => `${g.ends[k][0] + 1}${'-=#'[b.order - 1]}${g.ends[k][1] + 1}${STEREO[b.stereo]}`);
  return `${atoms.join(';')}|${bonds.join(',')}`;
}

export function unpack(text: string): Molecule {
  const [left, right] = text.split('|');
  const atoms = left.split(';').map((t, i) => {
    const m = /^([A-Z][a-z]?)(.+)$/.exec(t);
    if (!m) throw new Error('Fichier invalide : atome illisible');
    const [x, y, charge = 0, isotope = 0, h = -1] = m[2].split(',').map(Number);
    return { id: i + 1, el: m[1], x, y, charge, isotope, hydrogens: h < 0 ? null : h };
  });
  const bonds = (right ? right.split(',') : []).map((t, i) => {
    const m = /^(\d+)([-=#])(\d+)([udw]?)$/.exec(t);
    if (!m) throw new Error('Fichier invalide : liaison illisible');
    return { id: atoms.length + 1 + i, a: Number(m[1]), b: Number(m[3]), order: '-=#'.indexOf(m[2]) + 1, stereo: BACK[m[4]] ?? 'none' };
  });
  return parseMolecule({ atoms, bonds });
}
