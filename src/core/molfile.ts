// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import brand from '../../marque/marque.json';
import { isElement } from './elements';
import { GENERICS, isGeneric, written } from './generic';
import { type Atom, type Bond, type BondOrder, type BondStereo, MAX_ATOMS, type Molecule, graphOf } from './molecule';

const field = (line: string, from: number, len: number) => line.substring(from, from + len).trim();
const int = (line: string, from: number, len: number) => {
  const n = Number.parseInt(field(line, from, len), 10);
  return Number.isFinite(n) ? n : 0;
};
const OLD_CHARGE: Readonly<Record<number, number>> = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };

/** Lit un Molfile V2000. Les longueurs sont ramenées à une liaison ≈ 1 par `scale`. */
export function readMolfile(text: string, scale = 1): Molecule {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => /V2000\s*$/.test(l));
  if (at < 0) throw new Error('Ce Molfile n’est pas au format V2000');
  const na = int(lines[at], 0, 3);
  const nb = int(lines[at], 3, 3);
  if (na > MAX_ATOMS) throw new Error(`Molécule trop grande (plus de ${MAX_ATOMS} atomes)`);
  if (lines.length < at + 1 + na + nb) throw new Error('Molfile incomplet');
  const atoms: { -readonly [K in keyof Atom]: Atom[K] }[] = [];
  for (let i = 0; i < na; i++) {
    const l = lines[at + 1 + i];
    let el = field(l, 31, 3);
    let isotope = 0;
    if (el === 'D') [el, isotope] = ['H', 2];
    if (el === 'T') [el, isotope] = ['H', 3];
    // Un symbole générique s'écrit « A », avec son nom dans une ligne d'alias ; « R » et « R# » sont lus tels quels.
    if (el === 'R#') el = 'R';
    if (el !== 'A' && el !== 'R' && !isElement(el)) throw new Error(`Atome non pris en charge : « ${el.slice(0, 8)} »`);
    const x = Number.parseFloat(l.substring(0, 10));
    const y = Number.parseFloat(l.substring(10, 20));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Coordonnées illisibles');
    const valence = int(l, 48, 3);
    atoms.push({
      id: i + 1, el, x: x * scale, y: y * scale, isotope, charge: OLD_CHARGE[int(l, 36, 3)] ?? 0,
      // Provisoire : la valence imposée est convertie en hydrogènes une fois les liaisons connues.
      hydrogens: valence ? -valence : null,
    });
  }
  const bonds: Bond[] = [];
  const used = new Array<number>(na).fill(0);
  for (let i = 0; i < nb; i++) {
    const l = lines[at + 1 + na + i];
    const a = int(l, 0, 3);
    const b = int(l, 3, 3);
    const type = int(l, 6, 3);
    const flag = int(l, 9, 3);
    if (a < 1 || b < 1 || a > na || b > na || a === b) throw new Error('Liaison invalide');
    if (type < 1 || type > 3) throw new Error('Type de liaison non pris en charge');
    let stereo: BondStereo = 'none';
    if (type === 1) stereo = flag === 1 ? 'up' : flag === 6 ? 'down' : flag === 4 ? 'either' : 'none';
    else if (type === 2 && flag === 3) stereo = 'either';
    used[a - 1] += type;
    used[b - 1] += type;
    bonds.push({ id: na + 1 + i, a, b, order: type as BondOrder, stereo });
  }
  let resetCharges = true;
  const rest = lines.slice(at + 1 + na + nb);
  for (let j = 0; j < rest.length; j++) {
    const l = rest[j];
    if (l.startsWith('M  END')) break;
    if (/^A  [ \d]{3}\s*$/.test(l)) {
      const atom = atoms[int(l, 3, 3) - 1];
      const known = GENERICS.find((x) => x.label === rest[j + 1]?.trim());
      if (atom?.el === 'A' && known) atom.el = known.el;
      j++;
      continue;
    }
    const tag = l.substring(0, 6);
    if (tag !== 'M  CHG' && tag !== 'M  ISO') continue;
    if (tag === 'M  CHG' && resetCharges) {
      atoms.forEach((a) => (a.charge = 0));
      resetCharges = false;
    }
    const n = int(l, 6, 3);
    for (let k = 0; k < n; k++) {
      const atom = atoms[int(l, 9 + 8 * k, 4) - 1];
      const v = int(l, 13 + 8 * k, 4);
      if (!atom) continue;
      if (tag === 'M  CHG') atom.charge = v;
      else atom.isotope = v;
    }
  }
  if (atoms.some((a) => a.el === 'A')) throw new Error('Atome non pris en charge : « A »');
  atoms.forEach((a, i) => {
    if (a.hydrogens !== null) {
      const v = -a.hydrogens;
      a.hydrogens = v === 15 ? 0 : Math.max(0, v - used[i]);
    }
  });
  return { atoms, bonds, nextId: na + nb + 1 };
}

const pad = (v: string | number, n: number) => String(v).padStart(n);

/** Écrit un Molfile V2000 ; l'ordre des atomes est conservé. */
export function writeMolfile(mol: Molecule, title = ''): string {
  if (mol.atoms.length > 999 || mol.bonds.length > 999) throw new Error('Molécule trop grande pour le format V2000');
  const g = graphOf(mol);
  const out = [title.replace(/[\r\n]/g, ' ').slice(0, 80), `  ${brand.name.slice(0, 8)}`, ''];
  const chiral = mol.bonds.some((b) => b.stereo === 'up' || b.stereo === 'down') ? 1 : 0;
  out.push(`${pad(mol.atoms.length, 3)}${pad(mol.bonds.length, 3)}  0  0${pad(chiral, 3)}  0  0  0  0  0999 V2000`);
  mol.atoms.forEach((a, i) => {
    let valence = 0;
    if (a.hydrogens !== null) {
      const v = g.neighbors[i].reduce((s, n) => s + mol.bonds[n.bond].order, a.hydrogens);
      valence = v === 0 ? 15 : v;
    }
    out.push(
      `${pad(a.x.toFixed(4), 10)}${pad(a.y.toFixed(4), 10)}${pad('0.0000', 10)} ${(isGeneric(a.el) ? 'A' : a.el).padEnd(3)} 0  0  0  0  0${pad(valence, 3)}  0  0  0  0  0  0`,
    );
  });
  mol.bonds.forEach((b, i) => {
    const flag = b.stereo === 'none' ? 0 : b.order === 2 ? 3 : b.stereo === 'up' ? 1 : b.stereo === 'down' ? 6 : 4;
    out.push(`${pad(g.ends[i][0] + 1, 3)}${pad(g.ends[i][1] + 1, 3)}${pad(b.order, 3)}${pad(flag, 3)}  0  0  0`);
  });
  const props = (tag: string, get: (a: Atom) => number) => {
    const list = mol.atoms.map((a, i) => [i + 1, get(a)] as const).filter(([, v]) => v !== 0);
    for (let k = 0; k < list.length; k += 8) {
      const part = list.slice(k, k + 8);
      out.push(`M  ${tag}${pad(part.length, 3)}${part.map(([i, v]) => pad(i, 4) + pad(v, 4)).join('')}`);
    }
  };
  mol.atoms.forEach((a, i) => { if (isGeneric(a.el)) out.push(`A  ${pad(i + 1, 3)}`, written(a.el)); });
  props('CHG', (a) => a.charge);
  props('ISO', (a) => a.isotope);
  out.push('M  END');
  return `${out.join('\n')}\n`;
}
