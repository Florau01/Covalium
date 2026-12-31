// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Couples acide/base et leur pKa.
 * `exact` : mesuré dans l'eau vers 25 °C. Sinon la valeur est extrapolée ou transposée d'un autre solvant, à une ou deux unités près.
 * Chaque couple cite la table d'où vient sa valeur (`from`, voir `links.ts`).
 */
export type Origin = 'organic' | 'mineral';
/** Atome qui porte le H cédé ; X : halogène ou H lui-même. */
export type Carrier = 'O' | 'N' | 'C' | 'S' | 'X';
export interface Pair {
  readonly acid: string; readonly base: string; readonly pKa: number; readonly exact: boolean;
  /** Nom français, clé de traduction. */
  readonly name: string;
  /** Nom de la base quand elle s'emploie comme réactif. */
  readonly reagent?: string;
  readonly origin: Origin; readonly carrier: Carrier;
  readonly from: PkaSource;
  /** Polyacide dont ce couple est une étape : mêmes lettres pour toutes ses étapes. */
  readonly chain?: string;
}
export type PkaSource = 'evansPka' | 'williamsPka' | 'reuschPka' | 'openstaxPka' | 'bordwellPka' | 'edtaPka' | 'salicylicPka' | 'hydrolysis' | 'ironHydrolysis' | 'hepesPka' | 'dmapPka';
const P = (pKa: number, exact: 0 | 1, origin: Origin, carrier: Carrier, from: PkaSource, acid: string, base: string, name: string, reagent?: string, chain?: string): Pair => ({ acid, base, pKa, exact: exact === 1, name, origin, carrier, from, ...(reagent ? { reagent } : {}), ...(chain ? { chain } : {}) });
export const PAIRS: readonly Pair[] = [
  P(-14, 0, 'organic', 'O', 'evansPka', 'CF3SO3H', 'CF3SO3⁻', 'Acide triflique'),
  P(-10, 0, 'mineral', 'O', 'evansPka', 'HClO4', 'ClO4⁻', 'Acide perchlorique'),
  P(-10, 0, 'mineral', 'X', 'evansPka', 'HI', 'I⁻', 'Iodure d’hydrogène'),
  P(-9, 0, 'mineral', 'X', 'evansPka', 'HBr', 'Br⁻', 'Bromure d’hydrogène'),
  P(-8, 0, 'mineral', 'X', 'evansPka', 'HCl', 'Cl⁻', 'Chlorure d’hydrogène'),
  P(-7, 0, 'organic', 'O', 'evansPka', '(CH3)2C=OH⁺', '(CH3)2C=O', 'Cétone protonée'),
  P(-3.5, 0, 'organic', 'O', 'evansPka', '(C2H5)2OH⁺', '(C2H5)2O', 'Éther protoné'),
  P(-3, 0, 'mineral', 'O', 'evansPka', 'H2SO4', 'HSO4⁻', 'Acide sulfurique', undefined, 'H2SO4'),
  P(-2.6, 0, 'organic', 'O', 'evansPka', 'CH3SO3H', 'CH3SO3⁻', 'Acide méthanesulfonique'),
  P(-2.5, 0, 'organic', 'O', 'reuschPka', 'ArSO3H', 'ArSO3⁻', 'Acide arylsulfonique (APTS)'),
  P(-2, 0, 'organic', 'O', 'evansPka', 'C2H5OH2⁺', 'C2H5OH', 'Alcool protoné'),
  P(-1.7, 0, 'mineral', 'O', 'evansPka', 'H3O⁺', 'H2O', 'Ion oxonium', undefined, 'H2O'),
  P(-1.3, 0, 'mineral', 'O', 'evansPka', 'HNO3', 'NO3⁻', 'Acide nitrique'),
  P(0, 0, 'organic', 'O', 'reuschPka', 'CF3COOH', 'CF3COO⁻', 'Acide trifluoroéthanoïque (TFA)'),
  P(0.3, 0, 'organic', 'O', 'reuschPka', '(O2N)3C6H2OH', '(O2N)3C6H2O⁻', 'Acide picrique'),
  P(0.65, 1, 'organic', 'O', 'williamsPka', 'Cl3CCOOH', 'Cl3CCOO⁻', 'Acide trichloroéthanoïque'),
  P(1.23, 1, 'organic', 'O', 'williamsPka', 'H2C2O4', 'HC2O4⁻', 'Acide oxalique', undefined, 'H2C2O4'),
  P(1.29, 1, 'organic', 'O', 'williamsPka', 'Cl2CHCOOH', 'Cl2CHCOO⁻', 'Acide dichloroéthanoïque'),
  P(1.9, 1, 'mineral', 'O', 'evansPka', 'H2SO3', 'HSO3⁻', 'Acide sulfureux', undefined, 'H2SO3'),
  P(1.99, 1, 'mineral', 'O', 'williamsPka', 'HSO4⁻', 'SO4²⁻', 'Ion hydrogénosulfate', undefined, 'H2SO4'),
  P(2, 1, 'organic', 'O', 'edtaPka', 'H4Y', 'H3Y⁻', 'EDTA (H4Y), première acidité', undefined, 'EDTA'),
  P(2.12, 1, 'mineral', 'O', 'williamsPka', 'H3PO4', 'H2PO4⁻', 'Acide phosphorique', undefined, 'H3PO4'),
  P(2.19, 1, 'mineral', 'O', 'ironHydrolysis', '[Fe(H2O)6]³⁺', '[Fe(H2O)5OH]²⁺', 'Ion fer(III) hydraté'),
  P(2.34, 1, 'organic', 'O', 'williamsPka', '⁺H3NCH2COOH', '⁺H3NCH2COO⁻', 'Glycine, fonction acide', undefined, 'glycine'),
  P(2.7, 1, 'organic', 'O', 'edtaPka', 'H3Y⁻', 'H2Y²⁻', 'EDTA, deuxième acidité', undefined, 'EDTA'),
  P(2.83, 1, 'organic', 'O', 'williamsPka', 'CH2(COOH)2', 'HOOCCH2COO⁻', 'Acide malonique', undefined, 'malonique'),
  P(2.86, 1, 'organic', 'O', 'williamsPka', 'ClCH2COOH', 'ClCH2COO⁻', 'Acide chloroéthanoïque'),
  P(2.95, 1, 'organic', 'O', 'williamsPka', 'C6H4(COOH)2', 'HOOCC6H4COO⁻', 'Acide phtalique', undefined, 'phtalique'),
  P(2.97, 1, 'organic', 'O', 'salicylicPka', 'HOC6H4COOH', 'HOC6H4COO⁻', 'Acide salicylique'),
  P(2.99, 1, 'organic', 'O', 'williamsPka', 'HOOC(CHOH)2COOH', 'HOOC(CHOH)2COO⁻', 'Acide tartrique', undefined, 'tartrique'),
  P(3.13, 1, 'organic', 'O', 'reuschPka', 'H3C6H5O7', 'H2C6H5O7⁻', 'Acide citrique', undefined, 'citrique'),
  P(3.17, 1, 'mineral', 'X', 'evansPka', 'HF', 'F⁻', 'Fluorure d’hydrogène'),
  P(3.29, 1, 'mineral', 'O', 'evansPka', 'HNO2', 'NO2⁻', 'Acide nitreux'),
  P(3.75, 1, 'organic', 'O', 'reuschPka', 'HCOOH', 'HCOO⁻', 'Acide méthanoïque'),
  P(3.86, 1, 'organic', 'O', 'williamsPka', 'CH3CHOHCOOH', 'CH3CHOHCOO⁻', 'Acide lactique'),
  P(4.17, 1, 'organic', 'O', 'reuschPka', 'C6H8O6', 'C6H7O6⁻', 'Acide ascorbique (vitamine C)', undefined, 'ascorbique'),
  P(4.19, 1, 'organic', 'O', 'williamsPka', 'HC2O4⁻', 'C2O4²⁻', 'Ion hydrogénooxalate', undefined, 'H2C2O4'),
  P(4.19, 1, 'organic', 'O', 'williamsPka', 'HOOCCH2CH2COOH', 'HOOCCH2CH2COO⁻', 'Acide succinique', undefined, 'succinique'),
  P(4.2, 1, 'organic', 'O', 'williamsPka', 'C6H5COOH', 'C6H5COO⁻', 'Acide benzoïque'),
  P(4.4, 1, 'organic', 'O', 'williamsPka', 'HOOC(CHOH)2COO⁻', '⁻OOC(CHOH)2COO⁻', 'Ion hydrogénotartrate', undefined, 'tartrique'),
  P(4.6, 1, 'organic', 'N', 'williamsPka', 'C6H5NH3⁺', 'C6H5NH2', 'Ion anilinium', 'aniline'),
  P(4.72, 1, 'mineral', 'N', 'evansPka', 'HN3', 'N3⁻', 'Acide azothydrique', 'NaN3'),
  P(4.76, 1, 'organic', 'O', 'williamsPka', 'CH3COOH', 'CH3COO⁻', 'Acide éthanoïque'),
  P(4.76, 1, 'organic', 'O', 'reuschPka', 'H2C6H5O7⁻', 'HC6H5O7²⁻', 'Ion dihydrogénocitrate', undefined, 'citrique'),
  P(4.98, 1, 'mineral', 'O', 'hydrolysis', '[Al(H2O)6]³⁺', '[Al(H2O)5OH]²⁺', 'Ion aluminium hydraté'),
  P(5.17, 1, 'organic', 'N', 'williamsPka', 'C5H5NH⁺', 'C5H5N', 'Ion pyridinium', 'pyridine'),
  P(5.41, 1, 'organic', 'O', 'williamsPka', 'HOOCC6H4COO⁻', '⁻OOCC6H4COO⁻', 'Ion hydrogénophtalate', undefined, 'phtalique'),
  P(5.48, 1, 'organic', 'O', 'williamsPka', 'HOOCCH2CH2COO⁻', '⁻OOCCH2CH2COO⁻', 'Ion hydrogénosuccinate', undefined, 'succinique'),
  P(5.69, 1, 'organic', 'O', 'williamsPka', 'HOOCCH2COO⁻', '⁻OOCCH2COO⁻', 'Ion hydrogénomalonate', undefined, 'malonique'),
  P(5.97, 1, 'mineral', 'N', 'williamsPka', 'NH3OH⁺', 'NH2OH', 'Ion hydroxylammonium', 'hydroxylamine'),
  P(6.16, 1, 'organic', 'N', 'edtaPka', 'H2Y²⁻', 'HY³⁻', 'EDTA, troisième acidité', undefined, 'EDTA'),
  P(6.35, 1, 'mineral', 'O', 'williamsPka', 'H2CO3', 'HCO3⁻', 'Acide carbonique', 'NaHCO3', 'H2CO3'),
  P(6.4, 1, 'organic', 'O', 'reuschPka', 'HC6H5O7²⁻', 'C6H5O7³⁻', 'Ion hydrogénocitrate', undefined, 'citrique'),
  P(6.6, 1, 'organic', 'S', 'reuschPka', 'C6H5SH', 'C6H5S⁻', 'Thiophénol'),
  P(6.77, 1, 'organic', 'N', 'williamsPka', '(CH3)2C5H3NH⁺', '(CH3)2C5H3N', 'Ion 2,6-lutidinium', '2,6-lutidine'),
  P(6.95, 1, 'organic', 'N', 'williamsPka', 'C3H4N2H⁺', 'C3H4N2', 'Ion imidazolium', 'imidazole'),
  P(7, 1, 'mineral', 'S', 'williamsPka', 'H2S', 'HS⁻', 'Sulfure d’hydrogène'),
  P(7.14, 1, 'organic', 'O', 'williamsPka', 'O2NC6H4OH', 'O2NC6H4O⁻', 'para-Nitrophénol'),
  P(7.21, 1, 'mineral', 'O', 'williamsPka', 'H2PO4⁻', 'HPO4²⁻', 'Ion dihydrogénophosphate', undefined, 'H3PO4'),
  P(7.21, 1, 'mineral', 'O', 'evansPka', 'HSO3⁻', 'SO3²⁻', 'Ion hydrogénosulfite', undefined, 'H2SO3'),
  P(7.5, 1, 'organic', 'N', 'hepesPka', 'HEPES-H⁺', 'HEPES', 'HEPES (tampon)'),
  P(7.53, 1, 'mineral', 'O', 'williamsPka', 'HClO', 'ClO⁻', 'Acide hypochloreux'),
  P(8.07, 1, 'mineral', 'N', 'williamsPka', 'N2H5⁺', 'N2H4', 'Ion hydrazinium', 'hydrazine'),
  P(8.1, 1, 'organic', 'N', 'williamsPka', '(HOCH2)3CNH3⁺', '(HOCH2)3CNH2', 'TRIS protoné (tampon)'),
  P(8.2, 1, 'organic', 'O', 'evansPka', 'CH3COOOH', 'CH3COOO⁻', 'Acide peracétique'),
  P(8.3, 1, 'organic', 'N', 'williamsPka', 'C6H4(CO)2NH', 'C6H4(CO)2N⁻', 'Phtalimide'),
  P(8.36, 1, 'organic', 'N', 'williamsPka', 'C4H8ONH2⁺', 'C4H8ONH', 'Ion morpholinium', 'morpholine'),
  P(8.8, 1, 'organic', 'N', 'williamsPka', 'DABCO-H⁺', 'DABCO', 'DABCO protoné', 'DABCO'),
  P(8.95, 1, 'organic', 'C', 'williamsPka', '(CH3CO)2CH2', '(CH3CO)2CH⁻', 'Pentane-2,4-dione (β-dicétone)'),
  P(9.2, 1, 'mineral', 'C', 'reuschPka', 'HCN', 'CN⁻', 'Cyanure d’hydrogène', 'NaCN'),
  P(9.23, 1, 'mineral', 'O', 'williamsPka', 'B(OH)3·H2O', 'B(OH)4⁻', 'Acide borique'),
  P(9.24, 1, 'mineral', 'N', 'evansPka', 'NH4⁺', 'NH3', 'Ion ammonium', 'ammoniac'),
  P(9.6, 1, 'organic', 'N', 'reuschPka', '(CH2CO)2NH', '(CH2CO)2N⁻', 'Succinimide'),
  P(9.6, 1, 'organic', 'N', 'dmapPka', 'DMAP-H⁺', 'DMAP', 'DMAP protonée', 'DMAP'),
  P(9.6, 1, 'organic', 'N', 'williamsPka', '⁺H3NCH2COO⁻', 'H2NCH2COO⁻', 'Glycine, fonction ammonium', undefined, 'glycine'),
  P(9.76, 1, 'organic', 'N', 'williamsPka', '(CH3)3NH⁺', '(CH3)3N', 'Ion triméthylammonium', 'triméthylamine'),
  P(9.95, 1, 'organic', 'O', 'williamsPka', 'C6H5OH', 'C6H5O⁻', 'Phénol'),
  P(10.1, 1, 'organic', 'N', 'reuschPka', 'C6H5SO2NH2', 'C6H5SO2NH⁻', 'Benzènesulfonamide'),
  P(10.19, 1, 'organic', 'O', 'williamsPka', 'CH3C6H4OH', 'CH3C6H4O⁻', 'para-Crésol'),
  P(10.2, 1, 'organic', 'C', 'reuschPka', 'CH3NO2', '⁻CH2NO2', 'Nitrométhane'),
  P(10.26, 1, 'organic', 'N', 'edtaPka', 'HY³⁻', 'Y⁴⁻', 'EDTA, quatrième acidité', undefined, 'EDTA'),
  P(10.33, 1, 'mineral', 'O', 'williamsPka', 'HCO3⁻', 'CO3²⁻', 'Ion hydrogénocarbonate', 'K2CO3', 'H2CO3'),
  P(10.6, 1, 'organic', 'S', 'reuschPka', 'C2H5SH', 'C2H5S⁻', 'Éthanethiol'),
  P(10.62, 1, 'organic', 'N', 'williamsPka', 'CH3NH3⁺', 'CH3NH2', 'Ion méthylammonium', 'méthylamine'),
  P(10.65, 1, 'organic', 'N', 'williamsPka', '(C2H5)3NH⁺', '(C2H5)3N', 'Ion triéthylammonium', 'triéthylamine'),
  P(10.68, 1, 'organic', 'C', 'williamsPka', 'CH3COCH2COOC2H5', 'CH3COCH⁻COOC2H5', 'Acétylacétate d’éthyle (β-cétoester)'),
  P(10.98, 1, 'organic', 'N', 'williamsPka', '(C2H5)2NH2⁺', '(C2H5)2NH', 'Ion diéthylammonium', 'diéthylamine'),
  P(11, 1, 'organic', 'C', 'reuschPka', 'CH2(CN)2', '⁻CH(CN)2', 'Malononitrile'),
  P(11.22, 1, 'organic', 'N', 'williamsPka', 'C5H10NH2⁺', 'C5H10NH', 'Ion pipéridinium', 'pipéridine'),
  P(11.27, 1, 'organic', 'N', 'williamsPka', 'C4H8NH2⁺', 'C4H8NH', 'Ion pyrrolidinium', 'pyrrolidine'),
  P(11.6, 1, 'mineral', 'O', 'evansPka', 'H2O2', 'HO2⁻', 'Peroxyde d’hydrogène'),
  P(11.6, 1, 'organic', 'O', 'reuschPka', 'C6H7O6⁻', 'C6H6O6²⁻', 'Ion ascorbate', undefined, 'ascorbique'),
  P(12, 0, 'organic', 'N', 'evansPka', 'DBU-H⁺', 'DBU', 'DBU protonée', 'DBU'),
  P(12.32, 1, 'mineral', 'O', 'williamsPka', 'HPO4²⁻', 'PO4³⁻', 'Ion hydrogénophosphate', 'K3PO4', 'H3PO4'),
  P(12.4, 1, 'organic', 'O', 'reuschPka', 'CF3CH2OH', 'CF3CH2O⁻', 'Trifluoroéthanol'),
  P(13.3, 1, 'organic', 'C', 'williamsPka', 'CH2(COOC2H5)2', '⁻CH(COOC2H5)2', 'Malonate de diéthyle'),
  P(13.7, 1, 'organic', 'N', 'williamsPka', 'C(NH2)3⁺', 'HN=C(NH2)2', 'Ion guanidinium', 'guanidine'),
  P(15, 0, 'organic', 'C', 'evansPka', 'C5H6', 'C5H5⁻', 'Cyclopentadiène'),
  P(15.1, 0, 'organic', 'N', 'evansPka', 'CH3CONH2', 'CH3CONH⁻', 'Amide (N–H)'),
  P(15.5, 0, 'organic', 'O', 'evansPka', 'CH3OH', 'CH3O⁻', 'Méthanol', 'CH3ONa'),
  P(15.5, 0, 'organic', 'C', 'reuschPka', 'CHCl3', 'CCl3⁻', 'Chloroforme'),
  P(15.7, 0, 'mineral', 'O', 'evansPka', 'H2O', 'HO⁻', 'Eau', 'NaOH, KOH', 'H2O'),
  P(16, 0, 'organic', 'O', 'reuschPka', 'C2H5OH', 'C2H5O⁻', 'Éthanol', 'C2H5ONa'),
  P(17, 0, 'organic', 'O', 'evansPka', '(CH3)3COH', '(CH3)3CO⁻', 'tert-Butanol', 'tBuOK'),
  P(17, 0, 'organic', 'C', 'reuschPka', 'CH3CHO', '⁻CH2CHO', 'Aldéhyde (H en α)'),
  P(19.3, 0, 'organic', 'C', 'openstaxPka', 'CH3COCH3', '⁻CH2COCH3', 'Cétone (H en α)'),
  P(22.6, 0, 'organic', 'C', 'bordwellPka', 'C13H10', 'C13H9⁻', 'Fluorène'),
  P(24.5, 0, 'organic', 'C', 'evansPka', 'CH3COOC2H5', '⁻CH2COOC2H5', 'Ester (H en α)'),
  P(25, 0, 'organic', 'C', 'reuschPka', 'HC≡CH', 'HC≡C⁻', 'Alcyne vrai'),
  P(25, 0, 'organic', 'C', 'reuschPka', 'CH3CN', '⁻CH2CN', 'Nitrile (H en α)'),
  P(30, 0, 'organic', 'N', 'reuschPka', '[(CH3)3Si]2NH', '[(CH3)3Si]2N⁻', 'Hexaméthyldisilazane', 'LiHMDS, NaHMDS'),
  P(30, 0, 'organic', 'C', 'openstaxPka', 'CH3CON(CH3)2', '⁻CH2CON(CH3)2', 'Amide tertiaire (H en α)'),
  P(31, 0, 'organic', 'C', 'reuschPka', 'C4H8S2', 'C4H7S2⁻', '1,3-Dithiane'),
  P(31.5, 0, 'organic', 'C', 'reuschPka', '(C6H5)3CH', '(C6H5)3C⁻', 'Triphénylméthane'),
  P(35, 0, 'organic', 'C', 'bordwellPka', 'CH3SOCH3', '⁻CH2SOCH3', 'DMSO'),
  P(36, 0, 'mineral', 'X', 'evansPka', 'H2', 'H⁻', 'Dihydrogène', 'NaH, KH'),
  P(36, 0, 'organic', 'N', 'evansPka', '[(CH3)2CH]2NH', '[(CH3)2CH]2N⁻', 'Diisopropylamine', 'LDA'),
  P(38, 0, 'mineral', 'N', 'evansPka', 'NH3', 'NH2⁻', 'Ammoniac', 'NaNH2'),
  P(41, 0, 'organic', 'C', 'evansPka', 'C6H5CH3', 'C6H5CH2⁻', 'Toluène (H benzylique)'),
  P(43, 0, 'organic', 'C', 'evansPka', 'C6H6', 'C6H5⁻', 'Benzène', 'PhLi, PhMgBr'),
  P(48, 0, 'organic', 'C', 'evansPka', 'CH4', 'CH3⁻', 'Méthane', 'CH3Li, CH3MgBr'),
  P(50, 0, 'organic', 'C', 'evansPka', 'C4H10', 'C4H9⁻', 'Butane', 'n-BuLi'),
  P(53, 0, 'organic', 'C', 'evansPka', '(CH3)3CH', '(CH3)3C⁻', '2-Méthylpropane', 't-BuLi'),
];

/** Toutes les acidités du même composé, de la plus forte à la plus faible ; vide s'il n'en a qu'une. */
export const stepsOf = (p: Pair): readonly Pair[] => (p.chain ? PAIRS.filter((q) => q.chain === p.chain) : []);

export type Reach = 'complete' | 'forward' | 'balanced' | 'backward' | 'none';
/** Réaction acide 1 + base 2 → base 1 + acide 2. Écart d'au moins 4 : on la considère comme totale. */
export function acidBase(acid: Pair, base: Pair): { readonly gap: number; readonly reach: Reach; readonly rough: boolean } {
  const gap = Math.round((base.pKa - acid.pKa) * 100) / 100;
  return { gap, reach: gap >= 4 ? 'complete' : gap > 0.5 ? 'forward' : gap >= -0.5 ? 'balanced' : gap > -4 ? 'backward' : 'none', rough: !acid.exact || !base.exact };
}
/** Part d'acide déprotoné à l'équilibre, partant de quantités égales d'acide et de base. */
export const deprotonated = (gap: number): number => { const r = 10 ** (gap / 2); return r / (1 + r); };
