// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { type AldolTS, type AnyGroup, chairShape, type Face, groupOf, type Position, POSITIONS, type Ring, type Tree } from '../core/chair';
import { signedVolume, tetrahedralConfig } from '../core/stereo';
import { addAtom, addBond, bondBetween, EMPTY, type Graph, graphOf, type Molecule, updateBond } from '../core/molecule';
import { condensedGroup } from '../core/condensed';
import { attachTree } from './edit';

/** Dessin à plat du cycle, vu de dessus : un groupe du dessus reçoit un coin plein. */
export function ringMolecule(r: Ring, o: { readonly epoxide?: Face; readonly alkene?: readonly [Position, Position] } = {}): { mol: Molecule; ring: number[] } {
  let mol: Molecule = EMPTY;
  const ring: number[] = [];
  for (const p of POSITIONS) {
    const a = Math.PI / 2 - ((p - 1) * Math.PI) / 3;
    let id: number;
    [mol, id] = addAtom(mol, { el: 'C', x: Math.cos(a), y: Math.sin(a) });
    ring.push(id);
  }
  ring.forEach((id, i) => { const pair = o.alkene?.includes(POSITIONS[i]) && o.alkene.includes(POSITIONS[(i + 1) % 6]); mol = addBond(mol, id, ring[(i + 1) % 6], pair ? 2 : 1); });
  if (o.epoxide) {
    const a = Math.PI / 2 - Math.PI / 6;
    let id: number;
    [mol, id] = addAtom(mol, { el: 'O', x: 1.72 * Math.cos(a), y: 1.72 * Math.sin(a) });
    for (const i of [0, 1]) mol = addBond(mol, ring[i], id, 1, o.epoxide);
  }
  for (const s of r) {
    const flat = o.alkene?.includes(s.at);
    const parent = ring[s.at - 1];
    let first: number;
    [mol, first] = attachTree(mol, parent, groupOf(s.group).tree as Tree | null);
    const b = bondBetween(mol, parent, first)!;
    mol = updateBond(mol, b.id, { a: parent, b: first, stereo: flat ? 'none' : s.face });
  }
  return { mol, ring };
}

/** Arbre d'un substituant du dessin ; « R » s'il contient un cycle ou s'il est trop grand pour être dessiné en 3D ici. */
export function treeOf(g: Graph, start: number, from: number): Tree {
  let count = 0;
  let whole = true;
  const grow = (i: number, back: number): Tree => {
    const a = g.mol.atoms[i];
    if (++count > 14) whole = false;
    const kids = g.neighbors[i].filter((n) => n.atom !== back && g.mol.atoms[n.atom].el !== 'H');
    if (kids.some((n) => g.ringBond[n.bond])) whole = false;
    const link = g.neighbors[i].find((n) => n.atom === back)!;
    return [a.el, g.mol.bonds[link.bond].order, a.charge, ...(whole ? kids.map((n) => grow(n.atom, i)) : [])];
  };
  const tree = grow(start, from);
  return whole ? tree : ['R', 1, 0];
}

export interface FromDrawing { readonly ring: Ring; /** Groupes sans valeur A connue de l'atelier. */ readonly unknown: readonly string[]; /** Carbones dont le relief n'est pas dessiné. */ readonly open: number }

/** Reconnaît un cyclohexane sur un dessin et lit de quel côté est chaque groupe. */
export function readRing(mol: Molecule, name: (label: string, g: Graph, start: number, from: number) => AnyGroup): FromDrawing | null {
  const g = graphOf(mol);
  const good = (i: number) => mol.atoms[i].el === 'C' && !mol.atoms[i].charge && g.neighbors[i].every((n) => mol.bonds[n.bond].order === 1 || !g.ringBond[n.bond]) && g.neighbors[i].filter((n) => g.ringBond[n.bond]).length === 2 && g.neighbors[i].every((n) => mol.bonds[n.bond].order === 1);
  const start = mol.atoms.findIndex((_, i) => good(i));
  for (let i = Math.max(0, start); start >= 0 && i < mol.atoms.length; i++) {
    if (!good(i)) continue;
    const path = [i];
    for (;;) {
      const next = g.neighbors[path[path.length - 1]].find((n) => g.ringBond[n.bond] && !path.slice(-2).includes(n.atom));
      if (!next || next.atom === i || path.length > 6 || !good(next.atom)) { if (next?.atom !== i) path.length = 0; break; }
      path.push(next.atom);
    }
    if (path.length !== 6) continue;
    // Sens horaire sur la feuille, puis départ sur l'atome du haut : la numérotation est stable.
    const area = path.reduce((s, a, k) => { const [p, q] = [mol.atoms[a], mol.atoms[path[(k + 1) % 6]]]; return s + p.x * q.y - q.x * p.y; }, 0);
    if (area > 0) path.reverse();
    const top = path.reduce((b, a, k) => (mol.atoms[a].y > mol.atoms[path[b]].y + 1e-6 ? k : b), 0);
    const order = [...path.slice(top), ...path.slice(0, top)];
    const ring: Ring[number][] = [];
    const unknown: string[] = [];
    let open = 0;
    order.forEach((a, k) => {
      const [prev, next] = [order[(k + 5) % 6], order[(k + 1) % 6]];
      const subs = g.neighbors[a].filter((n) => n.atom !== prev && n.atom !== next && mol.atoms[n.atom].el !== 'H');
      if (!subs.length) return;
      const config = tetrahedralConfig(g, a);
      if (!config) open++;
      const near = g.neighbors[a].map((n) => n.atom);
      const carriers = near.length === 3 ? [...near, a] : near;
      const own = subs.map((n) => {
        const label = condensedGroup(g, n.atom, a);
        const group = name(label, g, n.atom, a);
        if (groupOf(group).a === null) unknown.push(label);
        return { atom: n.atom, group };
      });
      // Vu de dessus en tournant dans le sens horaire : précédent, suivant, puis groupe du dessus et du dessous.
      const rest = carriers.find((c) => c !== prev && c !== next && c !== own[0].atom)!;
      const seq = [prev, next, own[0].atom, rest].map((c) => carriers.indexOf(c));
      let odd = false;
      for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) if (seq[p] > seq[q]) odd = !odd;
      const firstUp = config ? (config === 2) === odd : true;
      const at = POSITIONS[k];
      own.forEach((s, j) => { ring.push({ at, face: firstUp === (j === 0) ? 'up' : 'down', group: s.group }); });
    });
    return { ring, unknown, open };
  }
  return null;
}

/** Groupes de l'aldéhyde (R) et de la cétone (R'), en SMILES court : arbres posés sur le produit. */
export interface AldolParts { readonly aldehyde: Tree | null; readonly alpha: Tree | null; readonly ketone: Tree | null }

/**
 * Produit d'aldolisation écrit en zigzag : R–CH(OH)–CH(R″)–CO–R′.
 * Les reliefs sont lus sur la géométrie de l'état de transition, centre par centre, puis reportés sur le dessin.
 */
export function aldolProduct(ts: AldolTS, parts: AldolParts): Molecule {
  let mol: Molecule = EMPTY;
  const ids: number[] = [];
  // Carbonyle, carbone alpha, carbone de l'aldéhyde.
  for (const [x, y] of [[0.866, 0], [0, 0.5], [-0.866, 0]]) { let id: number; [mol, id] = addAtom(mol, { el: 'C', x, y }); ids.push(id); }
  mol = addBond(mol, ids[0], ids[1], 1);
  mol = addBond(mol, ids[1], ids[2], 1);
  let o: number;
  [mol, o] = addAtom(mol, { el: 'O', x: 0.866, y: -1 });
  mol = addBond(mol, ids[0], o, 2);
  let oh: number;
  [mol, oh] = addAtom(mol, { el: 'O', x: -0.866, y: -1 });
  mol = addBond(mol, ids[2], oh, 1);
  const attach = (at: number, tree: Tree | null) => { let first: number; [mol, first] = attachTree(mol, at, tree); return first; };
  const me = attach(ids[1], parts.alpha);
  const r = attach(ids[2], parts.aldehyde);
  attach(ids[0], parts.ketone);
  const s = chairShape('A');
  const at = (k: Position): readonly [number, number, number] => { const v = s.atoms[k - 1]; return [v.x, v.y, v.z]; };
  const out = (k: Position, f: Face): readonly [number, number, number] => { const [v, d] = [s.atoms[k - 1], s[f][k - 1]]; return [v.x + d.x, v.y + d.y, v.z + d.z]; };
  const opposite = (f: Face): Face => (f === 'up' ? 'down' : 'up');
  // Dans le cycle : 3 = carbonyle, 4 = alpha, 5 = carbone de l'aldéhyde, 6 = son oxygène.
  const centres = [
    { atom: ids[1], mark: me, points: new Map([[ids[0], at(3)], [ids[2], at(5)], [me, out(4, ts.alpha.face)]]), h: out(4, opposite(ts.alpha.face)) },
    { atom: ids[2], mark: oh, points: new Map([[ids[1], at(4)], [oh, at(6)], [r, out(5, ts.aldehyde.face)]]), h: out(5, opposite(ts.aldehyde.face)) },
  ];
  for (const c of centres) {
    for (const stereo of ['up', 'down'] as const) {
      const b = bondBetween(mol, c.atom, c.mark)!;
      const next = updateBond(mol, b.id, { a: c.atom, b: c.mark, stereo });
      const g = graphOf(next);
      const i = g.atomIndex.get(c.atom)!;
      const real = signedVolume([...g.neighbors[i].map((n) => c.points.get(next.atoms[n.atom].id)!), c.h]) > 0 ? 2 : 1;
      if (tetrahedralConfig(g, i) === real) { mol = next; break; }
    }
  }
  return mol;
}
/** Deux coins du même genre sur un zigzag : syn. */
export const relationOf = (mol: Molecule): 'syn' | 'anti' => (new Set(mol.bonds.filter((b) => b.stereo !== 'none').map((b) => b.stereo)).size === 1 ? 'syn' : 'anti');
