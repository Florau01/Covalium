// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { assignCip } from '../../src/core/cip';
import { readMolfile } from '../../src/core/molfile';
import { entries, hasSuite } from './helpers';

/** La suite note les axes par leur hélicité : aR = M, aS = P. */
const HELICITY: Record<string, string> = { aR: 'M', aS: 'P', ar: 'm', as: 'p' };

function labelsOf(molfile: string): string[] {
  const mol = readMolfile(molfile);
  const out: [number, string][] = [];
  for (const l of assignCip(mol).labels) {
    if (l.unit.kind === 'TH') out.push([l.unit.focus + 1, l.descriptor]);
    else for (const f of l.unit.foci) out.push([f + 1, HELICITY[l.descriptor] ?? l.descriptor]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(([i, d]) => `${i}${d}`);
}

/** Hélicènes : pas d'axe unique, hors du programme de l'application. */
const later = (e: (typeof entries)[number]) => e.units.includes('HE');

describe.skipIf(!hasSuite)('suite de validation CIP (300 composés)', () => {
  it('est complète', () => expect(entries).toHaveLength(300));
  const now = entries.filter((e) => !later(e));
  it.each(now.map((e) => [e.id, e] as const))('%s', (_, e) => {
    expect(labelsOf(e.mol)).toEqual([...e.expected].sort((a, b) => parseInt(a) - parseInt(b)));
  });
});
