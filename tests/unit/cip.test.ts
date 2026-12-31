// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import initRDKit from '@rdkit/rdkit';
import { beforeAll, describe, expect, it } from 'vitest';
import { assignCip, decisivePath } from '../../src/core/cip';
import type { Molecule } from '../../src/core/molecule';
import { smilesError, writeSmiles } from '../../src/core/smiles';
import { readMolfile } from '../../src/core/molfile';
import { centerOf, mirror, rotate, turnOver } from '../../src/draw/edit';
import { chem, entries, hasSuite, labels, MOLECULES } from './helpers';

/** Générateur déterministe, pour que chaque exécution teste les mêmes permutations. */
function random(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}
function shuffle(mol: Molecule, rnd: () => number): { mol: Molecule; at: number[] } {
  const order = mol.atoms.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const at: number[] = [];
  order.forEach((old, now) => (at[old] = now));
  const bonds = [...mol.bonds].sort(() => rnd() - 0.5).map((b) => (b.stereo === 'none' && rnd() < 0.5 ? { ...b, a: b.b, b: b.a } : b));
  return { mol: { ...mol, atoms: order.map((i) => mol.atoms[i]), bonds }, at };
}
const moved = (list: string[], at: number[]) =>
  list.map((l) => {
    const [where, d] = l.split(':');
    return `${where.split('=').map((i) => at[+i]).sort((a, b) => a - b).join('=')}:${d}`;
  }).sort();
const swap: Record<string, string> = { R: 'S', S: 'R', e: 'z', z: 'e' };
const mirrored = (list: string[]) => list.map((l) => l.replace(/[RSez]$/, (d) => swap[d]));

interface RDMol { get_smiles(): string; get_stereo_tags(): string; delete(): void }
interface RDKit { get_mol(s: string): RDMol | null }

describe('invariances du moteur CIP', () => {
  const mols = entries.map((e) => [e.id, readMolfile(e.mol)] as const);

  it('ne dépend pas de l’ordre des atomes', () => {
    const rnd = random(7);
    for (const [id, m] of mols) {
      const s = shuffle(m, rnd);
      expect(labels(s.mol), id).toEqual(moved(labels(m), s.at));
    }
  }, 60_000);

  it('un miroir échange R et S sans toucher à r, s, Z, E', () => {
    for (const [id, m] of mols) expect(labels(mirror(m, centerOf(m))), id).toEqual(mirrored(labels(m)));
  }, 60_000);

  it('une rotation ou un demi-tour ne changent rien', () => {
    for (const [id, m] of mols) {
      const c = centerOf(m);
      expect(labels(rotate(m, 0.7, c)), id).toEqual(labels(m));
      expect(labels(turnOver(m, c)), id).toEqual(labels(m));
    }
  }, 60_000);
});

describe('accord avec RDKit, implémentation indépendante', () => {
  let rdkit: RDKit;
  beforeAll(async () => {
    rdkit = await (initRDKit as unknown as () => Promise<RDKit>)();
  });
  const theirs = (smiles: string): string[] => {
    const m = rdkit.get_mol(smiles)!;
    const t = JSON.parse(m.get_stereo_tags()) as { CIP_atoms: [number, string][]; CIP_bonds: [number, number, string][] };
    m.delete();
    return [
      ...t.CIP_atoms.map(([i, d]) => `${i}:${d.slice(1, -1)}`),
      ...t.CIP_bonds.map(([a, b, d]) => `${Math.min(a, b)}=${Math.max(a, b)}:${d.slice(1, -1)}`),
    ].filter((l) => !l.endsWith('?')).sort();
  };
  const canonical = (smiles: string) => {
    const m = rdkit.get_mol(smiles)!;
    const s = m.get_smiles();
    m.delete();
    return s;
  };

  it.each(Object.entries(MOLECULES))('%s : mêmes descripteurs', (_, smiles) => {
    expect(labels(chem.fromSmiles(smiles))).toEqual(theirs(smiles));
  });
  it.each(Object.entries(MOLECULES))('%s : SMILES conservé après un aller-retour', (_, smiles) => {
    expect(canonical(writeSmiles(chem.fromSmiles(smiles)))).toBe(canonical(smiles));
  });

  it.skipIf(!hasSuite)('les SMILES écrits pour la suite de validation gardent tous leurs descripteurs', () => {
    const bag = (l: string[]) => l.map((x) => x.split(':')[1]).sort().join('');
    const differ: string[] = [];
    let checked = 0;
    for (const e of entries) {
      if (e.units.some((u) => /^(AT|HE|TH\d|CT\d)$/.test(u))) continue; // module 3
      const s = writeSmiles(readMolfile(e.mol));
      expect(smilesError(s), `${e.id} ${s}`).toBeNull();
      checked++;
      const beyond = /(^|,)(4c|5|6)(,|$)/.test(e.rules);
      if (!beyond && bag(theirs(s)) !== bag(labels(readMolfile(e.mol)))) differ.push(`${e.id} ${s} ${bag(theirs(s))} ${bag(labels(readMolfile(e.mol)))}`);
    }
    expect(checked).toBe(276);
    // RDKit.js ne perçoit pas les centres qui exigent les règles 4c, 5 ou 6, ni ces quatre cas (amine
    // pontée, doubles liaisons interdépendantes) : la suite publiée y reste la seule référence.
    const missed = ['VS132', 'VS188', 'VS189', 'VS190'];
    expect(differ.filter((d) => !missed.includes(d.slice(0, 5)))).toEqual([]);
  });
});

describe('explication', () => {
  it('justifie l’acide lactique : OH > COOH > CH₃ > H', () => {
    const [l] = assignCip(chem.fromSmiles('C[C@@H](O)C(=O)O')).labels;
    expect(l.descriptor).toBe('R');
    const r = l.rankings[0];
    expect(r.order.map((x) => x.el)).toEqual(['O', 'C', 'C', 'H']);
    expect(r.comparisons.map((c) => c.rule)).toEqual(['1a', '1a', '1a']);
    const decisive = r.comparisons[1].steps.at(-1)!;
    expect(decisive.sphere).toBe(2);
    expect(decisive.a.map((x) => x.el)).toEqual(['O', 'O', 'O']);
    expect(decisive.a.filter((x) => x.duplicate)).toHaveLength(1);
    expect(decisive.b.map((x) => x.el)).toEqual(['H', 'H', 'H']);
  });
  it('cite la règle 2 pour un isotope', () => {
    const [l] = assignCip(chem.fromSmiles('[2H][C@H](C)O')).labels;
    expect(l.rankings[0].comparisons.map((c) => c.rule)).toEqual(['1a', '1a', '2']);
  });
  it('chaque comparaison se termine par une étape décisive en faveur du premier', () => {
    for (const s of Object.values(MOLECULES)) {
      for (const l of assignCip(chem.fromSmiles(s)).labels) {
        for (const r of l.rankings) for (const c of r.comparisons) expect(c.steps.at(-1)?.result, s).toBe(1);
      }
    }
  });
});

describe('chemin décisif', () => {
  it('compte les sphères depuis chaque extrémité d’une double liaison', () => {
    const [l] = assignCip(chem.fromSmiles('CCC/C(C)=C(/CC)CCC')).labels;
    for (const r of l.rankings) expect(r.comparisons[0].steps.map((s) => s.sphere).slice(0, 2)).toEqual([1, 2]);
  });
  it('relie toujours le centre à la première différence, sans maillon manquant', () => {
    for (const e of entries) {
      for (const l of assignCip(readMolfile(e.mol)).labels) {
        for (const r of l.rankings) {
          for (const c of r.comparisons) {
            const { steps, ties } = decisivePath(c);
            if (!c.steps.length) continue;
            expect(steps[0].from, e.id).toBeNull();
            expect(steps.at(-1), e.id).toBe(c.steps.at(-1));
            expect(steps.map((s) => s.sphere), e.id).toEqual(steps.map((_, i) => i + 1));
            expect(steps.slice(0, -1).every((s) => s.result === 0), e.id).toBe(true);
            expect(ties).toBe(c.steps.length - steps.length);
          }
        }
      }
    }
  }, 60_000);
});

describe('sites non précisés', () => {
  it('signale un centre sans relief', () => {
    const r = assignCip(chem.fromSmiles('CC(O)C(=O)O'));
    expect(r.labels).toHaveLength(0);
    expect(r.undefinedSites).toEqual([{ kind: 'TH', focus: 1 }]);
  });
  it('ne signale rien si deux substituants sont identiques', () => {
    expect(assignCip(chem.fromSmiles('CC(C)O')).undefinedSites).toHaveLength(0);
    expect(assignCip(chem.fromSmiles('CC1CCCCC1')).undefinedSites).toHaveLength(0);
  });
  it('reconnaît un relief inutile', () => {
    const m = chem.fromSmiles('CC(C)O');
    const r = assignCip({ ...m, bonds: m.bonds.map((b, i) => (i === 0 ? { ...b, a: b.b, b: b.a, stereo: 'up' as const } : b)) });
    expect(r.labels).toHaveLength(0);
    expect(r.notStereogenic).toHaveLength(1);
  });
});
