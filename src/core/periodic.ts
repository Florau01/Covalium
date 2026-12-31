// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { ELEMENT_COUNT, symbolOf } from './elements';

/** Noms français, dans l'ordre des numéros atomiques. */
const NAMES =
  'hydrogène hélium lithium béryllium bore carbone azote oxygène fluor néon sodium magnésium aluminium silicium phosphore soufre chlore argon potassium calcium scandium titane vanadium chrome manganèse fer cobalt nickel cuivre zinc gallium germanium arsenic sélénium brome krypton rubidium strontium yttrium zirconium niobium molybdène technétium ruthénium rhodium palladium argent cadmium indium étain antimoine tellure iode xénon césium baryum lanthane cérium praséodyme néodyme prométhium samarium europium gadolinium terbium dysprosium holmium erbium thulium ytterbium lutécium hafnium tantale tungstène rhénium osmium iridium platine or mercure thallium plomb bismuth polonium astate radon francium radium actinium thorium protactinium uranium neptunium plutonium américium curium berkélium californium einsteinium fermium mendélévium nobélium lawrencium rutherfordium dubnium seaborgium bohrium hassium meitnérium darmstadtium roentgenium copernicium nihonium flérovium moscovium livermorium tennesse oganesson'.split(' ');

/** Noms anglais, orthographe IUPAC. */
const ENGLISH =
  'hydrogen helium lithium beryllium boron carbon nitrogen oxygen fluorine neon sodium magnesium aluminium silicon phosphorus sulfur chlorine argon potassium calcium scandium titanium vanadium chromium manganese iron cobalt nickel copper zinc gallium germanium arsenic selenium bromine krypton rubidium strontium yttrium zirconium niobium molybdenum technetium ruthenium rhodium palladium silver cadmium indium tin antimony tellurium iodine xenon caesium barium lanthanum cerium praseodymium neodymium promethium samarium europium gadolinium terbium dysprosium holmium erbium thulium ytterbium lutetium hafnium tantalum tungsten rhenium osmium iridium platinum gold mercury thallium lead bismuth polonium astatine radon francium radium actinium thorium protactinium uranium neptunium plutonium americium curium berkelium californium einsteinium fermium mendelevium nobelium lawrencium rutherfordium dubnium seaborgium bohrium hassium meitnerium darmstadtium roentgenium copernicium nihonium flerovium moscovium livermorium tennessine oganesson'.split(' ');

export type Block = 's' | 'p' | 'd' | 'f';
export interface Cell {
  readonly z: number;
  readonly symbol: string;
  readonly name: string;
  readonly english: string;
  readonly period: number;
  /** Groupe de 1 à 18, ou null pour les lanthanides et actinides placés à part. */
  readonly group: number | null;
  readonly block: Block;
  /** Place dans la grille : lignes 1 à 7, puis 8 et 9 pour le bloc f. */
  readonly row: number;
  readonly column: number;
}

/** Dernier élément de chaque période : les gaz nobles. */
const NOBLE = [0, 2, 10, 18, 36, 54, 86, 118];

function cell(z: number): Cell {
  const period = NOBLE.findIndex((n) => z <= n);
  const start = NOBLE[period - 1];
  const length = NOBLE[period] - start;
  const rank = z - start;
  const base = { z, symbol: symbolOf(z), name: NAMES[z - 1], english: ENGLISH[z - 1], period };
  // Bloc f : de La à Yb et de Ac à No, avec Lu et Lr dans le groupe 3 (rapport provisoire de l'IUPAC, 2021).
  if (length === 32 && rank > 2 && rank <= 16) return { ...base, group: null, block: 'f', row: period + 2, column: rank };
  const group = rank <= 2 && !(z === 2) ? rank : 18 - (NOBLE[period] - z);
  const block: Block = z === 2 || group <= 2 ? 's' : group >= 13 ? 'p' : 'd';
  return { ...base, group, block, row: period, column: group };
}

export const PERIODIC: readonly Cell[] = Array.from({ length: ELEMENT_COUNT }, (_, i) => cell(i + 1));
