// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import brand from '../../marque/marque.json';
import type { Cell } from '../core/periodic';
import { lang } from './i18n';

/**
 * Seul fichier du code qui contient des adresses extérieures. Elles ne servent qu'à des liens suivis d'un clic :
 * l'application elle-même ne contacte aucun site, et sa politique de sécurité l'interdit.
 */
const FR_TITLES: Readonly<Record<string, string>> = { mercure: 'Mercure_(chimie)', tantale: 'Tantale_(chimie)' };
export const wikipedia = (c: Cell): string => (lang.value === 'fr'
  ? `https://fr.wikipedia.org/wiki/${encodeURI(FR_TITLES[c.name] ?? c.name[0].toUpperCase() + c.name.slice(1))}`
  : `https://en.wikipedia.org/wiki/${c.z === 80 ? 'Mercury_(element)' : c.english[0].toUpperCase() + c.english.slice(1)}`);
const EN_WIKI = 'https://en.wikipedia.org/wiki/';
export const SOURCES = {
  aValues: ['valeurs A, table Cengage', 'https://cxp.cengage.com/contentservice/assets/owms01h/references/chemtables/org_chem/StrainEnergyTable.html'], aValuesMsu: ['W. Reusch, MSU', 'https://www2.chemistry.msu.edu/faculty/reusch/OrgPage/confengy.htm'],
  mendeleev: ['mendeleev', 'https://mendeleev.readthedocs.io/'], pymatgen: ['pymatgen', 'https://pymatgen.org/'], ciaaw: ['CIAAW', 'https://www.ciaaw.org/atomic-weights.htm'],
  asd: ['NIST ASD', 'https://physics.nist.gov/asd'], handbook: ['NIST Handbook', 'https://physics.nist.gov/PhysRefData/Handbook/'], cordero: ['Cordero 2008', 'https://doi.org/10.1039/b801115j'],
  ox: ['Wikipedia : degrés d’oxydation', `${EN_WIKI}Oxidation_state`], redox: ['Wikipedia : potentiels', `${EN_WIKI}Standard_electrode_potential_(data_page)`], price: ['Wikipedia : prix', `${EN_WIKI}Prices_of_chemical_elements`],
  supra: ['Wikipedia : supraconducteurs', `${EN_WIKI}List_of_superconductors`], abundance: ['Wikipedia : abondances (CRC, Anders et Grevesse)', `${EN_WIKI}Abundances_of_the_elements_(data_page)`], body: ['Wikipedia : corps humain', `${EN_WIKI}Composition_of_the_human_body`],
  discovery: ['Wikipedia : découvertes', `${EN_WIKI}Discovery_of_chemical_elements`], nubase: ['NUBASE2020', 'https://doi.org/10.1088/1674-1137/abddae'], iaea: ['IAEA', 'https://www-nds.iaea.org/relnsd/vcharthtml/VChartHTML.html'],
  clp: ['Règlement CLP, 1er juillet 2026', 'https://eur-lex.europa.eu/eli/reg/2008/1272/2026-07-01'], cod: ['COD', 'https://www.crystallography.net/cod/'], aflow: ['AFLOW', 'https://aflow.org/prototype-encyclopedia/'],
  evansPka: ['Table d’Evans et Ripin', 'https://warwick.ac.uk/fac/sci/chemistry/research/clark/clarkgroup/groupmeetings2010/common_pkas.pdf'], williamsPka: ['Compilation de R. Williams', 'https://warwick.ac.uk/fac/sci/chemistry/research/clark/clarkgroup/groupmeetings2010/pkas.pdf'],
  reuschPka: ['Table de W. Reusch, MSU', 'https://www2.chemistry.msu.edu/faculty/reusch/virttxtjmL/acidity2.htm'], bordwellPka: ['Tables de Reich et Bordwell (DMSO)', 'https://organicchemistrydata.org/hansreich/resources/pka/'],
  openstaxPka: ['OpenStax', 'https://openstax.org/books/organic-chemistry/pages/22-5-acidity-of-alpha-hydrogen-atoms-enolate-ion-formation'], edtaPka: ['Wikipedia : EDTA', `${EN_WIKI}Ethylenediaminetetraacetic_acid`],
  salicylicPka: ['Wikipedia : acide salicylique', `${EN_WIKI}Salicylic_acid`], dmapPka: ['Wikipedia : DMAP', `${EN_WIKI}4-Dimethylaminopyridine`], hydrolysis: ['Wikipedia : constantes d’hydrolyse', `${EN_WIKI}Hydrolysis_constant`],
  ironHydrolysis: ['Environ. Sci. Technol. 2007, 41, 6117', 'https://doi.org/10.1021/es070174h'], hepesPka: ['Beilstein J. Org. Chem. 2010, 6, 31', 'https://doi.org/10.3762/bjoc.6.31'],
  areneGroups: ['W. Reusch, MSU : benzènes substitués', 'https://www2.chemistry.msu.edu/faculty/reusch/VirtTxtJml/benzrx1.htm'], areneRates: ['LibreTexts : vitesses de nitration', 'https://chem.libretexts.org/Courses/SUNY_Potsdam/Book%3A_Organic_Chemistry_II_(Walker)/14%3A_Electrophilic_Aromatic_Substitution_(EAS)/14.03%3A_Substituent_Effects'],
  oxoStyrene: ['Dalton Trans. 2013, 42, 137', 'https://doi.org/10.1039/c2dt31738a'], heckRoutes: ['Dalton Trans. 2011, 40, 11308', 'https://doi.org/10.1039/c1dt10558b'], heckSites: ['PMC 4522933', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4522933'], heckBranched: ['Chem. Commun. 2015, 51', 'https://doi.org/10.1039/c5cc05312a'],
  groupNames: ['Wikipedia : noms de familles d’après l’IUPAC', `${EN_WIKI}Names_for_sets_of_chemical_elements`], waterPlane: ['iOpenShell : les deux repères de l’eau', 'https://iopenshell.usc.edu/resources/howto/symmetry/'],
  project: [`github.com/${brand.repo}`, `https://github.com/${brand.repo}`], gpl: ['GNU GPL v3', 'https://www.gnu.org/licenses/gpl-3.0.html'],
  field: ['Krishnamurthy et Schaap, J. Chem. Educ. 1969, 46, 799', 'https://doi.org/10.1021/ed046p799'], levich: ['IUPAC, équation de Levich', 'https://doi.org/10.1351/goldbook.09140'],
  electrodes: ['Wikipedia : électrodes de référence', `${EN_WIKI}Reference_electrode`], ions: ['Wikipedia : conductivités ioniques', `${EN_WIKI}Conductivity_(electrolytic)`],
  spectro: ['C. Schaller, CSB/SJU', 'https://employees.csbsju.edu/cschaller/reactivity/coordchem/coordchem%20spectrochem.htm'], piLigands: ['LibreTexts', 'https://chem.libretexts.org/Bookshelves/Inorganic_Chemistry/Inorganic_Chemistry_(LibreTexts)/10:_Coordination_Chemistry_II_-_Bonding/10.04:_Angular_Overlap/10.4.04:_The_Spectrochemical_Series'],
  tolman: ['Tolman, Chem. Rev. 1977, 77, 313', 'https://doi.org/10.1021/cr60307a002'],
  ecb: ['BCE', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'],
} as const satisfies Record<string, readonly [string, string]>;
export type Source = keyof typeof SOURCES;

export const pubchemCompound = (cid: number): string => `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`;
export const pubchemElement = (c: Cell): string => `https://pubchem.ncbi.nlm.nih.gov/element/${c.z}`;
export const rsc = (c: Cell): string => `https://periodic-table.rsc.org/element/${c.z}/${c.english}`;
export const WOLFRAM = ['Wolfram', 'https://periodictable.com/Properties/A/MagneticType.html'] as const;
/** Fiche d'une structure cristalline, d'après sa référence : COD 9008536, AFLOW…, doi:… */
export function crystalSource(src: string): readonly (readonly [string, string])[] {
  if (/^COD \d+$/.test(src)) return [[src, `${SOURCES.cod[1]}${src.slice(4)}.html`]];
  if (src.startsWith('AFLOW')) return [SOURCES.aflow];
  return src.startsWith('doi:') ? [['Pauling 1970', `https://doi.org/${src.slice(4)}`]] : [];
}
