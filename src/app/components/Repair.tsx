// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { faultOf } from '../../core/repair';
import { written } from '../../core/generic';
import type { Molecule } from '../../core/molecule';
import { tr } from '../i18n';

/** Un atome a trop de liaisons : le dire là où l'on dessine, et proposer la charge manquante en un geste. */
export function Repair({ mol, fix }: { mol: Molecule; fix: (m: Molecule) => void }) {
  const fault = faultOf(mol);
  if (!fault) return null;
  const { fixed } = fault;
  return (
    <div class="repair" role="status">
      <span>{tr(fault.remedy ? '{el} a {n} liaisons sans charge : impossible.' : '{el} a {n} liaisons : c’est trop.', { el: written(fault.el), n: fault.links })}</span>
      {fixed && <button class="primary" onClick={() => fix(fixed)}>{tr('Mettre {ion}', { ion: fault.remedy })}</button>}
    </div>
  );
}
