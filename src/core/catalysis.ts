// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { count, type Count, type OrgComplex } from './electrons';

/** Dessin d'un complexe : places [arrière gauche, arrière droite, avant droite, avant gauche, haut, bas] et variantes. */
export type Geometry = 'oc6' | 'sp4' | 'spy5' | 'tbp5' | 't4' | 'tp3' | 'l2' | 'bare' | 'bent2' | 'bent3' | 'mcb';
export interface Species {
  readonly metal: string; readonly charge: number; readonly geo: Geometry;
  /** Étiquettes des ligands, dans l'ordre des places. « ene:R » et « yne:R » se dessinent, « □ » est un site libre, le reste s'écrit. */
  readonly at: readonly string[];
}
/** Sorte de ligand derrière chaque étiquette ; « Cp* » compte comme Cp, « S » est un solvant. */
const KIND: Readonly<Record<string, string>> = {
  H: 'H', Cl: 'Cl', Br: 'Cl', I: 'I', X: 'Cl', R: 'CH3', 'R′': 'CH3', Ar: 'Ph', Ph: 'Ph', CH3: 'CH3', CN: 'CN', OH: 'OR', SiEt3: 'CH3', 'NR2': 'NR2', 'C≡CR′': 'CH3', 'CH=CHR': 'Ph',
  CO: 'CO', PPh3: 'PR3', PR3: 'PR3', L: 'PR3', 'L′': 'PR3', PCy3: 'PR3', 'HNR2': 'NH3', 'Cp*': 'Cp', H2: 'H2', '=CH2': 'schrock', '=CHR': 'schrock',
  'CH2CH2R': 'CH3', 'CH(CH3)R': 'CH3', 'CH2CH(R)R′': 'CH3', 'C(R)=CH2': 'Ph', 'COCH(CH3)R': 'acyl', 'CH(R′)CH2R': 'CH3', 'CH2CH2OH': 'CH3', 'CH(OH)CH3': 'CH3', 'COCH3': 'acyl', 'COCH2CH2R': 'acyl', MCB: 'schrock',
};
export const kindOfLabel = (s: string): string => { const [head] = s.split(':'); const k = head === 'ene' || head === 'yne' ? head : KIND[head]; if (!k) throw new Error(`Étiquette inconnue : ${s}`); return k; };
export const asComplex = (s: Species): OrgComplex => ({ metal: s.metal, charge: s.charge, mm: 0, ligands: s.at.filter((x) => x !== '□').map(kindOfLabel) });
export const tally = (s: Species): Count => count(asComplex(s));

export const STEPS = {
  coordination: ['Coordination', 'Un ligand L se fixe sur un site libre.|A ligand L binds at a free site.'],
  dissociation: ['Dissociation', 'Un ligand L s’en va et libère un site.|A ligand L leaves and frees a site.'],
  exchange: ['Échange de ligand', 'Un ligand en remplace un autre.|One ligand replaces another.'],
  oxidative: ['Addition oxydante', 'Le métal s’insère dans une liaison A–B : il faut un site libre et un métal riche en électrons.|The metal inserts into an A–B bond: it needs a free site and an electron-rich metal.'],
  reductive: ['Élimination réductrice', 'Deux ligands X voisins (cis) se lient et quittent le métal.|Two neighbouring (cis) X ligands couple and leave the metal.'],
  insertion11: ['Insertion migratoire 1,1', 'Un ligand X migre sur un ligand voisin (cis) comme CO : le métal et lui finissent sur le même atome. Un site se libère.|An X ligand migrates onto a neighbouring (cis) ligand such as CO: the metal and the X ligand end up on the same atom. A site is freed.'],
  insertion12: ['Insertion migratoire 1,2', 'Un alcène ou un alcyne voisin (cis) s’insère entre le métal et un ligand X : ils finissent sur deux atomes voisins, du même côté (addition syn). Un site se libère.|A neighbouring (cis) alkene or alkyne inserts between the metal and an X ligand: they end up on two adjacent atoms, on the same side (syn addition). A site is freed.'],
  beta: ['β-Élimination', 'Un H en β de l’alkyle passe sur le métal : l’inverse de l’insertion 1,2 d’un alcène. Il faut un site libre en cis.|A β-H of the alkyl moves to the metal: the reverse of the 1,2-insertion of an alkene. It needs a free cis site.'],
  transmetal: ['Transmétallation', 'Un groupe R passe d’un autre métal au complexe, qui cède X.|An R group moves from another metal to the complex, which gives up X.'],
  isomer: ['Isomérisation', 'Les ligands changent de place : trans devient cis, ou l’inverse.|Ligands change places: trans becomes cis, or the reverse.'],
  attack: ['Attaque d’un nucléophile externe', 'Le nucléophile attaque le ligand activé, sans passer par le métal.|The nucleophile attacks the activated ligand without going through the metal.'],
  deprotonation: ['Déprotonation', 'Une base retire un proton d’un ligand rendu acide par le métal.|A base removes a proton from a ligand made acidic by the metal.'],
  sigma: ['Métathèse de liaisons σ', 'Échange concerté à quatre centres : la voie des métaux d⁰, qui ne peuvent pas s’oxyder.|Concerted four-centre exchange: the route of d⁰ metals, which cannot be oxidized.'],
  cyclo: ['Cycloaddition [2+2]', 'La double liaison métal–carbone et l’alcène forment un métallacyclobutane.|The metal–carbon double bond and the alkene form a metallacyclobutane.'],
  retro: ['Cycloréversion', 'Le métallacyclobutane se rouvre dans l’autre sens.|The metallacyclobutane opens the other way.'],
  release: ['Libération du produit', 'Le produit quitte le métal, qui revient au degré 0.|The product leaves the metal, which returns to oxidation state 0.'],
  reoxidation: ['Réoxydation', 'Un oxydant ramène le métal à son degré de départ.|An oxidant brings the metal back to its starting state.'],
} as const satisfies Record<string, readonly [string, string]>;
export type StepKind = keyof typeof STEPS;
/** Atomes d'une insertion : le métal finit sur `one` ; le groupe sur `one` aussi (1,1), ou sur `two` (1,2). `order` : liaison de départ entre les deux. */
export interface Inserted { readonly group: string; readonly one: string; readonly two?: string; readonly order?: 2 | 3 }
export interface Move { readonly kind: StepKind; readonly in: readonly string[]; readonly out: readonly string[]; readonly note?: string; /** Toujours présent pour une insertion. */ readonly atoms?: Inserted }
/** Ce qui change d'une voie ou d'une orientation à l'autre. */
export type Form = Pick<Path, 'equation' | 'species' | 'moves'>;
export interface Path {
  readonly key: string;
  /** « français|anglais », comme les autres textes longs de ce fichier. */
  readonly name: string;
  readonly equation: string;
  /** Vrai : la dernière étape ramène à la première espèce. */
  readonly loop: boolean;
  readonly species: readonly Species[];
  readonly moves: readonly Move[];
  readonly notes?: readonly string[];
  /** Partenaires possibles : les mots {rm} et {mx} des étapes prennent leur valeur. */
  readonly variants?: readonly { readonly name: string; readonly rm: string; readonly mx: string; readonly note: string }[];
  /** Alcène dissymétrique : pourquoi l'orientation montrée l'emporte, et ce que donne l'autre. */
  readonly choice?: { readonly why: string; readonly otherwise: string; readonly minor: Form };
  /** Voies possibles du même cycle ; la première est celle de l'objet lui-même. */
  readonly routes?: readonly (Form & Pick<Path, 'notes' | 'choice'> & { readonly name: string })[];
  /** Clés de sources, dans `links.ts`. */
  readonly sources?: readonly string[];
}
/** Le chemin affiché pour une voie et une orientation. */
export function formOf(p: Path, route = 0, minor = false): Path {
  const q: Path = p.routes ? { ...p, ...p.routes[route], name: p.name } : p;
  return minor && q.choice ? { ...q, ...q.choice.minor } : q;
}
/** Toutes les formes d'un chemin, pour les vérifier toutes. */
export const formsOf = (p: Path): Path[] => (p.routes ?? [null]).flatMap((_, i) => { const q = formOf(p, i); return q.choice ? [q, formOf(p, i, true)] : [q]; });
const m = (metal: string, geo: Geometry, at: string, charge = 0): Species => ({ metal, geo, charge, at: at ? at.split(' ') : [] });
const go = (kind: StepKind, add = '', out = '', note?: string): Move => ({ kind, in: add ? add.split(' + ') : [], out: out ? out.split(' + ') : [], ...(note ? { note } : {}) });
/** Insertion 1,1 : M et le groupe finissent tous deux sur le carbone de CO. */
const onto = (group: string, note?: string): Move => ({ kind: 'insertion11', in: [], out: [], atoms: { group, one: 'CO' }, ...(note ? { note } : {}) });
/** Insertion 1,2 : M sur `one`, le groupe sur `two`. */
const across = (group: string, one: string, two: string, note?: string, add: readonly string[] = [], order: 2 | 3 = 2): Move => ({ kind: 'insertion12', in: add, out: [], atoms: { group, one, two, order }, ...(note ? { note } : {}) });

export const ELEMENTARY: readonly Path[] = [
  { key: 'coordination', name: 'Coordination|Coordination', equation: '[RhH(CO)(PPh3)2] + RCH=CH2', loop: false, species: [m('Rh', 'sp4', 'PPh3 H PPh3 CO'), m('Rh', 'tbp5', 'H CO ene:R PPh3 PPh3')], moves: [go('coordination', 'RCH=CH2')] },
  { key: 'dissociation', name: 'Dissociation|Dissociation', equation: '[CoH(CO)4] → [CoH(CO)3] + CO', loop: false, species: [m('Co', 'tbp5', 'H CO CO CO CO'), m('Co', 't4', 'H CO CO CO')], moves: [go('dissociation', '', 'CO')] },
  { key: 'dissociative', name: 'Substitution dissociative|Dissociative substitution', equation: '[Ni(CO)4] + PPh3 → [Ni(CO)3(PPh3)] + CO', loop: false, species: [m('Ni', 't4', 'CO CO CO CO'), m('Ni', 'tp3', 'CO CO CO'), m('Ni', 't4', 'PPh3 CO CO CO')], moves: [go('dissociation', '', 'CO', 'Étape lente : la vitesse ne dépend pas de l’entrant, comme une SN1.|Slow step: the rate does not depend on the incoming ligand, as in SN1.'), go('coordination', 'PPh3')], notes: ['La voie des complexes à 18 électrons : il faut d’abord libérer un site.|The route of 18-electron complexes: a site must be freed first.'] },
  { key: 'associative', name: 'Substitution associative|Associative substitution', equation: '[Rh(CO)(PR3)3]+ + PR3 → [Rh(PR3)4]+ + CO', loop: false, species: [m('Rh', 'sp4', 'PR3 PR3 CO PR3', 1), m('Rh', 'tbp5', 'PR3 PR3 CO PR3 PR3', 1), m('Rh', 'sp4', 'PR3 PR3 PR3 PR3', 1)], moves: [go('coordination', 'PR3', '', 'L’entrant se fixe d’abord, comme dans une SN2.|The incoming ligand binds first, as in SN2.'), go('dissociation', '', 'CO')], notes: ['La voie des complexes plan carré à 16 électrons : perdre d’abord un ligand donnerait 14 électrons.|The route of 16-electron square planar complexes: losing a ligand first would give 14 electrons.'] },
  { key: 'silver', name: 'Remplacer X par L (sel d’argent)|Replacing X by L (silver salt)', equation: '[PtCl2(PR3)2] + AgBF4 + PR3 → [PtCl(PR3)3]BF4 + AgCl', loop: false, species: [m('Pt', 'sp4', 'PR3 Cl Cl PR3'), m('Pt', 'tp3', 'Cl PR3 PR3', 1), m('Pt', 'sp4', 'PR3 Cl PR3 PR3', 1)], moves: [go('dissociation', 'Ag+', 'AgCl', 'L’argent arrache le chlorure : AgCl précipite et déplace la réaction.|Silver abstracts the chloride: AgCl precipitates and drives the reaction.'), go('coordination', 'PR3')] },
  { key: 'concerted', name: 'Addition oxydante concertée|Concerted oxidative addition', equation: '[IrCl(CO)(PPh3)2] + H2', loop: false, species: [m('Ir', 'sp4', 'CO PPh3 Cl PPh3'), m('Ir', 'spy5', 'CO PPh3 Cl PPh3 H2'), m('Ir', 'oc6', 'CO PPh3 H PPh3 H Cl')], moves: [go('coordination', 'H2', '', 'H2 donne son doublet σ ; le métal remplit en retour σ*, ce qui affaiblit H–H. Ce complexe σ n’est pas toujours un vrai intermédiaire.|H2 donates its σ pair; the metal fills σ* in return, which weakens H–H. This σ complex is not always a true intermediate.'), { kind: 'oxidative', in: [], out: [] }], notes: ['Les deux H arrivent en cis. C’est la voie des liaisons peu polaires : H–H, Si–H, C–H, et C–X sur Pd(0).|Both H atoms end up cis. This is the route of weakly polar bonds: H–H, Si–H, C–H, and C–X on Pd(0).'] },
  { key: 'sn2', name: 'Addition oxydante SN2|SN2 oxidative addition', equation: '[IrCl(CO)(PPh3)2] + CH3Br', loop: false, species: [m('Ir', 'sp4', 'CO PPh3 Cl PPh3'), m('Ir', 'spy5', 'CO PPh3 Cl PPh3 CH3', 1), m('Ir', 'oc6', 'CO PPh3 Cl PPh3 CH3 Br')], moves: [{ kind: 'oxidative', in: ['CH3Br'], out: ['Br−'], note: 'Le doublet du métal attaque le carbone : inversion de configuration si ce carbone est chiral.|The metal lone pair attacks carbon: inversion of configuration if that carbon is chiral.' }, go('coordination', 'Br−')], notes: ['Les deux ligands arrivent en trans. Voie des halogénures d’alkyle primaires et des électrophiles.|Both ligands end up trans. Route of primary alkyl halides and electrophiles.'] },
  { key: 'reductive', name: 'Élimination réductrice|Reductive elimination', equation: '[PdPh2(PR3)2] → [Pd(PR3)2] + Ph–Ph', loop: false, species: [m('Pd', 'sp4', 'PR3 Ph Ph PR3'), m('Pd', 'l2', 'PR3 PR3')], moves: [go('reductive', '', 'Ph–Ph')], notes: ['Favorisée par la chaleur, des phosphines encombrées et des ligands peu donneurs.|Favoured by heat, bulky phosphines and weakly donating ligands.'] },
  { key: 'co', name: 'Insertion 1,1 de CO|CO 1,1-insertion', equation: '[Mn(CH3)(CO)5] + L → [Mn(COCH3)(CO)4L]', loop: false, species: [m('Mn', 'oc6', 'CO CO CH3 CO CO CO'), m('Mn', 'oc6', 'CO CO □ CO COCH3 CO'), m('Mn', 'oc6', 'CO CO L CO COCH3 CO')], moves: [onto('CH3', 'C’est le méthyle qui migre sur le CO voisin, et non l’inverse.|The methyl migrates onto the neighbouring CO, not the reverse.'), go('coordination', 'L', '', 'Le ligand entrant bloque le retour en arrière.|The incoming ligand prevents the reverse reaction.')] },
  { key: 'alkene', name: 'Insertion 1,2 d’un alcène|Alkene 1,2-insertion', equation: 'Rh–H + RCH=CH2 → Rh–CH2CH2R', loop: false, species: [m('Rh', 'tbp5', 'H CO ene:R PPh3 PPh3'), m('Rh', 'sp4', 'PPh3 CH2CH2R PPh3 CO')], moves: [across('H', 'CH2', 'CHR')], notes: ['Addition syn de M et H sur la double liaison.|Syn addition of M and H to the double bond.'],
    choice: { why: 'Le métal, encombré, va sur le carbone le moins encombré : alkyle linéaire.|The crowded metal goes to the less hindered carbon: linear alkyl.', otherwise: 'Le métal va sur le carbone qui porte R : alkyle ramifié, plus encombré.|The metal goes to the carbon bearing R: branched alkyl, more crowded.', minor: { equation: 'Rh–H + RCH=CH2 → Rh–CH(CH3)R', species: [m('Rh', 'tbp5', 'H CO ene:R PPh3 PPh3'), m('Rh', 'sp4', 'PPh3 CH(CH3)R PPh3 CO')], moves: [across('H', 'CHR', 'CH2')] } } },
  { key: 'beta', name: 'β-Élimination|β-Elimination', equation: 'Rh–CH2CH2R → Rh–H + RCH=CH2', loop: false, species: [m('Rh', 'sp4', 'PPh3 CH2CH2R PPh3 CO'), m('Rh', 'tbp5', 'H CO ene:R PPh3 PPh3')], moves: [go('beta')], notes: ['Un alkyle y échappe s’il n’a pas de H en β (CH3, CH2Ph, CH2CMe3, CH2SiMe3), si le complexe est saturé et n’ouvre pas de site, ou si M–C–C–H ne peut pas devenir plan.|An alkyl avoids it if it has no β-H (CH3, CH2Ph, CH2CMe3, CH2SiMe3), if the complex is saturated and frees no site, or if M–C–C–H cannot become planar.'] },
  { key: 'transmetal', name: 'Transmétallation|Transmetallation', equation: '[Pd(R)(X)L2] + R′–M → [Pd(R)(R′)L2] + M–X', loop: false, species: [m('Pd', 'sp4', 'L R L X'), m('Pd', 'sp4', 'L R L R′')], moves: [go('transmetal', 'R′–M', 'M–X')], notes: ['Elle avance quand M est plus électropositif que Pd et forme une liaison M–X forte.|It proceeds when M is more electropositive than Pd and forms a strong M–X bond.'] },
  { key: 'sigma', name: 'Métathèse de liaisons σ|σ-Bond metathesis', equation: '[Cp*2Lu–R] + H2 → [Cp*2Lu–H] + R–H', loop: false, species: [m('Lu', 'bent3', 'Cp* Cp* CH2CH2R'), m('Lu', 'bent3', 'Cp* Cp* H')], moves: [go('sigma', 'H2', 'CH3CH2R')] },
  { key: 'heterolytic', name: 'Coupure hétérolytique de H2|Heterolytic cleavage of H2', equation: '[RuCl2(PPh3)3] + H2 + B → [RuHCl(PPh3)3] + BH+ + Cl−', loop: false, species: [m('Ru', 'spy5', 'Cl PPh3 Cl PPh3 PPh3'), m('Ru', 'oc6', 'Cl PPh3 Cl PPh3 PPh3 H2'), m('Ru', 'oc6', 'Cl PPh3 Cl PPh3 PPh3 H', -1), m('Ru', 'spy5', 'Cl PPh3 H PPh3 PPh3')], moves: [go('coordination', 'H2'), go('deprotonation', 'B', 'BH+', 'H2 lié au métal devient acide : la base prend H+, le métal garde H−.|H2 bound to the metal becomes acidic: the base takes H+, the metal keeps H−.'), go('dissociation', '', 'Cl−')], notes: ['Le degré d’oxydation ne change pas : c’est la voie typique de Ru(II).|The oxidation state does not change: this is the typical route of Ru(II).'] },
];

const COUPLING = (transmetal: Move): Pick<Path, 'species' | 'moves' | 'loop'> => ({
  loop: true,
  species: [m('Pd', 'l2', 'L L'), m('Pd', 'sp4', 'L R X L'), m('Pd', 'sp4', 'L R L X'), m('Pd', 'sp4', 'L R L R′'), m('Pd', 'sp4', 'L R R′ L')],
  moves: [go('oxidative', 'R–X', '', 'Souvent l’étape lente. Ordre de réactivité : I, puis OTf et Br, puis Cl.|Often the slow step. Reactivity order: I, then OTf and Br, then Cl.'), go('isomer', '', '', 'Le complexe cis passe en trans, plus stable.|The cis complex turns into the more stable trans one.'), transmetal, go('isomer', '', '', 'Seuls deux ligands cis peuvent se lier.|Only two cis ligands can couple.'), go('reductive', '', 'R–R′')],
});
/** Mizoroki-Heck : voie neutre (une phosphine part) ou cationique (X part), chacune avec ses deux orientations. */
const E_HECK = 'R–X + CH2=CHR′ → RCH=CHR′ + HX';
const GEM_HECK = 'R–X + CH2=CHR′ → CH2=C(R)R′ + HX';
const heckNeutral = (linear: boolean): Form => ({
  equation: linear ? E_HECK : GEM_HECK,
  species: [m('Pd', 'l2', 'L L'), m('Pd', 'sp4', 'L R L X'), m('Pd', 'sp4', 'L R ene:R′ X'), m('Pd', 'tp3', `${linear ? 'CH(R′)CH2R' : 'CH2CH(R)R′'} L X`), m('Pd', 'sp4', `L H ene:${linear ? 'R,R′' : 'R&R′'} X`), m('Pd', 'sp4', 'L H L X')],
  moves: [
    go('oxidative', 'R–X'), go('exchange', 'CH2=CHR′', 'L', 'Une phosphine part et l’alcène prend sa place ; X reste sur le palladium.|A phosphine leaves and the alkene takes its place; X stays on palladium.'),
    linear ? across('R', 'CHR′', 'CH2', 'R va sur le carbone le moins encombré : addition syn.|R goes to the less hindered carbon: syn addition.') : across('R', 'CH2', 'CHR′', 'R va sur le carbone qui porte R′ : addition syn.|R goes to the carbon bearing R′: syn addition.'),
    go('beta', '', '', linear ? 'Après rotation autour de C–C, H et Pd sont syn : l’alcène E domine.|After rotation about C–C, H and Pd are syn: the E alkene dominates.' : 'Le H du carbone voisin repasse sur le palladium.|The H of the neighbouring carbon moves back to palladium.'),
    go('exchange', 'L', linear ? 'RCH=CHR′' : 'CH2=C(R)R′'), go('reductive', 'NEt3', 'HNEt3X', 'La base capte HX et rend Pd(0).|The base traps HX and gives back Pd(0).'),
  ],
});
const heckCationic = (linear: boolean): Form => ({
  equation: linear ? E_HECK : GEM_HECK,
  species: [m('Pd', 'l2', 'L L'), m('Pd', 'sp4', 'L R L X'), m('Pd', 'tp3', 'R L L', 1), m('Pd', 'sp4', 'L R ene:R′ L', 1), m('Pd', 'tp3', `${linear ? 'CH(R′)CH2R' : 'CH2CH(R)R′'} L L`, 1), m('Pd', 'sp4', `L H ene:${linear ? 'R,R′' : 'R&R′'} L`, 1), m('Pd', 'tp3', 'H L L', 1)],
  moves: [
    go('oxidative', 'R–X'), go('dissociation', '', 'X−', 'X s’en va : un triflate part seul, un halogénure est arraché par Ag+. Les deux phosphines restent, et le complexe devient un cation.|X leaves: a triflate leaves by itself, a halide is abstracted by Ag+. Both phosphines stay, and the complex becomes a cation.'), go('coordination', 'CH2=CHR′'),
    linear ? across('R', 'CHR′', 'CH2', 'R va sur le carbone le moins encombré : addition syn.|R goes to the less hindered carbon: syn addition.') : across('R', 'CH2', 'CHR′', 'R va sur le carbone qui porte R′, le plus positif quand R′ est donneur : addition syn.|R goes to the carbon bearing R′, the most positive one when R′ is a donor: syn addition.'),
    go('beta'), go('dissociation', '', linear ? 'RCH=CHR′' : 'CH2=C(R)R′'), go('deprotonation', 'NEt3', 'HNEt3+', 'Pd–H cède H+ à la base : le palladium garde les deux électrons et revient au degré 0.|Pd–H gives H+ to the base: palladium keeps both electrons and returns to oxidation state 0.'),
  ],
});
const HECK: Path = (() => {
  const routes: NonNullable<Path['routes']> = [
    {
      name: 'Voie neutre|Neutral route', ...heckNeutral(true),
      notes: ['Elle domine avec un halogénure d’aryle, sans sel d’argent. Elle convient aux alcènes pauvres en électrons (acrylates, styrène).|It dominates with an aryl halide, without a silver salt. It suits electron-poor alkenes (acrylates, styrene).', 'Avec un alcène riche, cette voie donne souvent un mélange des deux orientations.|With an electron-rich alkene, this route often gives a mixture of both orientations.'],
      choice: { why: 'R se lie au carbone terminal, le moins encombré : produit linéaire.|R bonds to the terminal, less hindered carbon: linear product.', otherwise: 'R se lie au carbone qui porte R′ : produit ramifié.|R bonds to the carbon bearing R′: branched product.', minor: heckNeutral(false) },
    },
    {
      name: 'Voie cationique|Cationic route', ...heckCationic(false),
      notes: ['Elle domine avec un triflate, ou un halogénure et un sel d’argent, surtout dans un solvant polaire et avec une diphosphine.|It dominates with a triflate, or a halide and a silver salt, especially in a polar solvent and with a diphosphine.', 'Dessinée ici pour un alcène riche en électrons, où R′ est donneur (éther d’énol, énamide). Avec un alcène pauvre (acrylate), le produit linéaire reste le principal.|Drawn here for an electron-rich alkene, where R′ is a donor (enol ether, enamide). With an electron-poor alkene (acrylate), the linear product remains the main one.'],
      choice: { why: 'R′ donneur rend positif le carbone qui le porte : R s’y lie, arylation interne, produit ramifié.|A donor R′ makes the carbon bearing it positive: R bonds there, internal arylation, branched product.', otherwise: 'R se lie au carbone terminal : produit linéaire.|R bonds to the terminal carbon: linear product.', minor: heckCationic(true) },
    },
  ];
  return { key: 'heck', name: 'Couplage de Mizoroki-Heck|Mizoroki-Heck coupling', loop: true, routes, sources: ['heckRoutes', 'heckSites', 'heckBranched'], ...heckNeutral(true), notes: routes[0].notes, choice: routes[0].choice };
})();
export const CYCLES: readonly Path[] = [
  {
    key: 'wilkinson', name: 'Hydrogénation (Wilkinson)|Hydrogenation (Wilkinson)', equation: 'RCH=CH2 + H2 → RCH2CH3', loop: true,
    species: [m('Rh', 'tp3', 'Cl PPh3 PPh3'), m('Rh', 'spy5', 'H PPh3 Cl PPh3 H'), m('Rh', 'oc6', 'H PPh3 Cl PPh3 H ene:R'), m('Rh', 'spy5', 'CH2CH2R PPh3 Cl PPh3 H')],
    moves: [go('oxidative', 'H2', '', 'Les deux H arrivent en cis.|Both H atoms end up cis.'), go('coordination', 'RCH=CH2'), across('H', 'CH2', 'CHR', 'Un H passe sur l’alcène : addition syn.|One H moves onto the alkene: syn addition.'), go('reductive', '', 'RCH2CH3')],
    notes: ['Entrée dans le cycle : [RhCl(PPh3)3], 16 électrons, perd une phosphine ; une molécule de solvant occupe faiblement la place.|Entry into the cycle: [RhCl(PPh3)3], 16 electrons, loses a phosphine; a solvent molecule weakly fills the site.', 'Les alcènes terminaux réagissent bien plus vite que les alcènes substitués. Cétones, esters, nitriles et noyaux aromatiques ne sont pas touchés.|Terminal alkenes react much faster than substituted ones. Ketones, esters, nitriles and aromatic rings are left alone.'],
    choice: { why: 'Le métal, encombré, va sur le carbone le moins encombré : alkyle linéaire.|The crowded metal goes to the less hindered carbon: linear alkyl.', otherwise: 'Les deux sens donnent ici le même alcane : l’orientation ne se voit pas sur le produit.|Both directions give the same alkane here: the orientation does not show in the product.', minor: { equation: 'RCH=CH2 + H2 → RCH2CH3', species: [m('Rh', 'tp3', 'Cl PPh3 PPh3'), m('Rh', 'spy5', 'H PPh3 Cl PPh3 H'), m('Rh', 'oc6', 'H PPh3 Cl PPh3 H ene:R'), m('Rh', 'spy5', 'CH(CH3)R PPh3 Cl PPh3 H')], moves: [go('oxidative', 'H2', '', 'Les deux H arrivent en cis.|Both H atoms end up cis.'), go('coordination', 'RCH=CH2'), across('H', 'CHR', 'CH2', 'Un H passe sur l’alcène : addition syn.|One H moves onto the alkene: syn addition.'), go('reductive', '', 'RCH2CH3')] } },
  },
  {
    key: 'marks', name: 'Hydrogénation par un lanthanide (Marks)|Hydrogenation by a lanthanide (Marks)', equation: 'RCH=CH2 + H2 → RCH2CH3', loop: true,
    species: [m('Lu', 'bent3', 'Cp* Cp* H'), m('Lu', 'bent2', 'Cp* Cp* H ene:R'), m('Lu', 'bent3', 'Cp* Cp* CH2CH2R')], moves: [go('coordination', 'RCH=CH2'), across('H', 'CH2', 'CHR'), go('sigma', 'H2', 'RCH2CH3')],
    notes: ['Lu(III) n’a aucun électron d : pas d’addition oxydante possible, le degré reste III.|Lu(III) has no d electron: oxidative addition is impossible, the state stays III.', 'Entrée dans le cycle : le dimère [Cp*2LuH]2 se sépare en deux.|Entry into the cycle: the dimer [Cp*2LuH]2 splits in two.'],
    choice: { why: 'Le métal, encombré, va sur le carbone le moins encombré : alkyle linéaire.|The crowded metal goes to the less hindered carbon: linear alkyl.', otherwise: 'Les deux sens donnent ici le même alcane : l’orientation ne se voit pas sur le produit.|Both directions give the same alkane here: the orientation does not show in the product.', minor: { equation: 'RCH=CH2 + H2 → RCH2CH3', species: [m('Lu', 'bent3', 'Cp* Cp* H'), m('Lu', 'bent2', 'Cp* Cp* H ene:R'), m('Lu', 'bent3', 'Cp* Cp* CH(CH3)R')], moves: [go('coordination', 'RCH=CH2'), across('H', 'CHR', 'CH2'), go('sigma', 'H2', 'RCH2CH3')] } },
  },
  {
    key: 'silane', name: 'Hydrosilylation d’un alcyne|Alkyne hydrosilylation', equation: 'RC≡CH + HSiEt3 → RCH=CHSiEt3', loop: true,
    species: [m('Rh', 'tp3', 'Cl PPh3 PPh3'), m('Rh', 'spy5', 'H PPh3 Cl PPh3 SiEt3'), m('Rh', 'oc6', 'H PPh3 Cl PPh3 SiEt3 yne:R'), m('Rh', 'spy5', 'CH=CHR PPh3 Cl PPh3 SiEt3')],
    moves: [go('oxidative', 'H–SiEt3'), go('coordination', 'RC≡CH'), across('H', 'CH', 'CR', 'Addition syn de Rh–H sur la triple liaison.|Syn addition of Rh–H to the triple bond.', [], 3), go('reductive', '', 'RCH=CHSiEt3')],
    notes: ['L’alcène formé peut revenir sur le rhodium et s’isomériser : on obtient un mélange E et Z.|The alkene formed can return to rhodium and isomerize: a mixture of E and Z is obtained.'],
    choice: { why: 'Le rhodium va sur le carbone terminal, le moins encombré : vinylsilane linéaire.|Rhodium goes to the terminal, less hindered carbon: linear vinylsilane.', otherwise: 'Le rhodium va sur le carbone qui porte R : vinylsilane ramifié.|Rhodium goes to the carbon bearing R: branched vinylsilane.', minor: { equation: 'RC≡CH + HSiEt3 → CH2=C(R)SiEt3', species: [m('Rh', 'tp3', 'Cl PPh3 PPh3'), m('Rh', 'spy5', 'H PPh3 Cl PPh3 SiEt3'), m('Rh', 'oc6', 'H PPh3 Cl PPh3 SiEt3 yne:R'), m('Rh', 'spy5', 'C(R)=CH2 PPh3 Cl PPh3 SiEt3')], moves: [go('oxidative', 'H–SiEt3'), go('coordination', 'RC≡CH'), across('H', 'CR', 'CH', 'Addition syn de Rh–H sur la triple liaison.|Syn addition of Rh–H to the triple bond.', [], 3), go('reductive', '', 'CH2=C(R)SiEt3')] } },
  },
  {
    key: 'cyanide', name: 'Hydrocyanation|Hydrocyanation', equation: 'RCH=CH2 + HCN → RCH2CH2CN', loop: true,
    species: [m('Ni', 'l2', 'L L'), m('Ni', 'sp4', 'L H CN L'), m('Ni', 'tbp5', 'L ene:R L H CN'), m('Ni', 'sp4', 'L CH2CH2R CN L')],
    moves: [go('oxidative', 'HCN'), go('coordination', 'RCH=CH2'), across('H', 'CH2', 'CHR'), go('reductive', '', 'RCH2CH2CN')],
    notes: ['L est un phosphite, P(O-o-Tol)3 : [NiL4] en perd deux pour entrer dans le cycle.|L is a phosphite, P(O-o-Tol)3: [NiL4] loses two of them to enter the cycle.', 'Deux additions de HCN sur le butadiène donnent l’adiponitrile, précurseur du nylon 6-6.|Two HCN additions to butadiene give adiponitrile, the precursor of nylon 66.'],
    choice: { why: 'Le métal, encombré, va sur le carbone le moins encombré : alkyle linéaire.|The crowded metal goes to the less hindered carbon: linear alkyl.', otherwise: 'Alkyle ramifié, donc nitrile ramifié.|Branched alkyl, hence branched nitrile.', minor: { equation: 'RCH=CH2 + HCN → RCH(CH3)CN', species: [m('Ni', 'l2', 'L L'), m('Ni', 'sp4', 'L H CN L'), m('Ni', 'tbp5', 'L ene:R L H CN'), m('Ni', 'sp4', 'L CH(CH3)R CN L')], moves: [go('oxidative', 'HCN'), go('coordination', 'RCH=CH2'), across('H', 'CHR', 'CH2'), go('reductive', '', 'RCH(CH3)CN')] } },
  },
  {
    key: 'oxo', name: 'Hydroformylation (procédé oxo)|Hydroformylation (oxo process)', equation: 'RCH=CH2 + CO + H2 → RCH2CH2CHO', loop: true,
    species: [m('Co', 't4', 'H CO CO CO'), m('Co', 'tbp5', 'H CO ene:R CO CO'), m('Co', 't4', 'CH2CH2R CO CO CO'), m('Co', 'tbp5', 'CH2CH2R CO CO CO CO'), m('Co', 't4', 'COCH2CH2R CO CO CO'), m('Co', 'oc6', 'H CO CO H COCH2CH2R CO')],
    moves: [go('coordination', 'RCH=CH2'), across('H', 'CH2', 'CHR', 'Le sens de l’insertion décide : aldéhyde linéaire ou ramifié. Une forte pression de CO favorise le linéaire.|The direction of insertion decides: linear or branched aldehyde. A high CO pressure favours the linear one.'), go('coordination', 'CO'), onto('CH2CH2R', 'L’alkyle migre sur un CO : la chaîne gagne un carbone.|The alkyl migrates onto a CO: the chain gains one carbon.'), go('oxidative', 'H2', '', 'Étape lente du cycle.|Slow step of the cycle.'), go('reductive', '', 'RCH2CH2CHO')],
    notes: ['Entrée dans le cycle : [Co2(CO)8] + H2 donne 2 [CoH(CO)4], qui perd un CO.|Entry into the cycle: [Co2(CO)8] + H2 gives 2 [CoH(CO)4], which loses a CO.'],
    choice: { why: 'Le métal, encombré, va sur le carbone le moins encombré : alkyle linéaire.|The crowded metal goes to the less hindered carbon: linear alkyl.', otherwise: 'Alkyle ramifié, donc aldéhyde ramifié. Avec le styrène et le rhodium, c’est d’ordinaire lui qui domine.|Branched alkyl, hence branched aldehyde. With styrene and rhodium, it is usually the major one.', minor: { equation: 'RCH=CH2 + CO + H2 → RCH(CH3)CHO', species: [m('Co', 't4', 'H CO CO CO'), m('Co', 'tbp5', 'H CO ene:R CO CO'), m('Co', 't4', 'CH(CH3)R CO CO CO'), m('Co', 'tbp5', 'CH(CH3)R CO CO CO CO'), m('Co', 't4', 'COCH(CH3)R CO CO CO'), m('Co', 'oc6', 'H CO CO H COCH(CH3)R CO')], moves: [go('coordination', 'RCH=CH2'), across('H', 'CHR', 'CH2', 'Le sens de l’insertion décide : aldéhyde linéaire ou ramifié. Une forte pression de CO favorise le linéaire.|The direction of insertion decides: linear or branched aldehyde. A high CO pressure favours the linear one.'), go('coordination', 'CO'), onto('CH(CH3)R', 'L’alkyle migre sur un CO : la chaîne gagne un carbone.|The alkyl migrates onto a CO: the chain gains one carbon.'), go('oxidative', 'H2', '', 'Étape lente du cycle.|Slow step of the cycle.'), go('reductive', '', 'RCH(CH3)CHO')] } },
    sources: ['oxoStyrene'],
  },
  {
    key: 'monsanto', name: 'Acide acétique (procédé Monsanto)|Acetic acid (Monsanto process)', equation: 'CH3OH + CO → CH3COOH', loop: true,
    species: [m('Rh', 'sp4', 'CO I I CO', -1), m('Rh', 'oc6', 'CO I I CO CH3 I', -1), m('Rh', 'oc6', 'CO I I □ COCH3 I', -1), m('Rh', 'oc6', 'CO I I CO COCH3 I', -1)],
    moves: [go('oxidative', 'CH3I', '', 'Étape lente : la vitesse dépend de Rh et de CH3I, pas de CO.|Slow step: the rate depends on Rh and CH3I, not on CO.'), onto('CH3', 'Le méthyle migre sur un CO.|The methyl migrates onto a CO.'), go('coordination', 'CO'), go('reductive', '', 'CH3COI')],
    notes: ['Second cycle, sans métal : CH3COI + H2O donne CH3COOH + HI, puis CH3OH + HI donne CH3I + H2O.|Second cycle, without metal: CH3COI + H2O gives CH3COOH + HI, then CH3OH + HI gives CH3I + H2O.'],
  },
  {
    key: 'wacker', name: 'Oxydation de l’éthène (procédé Wacker)|Ethene oxidation (Wacker process)', equation: 'CH2=CH2 + 1/2 O2 → CH3CHO', loop: true,
    species: [m('Pd', 'sp4', 'Cl Cl Cl Cl', -2), m('Pd', 'sp4', 'Cl ene Cl Cl', -1), m('Pd', 'sp4', 'Cl CH2CH2OH Cl Cl', -2), m('Pd', 'tp3', 'CH2CH2OH Cl Cl', -1), m('Pd', 'sp4', 'H ene:OH Cl Cl', -1), m('Pd', 'sp4', 'Cl CH(OH)CH3 Cl Cl', -2), m('Pd', 'bare', '')],
    moves: [go('exchange', 'CH2=CH2', 'Cl−'), go('attack', 'H2O', 'H+', 'L’alcène lié à Pd(II) devient électrophile.|The alkene bound to Pd(II) becomes electrophilic.'), go('dissociation', '', 'Cl−'), go('beta', '', '', 'L’éthénol reste lié au palladium.|Ethenol stays bound to palladium.'), across('H', 'CHOH', 'CH2', 'H revient sur l’autre carbone, et un chlorure reprend le site libéré.|H returns to the other carbon, and a chloride takes the freed site.', ['Cl−']), go('release', '', 'CH3CHO + H+ + 3 Cl−'), go('reoxidation', '2 CuCl2 + 2 Cl−', '2 CuCl', 'CuCl est ensuite réoxydé par O2 : c’est le dioxygène de l’air qui est consommé.|CuCl is then reoxidized by O2: it is oxygen from air that is consumed.')],
  },
  {
    key: 'coupling', name: 'Couplages croisés : schéma commun|Cross-couplings: common scheme', equation: 'R–X + {rm} → R–R′ + {mx}', ...COUPLING(go('transmetal', '{rm}', '{mx}')),
    variants: [
      { name: 'Cas général|General case', rm: 'R′–M', mx: 'M–X', note: 'M peut être Sn (Stille), Zn (Negishi), Mg (Kumada-Corriu), Si (Hiyama), B (Suzuki-Miyaura) ou Cu (Sonogashira). Transmétallation : R′ passe de M au palladium, et M repart avec X. Le nickel catalyse aussi ces couplages.|M can be Sn (Stille), Zn (Negishi), Mg (Kumada-Corriu), Si (Hiyama), B (Suzuki-Miyaura) or Cu (Sonogashira). Transmetallation: R′ moves from M to palladium, and M leaves with X. Nickel catalyses these couplings too.' },
      { name: 'Stille', rm: 'R′–SnBu3', mx: 'Bu3Sn–X', note: 'Tolère presque toutes les fonctions, mais les dérivés de l’étain sont toxiques.|Tolerates almost every functional group, but tin compounds are toxic.' },
      { name: 'Negishi', rm: 'R′–ZnX', mx: 'ZnX2', note: 'Organozinciques : très réactifs, mais sensibles à l’eau.|Organozincs: very reactive, but sensitive to water.' },
      { name: 'Kumada-Corriu', rm: 'R′–MgX', mx: 'MgX2', note: 'Organomagnésiens, avec Ni ou Pd : incompatibles avec les C=O et les H acides.|Grignard reagents, with Ni or Pd: incompatible with C=O groups and acidic H.' },
      { name: 'Hiyama', rm: 'R′–SiR3', mx: 'R3Si–X', note: 'Un fluorure (TBAF, TASF) active le silicium.|A fluoride (TBAF, TASF) activates silicon.' },
    ],
    notes: ['Pd(0) peut se former sur place à partir de Pd(OAc)2 ou de PdCl2, moins chers et stables à l’air.|Pd(0) can form in situ from Pd(OAc)2 or PdCl2, which are cheaper and stable in air.', 'Entre carbones sp2 et sp en général ; un alkyle qui porte un H en β risque la β-élimination.|Usually between sp2 and sp carbons; an alkyl with a β-H is prone to β-elimination.'],
  },
  {
    key: 'suzuki', name: 'Couplage de Suzuki-Miyaura|Suzuki-Miyaura coupling', equation: 'R–X + R′–B(OH)2 → R–R′', loop: true,
    species: [m('Pd', 'l2', 'L L'), m('Pd', 'sp4', 'L R X L'), m('Pd', 'sp4', 'L R L X'), m('Pd', 'sp4', 'L R L OH'), m('Pd', 'sp4', 'L R L R′'), m('Pd', 'sp4', 'L R R′ L')],
    moves: [go('oxidative', 'R–X'), go('isomer'), go('exchange', 'OH−', 'X−', 'C’est le rôle de la base : Pd–OH réagit avec l’acide boronique.|This is the role of the base: Pd–OH reacts with the boronic acid.'), go('transmetal', 'R′–B(OH)2', 'B(OH)3'), go('isomer'), go('reductive', '', 'R–R′')],
    notes: ['Longtemps, on a plutôt écrit la réaction de Pd–X avec le boronate R′–B(OH)3−. Les études récentes privilégient la voie Pd–OH.|For a long time, the reaction of Pd–X with the boronate R′–B(OH)3− was written instead. Recent studies favour the Pd–OH route.', 'La géométrie des alcènes de départ est conservée.|The geometry of the starting alkenes is retained.'],
  },
  HECK,
  {
    key: 'sonogashira', name: 'Couplage de Sonogashira|Sonogashira coupling', equation: 'R–X + HC≡CR′ → R–C≡CR′ + HX', loop: true,
    species: [m('Pd', 'l2', 'L L'), m('Pd', 'sp4', 'L R L X'), m('Pd', 'sp4', 'L R L C≡CR′'), m('Pd', 'sp4', 'L R C≡CR′ L')],
    moves: [go('oxidative', 'R–X'), go('transmetal', 'Cu–C≡CR′', 'CuX'), go('isomer'), go('reductive', '', 'R–C≡CR′')],
    notes: ['Second cycle, au cuivre : Cu+ se lie à l’alcyne et rend son H acide ; l’amine le retire et donne l’acétylure de cuivre.|Second cycle, with copper: Cu+ binds the alkyne and makes its H acidic; the amine removes it and gives the copper acetylide.', 'Sans dioxygène : l’air couple deux alcynes entre eux (Glaser).|Without oxygen: air couples two alkynes together (Glaser).'],
  },
  {
    key: 'buchwald', name: 'Amination de Buchwald-Hartwig|Buchwald-Hartwig amination', equation: 'Ar–X + HNR2 → Ar–NR2 + HX', loop: true,
    species: [m('Pd', 'l2', 'L'), m('Pd', 'tp3', 'Ar L X'), m('Pd', 'sp4', 'L Ar HNR2 X'), m('Pd', 'tp3', 'Ar L NR2')],
    moves: [go('oxidative', 'Ar–X'), go('coordination', 'HNR2'), go('deprotonation', 'NaOtBu', 'NaX + tBuOH', 'La base retire le H de l’amine liée ; X part avec le sodium.|The base removes the H of the bound amine; X leaves with sodium.'), go('reductive', '', 'Ar–NR2')],
    notes: ['L est une phosphine riche et encombrée : une seule reste sur le palladium.|L is an electron-rich, bulky phosphine: only one stays on palladium.'],
  },
  {
    key: 'metathesis', name: 'Métathèse des alcènes (Chauvin)|Alkene metathesis (Chauvin)', equation: 'RCH=CH2 + RCH=CH2 → RCH=CHR + CH2=CH2', loop: true,
    species: [m('Ru', 't4', '=CH2 PCy3 Cl Cl'), m('Ru', 'mcb', 'PCy3 Cl Cl MCB:R'), m('Ru', 't4', '=CHR PCy3 Cl Cl'), m('Ru', 'mcb', 'PCy3 Cl Cl MCB:R,R')],
    moves: [go('cyclo', 'RCH=CH2'), go('retro', '', 'CH2=CH2', 'L’éthène s’échappe : c’est ce qui tire l’équilibre.|Ethene escapes: this drives the equilibrium.'), go('cyclo', 'RCH=CH2'), go('retro', '', 'RCH=CHR', 'Alcène E en majorité.|Mostly the E alkene.')],
    notes: ['Le carbène est compté ici comme un alkylidène (X2) : le degré affiché ne change pas. Compté neutre, le catalyseur de Grubbs est du Ru(II).|The carbene is counted here as an alkylidene (X2): the state shown does not change. Counted neutral, the Grubbs catalyst is Ru(II).', 'Croisée, cyclisante (RCM), par ouverture (ROM, ROMP) : toujours ces quatre étapes.|Cross, ring-closing (RCM), ring-opening (ROM, ROMP): always these four steps.', 'Les flèches de chaque étape sont dans Mécanismes, thème Organométalliques.|The arrows of each step are in Mechanisms, topic Organometallics.'],
  },
];

/** Ce que l'étape change : degré d'oxydation, électrons, coordinence. */
export function change(a: Species, b: Species): { readonly state: number; readonly electrons: number; readonly sites: number } {
  const [p, q] = [tally(a), tally(b)];
  return { state: q.state - p.state, electrons: q.total - p.total, sites: q.sites - p.sites };
}
/** Variation attendue de chaque étape type : degré d'oxydation, électrons, coordinence. */
export const EXPECTED: readonly (readonly [StepKind, number, number, number])[] = [['coordination', 0, 2, 1], ['dissociation', 0, -2, -1], ['oxidative', 2, 2, 2], ['reductive', -2, -2, -2], ['insertion11', 0, -2, -1], ['insertion12', 0, -2, -1], ['beta', 0, 2, 1]];
export const fits = (p: Path, k: number): readonly [Species, Species] => [p.species[k], p.species[(k + 1) % p.species.length]];
