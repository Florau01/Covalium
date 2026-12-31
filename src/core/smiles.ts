// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { isElement } from './elements';
import { type Graph, graphOf, MAX_ATOMS, type Molecule } from './molecule';
import { perceiveStereo } from './stereo';

const BRACKET = /^\[(\d{1,3})?([A-Z][a-z]?|[bcnops]|se|as|te)(@{1,2}|@(?:TH|AL)[12])?(H\d?)?(\+{1,4}|-{1,4}|[+-]\d{1,2})?(?::\d{1,4})?\]/;
const ORGANIC = /^(?:Cl|Br|[BCNOPSFI]|[bcnops])/;

/**
 * Vérifie la syntaxe d'un SMILES avant de le confier à la bibliothèque, qui accepte
 * en silence des chaînes tronquées. Renvoie un message d'erreur, ou null si tout va bien.
 */
export function smilesError(input: string): string | null {
  const s = input.trim();
  if (!s) return 'Entre un SMILES, par exemple CC(=O)O';
  if (s.length > 5000) return 'Ce SMILES est trop long (5 000 caractères au maximum)';
  if (s.includes('>')) return 'Les réactions ne sont pas encore prises en charge';
  if (s.includes('*')) return 'Les atomes indéfinis (*) ne sont pas pris en charge';
  const rings = new Map<string, number>();
  let depth = 0;
  let atoms = 0;
  let open = false; // une liaison attend son atome
  let previous = false; // un atome précède, dans la branche courante
  for (let i = 0; i < s.length; ) {
    const rest = s.slice(i);
    const where = `(caractère ${i + 1})`;
    const atom = rest[0] === '[' ? BRACKET.exec(rest) : ORGANIC.exec(rest);
    if (atom) {
      if (rest[0] === '[') {
        const el = atom[2];
        if (!isElement(el[0].toUpperCase() + el.slice(1))) return `Élément inconnu : ${el} ${where}`;
      }
      if (++atoms > MAX_ATOMS) return `Molécule trop grande (plus de ${MAX_ATOMS} atomes)`;
      previous = true;
      open = false;
      i += atom[0].length;
      continue;
    }
    const c = rest[0];
    if (c === '[') return `Crochet mal formé ${where}`;
    if (c === '(') {
      if (!previous || open) return `Parenthèse sans atome avant ${where}`;
      if (rest[1] === ')') return `Parenthèses vides ${where}`;
      depth++;
    } else if (c === ')') {
      if (!depth) return `Parenthèse fermante en trop ${where}`;
      if (open) return `Liaison sans atome ${where}`;
      depth--;
    } else if ('-=#:/\\$~'.includes(c)) {
      if (c === '$' || c === '~') return `Type de liaison non pris en charge : ${c} ${where}`;
      if (!previous || open) return `Liaison mal placée ${where}`;
      open = true;
    } else if (/\d|%/.test(c)) {
      const m = /^(?:%\d{2}|\d)/.exec(rest);
      if (!m || !previous) return `Numéro de cycle mal placé ${where}`;
      const key = m[0].replace('%', '').replace(/^0/, '');
      if (!rings.delete(key)) rings.set(key, i);
      open = false;
      i += m[0].length;
      continue;
    } else if (c === '.') {
      if (!previous || open || depth) return `Point mal placé ${where}`;
      previous = false;
    } else {
      return `Caractère inattendu : ${c} ${where}`;
    }
    i++;
  }
  if (depth) return 'Il manque une parenthèse fermante';
  if (rings.size) return `Le cycle numéro ${[...rings.keys()][0]} n’est pas refermé`;
  if (open || !previous) return 'Le SMILES se termine trop tôt';
  return null;
}

// ---------------------------------------------------------------- écriture

/** Valences pour lesquelles un atome s'écrit sans crochets. */
const BARE: Readonly<Record<string, readonly number[]>> = {
  B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1],
};

/** Sens des liaisons simples voisines des doubles liaisons Z/E : vrai si `ends[1]` est au-dessus de `ends[0]`. */
function directions(g: Graph, doubles: ReadonlyArray<{ bond: number; foci: readonly [number, number]; carriers: readonly [number, number]; config: 1 | 2 }>): Map<number, boolean> {
  const link = (a: number, b: number) => g.neighbors[a].find((n) => n.atom === b)!.bond;
  // Chaque contrainte relie le côté de deux liaisons : up(x) === up(y), à un signe près.
  const edges = new Map<number, { to: number; same: boolean }[]>();
  const join = (p: number, q: number, same: boolean) => {
    for (const [u, v] of [[p, q], [q, p]]) {
      const list = edges.get(u) ?? [];
      list.push({ to: v, same });
      edges.set(u, list);
    }
  };
  /** Signe entre « le substituant est au-dessus du carbone » et la variable de la liaison. */
  const sign = (center: number, bond: number) => g.ends[bond][0] === center;
  for (const d of doubles) {
    const [p, q] = [link(d.foci[0], d.carriers[0]), link(d.foci[1], d.carriers[1])];
    join(p, q, (d.config === 2) === (sign(d.foci[0], p) === sign(d.foci[1], q)));
  }
  // Deux liaisons marquées sur un même carbone sont de part et d'autre.
  for (const d of doubles) {
    for (const f of d.foci) {
      const own = g.neighbors[f].filter((n) => n.bond !== d.bond && edges.has(n.bond));
      if (own.length === 2) join(own[0].bond, own[1].bond, sign(f, own[0].bond) !== sign(f, own[1].bond));
    }
  }
  const out = new Map<number, boolean>();
  for (const start of edges.keys()) {
    if (out.has(start)) continue;
    out.set(start, true);
    const queue = [start];
    while (queue.length) {
      const u = queue.pop()!;
      for (const { to, same } of edges.get(u)!) {
        if (out.has(to)) continue;
        out.set(to, same ? out.get(u)! : !out.get(u)!);
        queue.push(to);
      }
    }
  }
  return out;
}

/** Écrit la molécule en SMILES isomérique, sous forme de Kekulé. */
export function writeSmiles(mol: Molecule): string {
  const g = graphOf(mol);
  const { units } = perceiveStereo(mol);
  const centers = new Map(units.flatMap((u) => (u.kind === 'TH' ? [[u.focus, u] as const] : [])));
  const dir = directions(g, units.filter((u) => u.kind === 'CT'));
  /** Un allène se note sur son carbone central, comme un tétraèdre étiré. */
  const allenes = new Map(units.flatMap((u) => (u.kind === 'AX' && u.type === 'allene' ? [[u.path[u.path.length >> 1], u] as const] : [])));
  const seen = new Set<number>();
  /** Liaisons de fermeture de cycle, par atome, dans l'ordre d'écriture. */
  const closures = mol.atoms.map((): { bond: number; atom: number }[] => []);
  const children = mol.atoms.map((): { bond: number; atom: number }[] => []);
  const parent = new Array<number>(mol.atoms.length).fill(-1);
  const roots: number[] = [];

  // Premier passage : arbre couvrant et fermetures de cycle, sans récursion.
  mol.atoms.forEach((_, root) => {
    if (seen.has(root)) return;
    roots.push(root);
    seen.add(root);
    const used = new Set<number>();
    const stack = [{ at: root, next: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const n = g.neighbors[top.at][top.next++];
      if (!n) { stack.pop(); continue; }
      if (used.has(n.bond)) continue;
      used.add(n.bond);
      if (seen.has(n.atom)) {
        closures[top.at].push(n);
        closures[n.atom].push({ bond: n.bond, atom: top.at });
      } else {
        seen.add(n.atom);
        parent[n.atom] = top.at;
        children[top.at].push(n);
        stack.push({ at: n.atom, next: 0 });
      }
    }
  });

  const symbol = (bond: number, from: number): string => {
    const { order } = mol.bonds[bond];
    if (order > 1) return order === 2 ? '=' : '#';
    const up = dir.get(bond);
    if (up === undefined) return '';
    return (g.ends[bond][0] === from) === up ? '/' : '\\';
  };
  const atomText = (i: number): string => {
    const a = mol.atoms[i];
    const h = g.implicitH[i];
    const unit = centers.get(i);
    let mark = '';
    if (unit) {
      const order = [
        ...(parent[i] >= 0 ? [parent[i]] : []),
        ...(unit.carriers.includes(i) ? [i] : []),
        ...closures[i].map((c) => c.atom),
        ...children[i].map((c) => c.atom),
      ];
      let odd = false;
      const p = order.map((x) => unit.carriers.indexOf(x));
      for (let j = 0; j < 4; j++) for (let k = j + 1; k < 4; k++) if (p[j] > p[k]) odd = !odd;
      mark = (unit.config === 1) !== odd ? '@' : '@@';
    }
    const axis = allenes.get(i);
    if (axis) {
      const middle = axis.path.indexOf(i);
      const near = [...(parent[i] >= 0 ? [parent[i]] : []), ...closures[i].map((c) => c.atom), ...children[i].map((c) => c.atom)];
      const order = near.flatMap((n) => {
        const first = axis.path[middle - 1] === n;
        const end = axis.foci[first ? 0 : 1];
        const skip = axis.path[first ? 1 : axis.path.length - 2];
        const own = [parent[end], ...(axis.carriers.includes(end) ? [end] : []), ...closures[end].map((c) => c.atom), ...children[end].map((c) => c.atom)];
        return own.filter((x) => x >= 0 && x !== skip);
      });
      const p = order.map((x) => axis.carriers.indexOf(x));
      let odd = false;
      for (let j = 0; j < 4; j++) for (let k = j + 1; k < 4; k++) if (p[j] > p[k]) odd = !odd;
      mark = (axis.config === 1) !== odd ? '@' : '@@';
    }
    const used = g.neighbors[i].reduce((s, n) => s + mol.bonds[n.bond].order, 0);
    const bare = BARE[a.el]?.find((v) => v >= used);
    if (!mark && !a.charge && !a.isotope && bare !== undefined && bare - used === h) return a.el;
    const q = a.charge ? `${a.charge > 0 ? '+' : '-'}${Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ''}` : '';
    return `[${a.isotope || ''}${a.el}${mark}${h ? `H${h > 1 ? h : ''}` : ''}${q}]`;
  };

  // Second passage : écriture.
  const free: number[] = [];
  let highest = 0;
  const digits = new Map<number, number>();
  const digit = (n: number) => (n < 10 ? String(n) : `%${String(n).padStart(2, '0')}`);
  const out: string[] = [];
  const stack: (string | { atom: number; bond: number })[] = [];
  roots.forEach((root, k) => {
    if (k) out.push('.');
    stack.push({ atom: root, bond: -1 });
    while (stack.length) {
      const item = stack.pop()!;
      if (typeof item === 'string') { out.push(item); continue; }
      const { atom, bond } = item;
      if (bond >= 0) out.push(symbol(bond, parent[atom]));
      out.push(atomText(atom));
      const freed: number[] = [];
      for (const c of closures[atom]) {
        const open = digits.get(c.bond);
        if (open !== undefined) {
          out.push(digit(open));
          digits.delete(c.bond);
          freed.push(open);
        } else {
          const n = free.length ? free.splice(free.indexOf(Math.min(...free)), 1)[0] : ++highest;
          digits.set(c.bond, n);
          out.push(symbol(c.bond, atom), digit(n));
        }
      }
      free.push(...freed);
      const kids = children[atom];
      for (let j = kids.length - 1; j >= 0; j--) {
        if (j < kids.length - 1) stack.push(')', kids[j], '(');
        else stack.push(kids[j]);
      }
    }
  });
  return out.join('');
}
