// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Calcule le dessin des groupes, solvants et réactifs, vérifie leurs formules et écrit src/data/groupes.json. */
import { writeFileSync } from 'node:fs';
import * as ocl from 'openchemlib';
import { formulaOf, formulaText, graphOf, type Molecule, moveAtoms, remove } from '../../src/core/molecule';
import { createChemistry } from '../../src/worker/chemistry';
import { GROUPS, SPECIES } from './liste';

const chem = createChemistry(ocl, async () => '');
const round = (x: number) => Math.round(x * 1000) / 1000 + 0;
const problems: string[] = [];
const seen = new Set<string>();
/** Formule d'un groupe : celle de la molécule R–H, moins un H. */
const minusH = (f: string) => f.replace(/H(\d*)/, (_, n) => (n === '' ? '' : Number(n) === 2 ? 'H' : `H${Number(n) - 1}`));
const sorted = (f: string) => (f.replace(/ .*/, '').match(/[A-Z][a-z]?\d*/g) ?? []).sort().join('');
/** À quatre voisins, les branches se mettent en croix, la plus longue droit devant : tBu, sulfonyle, silyle. */
function crossed(mol: Molecule, root: number): Molecule {
  let m = mol;
  const g = graphOf(mol);
  const visit = (i: number, parent: number): void => {
    const next = g.neighbors[i].filter((x) => x.atom !== parent);
    if (next.length === 3 && parent >= 0 && !g.neighbors[i].some((x) => g.ringBond[x.bond])) {
      const c = m.atoms[i];
      const back = Math.atan2(m.atoms[parent].y - c.y, m.atoms[parent].x - c.x);
      const arms = next.map((x) => { const set = new Set([x.atom]); for (const j of set) for (const y of g.neighbors[j]) if (y.atom !== i) set.add(y.atom); return { at: x.atom, set, order: mol.bonds[x.bond].order }; }).sort((p, q) => p.set.size - q.set.size || q.order - p.order);
      [Math.PI / 2, -Math.PI / 2, Math.PI].forEach((turn, k) => {
        const { at, set } = arms[k];
        const w = back + turn - Math.atan2(m.atoms[at].y - c.y, m.atoms[at].x - c.x);
        const ids = new Set([...set].map((j) => mol.atoms[j].id));
        m = moveAtoms(m, (a) => ({ x: c.x + Math.cos(w) * (a.x - c.x) - Math.sin(w) * (a.y - c.y), y: c.y + Math.sin(w) * (a.x - c.x) + Math.cos(w) * (a.y - c.y) }), ids);
      });
    }
    for (const x of next) if (!g.ringBond[x.bond] || !seenAtoms.has(x.atom)) if (!seenAtoms.has(x.atom)) { seenAtoms.add(x.atom); visit(x.atom, i); }
  };
  const seenAtoms = new Set([root]);
  visit(root, -1);
  return m;
}
const pack = (m: Molecule) => ({
  a: m.atoms.map((a) => [a.el, round(a.x), round(a.y), ...(a.charge || a.hydrogens !== null ? [a.charge] : []), ...(a.hydrogens !== null ? [a.hydrogens] : [])]),
  b: m.bonds.map((b) => [m.atoms.findIndex((a) => a.id === b.a), m.atoms.findIndex((a) => a.id === b.b), b.order]),
});
function read(list: Readonly<Record<string, string>>, group: boolean) {
  return Object.entries(list).map(([kind, text]) => ({
    kind,
    list: text.trim().split('\n').map((line) => {
      const [key, label, name, smiles, formula] = line.split(';');
      if (!formula || !name.includes('|')) throw new Error(line);
      const id = `${group}${key}`;
      if (seen.has(id)) problems.push(`clé en double : ${key}`);
      seen.add(id);
      const alone = chem.fromSmiles(smiles);
      const f = formulaText(formulaOf(alone));
      const got = group && /H/.test(f) ? minusH(f) : f;
      if (sorted(got) !== sorted(formula)) problems.push(`${key} : ${got} au lieu de ${formula}`);
      if (graphOf(alone).valenceError.some(Boolean)) problems.push(`${key} : valence`);
      if (!group) return { k: key, l: label, n: name, ...pack(crossed(alone, 0)) };
      // Un carbone d'appui donne la direction de la liaison ; il est retiré ensuite.
      const m = crossed(chem.fromSmiles(`C${smiles}`), 0);
      const [base, first] = [m.atoms[0], m.atoms[1]];
      if (m.bonds.filter((b) => b.a === base.id || b.b === base.id).length !== 1 || !m.bonds.some((b) => [b.a, b.b].includes(base.id) && [b.a, b.b].includes(first.id))) throw new Error(`appui : ${key}`);
      const turn = -Math.atan2(first.y - base.y, first.x - base.x);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const free = moveAtoms(m, (a) => ({ x: c * (a.x - first.x) - s * (a.y - first.y), y: s * (a.x - first.x) + c * (a.y - first.y) }));
      return { k: key, l: label, n: name, ...pack(remove(free, new Set([base.id]))) };
    }),
  }));
}
const data = { groups: read(GROUPS, true), solvents: read(SPECIES.solvents, false), reagents: read(SPECIES.reagents, false) };
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
const out = JSON.stringify(data);
writeFileSync('src/data/groupes.json', `${out}\n`);
console.log(Object.entries(data).map(([k, v]) => `${k} ${v.reduce((n, x) => n + x.list.length, 0)}`).join(', '), out.length, 'octets');
