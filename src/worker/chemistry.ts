// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { Molecule as OclMolecule } from 'openchemlib';
import { allowedValences } from '../core/elements';
import { GENERICS, isGeneric } from '../core/generic';
import { graphOf, medianBondLength, type Molecule, moveAtoms, subset } from '../core/molecule';
import { readMolfile, writeMolfile } from '../core/molfile';
import { separateCharges } from '../core/repair';
import { smilesError } from '../core/smiles';
import { minus, sideOf, torsion, turnAbout, unit } from '../core/space';
import { cumulenes, isTetrahedral, perceiveStereo, signedVolume } from '../core/stereo';
import { Uff } from './uff';
import type { Atom3D, Model3D, ScanInput, ScanPoint } from './protocol';

type Ocl = typeof import('openchemlib');
type Field = 'MMFF94s' | 'UFF';
/** Même graine à chaque appel : une molécule donne toujours la même géométrie. */
const SEED = 42;
const KJ = 4.184;
/** Métaux qui remplacent les symboles génériques pendant une mise en page, un par symbole : deux groupes différents restent différents. */
const STAND_INS = ['Zn', 'Cd', 'Hg', 'Cu', 'Ag', 'Au', 'Ni', 'Pd'];

/** Nombre d'atomes, hydrogènes compris, au-delà duquel une forme provisoire est montrée pendant le calcul. */
const ROUGH = 60;

export function createChemistry(ocl: Ocl, resources: () => Promise<string>) {
  let ready: Promise<void> | null = null;
  const withResources = () => (ready ??= resources().then((r) => ocl.Resources.register(r)).catch((e) => { ready = null; throw e; }));
  /** Charge les données de la 3D. */
  const warm = withResources;
  /** Un premier conformère lit les tables d'angles de torsion : la première vraie molécule n'attendra pas. */
  const rehearse = (): void => { shape(fromSmiles('CC(=O)OCC')); };

  function normalise(raw: Molecule): Molecule {
    if (!raw.atoms.length) return raw;
    const mol = separateCharges(raw);
    const k = 1 / medianBondLength(mol);
    const cx = mol.atoms.reduce((s, a) => s + a.x, 0) / mol.atoms.length;
    const cy = mol.atoms.reduce((s, a) => s + a.y, 0) / mol.atoms.length;
    return moveAtoms(mol, (a) => ({ x: (a.x - cx) * k, y: (a.y - cy) * k }));
  }
  /** Le Molfile perd les hydrogènes des atomes sans valence usuelle, comme Al dans AlH₄⁻ : on les rétablit. */
  function fromOcl(m: OclMolecule): Molecule {
    m.ensureHelperArrays(ocl.Molecule.cHelperNeighbours);
    const mol = readMolfile(m.toMolfile());
    const g = graphOf(mol);
    const atoms = mol.atoms.map((a, i) => {
      const h = m.getImplicitHydrogens(i);
      return m.getAtomLabel(i) === a.el && allowedValences(a.el, a.charge) === null && h !== g.implicitH[i] ? { ...a, hydrogens: h } : a;
    });
    return normalise({ ...mol, atoms });
  }
  const toOcl = (mol: Molecule) => ocl.Molecule.fromMolfile(writeMolfile(singleWedge(mol)));

  function fromSmiles(smiles: string): Molecule {
    const error = smilesError(smiles);
    if (error) throw new Error(error);
    const m = ocl.Molecule.fromSmiles(smiles.trim());
    if (!m.getAllAtoms()) throw new Error('Ce SMILES ne contient aucun atome');
    return fromOcl(m);
  }

  function fromMolfile(text: string): Molecule {
    if (text.length > 2_000_000) throw new Error('Fichier trop volumineux');
    if (/V3000/.test(text)) {
      const m = ocl.Molecule.fromMolfile(text);
      if (!m.getAllAtoms()) throw new Error('Molfile illisible');
      return fromOcl(m);
    }
    return normalise(readMolfile(text));
  }

  function clean(mol: Molecule): Molecule {
    if (!mol.atoms.length) return mol;
    // Les symboles génériques se rangent comme un atome quelconque, puis reprennent leur place.
    if (mol.atoms.some((a) => isGeneric(a.el))) {
      const lent = clean({ ...mol, atoms: mol.atoms.map((a) => (isGeneric(a.el) ? { ...a, el: STAND_INS[GENERICS.findIndex((x) => x.el === a.el)], charge: 0, hydrogens: null } : a)) });
      return { ...mol, atoms: mol.atoms.map((a, i) => ({ ...a, x: lent.atoms[i].x, y: lent.atoms[i].y })), bonds: mol.bonds.map((b, i) => ({ ...b, a: mol.atoms[lent.atoms.findIndex((x) => x.id === lent.bonds[i].a)].id, b: mol.atoms[lent.atoms.findIndex((x) => x.id === lent.bonds[i].b)].id, stereo: lent.bonds[i].stereo })) };
    }
    const m = toOcl(mol);
    m.inventCoordinates();
    return fromOcl(m);
  }

  /** Empreinte de la structure : la même pour deux dessins de la même molécule, stéréochimie comprise. */
  function identity(mol: Molecule): string {
    return mol.atoms.length ? toOcl(mol).getIDCode() : '';
  }

  function fragments(mol: Molecule): Molecule[] {
    const g = graphOf(mol);
    const seen = new Set<number>();
    const out: Molecule[] = [];
    mol.atoms.forEach((_, i) => {
      if (seen.has(i)) return;
      const stack = [i];
      const ids = new Set<number>();
      seen.add(i);
      while (stack.length) {
        const u = stack.pop()!;
        ids.add(mol.atoms[u].id);
        for (const n of g.neighbors[u]) if (!seen.has(n.atom)) { seen.add(n.atom); stack.push(n.atom); }
      }
      out.push(subset(mol, ids));
    });
    return out;
  }

  /** Géométrie d'un fragment. Si le champ de force échoue, on passe par l'image miroir, puis on la reflète. */
  function embed(mol: Molecule, rough?: (m: Model3D) => void): Model3D {
    const first = build(mol, rough);
    if (usable(mol, first)) return first;
    const flip = { up: 'down', down: 'up', none: 'none', either: 'either' } as const;
    const other = build({ ...mol, bonds: mol.bonds.map((b) => ({ ...b, stereo: flip[b.stereo] })) });
    const back = { ...other, atoms: other.atoms.map((a) => ({ ...a, z: -a.z })) };
    if (back.atoms.some((a) => !Number.isFinite(a.x + a.y + a.z))) throw new Error('Aucune géométrie 3D possible pour cette structure');
    checkChirality(mol, back);
    return back;
  }

  function build(mol: Molecule, rough?: (m: Model3D) => void): Model3D {
    const { c, energy } = shape(mol, rough);
    return toModel(mol, c, energy);
  }

  /** Conformère optimisé, encore sous sa forme OpenChemLib. */
  function shape(mol: Molecule, rough?: (m: Model3D) => void): { c: OclMolecule; energy: number | null; field: Field } {
    const m = toOcl(mol);
    // OpenChemLib déplace les hydrogènes en fin de liste : on suit les atomes par leur numéro.
    for (let i = 0; i < m.getAllAtoms(); i++) m.setAtomMapNo(i, i + 1, false);
    m.addImplicitHydrogens();
    let c: OclMolecule | null = m;
    if (m.getAllAtoms() > 1) c = new ocl.ConformerGenerator(SEED).getOneConformerAsMolecule(m);
    if (!c) throw new Error('Aucune géométrie 3D possible pour cette structure');
    // Des atomes équivalents peuvent être échangés : la molécule est la bonne, mais numérotée comme son image.
    const drawn = readAtoms(mol, c);
    const inverted = chirality(mol, drawn).filter((x) => x.kind === 'TH').map((x) => !x.ok);
    if (inverted.length && inverted.every(Boolean)) for (let i = 0; i < c.getAllAtoms(); i++) c.setAtomZ(i, -c.getAtomZ(i));
    squareCumulenes(mol, c);
    turnDoubleBonds(mol, c);
    // Sur une grosse molécule, la détente dure plusieurs secondes : la forme encore brute se montre déjà, si elle est juste.
    if (rough && c.getAllAtoms() > ROUGH) { const m = toModel(mol, c, null); if (usable(mol, m)) rough(centered(m)); }
    let energy: number | null = null;
    let field: Field = 'MMFF94s';
    try {
      const ff = minimise(c);
      // Aucun terme de MMFF ne relie les deux bouts d'une suite linéaire : on rétablit leur angle, puis on relit l'énergie.
      if (squareCumulenes(mol, c)) energy = new ocl.ForceFieldMMFF94(c, 'MMFF94s').getTotalEnergy() * KJ;
      else energy = ff.getTotalEnergy() * KJ;
      if (!Number.isFinite(energy)) energy = null;
    } catch {
      // Élément absent de MMFF94 (bore, magnésium, sélénium, étain…) : UFF prend le relais.
      energy = null;
    }
    if (energy === null) {
      const u = universal(mol, c);
      if (u) { field = 'UFF'; u.minimise(); u.write(); energy = u.getTotalEnergy() * KJ; if (!Number.isFinite(energy)) energy = null; }
    }
    return { c, energy, field };
  }

  /** Champ de force universel sur la molécule d'OpenChemLib, ou null si un élément lui manque aussi. */
  function universal(mol: Molecule, c: OclMolecule) {
    const n = c.getAllAtoms();
    try {
      const u = new Uff(readAtoms(mol, c), Array.from({ length: c.getAllBonds() }, (_, i) => ({ a: c.getBondAtom(0, i), b: c.getBondAtom(1, i), order: c.isAromaticBond(i) ? 1.5 : Math.max(1, c.getBondOrder(i)) })));
      return {
        getTotalEnergy: () => u.energy(),
        minimise: (o?: { maxIts?: number }) => (o ? u.minimise(60, 1.5) : u.minimise()),
        read: () => { for (let i = 0; i < n; i++) { u.x[3 * i] = c.getAtomX(i); u.x[3 * i + 1] = c.getAtomY(i); u.x[3 * i + 2] = c.getAtomZ(i); } },
        write: () => { for (let i = 0; i < n; i++) { c.setAtomX(i, u.x[3 * i]); c.setAtomY(i, u.x[3 * i + 1]); c.setAtomZ(i, u.x[3 * i + 2]); } },
      };
    } catch {
      return null;
    }
  }

  function toModel(mol: Molecule, c: OclMolecule, energy: number | null): Model3D {
    const atoms = readAtoms(mol, c);
    const bonds = [];
    for (let i = 0; i < c.getAllBonds(); i++) {
      const order = Math.min(3, Math.max(1, c.getBondOrder(i))) as 1 | 2 | 3;
      bonds.push({ a: c.getBondAtom(0, i), b: c.getBondAtom(1, i), order });
    }
    return { atoms, bonds, energy };
  }

  /** Un angle exactement plat fait diverger le champ de force : on déplace alors chaque atome d'un rien et on recommence. */
  function minimise(c: OclMolecule) {
    const n = c.getAllAtoms();
    const start = Array.from({ length: n }, (_, i) => [c.getAtomX(i), c.getAtomY(i), c.getAtomZ(i)]);
    for (let attempt = 0; ; attempt++) {
      const shake = (i: number, k: number) => start[i][k] + 0.02 * attempt * Math.sin(12.9898 * (i + 1) + 78.233 * (k + 1) + attempt);
      if (attempt) for (let i = 0; i < n; i++) { c.setAtomX(i, shake(i, 0)); c.setAtomY(i, shake(i, 1)); c.setAtomZ(i, shake(i, 2)); }
      const ff = new ocl.ForceFieldMMFF94(c, 'MMFF94s');
      // Au-delà de cent atomes, l'énergie est juste à 0,1 kJ/mol près en deux fois moins de temps.
      if (n > 100) ff.minimise({ maxIts: 4000, gradTol: 0.01, funcTol: 0.001 });
      else ff.minimise();
      if (attempt === 4 || (Number.isFinite(ff.getTotalEnergy()) && Number.isFinite(c.getAtomX(0)))) return ff;
    }
  }

  function usable(mol: Molecule, model: Model3D): boolean {
    if (model.atoms.some((a) => !Number.isFinite(a.x + a.y + a.z))) return false;
    try {
      checkChirality(mol, model);
      return true;
    } catch {
      return false;
    }
  }

  async function model3d(mol: Molecule, rough?: (m: Model3D) => void): Promise<Model3D> {
    const heavy = mol.atoms.filter((a) => a.el !== 'H').length;
    if (heavy > 150) throw new Error('Vue 3D limitée à 150 atomes (hors hydrogènes)');
    if (graphOf(mol).valenceError.some(Boolean)) throw new Error('Corrige d’abord la valence signalée en rouge sur le dessin');
    await withResources();
    const atoms: Atom3D[] = [];
    const bonds: { a: number; b: number; order: 1 | 2 | 3 }[] = [];
    let energy: number | null = 0;
    let edge = 0;
    fragments(mol).forEach((f, k, all) => {
      const m = embed(f, all.length === 1 ? rough : undefined);
      const xs = m.atoms.map((a) => a.x);
      const shift = k ? edge + 3 - Math.min(...xs) : 0;
      const base = atoms.length;
      m.atoms.forEach((a) => atoms.push({ ...a, x: a.x + shift }));
      m.bonds.forEach((b) => bonds.push({ ...b, a: b.a + base, b: b.b + base }));
      edge = Math.max(...xs) + shift;
      energy = energy === null || m.energy === null ? null : energy + m.energy;
    });
    return centered({ atoms, bonds, energy });
  }

  /**
   * Énergie en fonction de la rotation autour d'une liaison (kJ/mol, par rapport au minimum).
   * L'angle est la torsion entre les substituants `front` et `back` (identifiants d'atomes, ou null pour un hydrogène ajouté).
   * À chaque pas le reste de la molécule se détend, l'angle étant ramené à sa valeur après chaque petite étape.
   */
  async function scan({ mol, a, b, front, back, step, way: only }: ScanInput): Promise<ScanPoint[]> {
    if (mol.atoms.filter((x) => x.el !== 'H').length > 30) throw new Error('Courbe d’énergie limitée à 30 atomes (hors hydrogènes)');
    await withResources();
    const part = fragments(mol).find((f) => f.atoms.some((x) => x.id === a) && f.atoms.some((x) => x.id === b));
    if (!part) throw new Error('Cette liaison n’existe plus');
    const { c, energy, field } = shape(part);
    if (energy === null) throw new Error('Un élément de cette molécule n’a de paramètres dans aucun champ de force');
    const u = field === 'UFF' ? universal(part, c) : null;
    const n = c.getAllAtoms();
    const atoms = readAtoms(part, c);
    const bonds = Array.from({ length: c.getAllBonds() }, (_, i) => ({ a: c.getBondAtom(0, i), b: c.getBondAtom(1, i) }));
    const [A, B] = [a, b].map((id) => atoms.findIndex((x) => x.id === id));
    const side = sideOf(bonds, A, B);
    if (!side) throw new Error('Cette liaison appartient à un cycle : elle ne tourne pas librement');
    const near = (i: number, not: number, id: number | null) => {
      const list = bonds.flatMap((x) => (x.a === i && x.b !== not ? [x.b] : x.b === i && x.a !== not ? [x.a] : []));
      return list.find((k) => atoms[k].id === id && (id !== null || atoms[k].el === 'H')) ?? list[0];
    };
    const [P, Q] = [near(A, B, front), near(B, A, back)];
    const at = (i: number) => ({ x: c.getAtomX(i), y: c.getAtomY(i), z: c.getAtomZ(i) });
    const turnTo = (goal: number) => {
      const [o, k] = [at(A), unit(minus(at(B), at(A)))];
      const delta = goal - torsion(at(P), at(A), at(B), at(Q));
      for (const i of side) { const p = turnAbout(at(i), o, k, delta); c.setAtomX(i, p.x); c.setAtomY(i, p.y); c.setAtomZ(i, p.z); }
    };
    const start = Array.from({ length: n }, (_, i) => at(i));
    const count = Math.round(360 / step);
    const best = new Array<number>(count).fill(Infinity);
    for (const way of only ? [only] : [1, -1]) {
      start.forEach((p, i) => { c.setAtomX(i, p.x); c.setAtomY(i, p.y); c.setAtomZ(i, p.z); });
      const from = Math.round(torsion(at(P), at(A), at(B), at(Q)) / step);
      for (let k = 0; k < count; k++) {
        const slot = (((from + way * k) % count) + count) % count;
        for (let r = 0; r < 10; r++) {
          turnTo(slot * step);
          u?.read();
          const ff = u ?? new ocl.ForceFieldMMFF94(c, 'MMFF94s');
          const e = ff.getTotalEnergy() * KJ;
          if (e < best[slot]) best[slot] = e;
          // Des tolérances lâches arrêtent la détente avant que l'angle n'ait le temps de dériver.
          ff.minimise({ maxIts: 4000, gradTol: 3, funcTol: 1 });
          u?.write();
        }
      }
    }
    const low = Math.min(...best);
    if (!Number.isFinite(low)) throw new Error('Le champ de force ne sait pas traiter cette molécule');
    return best.map((e, k) => ({ angle: k * step, energy: only ? e : e - low }));
  }

  return { warm, rehearse, fromSmiles, fromMolfile, clean, identity, model3d, scan };
}

function readAtoms(mol: Molecule, c: OclMolecule): Atom3D[] {
  return Array.from({ length: c.getAllAtoms() }, (_, i) => {
    const map = c.getAtomMapNo(i);
    const el = c.getAtomLabel(i);
    return { el: el === 'D' || el === 'T' ? 'H' : el, x: c.getAtomX(i), y: c.getAtomY(i), z: c.getAtomZ(i), id: map ? mol.atoms[map - 1].id : null };
  });
}

/** Le générateur de conformères se trompe parfois de côté sur une double liaison : on retourne alors une extrémité. */
function turnDoubleBonds(mol: Molecule, c: OclMolecule): void {
  const place = new Map<number, number>();
  for (let i = 0; i < c.getAllAtoms(); i++) if (c.getAtomMapNo(i)) place.set(c.getAtomMapNo(i) - 1, i);
  const bonds = Array.from({ length: c.getAllBonds() }, (_, i) => ({ a: c.getBondAtom(0, i), b: c.getBondAtom(1, i) }));
  const at = (i: number) => ({ x: c.getAtomX(i), y: c.getAtomY(i), z: c.getAtomZ(i) });
  for (const u of perceiveStereo(mol).units) {
    if (u.kind !== 'CT') continue;
    const [p, x, y, q] = [u.carriers[0], u.foci[0], u.foci[1], u.carriers[1]].map((i) => place.get(i)!);
    if ((Math.abs(torsion(at(p), at(x), at(y), at(q))) < 90) === (u.config === 2)) continue;
    const side = sideOf(bonds, u.path.length > 2 ? place.get(u.path[u.path.length - 2])! : x, y);
    if (!side) continue;
    const [o, k] = [at(x), unit(minus(at(y), at(x)))];
    for (const i of side) { const r = turnAbout(at(i), o, k, 180); c.setAtomX(i, r.x); c.setAtomY(i, r.y); c.setAtomZ(i, r.z); }
  }
}

/** Remet à 90° les deux plans d'un allène, à 0° ou 180° ceux d'un cumulène plus long. Vrai si la molécule en contient. */
function squareCumulenes(mol: Molecule, c: OclMolecule): boolean {
  const g = graphOf(mol);
  const list = cumulenes(g);
  if (!list.length) return false;
  const units = perceiveStereo(mol).units;
  const place = new Map<number, number>();
  for (let i = 0; i < c.getAllAtoms(); i++) if (c.getAtomMapNo(i)) place.set(c.getAtomMapNo(i) - 1, i);
  const bonds = Array.from({ length: c.getAllBonds() }, (_, i) => ({ a: c.getBondAtom(0, i), b: c.getBondAtom(1, i) }));
  const at = (i: number) => ({ x: c.getAtomX(i), y: c.getAtomY(i), z: c.getAtomZ(i) });
  const others = (i: number, next: number) => bonds.flatMap((b) => (b.a === i && b.b !== next ? [b.b] : b.b === i && b.a !== next ? [b.a] : []));
  for (const { path, bond } of list) {
    const [X, Y, next, prev] = [path[0], path[path.length - 1], path[1], path[path.length - 2]].map((i) => place.get(i)!);
    const turning = sideOf(bonds, prev, Y);
    const u = units.find((x) => x.kind !== 'TH' && x.bond === bond);
    // carriers[0] et son vis-à-vis ; l'hydrogène implicite n'est jamais choisi comme repère.
    const own = (k: number, end: number, toward: number) => (k !== undefined && place.has(k) && place.get(k) !== end ? place.get(k)! : others(end, toward)[0]);
    const r = u?.kind === 'AX' ? own(u.carriers[0], X, next) : own(u?.carriers[0] ?? -1, X, next);
    const s = own((u?.kind === 'AX' ? u.carriers[2] : u?.carriers[1]) ?? -1, Y, prev);
    if (!turning || r === undefined || s === undefined) continue;
    const now = torsion(at(r), at(X), at(Y), at(s));
    // Vus le long de l'axe, r1 → s1 tourne à droite quand la configuration vaut 1.
    const goal = path.length % 2 === 0 ? (u ? (u.config === 2 ? 0 : 180) : Math.abs(now) < 90 ? 0 : 180) : u ? (u.config === 1 ? 90 : -90) : now < 0 ? -90 : 90;
    const [o, k] = [at(X), unit(minus(at(Y), at(X)))];
    for (const i of turning) {
      const p = turnAbout(at(i), o, k, goal - now);
      c.setAtomX(i, p.x);
      c.setAtomY(i, p.y);
      c.setAtomZ(i, p.z);
    }
  }
  return true;
}

/** OpenChemLib ne lit le relief d'un axe que s'il est porté par une seule liaison. */
function singleWedge(mol: Molecule): Molecule {
  const drop = new Set<number>();
  const g = graphOf(mol);
  for (const u of perceiveStereo(mol).units) {
    if (u.kind !== 'AX') continue;
    const marked = u.foci.flatMap((f) => g.neighbors[f].filter((n) => mol.bonds[n.bond].a === mol.atoms[f].id && mol.bonds[n.bond].stereo !== 'none').map((n) => ({ id: mol.bonds[n.bond].id, h: mol.atoms[n.atom].el === 'H' })));
    marked.sort((a, b) => Number(a.h) - Number(b.h));
    for (const x of marked.slice(1)) drop.add(x.id);
  }
  return drop.size ? { ...mol, bonds: mol.bonds.map((b) => (drop.has(b.id) ? { ...b, stereo: 'none' as const } : b)) } : mol;
}

/** Le même modèle, centré sur l'origine. */
function centered(m: Model3D): Model3D {
  const n = m.atoms.length || 1;
  const c = [0, 0, 0];
  for (const a of m.atoms) { c[0] += a.x / n; c[1] += a.y / n; c[2] += a.z / n; }
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x - c[0], y: a.y - c[1], z: a.z - c[2] })) };
}

/** Compare la configuration de chaque unité dessinée à celle du modèle 3D. */
function chirality(mol: Molecule, atoms: readonly Atom3D[]): { kind: 'TH' | 'AX' | 'CT'; ok: boolean }[] {
  const g = graphOf(mol);
  const index = new Map<number, number>();
  atoms.forEach((a, i) => { if (a.id !== null) index.set(a.id, i); });
  const at = (i: number) => atoms[index.get(mol.atoms[i].id)!];
  const out: { kind: 'TH' | 'AX' | 'CT'; ok: boolean }[] = [];
  for (const u of perceiveStereo(mol).units) {
    if (u.kind === 'CT') {
      out.push({ kind: 'CT', ok: (Math.abs(torsion(at(u.carriers[0]), at(u.foci[0]), at(u.foci[1]), at(u.carriers[1]))) < 90) === (u.config === 2) });
      continue;
    }
    if (u.kind === 'TH' && !isTetrahedral(g, u.focus)) continue;
    const points = u.carriers.map((k, j): [number, number, number] => {
      // Un hydrogène implicite, ou un doublet, est à l'opposé des autres substituants.
      const end = u.kind === 'TH' ? u.focus : u.foci[j >> 1];
      if (k !== end) return [at(k).x, at(k).y, at(k).z];
      const near = u.kind === 'TH' ? u.carriers.filter((c) => c !== end) : [u.carriers[j ^ 1], u.path[j < 2 ? 1 : u.path.length - 2]];
      const [o, n] = [at(end), near.length + 1];
      return [n * o.x - near.reduce((s, c) => s + at(c).x, 0), n * o.y - near.reduce((s, c) => s + at(c).y, 0), n * o.z - near.reduce((s, c) => s + at(c).z, 0)];
    });
    out.push({ kind: u.kind, ok: (signedVolume(points) > 0 ? 2 : 1) === u.config });
  }
  return out;
}

/** Garantit que la 3D affichée a bien la configuration dessinée. */
export function checkChirality(mol: Molecule, model: Pick<Model3D, 'atoms'>): void {
  if (chirality(mol, model.atoms).some((x) => !x.ok)) throw new Error('La géométrie 3D obtenue ne respecte pas la configuration dessinée');
}
