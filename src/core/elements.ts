// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Éléments : [symbole, masse atomique standard], indexés par Z - 1. */
const TABLE: ReadonlyArray<readonly [string, number]> = [["H",1.008], ["He",4.0026], ["Li",6.94], ["Be",9.0122], ["B",10.81], ["C",12.011], ["N",14.007], ["O",15.999], 
  ["F",18.998], ["Ne",20.18], ["Na",22.99], ["Mg",24.305], ["Al",26.982], ["Si",28.085], ["P",30.974], 
  ["S",32.06], ["Cl",35.45], ["Ar",39.95], ["K",39.098], ["Ca",40.078], ["Sc",44.956], ["Ti",47.867], 
  ["V",50.942], ["Cr",51.996], ["Mn",54.938], ["Fe",55.845], ["Co",58.933], ["Ni",58.693], ["Cu",63.546], 
  ["Zn",65.38], ["Ga",69.723], ["Ge",72.63], ["As",74.922], ["Se",78.971], ["Br",79.904], ["Kr",83.798], 
  ["Rb",85.468], ["Sr",87.62], ["Y",88.906], ["Zr",91.224], ["Nb",92.906], ["Mo",95.95], ["Tc",97], ["Ru",101.07], 
  ["Rh",102.91], ["Pd",106.42], ["Ag",107.87], ["Cd",112.41], ["In",114.82], ["Sn",118.71], ["Sb",121.76], 
  ["Te",127.6], ["I",126.9], ["Xe",131.29], ["Cs",132.91], ["Ba",137.33], ["La",138.91], ["Ce",140.12], 
  ["Pr",140.91], ["Nd",144.24], ["Pm",145], ["Sm",150.36], ["Eu",151.96], ["Gd",157.25], ["Tb",158.93], 
  ["Dy",162.5], ["Ho",164.93], ["Er",167.26], ["Tm",168.93], ["Yb",173.05], ["Lu",174.97], ["Hf",178.49], 
  ["Ta",180.95], ["W",183.84], ["Re",186.21], ["Os",190.23], ["Ir",192.22], ["Pt",195.08], ["Au",196.97], 
  ["Hg",200.59], ["Tl",204.38], ["Pb",207.2], ["Bi",208.98], ["Po",209], ["At",210], ["Rn",222], ["Fr",223], 
  ["Ra",226], ["Ac",227], ["Th",232.04], ["Pa",231.04], ["U",238.03], ["Np",237], ["Pu",244], ["Am",243], 
  ["Cm",247], ["Bk",247], ["Cf",251], ["Es",252], ["Fm",257], ["Md",258], ["No",259], ["Lr",262], ["Rf",267], 
  ["Db",268], ["Sg",269], ["Bh",270], ["Hs",269], ["Mt",278], ["Ds",281], ["Rg",282], ["Cn",285], ["Nh",286], 
  ["Fl",289], ["Mc",290], ["Lv",293], ["Ts",294], 
  ["Og",294]];

const Z_BY_SYMBOL = new Map<string, number>(TABLE.map(([s], i) => [s, i + 1]));

export const ELEMENT_COUNT = TABLE.length;

/** Numéro atomique, ou 0 si le symbole est inconnu. */
export function atomicNumber(symbol: string): number {
  return Z_BY_SYMBOL.get(symbol) ?? 0;
}

export function symbolOf(z: number): string {
  return TABLE[z - 1]?.[0] ?? '?';
}

export function isElement(symbol: string): boolean {
  return Z_BY_SYMBOL.has(symbol);
}

/** Masses exactes des isotopes usuels ; à défaut, le nombre de masse. */
const ISOTOPES: Readonly<Record<string, number>> = {
  '1H': 1.00783, '2H': 2.0141, '3H': 3.01605, '12C': 12, '13C': 13.00335, '14C': 14.00324,
  '14N': 14.00307, '15N': 15.00011, '16O': 15.99491, '17O': 16.99913, '18O': 17.99916,
  '35Cl': 34.96885, '37Cl': 36.9659, '79Br': 78.91834, '81Br': 80.91629,
};

export function atomicMass(symbol: string, isotope = 0): number {
  if (isotope > 0) return ISOTOPES[`${isotope}${symbol}`] ?? isotope;
  return TABLE[atomicNumber(symbol) - 1]?.[1] ?? 0;
}

/** Valences usuelles des atomes neutres, par ordre croissant. La deuxième période s'arrête à quatre paires : N neutre n'a jamais cinq liaisons. */
const VALENCES: Readonly<Record<string, readonly number[]>> = {
  H: [1], B: [3], C: [4], N: [3], O: [2], F: [1], Si: [4], P: [3, 5], S: [2, 4, 6], Cl: [1, 3, 5, 7],
  Ge: [4], As: [3, 5], Se: [2, 4, 6], Br: [1, 3, 5, 7], Sn: [2, 4], Sb: [3, 5], Te: [2, 4, 6], I: [1, 3, 5, 7],
};

/**
 * Valences possibles d'un atome chargé, ou null si l'élément n'a pas de valence
 * usuelle (métaux) : on ne lui ajoute alors jamais d'hydrogène implicite.
 */
export function allowedValences(symbol: string, charge: number): readonly number[] | null {
  const base = VALENCES[symbol];
  if (!base) return null;
  if (charge === 0) return base;
  let shift: number;
  switch (symbol) {
    case 'C': case 'Si': case 'Ge': case 'Sn': case 'H':
      shift = -Math.abs(charge);
      break;
    case 'B':
      shift = -charge;
      break;
    default:
      shift = charge;
  }
  // Au-delà de quatre paires (N²⁺, B²⁻), une charge de plus retire une liaison au lieu d'en ajouter une.
  const most = symbol === 'N' || symbol === 'O' || symbol === 'B' ? 4 : Infinity;
  return base.map((v) => (v + shift > most ? 2 * most - v - shift : v + shift)).filter((v) => v >= 0);
}
