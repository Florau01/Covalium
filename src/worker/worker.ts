// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { assignCip } from '../core/cip';
import { chiralityOf, compareMolecules } from '../core/compare';
import { refuseGenerics } from '../core/generic';
import type { Molecule } from '../core/molecule';
import { prochiralSites } from '../core/prochiral';
import { writeSmiles } from '../core/smiles';
import type { createChemistry } from './chemistry';
import type { Request, Response } from './protocol';

let chemistry: Promise<ReturnType<typeof createChemistry>> | null = null;

/** Le module de calcul ou ses données ne sont pas arrivés : la connexion est en cause, pas la molécule. */
class Missing extends Error { constructor() { super('Le module de calcul n’a pas pu être chargé : vérifie ta connexion'); } }

/** OpenChemLib n'est chargé qu'à la première opération qui en a besoin. Un échec de téléchargement n'est pas définitif : l'opération suivante réessaie. */
const chem = () =>
  (chemistry ??= Promise.all([import('openchemlib'), import('./chemistry')]).then(([ocl, m]) =>
    m.createChemistry(ocl, async () => {
      const { default: url } = await import('../../node_modules/openchemlib/dist/resources.json?url');
      const res = await fetch(url).catch(() => { throw new Missing(); });
      if (!res.ok) throw new Missing();
      return res.text();
    }),
  ).catch(() => { chemistry = null; throw new Missing(); }));

let asked = false;
async function run(req: Request, partial: (output: unknown) => void): Promise<unknown> {
  const { op, input } = req as unknown as { op: string; input: never };
  switch (op) {
    case 'warm': {
      const c = await chem();
      await c.warm();
      // Seulement si personne n'a encore rien demandé : la répétition ne doit jamais faire attendre.
      setTimeout(() => { if (!asked) c.rehearse(); }, 2500);
      return null;
    }
    case 'cip': refuseGenerics(input, 'cip'); return assignCip(input);
    case 'fromSmiles': return (await chem()).fromSmiles(input);
    case 'toSmiles': refuseGenerics(input, 'smiles'); return writeSmiles(input);
    case 'fromMolfile': return (await chem()).fromMolfile(input);
    case 'clean': return (await chem()).clean(input);
    case 'identity': refuseGenerics(input, 'smiles'); return (await chem()).identity(input);
    case 'model3d': asked = true; refuseGenerics(input, 'model'); return (await chem()).model3d(input, partial);
    case 'prochiral': refuseGenerics(input, 'cip'); return prochiralSites(input);
    case 'compare': { const [a, b] = input as readonly [Molecule, Molecule]; for (const m of [a, b]) refuseGenerics(m, 'compare'); return { verdict: compareMolecules(a, b), chirality: [chiralityOf(a), chiralityOf(b)] }; }
    case 'scan': refuseGenerics((input as { mol: Molecule }).mol, 'model'); return (await chem()).scan(input);
    default: throw new Error('Opération inconnue');
  }
}

self.onmessage = async (e: MessageEvent<Request>) => {
  let reply: Response;
  try {
    reply = { id: e.data.id, ok: true, output: await run(e.data, (output) => (self as unknown as Worker).postMessage({ id: e.data.id, partial: true, output })) };
  } catch (err) {
    reply = { id: e.data.id, ok: false, error: err instanceof Error ? err.message : 'Calcul impossible', missing: err instanceof Missing };
  }
  (self as unknown as Worker).postMessage(reply);
};
