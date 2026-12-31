// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Oxydants et réducteurs usuels : ce qu'ils font de chaque fonction. Le détail des conditions compte autant que le réactif. */
export const FUNCTIONS = {
  primary: ['RCH2OH', 'Alcool primaire'], secondary: ['R2CHOH', 'Alcool secondaire'], aldehyde: ['RCHO', 'Aldéhyde'], ketone: ['RCOR', 'Cétone'], acid: ['RCOOH', 'Acide carboxylique'],
  ester: ['RCOOR', 'Ester'], chloride: ['RCOCl', 'Chlorure d’acyle'], amide: ['RCONR2', 'Amide'], weinreb: ['RCON(CH3)OCH3', 'Amide de Weinreb'], nitrile: ['RCN', 'Nitrile'],
  amine: ['RCH2NR2', 'Amine'], alkene: ['RCH=CHR', 'Alcène'], alkyne: ['RC≡CR', 'Alcyne'], alkane: ['RCH2CH2R', 'Alcane'], cis: ['RCH=CHR (Z)', 'Alcène Z'], trans: ['RCH=CHR (E)', 'Alcène E'], borane: ['RCH2CHRBH2', 'Organoborane'],
} as const satisfies Record<string, readonly [string, string]>;
export type Fn = keyof typeof FUNCTIONS;
/** `slow` : lent ou partiel ; `cold` : à −78 °C avec un seul équivalent. */
export type Mode = 'yes' | 'slow' | 'cold';
export interface Agent {
  readonly key: string; readonly name: string; readonly kind: 'oxidant' | 'reductant';
  readonly conditions: string; readonly note?: string;
  readonly does: Partial<Record<Fn, readonly [Fn, Mode] | readonly [Fn, Mode, Fn]>>;
  /** Mécanisme du catalogue à ouvrir, selon la fonction de départ. */
  readonly shows?: Partial<Record<Fn, string>>;
}
export const AGENTS: readonly Agent[] = [
  { key: 'kmno4', name: 'KMnO4, H2SO4', kind: 'oxidant', conditions: 'eau, milieu acide', note: 'Coupe aussi les doubles liaisons à chaud.', does: { primary: ['acid', 'yes'], secondary: ['ketone', 'yes'], aldehyde: ['acid', 'yes'] } },
  { key: 'jones', name: 'K2Cr2O7 ou CrO3, H2SO4', kind: 'oxidant', conditions: 'eau, propanone (Jones)', note: 'Le chrome(VI) est cancérogène.', does: { primary: ['acid', 'yes'], secondary: ['ketone', 'yes'], aldehyde: ['acid', 'yes'] }, shows: { secondary: 'Oxydation d’un alcool par le chrome(VI)', aldehyde: 'Suroxydation d’un aldéhyde en acide' } },
  { key: 'pcc', name: 'PCC', kind: 'oxidant', conditions: 'CH2Cl2 anhydre', note: 'Sans eau, l’aldéhyde ne s’hydrate pas : pas de suroxydation. Le chrome(VI) est cancérogène.', does: { primary: ['aldehyde', 'yes'], secondary: ['ketone', 'yes'] }, shows: { secondary: 'Oxydation d’un alcool par le chrome(VI)' } },
  { key: 'tpap', name: 'TPAP cat., NMO', kind: 'oxidant', conditions: 'CH2Cl2, tamis moléculaire', note: 'Oxydation de Ley-Griffith : le ruthénium est catalytique.', does: { primary: ['aldehyde', 'yes'], secondary: ['ketone', 'yes'] }, shows: { primary: 'Oxydation de Ley-Griffith (schéma simplifié)', secondary: 'Oxydation de Ley-Griffith (schéma simplifié)' } },
  { key: 'dmp', name: 'Periodinane de Dess-Martin', kind: 'oxidant', conditions: 'CH2Cl2, 0 °C puis TA', note: 'Sans métal, conditions douces.', does: { primary: ['aldehyde', 'yes'], secondary: ['ketone', 'yes'] }, shows: { primary: 'Oxydation de Dess-Martin', secondary: 'Oxydation de Dess-Martin' } },
  { key: 'swern', name: 'DMSO, (COCl)2, NEt3', kind: 'oxidant', conditions: 'CH2Cl2, −78 °C puis TA', note: 'Oxydation de Swern : dégage CO et du sulfure de diméthyle, sous hotte.', does: { primary: ['aldehyde', 'yes'], secondary: ['ketone', 'yes'] }, shows: { primary: 'Oxydation de Swern', secondary: 'Oxydation de Swern' } },
  { key: 'nabh4', name: 'NaBH4', kind: 'reductant', conditions: 'méthanol, 0 °C', note: 'Doux et chimiosélectif : laisse les acides, esters, amides et nitriles.', does: { aldehyde: ['primary', 'yes'], ketone: ['secondary', 'yes'], chloride: ['primary', 'yes'] }, shows: { ketone: 'Réduction par le borohydrure', aldehyde: 'Réduction par le borohydrure' } },
  { key: 'lialh4', name: 'LiAlH4', kind: 'reductant', conditions: 'THF ou Et2O anhydre, puis H3O⁺', note: 'Réagit violemment avec l’eau et les alcools.', does: { aldehyde: ['primary', 'yes'], ketone: ['secondary', 'yes'], acid: ['primary', 'yes'], ester: ['primary', 'yes'], chloride: ['primary', 'yes'], amide: ['amine', 'yes'], nitrile: ['amine', 'yes'], weinreb: ['aldehyde', 'yes'] }, shows: { ester: 'Réduction d’un ester par LiAlH4', amide: 'Réduction d’un amide en amine', weinreb: 'Amide de Weinreb et LiAlH4' } },
  { key: 'bh3', name: 'BH3', kind: 'reductant', conditions: 'THF', note: 'Préfère les carbonyles riches en électrons : acide avant ester.', does: { aldehyde: ['primary', 'yes'], ketone: ['secondary', 'yes'], acid: ['primary', 'yes'], ester: ['primary', 'slow'], amide: ['amine', 'yes'], nitrile: ['amine', 'yes'], alkene: ['borane', 'yes'] }, shows: { acid: 'Acide carboxylique et BH3', alkene: 'Hydroboration-oxydation' } },
  { key: 'dibal', name: 'DIBAL-H', kind: 'reductant', conditions: 'CH2Cl2 ou toluène, puis H3O⁺', note: 'À −78 °C avec un équivalent, un ester s’arrête à l’aldéhyde ; en excès, il va jusqu’à l’alcool.', does: { aldehyde: ['primary', 'yes'], ketone: ['secondary', 'yes'], acid: ['primary', 'yes'], ester: ['aldehyde', 'cold', 'primary'], chloride: ['primary', 'yes'], amide: ['amine', 'yes'], nitrile: ['aldehyde', 'cold'], weinreb: ['aldehyde', 'yes'] }, shows: { ester: 'Ester et DIBAL-H', nitrile: 'Nitrile et DIBAL-H' } },
  { key: 'tritox', name: 'LiAlH(OtBu)3', kind: 'reductant', conditions: 'THF, −78 °C', note: 'Encombré : s’arrête à l’aldéhyde.', does: { aldehyde: ['primary', 'slow'], ketone: ['secondary', 'slow'], chloride: ['aldehyde', 'cold'] } },
  { key: 'h2', name: 'H2, Pd/C', kind: 'reductant', conditions: 'éthanol, pression ordinaire', note: 'Les C=O ne réagissent que lentement.', does: { alkene: ['alkane', 'yes'], alkyne: ['alkane', 'yes'], nitrile: ['amine', 'slow'], aldehyde: ['primary', 'slow'], ketone: ['secondary', 'slow'] } },
  { key: 'lindlar', name: 'H2, Pd de Lindlar', kind: 'reductant', conditions: 'quinoléine', note: 'Catalyseur empoisonné : addition syn, on s’arrête à l’alcène Z.', does: { alkyne: ['cis', 'yes'] } },
  { key: 'birch', name: 'Na, NH3 liquide', kind: 'reductant', conditions: '−78 °C', note: 'Transferts d’un électron : alcène E.', does: { alkyne: ['trans', 'yes'] } },
];
/** Réactifs qui mènent d'une fonction à une autre. */
export const routes = (from: Fn, to: Fn): { readonly agent: Agent; readonly mode: Mode }[] => AGENTS.flatMap((agent) => {
  const d = agent.does[from];
  if (!d) return [];
  // Le second produit d'un même réactif demande un excès, sans refroidir.
  return d[0] === to ? [{ agent, mode: d[1] }] : d[2] === to ? [{ agent, mode: 'yes' as const }] : [];
});
export const reachable = (from: Fn): Fn[] => [...new Set(AGENTS.flatMap((a) => { const d = a.does[from]; return d ? [d[0], ...(d[2] ? [d[2]] : [])] : []; }))];
