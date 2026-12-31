// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { LinkKind } from '../../src/core/mechanism';

export interface Spec {
  /** Espèces qui arrivent : SMILES à atomes numérotés, et deux atomes à orienter (angle en degrés). */
  readonly add?: readonly (readonly [string, (readonly [number, number, number?])?])[];
  /** Les nouvelles espèces se placent à gauche. */
  readonly first?: boolean;
  readonly drop?: readonly number[];
  /** Molécules à ramener à gauche. */
  readonly left?: readonly number[];
  /** Molécules à tourner : l'atome a regarde l'atome b sous cet angle. */
  readonly turn?: readonly (readonly [number, number, number])[];
  readonly wedge?: readonly (readonly [number, number, 'up' | 'down' | 'none'])[];
  /** Orbitales de cette étape : « p:2@90,e2 sigma*:3-4,- ». */
  readonly orb?: string;
  readonly go?: string; readonly link?: LinkKind; readonly over?: string;
  /** « français|anglais ». */
  readonly title: string;
  readonly at?: Readonly<Record<number, readonly [number, number]>>;
}
type Kind = readonly [number, number, number?];
const H3O: readonly [string, Kind] = ['[H:90][OH2+:91]', [91, 90, 180]];
const END: Spec = { title: 'Produits|Products' };
const DEPROT = 'Déprotonation|Deprotonation';
const eq = 'equilibrium' as const;
const me = 'resonance' as const;
/** Sommets d'un polygone régulier de côté 1 : pour les transferts cycliques. */
const ring = (tags: readonly number[], spread: Readonly<Record<number, readonly [number, number]>> = {}, turn = 90): Readonly<Record<number, readonly [number, number]>> => {
  const n = tags.length; const r = 0.5 / Math.sin(Math.PI / n);
  return Object.fromEntries(tags.map((t, i) => { const a = (turn * Math.PI) / 180 + (2 * Math.PI * i) / n; const [dx, dy] = spread[t] ?? [0, 0]; return [t, [r * Math.cos(a) + dx, r * Math.sin(a) + dy] as const]; }));
};

/** Un polygone de côté 1 centré où l'on veut ; le premier atome est sous l'angle `turn`. */
const poly = (tags: readonly number[], [cx, cy]: readonly [number, number], turn: number) => ring(tags, Object.fromEntries(tags.map((t) => [t, [cx, cy] as const])), turn);
const PH = '[C]1=[CH][CH]=[CH][CH]=[CH]1';
const PHB = '[CH]1=[CH][CH]=[CH][CH]=[C]1';
const PPH3 = `[P:1](${PH})(${PH})${PH}`;
const RINGS = [[101, 102, 103, 104, 105, 106], [111, 112, 113, 114, 115, 116], [121, 122, 123, 124, 125, 126]] as const;
const tagged = (t: readonly number[]) => `[C:${t[0]}]9=[CH:${t[1]}][CH:${t[2]}]=[CH:${t[3]}][CH:${t[4]}]=[CH:${t[5]}]9`;
/** Triphénylphosphonium à atomes numérotés ; `PHENYLS` le dessine avec deux places libres, à droite et en haut. */
const PPH3P = `[P+:2](${tagged(RINGS[0])})(${tagged(RINGS[1])})${tagged(RINGS[2])}`;
const PHENYLS = { 2: [0, 0] as const, ...[[140, 1], [214, 1.45], [286, 1]].reduce((o, [deg, d], k) => ({ ...o, ...poly(RINGS[k], [(d + 1) * Math.cos((deg * Math.PI) / 180), (d + 1) * Math.sin((deg * Math.PI) / 180)], deg + 180) }), {}) };
const TFA: readonly [string, Kind] = ['[H:8][O:9][C](=[O])[C]([F])([F])[F]', [8, 9]];
const DIBAL = '[Al:1]([CH2][CH]([CH3])[CH3])[CH2][CH]([CH3])[CH3]';// Dessins repris d'une étape à l'autre, dans l'orientation habituelle : chaîne en zigzag, C=O vers le haut.
const FELKIN = { 3: [0, 0], 5: [0.87, -0.5], 6: [0.87, -1.5], ...poly([9, 12, 13, 14, 15, 16], [2.6, 0.5], 210) } as const;
const POLAR = { 3: [0, 0], 4: [0, 1], 5: [0.87, -0.5], 6: [0.87, -1.5], 61: [0, -2], 62: [1.73, -2], 7: [1.73, 0], 8: [2.6, -0.5], 9: [3.46, 0] } as const;
const ALDOL = { 34: [-3.46, 0], 33: [-2.6, 0.5], 32: [-2.6, -1.5], 31: [-2.6, -0.5], 3: [-1.73, 0], 2: [-1.73, 1], 4: [-0.87, -0.5] } as const;
const CHELATE = { 3: [0, 0], 5: [1, 0], 6: [1.31, 0.95], 4: [-0.31, 0.95], 20: [0.5, 1.54], 21: [0, 2.41], 22: [1, 2.41], 61: [2.29, 1.16], 7: [1.6, -0.8] } as const;

export const CATALOGUE: Readonly<Record<string, Readonly<Record<string, readonly Spec[]>>>> = {
'Substitutions et éliminations|Substitutions and eliminations': {
  'Substitution nucléophile SN2|SN2 nucleophilic substitution': [
    { add: [['[OH-:1]'], ['[CH3:2][Br:3]', [2, 3]]], go: '1>2 2-3>3', title: 'Attaque et départ en même temps|Attack and departure at the same time' },
    { title: 'Produits|Products' }],
  'Substitution nucléophile SN1|SN1 nucleophilic substitution': [
    { add: [['[CH3][C:2]([CH3])([CH3])[Br:3]', [2, 3]]], go: '2-3>3', link: 'equilibrium', title: 'Départ du groupe partant : étape lente|Leaving group departs: slow step' },
    { add: [['[H:5][O:6][H]', [6, 5, 90]]], first: true, go: '6>2', title: 'Attaque de l’eau sur le carbocation|Water attacks the carbocation' },
    { add: [['[OH2:8]']], first: true, go: '8>5 5-6>6', title: 'Déprotonation|Deprotonation' },
    { title: 'Produits|Products' }],
  'Synthèse de Williamson|Williamson ether synthesis': [
    { add: [['[H-:3]'], ['[H:1][O:2][CH2][CH3]', [1, 2]]], go: '3>1 1-2>2', title: 'L’hydrure forme l’alcoolate|Hydride forms the alkoxide' },
    { drop: [3], add: [['[CH3:4][I:5]', [4, 5]]], go: '2>4 4-5>5', title: 'Substitution SN2|SN2 substitution' }, END],
  'Alkylation d’une amine|Amine alkylation': [
    { add: [['[H:4][NH2:1]', [4, 1]], ['[CH3:2][I:3]', [2, 3]]], go: '1>2 2-3>3', title: 'Substitution SN2|SN2 substitution' },
    { add: [['[NH3:5]']], first: true, go: '5>4 4-1>1', link: eq, title: 'Une seconde amine sert de base|A second amine acts as the base' }, END],
  'Alcool tertiaire et HBr|Tertiary alcohol and HBr': [
    { add: [['[CH3][C:2]([CH3])([CH3])[OH:3]', [2, 3]], ['[H:4][Br:5]', [4, 5]]], go: '3>4 4-5>5', link: eq, title: 'L’acide transforme OH en bon groupe partant|The acid turns OH into a good leaving group' },
    { go: '2-3>3', link: eq, title: 'Départ de l’eau : étape lente|Water leaves: slow step' },
    { go: '5>2', title: 'L’ion bromure piège le carbocation|Bromide traps the carbocation' }, END],
  'Alcool et chlorure de thionyle|Alcohol and thionyl chloride': [
    { add: [['[H:1][O:2][CH2:3][CH3]', [1, 2]], ['[Cl:4][S:5](=[O:6])[Cl:7]', [5, 6, 90]]], go: '2>5 5-6>6', title: 'Attaque de l’alcool sur le soufre|The alcohol attacks sulfur' },
    { go: '6>5-6 5-4>4', title: 'Départ d’un ion chlorure|A chloride leaves' },
    { add: [['[N:8]1=[CH][CH]=[CH:12][CH]=[CH]1', [12, 8]]], first: true, go: '8>1 1-2>2', title: 'La pyridine capte le proton|Pyridine takes the proton' },
    { go: '4>3 3-2>2-5 5-7>7', title: 'Substitution : SO2 se dégage|Substitution: SO2 is released' }, END],
  'Époxyde à partir d’une chlorhydrine|Epoxide from a chlorohydrin': [
    { add: [['[OH-:6]'], ['[H:1][O:2][CH2:3][CH2:4][Cl:5]', [2, 4]]], go: '6>1 1-2>2', link: eq, title: DEPROT },
    { go: '2>4 4-5>5', title: 'SN2 intramoléculaire : le cycle se ferme|Intramolecular SN2: the ring closes' }, END],
  'Ouverture d’un époxyde en milieu basique|Epoxide opening in base': [
    { add: [['[CH3][O-:1]'], ['[CH3][CH:2]1[CH2:3][O:4]1', [3, 2]]], go: '1>3 3-4>4', title: 'Attaque du carbone le moins encombré|Attack on the less hindered carbon' },
    { add: [['[H:6][O:7][CH3]', [6, 7]]], go: '4>6 6-7>7', title: 'Protonation de l’alcoolate|The alkoxide is protonated' }, END],
  'Ouverture d’un époxyde en milieu acide|Epoxide opening in acid': [
    { add: [['[CH3][C:2]1([CH3])[CH2:3][O:4]1', [2, 3]], H3O], go: '4>90 90-91>91', link: eq, title: 'Protonation de l’époxyde|The epoxide is protonated' },
    { add: [['[H:5][O:6][CH3]', [6, 5, 90]]], first: true, go: '6>2 2-4>4', title: 'Attaque du carbone le plus substitué|Attack on the more substituted carbon' },
    { go: '91>5 5-6>6', link: eq, title: DEPROT }, END],
  'Élimination E2|E2 elimination': [
    { add: [['[CH3][CH2][O-:1]', [1, 1]], ['[H:3][CH2:4][C:5]([CH3])([CH3])[Br:8]', [3, 8]]], go: '1>3 3-4>4-5 5-8>8', title: 'Tout se passe en une étape|Everything happens in one step' },
    { title: 'Produits|Products' }],
  'Élimination E1|E1 elimination': [
    { add: [['[H:3][CH2:4][C:5]([CH3])([CH3])[Br:8]', [3, 8]]], go: '5-8>8', link: 'equilibrium', title: 'Départ du groupe partant : étape lente|Leaving group departs: slow step' },
    { add: [['[OH2:1]']], first: true, go: '1>3 3-4>4-5', title: 'L’eau arrache un proton|Water removes a proton' },
    { title: 'Produits|Products' }],
  'Déshydratation d’un alcool|Dehydration of an alcohol': [
    { add: [['[H:3][CH2:4][C:5]([CH3])([CH3])[OH:8]', [3, 8]], H3O], go: '8>90 90-91>91', link: eq, title: 'Protonation de l’alcool|The alcohol is protonated' },
    { go: '5-8>8', link: eq, title: 'Départ de l’eau : étape lente|Water leaves: slow step' },
    { left: [91], go: '91>3 3-4>4-5', link: eq, title: 'L’eau arrache un proton|Water removes a proton' }, END],
  'Élimination d’Hofmann|Hofmann elimination': [
    { add: [['[OH-:5]'], ['[H:1][CH2:2][CH2:3][N+:4]([CH3])([CH3])[CH3]', [1, 4]]], go: '5>1 1-2>2-3 3-4>4', over: 'Δ', title: 'E2 : l’amine tertiaire s’en va|E2: the tertiary amine leaves' }, END],
  'Crotonisation (E1cB)|Aldol dehydration (E1cB)': [
    { add: [['[OH-:7]'], ['[H:1][CH:2]([CH:3]=[O:4])[CH:5]([CH3:8])[OH:6]', [2, 5]]], go: '7>1 1-2>2-3 3-4>4', link: eq, title: 'Formation de l’énolate|Enolate forms' },
    { at: { 7: [-3.4, 0], 1: [-2.9, 0.87], 5: [0, 0], 8: [-0.87, -0.5], 6: [0, 1], 2: [0.87, -0.5], 3: [1.73, 0], 4: [1.73, 1] }, go: '4>3-4 2-3>2-5 5-6>6', over: 'Δ', title: 'Départ de l’ion hydroxyde|Hydroxide leaves' },
    { title: 'Aldéhyde conjugué et base régénérée|Conjugated aldehyde and regenerated base' }],
  'Inversion de configuration par SN2|Inversion of configuration by SN2': [
    { add: [['[OH-:8]'], ['[Br:3][CH:1]([CH3:2])[C:4](=[O:5])[O-:6]']], at: { 8: [-3, 0], 1: [0, 0], 2: [-0.87, -0.5], 3: [0, 1], 4: [0.87, -0.5], 5: [0.87, -1.5], 6: [1.73, 0] }, wedge: [[1, 3, 'up']], go: '8>1 1-3>3', title: 'Soude concentrée : attaque à l’opposé du brome|Concentrated NaOH: attack opposite bromine' },
    { drop: [3], at: { 8: [0, 1], 1: [0, 0], 2: [-0.87, -0.5], 4: [0.87, -0.5], 5: [0.87, -1.5], 6: [1.73, 0] }, wedge: [[1, 8, 'down']], title: 'Une seule inversion : R devient S|A single inversion: R becomes S' }],
  'Rétention par double SN2|Retention by double SN2': [
    { add: [['[Br:3][CH:1]([CH3:2])[C:4](=[O:5])[O-:6]']], at: { 1: [0, 0], 2: [-0.87, -0.5], 3: [0, 1], 4: [0.87, -0.5], 5: [0.87, -1.5], 6: [1.73, 0] }, wedge: [[1, 3, 'up']], go: '6>1 1-3>3', over: 'Ag2O', title: 'SN2 intramoléculaire par le carboxylate : première inversion|Intramolecular SN2 by the carboxylate: first inversion' },
    { drop: [3], add: [['[OH-:8]']], first: true, at: { 8: [-3, 0], 1: [0, 0], 2: [-0.87, -0.5], 6: [0.5, 0.87], 4: [1, 0], 5: [1.87, -0.5] }, wedge: [[1, 2, 'down']], go: '8>1 1-6>6', title: 'L’ion hydroxyde ouvre l’α-lactone : seconde inversion|Hydroxide opens the α-lactone: second inversion' },
    { at: { 8: [0, 1], 1: [0, 0], 2: [-0.87, -0.5], 4: [0.87, -0.5], 5: [0.87, -1.5], 6: [1.73, 0] }, wedge: [[1, 8, 'up']], title: 'Deux inversions : la configuration R est conservée|Two inversions: the R configuration is kept' }],
  'Assistance anchimérique par le soufre|Neighbouring group participation by sulfur': [
    { add: [[`${PHB}[S:1][CH2:2][CH2:3][Cl:4]`, [1, 3]]], go: '1>3 3-4>4', title: 'Le soufre chasse le chlorure : SN2 intramoléculaire|Sulfur displaces chloride: intramolecular SN2' },
    { drop: [4], add: [['[OH-:8]']], go: '8>3 3-1>1', title: 'L’ion hydroxyde ouvre l’épisulfonium|Hydroxide opens the episulfonium' },
    { title: 'Réaction 600 fois plus rapide que sans soufre|600 times faster than without sulfur' }],
  'β-Chloroamine et soude|β-Chloroamine and NaOH': [
    { add: [['[CH3][N:1]([CH3])[CH2:2][CH:3]([CH3])[Cl:4]', [1, 3]]], go: '1>3 3-4>4', title: 'L’azote chasse le chlorure : ion aziridinium|Nitrogen displaces chloride: aziridinium ion' },
    { drop: [4], add: [['[OH-:8]']], go: '8>2 2-1>1', title: 'HO– attaque le carbone le moins encombré|HO– attacks the less hindered carbon' },
    { title: 'L’azote a changé de carbone|Nitrogen has changed carbon' }],
  'β-Chloroamine et eau|β-Chloroamine and water': [
    { add: [['[CH3][N:1]([CH3])[CH:3]([CH3])[CH2:2][Cl:4]', [1, 2]]], go: '1>2 2-4>4', title: 'Le même ion aziridinium se forme|The same aziridinium ion forms' },
    { drop: [4], add: [['[H:5][O:6][H]', [6, 5, 90]]], first: true, go: '6>3 3-1>1', title: 'L’eau attaque le carbone le plus substitué|Water attacks the more substituted carbon' },
    { go: '1>5 5-6>6', title: 'L’amine capte le proton|The amine takes the proton' }, END],
  'Substitution SN2′|SN2′ substitution': [
    { add: [['[CH3][O-:5]', [1, 1]], [`[CH3][CH:1]=[CH:2][CH:3]([Cl:4])${PH}`, [1, 3]]], go: '5>1 1-2>2-3 3-4>4', title: 'Attaque au bout de la double liaison|Attack at the far end of the double bond' },
    { title: 'L’alcène formé est conjugué au phényle|The new alkene is conjugated with the phenyl' }],
  'Échange d’halogène (Finkelstein)|Halogen exchange (Finkelstein)': [
    { add: [['[I-:1]'], ['[CH3][C](=[O])[CH2:2][Cl:3]', [2, 3]]], go: '1>2 2-3>3', over: 'acétone', title: 'SN2 accélérée par le carbonyle voisin|SN2 sped up by the neighbouring carbonyl' },
    { title: 'NaCl précipite dans l’acétone|NaCl precipitates in acetone' }],
  'Réaction de Mitsunobu|Mitsunobu reaction': [
    { add: [[PPH3, [1, 1]], ['[CH3][CH2][O][C](=[O])[N:2]=[N:3][C](=[O])[O][CH2][CH3]', [2, 3, 90]]], go: '1>2 2-3>3', title: 'La phosphine s’additionne sur le DEAD|The phosphine adds to DEAD' },
    { add: [['[H:7][O:6][C](=[O])[CH3]', [7, 6]]], go: '3>7 7-6>6', title: 'L’acide carboxylique protone l’azote|The carboxylic acid protonates nitrogen' },
    { add: [['[H:9][O:10][CH:11]([CH3:12])[CH2:13][CH3:14]', [10, 11, -90]]], wedge: [[11, 10, 'down']], go: '6>9 9-10>10', link: eq, title: 'Déprotonation de l’alcool R|The R alcohol is deprotonated' },
    { left: [10], go: '10>1 1-2>2', title: 'L’alcoolate se lie au phosphore|The alkoxide binds phosphorus' },
    { go: '2>9 9-6>6', title: 'L’anion azoté reprend le proton de l’acide|The nitrogen anion takes the proton of the acid' },
    { drop: [2], go: '6>11 11-10>10-1', title: 'SN2 par le carboxylate : PPh3=O s’en va|SN2 by the carboxylate: PPh3=O leaves' },
    { wedge: [[11, 6, 'up']], title: 'Ester S : configuration inversée|S ester: inverted configuration' }],
  'Réaction d’Appel|Appel reaction': [
    { add: [[PPH3, [1, 1]], ['[Br:2][C:3]([Br])([Br])[Br]', [2, 3]]], go: '1>2 2-3>3', title: 'La phosphine capte un brome de CBr4|The phosphine takes a bromine from CBr4' },
    { add: [['[H:4][O:5][CH:6]([CH3:7])[CH2:8][CH3:9]', [5, 6, -90]]], wedge: [[6, 5, 'down']], go: '3>4 4-5>5', title: 'Déprotonation de l’alcool R|The R alcohol is deprotonated' },
    { drop: [3], left: [5], go: '5>1 1-2>2', title: 'L’alcoolate se lie au phosphore|The alkoxide binds phosphorus' },
    { go: '2>6 6-5>5-1', title: 'SN2 par le bromure : PPh3=O s’en va|SN2 by bromide: PPh3=O leaves' },
    { wedge: [[6, 2, 'up']], title: 'Bromure S : configuration inversée|S bromide: inverted configuration' }],
  'Migration d’un alkyle et E1|Alkyl shift and E1': [
    { add: [['[CH3][C:3]([CH3:4])([CH3])[C:2]([H:7])([CH3])[OH:1]', [3, 2]], ['[H:5][Br:6]', [5, 6]]], go: '1>5 5-6>6', link: eq, title: 'Protonation de l’alcool|The alcohol is protonated' },
    { go: '2-1>1', link: eq, title: 'Départ de l’eau : carbocation secondaire|Water leaves: secondary carbocation' },
    { drop: [6], go: '3-4>4-2', title: 'Migration d’un méthyle : carbocation tertiaire|Methyl shift: tertiary carbocation' },
    { go: '1>7 7-2>2-3', title: 'Départ du proton : alcène le plus substitué|Proton loss: most substituted alkene' }, END],
  'E1cB d’un β-chlorodiester|E1cB of a β-chloro diester': [
    { add: [['[CH3][CH2][O-:1]', [1, 1]], ['[H:2][C:3]([CH2:4][Cl:5])([C:6](=[O:7])[O][CH2][CH3])[C](=[O])[O][CH2][CH3]', [3, 6]]], go: '1>2 2-3>3-6 6-7>7', link: eq, title: 'Le H entre deux esters part en premier|The H between two esters leaves first' },
    { go: '7>6-7 3-6>3-4 4-5>5', title: 'Départ de l’ion chlorure|Chloride leaves' }, END],
  'Élimination de Cope (N-oxyde)|Cope elimination (N-oxide)': [
    { add: [['[O-:1][N+:2]([CH3:21])([CH3:22])[CH2:3][C:4]1([H:5])[CH2:6][CH2:7][CH2:8][CH2:9][CH2:10]1']], at: { 4: [0, 0], 3: [1, 0], 2: [1.31, 0.95], 1: [0.5, 1.54], 5: [-0.31, 0.95], 21: [2.29, 0.76], 22: [1.75, 1.85], 6: [0.5, -0.87], 7: [0, -1.73], 8: [-1, -1.73], 9: [-1.5, -0.87], 10: [-1, 0] }, go: '1>1-5 5-4>4-3 3-2>2', over: '110 °C', title: 'Élimination syn dans un cycle à cinq|Syn elimination through a five-membered ring' },
    { title: 'Alcène et hydroxylamine|Alkene and hydroxylamine' }],
  'Élimination d’un sélénoxyde|Selenoxide elimination': [
    { add: [['[O-:1][Se+:2]([C:21]2=[CH:22][CH:23]=[CH:24][CH:25]=[CH:26]2)[CH:3]3[C:6](=[O:11])[CH2:7][CH2:8][CH2:9][CH:4]3[H:5]']], at: { 4: [0, 0], 3: [1, 0], 2: [1.31, 0.95], 1: [0.5, 1.54], 5: [-0.31, 0.95], 6: [1.5, -0.87], 7: [1, -1.73], 8: [0, -1.73], 9: [-0.5, -0.87], 11: [2.5, -0.87], ...poly([21, 22, 23, 24, 25, 26], [3.21, 1.57], 198) }, go: '1>1-5 5-4>4-3 3-2>2', title: 'Élimination syn dès la température ambiante|Syn elimination at room temperature' },
    { title: 'Cyclohexénone et acide sélénénique|Cyclohexenone and selenenic acid' }],
  'Déshydratation de Burgess|Burgess dehydration': [
    { add: [['[H:1][O:2][CH:3]([CH3:31])[C:4]([H:5])([CH3:41])[CH3:42]', [2, 3]], ['[CH3:63][O:62][C:61](=[O:64])[N-:6][S:7](=[O:71])(=[O:72])[N+:8]([CH2:81][CH3:82])([CH2:83][CH3:84])[CH2:85][CH3:86]', [6, 7]]], go: '2>7 7-8>8', title: 'L’alcool remplace la triéthylamine sur le soufre|The alcohol replaces triethylamine on sulfur' },
    { at: { 7: [0, 0], 6: [-1, 0], 61: [-1.5, 0.87], 64: [-1, 1.73], 62: [-2.5, 0.87], 63: [-3, 1.73], 71: [0, 1], 72: [0, -1], 2: [1, 0], 1: [1.5, 0.87], 3: [1.5, -0.87], 31: [1, -1.73], 4: [2.5, -0.87], 5: [2.5, 0.13], 41: [3.5, -0.87], 42: [2.5, -1.87], 8: [6, 1.2], 81: [6, 2.2], 82: [6.87, 2.7], 83: [6.87, 0.7], 84: [7.73, 1.2], 85: [5.13, 0.7], 86: [5.13, -0.3] }, go: '8>1 1-2>2', title: 'La triéthylamine capte le proton|Triethylamine takes the proton' },
    { drop: [8], at: { ...ring([4, 5, 6, 7, 2, 3], {}, 210), 41: [-1.85, -0.7], 42: [-1.1, -1.47], 31: [-1.73, 1], 71: [1.29, 1.41], 72: [1.87, 0.41], 61: [1.73, -1], 64: [1.73, -2], 62: [2.6, -0.5], 63: [3.46, -1] }, go: '6>6-5 5-4>4-3 3-2>2', title: 'Élimination syn dans un cycle à six|Syn elimination through a six-membered ring' },
    { at: { 3: [0, 0], 4: [1, 0], 31: [-0.5, -0.87], 41: [1.5, 0.87], 42: [1.5, -0.87], 7: [4.5, 0], 6: [5.5, 0], 5: [5.8, 0.95], 2: [4.5, 1], 71: [4.5, -1], 72: [3.5, 0], 61: [6.2, -0.71], 64: [5.95, -1.68], 62: [7.17, -0.46], 63: [7.87, -1.17] }, title: 'Alcène trisubstitué|Trisubstituted alkene' }],
},
'Additions sur les alcènes|Additions to alkenes': {
  'Addition de HBr sur un alcène|Addition of HBr to an alkene': [
    { add: [['[CH2:1]=[C:2]([CH3])[CH3]', [2, 1]], ['[H:4][Br:5]', [4, 5]]], go: '1-2>1-4 4-5>5', title: 'Le proton va sur le carbone le moins substitué|The proton goes to the less substituted carbon' },
    { go: '5>2', title: 'L’ion bromure piège le carbocation le plus stable|Bromide traps the more stable carbocation' },
    { title: 'Produit de Markovnikov|Markovnikov product' }],
  'Hydratation acide d’un alcène|Acid hydration of an alkene': [
    { add: [['[CH2:1]=[C:2]([CH3])[CH3]', [2, 1]], H3O], go: '1-2>1-90 90-91>91', link: eq, title: 'Protonation : le carbocation tertiaire se forme|Protonation: the tertiary carbocation forms' },
    { add: [['[H:5][O:6][H]', [6, 5, 90]]], first: true, go: '6>2', link: eq, title: 'Attaque de l’eau|Water attacks' },
    { go: '91>5 5-6>6', link: eq, title: DEPROT }, END],
  'Réarrangement d’un carbocation|Carbocation rearrangement': [
    { add: [['[CH3][C:3]([H:4])([CH3])[CH:2]=[CH2:1]', [3, 2]], ['[H:5][Br:6]', [5, 6]]], go: '1-2>1-5 5-6>6', title: 'Protonation : carbocation secondaire|Protonation: secondary carbocation' },
    { go: '3-4>4-2', title: 'Migration d’hydrure : carbocation tertiaire|Hydride shift: tertiary carbocation' },
    { go: '6>3', title: 'Piégeage par l’ion bromure|Trapping by bromide' }, END],
  'Bromation d’un alcène|Bromination of an alkene': [
    { add: [['[CH2]1[CH2][CH2][CH2][CH:5]=[CH:4]1', [4, 5, -90]], ['[Br:6][Br:7]', [6, 7]]], go: '4-5>4-6 6>5 6-7>7', title: 'Formation de l’ion bromonium|Bromonium ion forms' },
    { left: [7], go: '7>5 5-6>6', title: 'Attaque du bromure, du côté opposé au pont|Bromide attacks from the side opposite the bridge' },
    { wedge: [[5, 7, 'up'], [4, 6, 'down']], title: 'Produit trans|Trans product' }],
  'Formation d’une bromhydrine|Bromohydrin formation': [
    { add: [['[CH3][CH:5]=[CH2:4]', [5, 4, -90]], ['[Br:6][Br:7]', [6, 7]]], go: '4-5>4-6 6>5 6-7>7', title: 'Formation de l’ion bromonium|Bromonium ion forms' },
    { add: [['[H:8][O:9][H]', [9, 8, 90]]], first: true, go: '9>5 5-6>6', title: 'L’eau attaque le carbone le plus substitué|Water attacks the more substituted carbon' },
    { add: [['[OH2:10]']], first: true, go: '10>8 8-9>9', title: DEPROT }, END],
  'Hydroboration-oxydation|Hydroboration–oxidation': [
    { add: [['[CH3:9][CH:3]=[CH2:4]', [3, 4]], ['[H:2][BH2:1]', [2, 1]]], at: { 9: [-0.87, -0.5], 3: [0, 0], 4: [1, 0], 2: [0, 1.7], 1: [1, 1.7] }, go: '3-4>4-1 1-2>2-3', title: 'Addition syn : le bore va au bout de la chaîne|Syn addition: boron goes to the chain end' },
    { add: [['[OH:6][O-:5]', [6, 5]]], first: true, go: '5>1', title: 'L’ion hydroperoxyde se lie au bore|Hydroperoxide binds boron' },
    { go: '4-1>4-5 5-6>6', title: 'Le carbone migre du bore vers l’oxygène|Carbon migrates from boron to oxygen' },
    { left: [6], go: '6>1 1-5>5', title: 'L’ion hydroxyde libère l’alcoolate|Hydroxide releases the alkoxide' },
    { add: [['[H:7][OH:8]', [7, 8]]], go: '5>7 7-8>8', title: 'Protonation|Protonation' },
    { title: 'Alcool anti-Markovnikov|Anti-Markovnikov alcohol' }],
  'Époxydation par un peracide|Epoxidation by a peracid': [
    { add: [['[CH3:8][C:1](=[O:2])[O:3][O:4][H:5]'], ['[CH2:6]=[CH2:7]']], at: { ...ring([1, 2, 5, 4, 3], {}, 198), 8: [-1.76, -0.57], 6: [2.4, 1.2], 7: [2.4, 0.2] }, go: '6-7>6-4 3-4>3-1 1-2>2-5 5-4>4-7', title: 'Tout se passe en une étape, en « papillon »|One concerted “butterfly” step' }, END],
  'Dihydroxylation par OsO4|Dihydroxylation with OsO4': [
    { add: [['[Os:2](=[O:1])(=[O:3])(=[O:8])=[O:9]'], ['[CH2:4]=[CH2:5]']], at: { 2: [0, 0], 1: [0.71, 0.71], 3: [0.71, -0.71], 8: [-0.71, 0.71], 9: [-0.71, -0.71], 4: [2.4, 0.5], 5: [2.4, -0.5] }, go: '4-5>4-1 1-2>2 2-3>3-5', title: 'Cycloaddition syn|Syn cycloaddition' },
    { title: 'Ester d’osmium, hydrolysé ensuite en diol|Osmate ester, then hydrolysed to the diol' }],
  'Ozonolyse|Ozonolysis': [
    { add: [['[O:1]=[O+:2][O-:3]'], ['[CH3:6][CH:4]=[CH:5][CH3:7]']], at: { 2: [-0.5, 0], 3: [0, 0.87], 1: [0, -0.87], 4: [1.9, 0.5], 5: [1.9, -0.5], 6: [2.77, 1], 7: [2.77, -1] }, go: '3>3-4 4-5>5-1 1-2>2', title: 'Cycloaddition de l’ozone|Ozone cycloaddition' },
    { go: '4-5>5-1 1-2>2 3>3-4', title: 'Le molozonide se coupe en deux|The molozonide splits in two' },
    { go: '2>5 5-1>1-4 4-3>3', title: 'Recombinaison des deux morceaux|The two pieces recombine' },
    { title: 'Ozonide, réduit ensuite en deux aldéhydes|Ozonide, then reduced to two aldehydes' }],
  'Cyclopropanation par le dichlorocarbène|Dichlorocarbene cyclopropanation': [
    { add: [['[OH-:4]'], ['[H:1][C:2]([Cl:3])([Cl])[Cl]', [1, 2]]], go: '4>1 1-2>2', link: eq, title: 'Déprotonation du chloroforme|Chloroform is deprotonated' },
    { go: '2-3>3', title: 'Départ d’un ion chlorure : le carbène se forme|Chloride leaves: the carbene forms' },
    { drop: [4, 3], add: [['[CH2:5]=[CH2:6]', [5, 6, 90]]], go: '5-6>6-2 2>5', title: 'Addition sur l’alcène en une étape|One-step addition to the alkene' }, END],
  'Addition d’un alcool sur un alcène|Addition of an alcohol to an alkene': [
    { add: [['[CH2:1]=[C:2]([CH3])[CH3]', [2, 1]], ['[H:90][OH+:91][CH3]', [91, 90, 180]]], go: '1-2>1-90 90-91>91', link: eq, over: 'HBF4', title: 'Protonation : carbocation tertiaire|Protonation: tertiary carbocation' },
    { add: [['[H:5][O:6][CH3]', [6, 5, 90]]], first: true, drop: [91], go: '6>2', link: eq, title: 'Attaque du méthanol|Methanol attacks' },
    { add: [['[OH:7][CH3]']], first: true, go: '7>5 5-6>6', link: eq, title: DEPROT },
    { title: 'Éther tertiaire (MTBE)|Tertiary ether (MTBE)' }],
  'Bromolactonisation|Bromolactonisation': [
    { add: [['[O-:1][C:2](=[O:9])[CH2:3][CH2:4][CH:5]=[CH2:6]'], ['[Br:7][Br:8]']], at: { 5: [0, 0], 6: [1, 0], 4: [-0.31, -0.95], 3: [-1.31, -0.95], 2: [-1.62, 0], 1: [-0.81, 0.59], 9: [-2.57, 0.31], 7: [0.5, 1.9], 8: [0.5, 2.9] }, go: '5-6>6-7 7>5 7-8>8', title: 'Formation de l’ion bromonium|Bromonium ion forms' },
    { drop: [8], go: '1>5 5-7>7', title: 'Le carboxylate ouvre le pont, côté le plus substitué|The carboxylate opens the bridge at the more substituted carbon' },
    { title: 'Lactone à cinq chaînons|Five-membered lactone' }],
  'Époxydation d’une énone par H2O2|Epoxidation of an enone with H2O2': [
    { add: [['[OH:5][O-:6]', [5, 6]], ['[CH2:1]=[CH:2][C:3](=[O:4])[CH3]', [1, 3]]], go: '6>1 1-2>2-3 3-4>4', link: eq, over: 'NaOH', title: 'L’ion hydroperoxyde s’additionne en 1,4|Hydroperoxide adds 1,4' },
    { go: '4>3-4 2-3>2-6 6-5>5', title: 'Le cycle se ferme, HO– s’en va|The ring closes, HO– leaves' },
    { title: 'Époxycétone et base régénérée|Epoxy ketone and regenerated base' }],
  'Hydroboration d’un alcyne|Hydroboration of an alkyne': [
    { add: [['[CH3:9][C:3]#[CH:4]'], ['[H:2][B:1]([CH3:10])[CH3:11]']], at: { 9: [-1, 0], 3: [0, 0], 4: [1, 0], 2: [0, 1.7], 1: [1, 1.7], 10: [1.5, 2.57], 11: [2, 1.5] }, go: '3-4>4-1 1-2>2-3', title: 'Addition syn : le bore va au bout de la chaîne|Syn addition: boron goes to the chain end' },
    { add: [['[OH:6][O-:5]', [6, 5]]], first: true, go: '5>1', title: 'L’ion hydroperoxyde se lie au bore|Hydroperoxide binds boron' },
    { go: '4-1>4-5 5-6>6', title: 'Le carbone migre du bore vers l’oxygène|Carbon migrates from boron to oxygen' },
    { left: [6], go: '6>1 1-5>5', title: 'L’ion hydroxyde libère l’énolate|Hydroxide releases the enolate' },
    { drop: [1], add: [['[H:7][OH:8]', [7, 8]]], go: '5>5-4 4-3>3-7 7-8>8', title: 'Protonation sur le carbone|Protonation on carbon' },
    { title: 'Aldéhyde, et non la cétone de l’hydratation|An aldehyde, not the ketone given by hydration' }],
  'Cyclopropanation par CH2Cl2 et MeLi|Cyclopropanation with CH2Cl2 and MeLi': [
    { add: [['[Li:5][CH3:4]', [5, 4]], ['[H:1][CH:2]([Cl:3])[Cl:12]', [1, 2]]], go: '5-4>4-1 1-2>2', title: 'Déprotonation du dichlorométhane|Dichloromethane is deprotonated' },
    { drop: [4], go: '2-3>3', title: 'Départ d’un ion chlorure : le chlorocarbène se forme|Chloride leaves: chlorocarbene forms' },
    { drop: [5, 3], add: [['[CH2:8]1[CH2:9][CH2:10][CH2:11][CH:7]=[CH:6]1', [7, 6, 90]]], go: '6-7>7-2 2>6', title: 'Addition syn sur l’alcène|Syn addition to the alkene' },
    { at: { ...ring([6, 7, 11, 10, 9, 8], {}, 150), 2: [-1.73, 0], 12: [-2.73, 0] }, title: 'Chlorocyclopropane|Chlorocyclopropane' }],
  'Dihydroxylation par KMnO4 dilué|Dihydroxylation with dilute KMnO4': [
    { add: [['[Mn:2](=[O:1])(=[O:3])(=[O:8])[O-:9]'], ['[CH3:6][CH:4]=[CH:5][CH3:7]']], at: { 2: [0, 0], 1: [0.71, 0.71], 3: [0.71, -0.71], 8: [-0.71, 0.71], 9: [-0.71, -0.71], 4: [2.4, 0.5], 5: [2.4, -0.5], 6: [3.27, 1], 7: [3.27, -1] }, go: '4-5>4-1 1-2>2 2-3>3-5', title: 'Cycloaddition syn sur l’alcène Z|Syn cycloaddition to the Z alkene' },
    { wedge: [[4, 6, 'up'], [5, 7, 'up']], title: 'Ester cyclique, hydrolysé en diol méso|Cyclic ester, hydrolysed to the meso diol' }],
  'Réduction de l’ozonide par Me2S|Ozonide reduction by Me2S': [
    { add: [['[CH3][S:6][CH3]', [6, 6]], ['[CH3:7][CH:1]1[O:2][CH:3]([CH3:8])[O:4][O:5]1', [4, 3]]], go: '6>4 4-5>5-1 1-2>2-3 3-4>4', title: 'Le soufre prend un oxygène, le cycle s’ouvre|Sulfur takes an oxygen, the ring opens' },
    { title: 'Deux aldéhydes et du DMSO|Two aldehydes and DMSO' }],
},
'Aldéhydes et cétones|Aldehydes and ketones': {
  'Addition d’un organomagnésien|Addition of a Grignard reagent': [
    { add: [['[CH3:1][Mg:2][Br]', [2, 1]], ['[CH3][C:4](=[O:5])[CH3]', [4, 5, 90]]], go: '1-2>1-4 4-5>5', title: 'Addition sur le carbonyle|Addition to the carbonyl' },
    { add: [H3O], go: '5>90 90-91>91', title: 'Hydrolyse acide|Acidic work-up' },
    { title: 'Produits|Products' }],
  'Réduction par le borohydrure|Borohydride reduction': [
    { add: [['[BH3-:1][H:2]', [1, 2]], ['[CH3][C:4](=[O:5])[CH3]', [4, 5, 90]]], go: '1-2>2-4 4-5>5', title: 'Transfert d’un hydrure|Hydride transfer' },
    { add: [H3O], go: '5>90 90-91>91', title: 'Hydrolyse|Hydrolysis' },
    { title: 'Produits|Products' }],
  'Formation d’une cyanhydrine|Cyanohydrin formation': [
    { add: [['[N]#[C-:1]', [1, 1]], ['[CH3][C:4](=[O:5])[CH3]', [4, 5, 90]]], go: '1>4 4-5>5', link: eq, title: 'Attaque de l’ion cyanure|Cyanide attacks' },
    { add: [['[H:6][C:7]#[N]', [6, 7]]], go: '5>6 6-7>7', link: eq, title: 'Protonation : le cyanure est régénéré|Protonation: cyanide is regenerated' }, END],
  'Acétalisation|Acetal formation': [
    { add: [['[CH3][CH:1]=[O:2]', [1, 2, 90]], H3O], go: '2>90 90-91>91', link: eq, title: 'Protonation du carbonyle|Carbonyl protonation' },
    { add: [['[H:5][O:6][CH3]', [6, 5, 90]]], first: true, go: '6>1 1-2>2', link: eq, title: 'Attaque du méthanol|Methanol attacks' },
    { go: '91>5 5-6>6', link: eq, title: 'Déprotonation : hémiacétal|Deprotonation: hemiacetal' },
    { go: '2>5 5-91>91', link: eq, title: 'Protonation du groupe OH|The OH group is protonated' },
    { go: '6>6-1 1-2>2', link: eq, title: 'Départ de l’eau|Water leaves' },
    { add: [['[H:7][O:8][CH3]', [8, 7, 90]]], first: true, go: '8>1 1-6>6', link: eq, title: 'Attaque d’un second méthanol|A second methanol attacks' },
    { go: '91>7 7-8>8', link: eq, title: DEPROT },
    { title: 'Acétal, eau et catalyseur régénéré|Acetal, water and regenerated catalyst' }],
  'Formation d’une imine|Imine formation': [
    { add: [['[H:5][N:6]([H:7])[CH3]', [6, 5, 90]], ['[CH3][C:1](=[O:2])[CH3]', [1, 2, 90]]], go: '6>1 1-2>2', link: eq, title: 'Attaque de l’amine|The amine attacks' },
    { add: [H3O], go: '2>90 90-91>91', link: eq, title: 'Protonation de l’oxygène|Oxygen is protonated' },
    { go: '91>5 5-6>6', link: eq, title: 'Déprotonation de l’azote : hémiaminal|Nitrogen is deprotonated: hemiaminal' },
    { go: '2>5 5-91>91', link: eq, title: 'Protonation du groupe OH|The OH group is protonated' },
    { go: '6>6-1 1-2>2', link: eq, title: 'Départ de l’eau : ion iminium|Water leaves: iminium ion' },
    { go: '91>7 7-6>6', link: eq, title: DEPROT },
    { title: 'Imine, eau et catalyseur régénéré|Imine, water and regenerated catalyst' }],
  'Réaction de Wittig|Wittig reaction': [
    { add: [[`[CH2-:1]${PPH3P}`], ['[CH3:9][C:4](=[O:5])[CH3:10]']], at: { ...PHENYLS, 1: [1, 0], 5: [0, 2.6], 4: [1, 2.6], 9: [1.5, 3.47], 10: [1.87, 2.1] }, go: '1>4 4-5>5-2', title: 'L’ylure s’additionne sur la cétone|The ylide adds to the ketone' },
    { at: { ...PHENYLS, 1: [1, 0], 5: [0, 1], 4: [1, 1], 9: [1.26, 1.97], 10: [1.97, 1.26] }, go: '1-2>1-4 4-5>5-2', title: 'L’oxaphosphétane se coupe en deux|The oxaphosphetane splits in two' },
    { title: 'Alcène et oxyde de phosphine|Alkene and phosphine oxide' }],
  'Tautomérie céto-énolique, milieu acide|Keto–enol tautomerism, acid': [
    { add: [['[H:1][CH2:2][C:3](=[O:4])[CH3]', [3, 4, 90]], H3O], go: '4>90 90-91>91', link: eq, title: 'Protonation du carbonyle|Carbonyl protonation' },
    { left: [91], go: '91>1 1-2>2-3 3-4>4', link: eq, title: 'L’eau arrache un proton en α|Water removes an α proton' },
    { title: 'Énol|Enol' }],
  'Tautomérie céto-énolique, milieu basique|Keto–enol tautomerism, base': [
    { add: [['[OH-:5]'], ['[H:1][CH2:2][C:3](=[O:4])[CH3]', [3, 4, 90]]], go: '5>1 1-2>2-3 3-4>4', link: eq, title: 'Formation de l’énolate|Enolate forms' },
    { go: '4>1 1-5>5', link: eq, title: 'Protonation sur l’oxygène|Protonation on oxygen' },
    { title: 'Énol|Enol' }],
  'Bromation en α d’une cétone|α-Bromination of a ketone': [
    { add: [['[H:1][O:2][C:3]([CH3])=[CH2:4]', [3, 4]], ['[Br:5][Br:6]', [5, 6]]], go: '2>2-3 3-4>4-5 5-6>6', title: 'L’énol attaque le dibrome|The enol attacks bromine' },
    { go: '6>1 1-2>2', title: DEPROT }, END],
  'Alkylation d’un énolate|Enolate alkylation': [
    { add: [['[NH2-:6]'], ['[H:7][CH2:3][C:2](=[O:1])[CH3]', [3, 2]]], go: '6>7 7-3>3-2 2-1>1', title: 'La base forte forme l’énolate|The strong base forms the enolate' },
    { drop: [6], add: [['[I:5][CH3:4]', [5, 4]]], first: true, go: '1>1-2 2-3>3-4 4-5>5', title: 'Substitution SN2 par le carbone|SN2 substitution through carbon' }, END],
  'Aldolisation en milieu basique|Base-catalysed aldol addition': [
    { add: [['[OH-:1]'], ['[H:2][CH2:3][CH:4]=[O:5]', [2, 4]]], go: '1>2 2-3>3-4 4-5>5', link: 'equilibrium', title: 'Formation de l’énolate|Enolate forms' },
    { add: [['[CH3][CH:7]=[O:8]', [7, 8, 90]]], first: true, left: [1], go: '5>4-5 3-4>3-7 7-8>8', link: 'equilibrium', title: 'Addition sur un second aldéhyde|Addition to a second aldehyde' },
    { go: '8>2 2-1>1', link: 'equilibrium', title: 'Protonation : la base est régénérée|Protonation: the base is regenerated' },
    { title: 'Aldol|Aldol' }],
  'Addition de Michael|Michael addition': [
    { add: [['[O-:1][C:2]([CH3])=[CH:3][C](=[O])[CH3]', [2, 3]], ['[CH2:4]=[CH:5][C:6](=[O:7])[CH3]', [4, 6]]], go: '1>1-2 2-3>3-4 4-5>5-6 6-7>7', title: 'Addition 1,4 sur l’énone|1,4-addition to the enone' },
    { add: [['[H:8][OH:9]', [8, 9]]], go: '7>6-7 5-6>5-8 8-9>9', title: 'Protonation du nouvel énolate|The new enolate is protonated' }, END],
  'Réaction de Cannizzaro|Cannizzaro reaction': [
    { add: [['[H:7][O-:4]', [7, 4]], ['[H:1][C:2]([H])=[O:3]', [2, 3, 90]]], go: '4>2 2-3>3', link: eq, title: 'Addition de l’ion hydroxyde|Hydroxide adds' },
    { add: [['[CH2:5]=[O:6]', [5, 6, 90]]], go: '3>2-3 2-1>1-5 5-6>6', title: 'Transfert d’hydrure vers une seconde molécule|Hydride transfer to a second molecule' },
    { go: '6>7 7-4>4', title: 'Réaction acide-base|Acid–base reaction' },
    { title: 'Méthanoate et méthanol|Formate and methanol' }],
  'Réaction de Baeyer-Villiger|Baeyer–Villiger reaction': [
    { add: [['[CH3][C:1](=[O:2])[C:3]1=[CH][CH]=[CH][CH]=[CH]1', [1, 2, 90]], H3O], go: '2>90 90-91>91', link: eq, title: 'Protonation de la cétone|The ketone is protonated' },
    { add: [['[H:5][O:6][O:7][C:8](=[O:9])[CH3]', [8, 6]]], first: true, go: '6>1 1-2>2', link: eq, title: 'Attaque du peracide|The peracid attacks' },
    { go: '91>5 5-6>6', link: eq, title: 'Déprotonation : intermédiaire de Criegee|Deprotonation: Criegee intermediate' },
    { go: '2>1-2 1-3>3-6 6-7>7', title: 'Le phényle migre vers l’oxygène|The phenyl group migrates to oxygen' },
    { go: '7>90 90-2>2', title: DEPROT },
    { title: 'Ester et acide éthanoïque|Ester and acetic acid' }],
  'Préparation d’un ylure de phosphonium|Preparation of a phosphonium ylide': [
    { add: [[PPH3, [1, 1]], ['[CH3][C:2]([H:6])([H])[I:3]', [2, 3]]], go: '1>2 2-3>3', title: 'Substitution SN2 : sel de phosphonium|SN2 substitution: phosphonium salt' },
    { drop: [3], add: [['[Li:5][CH2:4][CH2][CH2][CH3]', [5, 4, 180]]], first: true, go: '5-4>4-6 6-2>2', title: 'Le butyllithium arrache un H acide|Butyllithium removes an acidic H' },
    { drop: [4, 5], go: '2>2-1', link: me, title: 'Ylure : forme chargée…|Ylide: charged form…' },
    { title: '… et forme à double liaison P=C|… and P=C double-bond form' }],
  'Wittig avec un ylure non stabilisé|Wittig with a non-stabilised ylide': [
    { add: [[`[CH3:11][CH-:1]${PPH3P}`], ['[C:9]1([CH:4]=[O:5])=[CH:12][CH:13]=[CH:14][CH:15]=[CH:16]1']], at: { ...PHENYLS, 1: [1, 0], 11: [1.87, -0.5], 5: [0, 2.6], 4: [1, 2.6], ...poly([9, 12, 13, 14, 15, 16], [2.41, 4.01], 225) }, go: '1>4 4-5>5-2', title: 'Cycloaddition [2+2]|[2+2] cycloaddition' },
    { at: { ...PHENYLS, 1: [1, 0], 11: [1.87, -0.5], 5: [0, 1], 4: [1, 1], ...poly([9, 12, 13, 14, 15, 16], [2.41, 2.41], 225) }, wedge: [[1, 11, 'up'], [4, 9, 'up']], go: '1-2>1-4 4-5>5-2', title: 'L’oxaphosphétane cis, formé plus vite, se coupe|The cis oxaphosphetane, formed faster, splits' },
    { title: 'Alcène Z, produit cinétique|Z alkene, kinetic product' }],
  'Réaction de Michaelis-Arbuzov|Michaelis–Arbuzov reaction': [
    { add: [['[CH3][CH2][O][P:1]([O][CH2][CH3])[O:2][CH2:3][CH3]', [1, 2, 90]], ['[Br:4][CH2:5][C](=[O])[O][CH2][CH3]', [5, 4, 90]]], go: '1>5 5-4>4', title: 'Première SN2 : le phosphore attaque|First SN2: phosphorus attacks' },
    { go: '4>3 3-2>2-1', title: 'Seconde SN2 : la liaison P=O se forme|Second SN2: the P=O bond forms' },
    { title: 'Phosphonate et bromoéthane|Phosphonate and bromoethane' }],
  'Réaction de Horner-Wadsworth-Emmons|Horner–Wadsworth–Emmons reaction': [
    { add: [['[H-:6]'], ['[CH3:53][CH2:52][O:51][P:1](=[O:9])([O:61][CH2:62][CH3:63])[CH:2]([H:3])[C:4](=[O:5])[O:41][CH2:42][CH3:43]', [1, 4]]], go: '6>3 3-2>2-4 4-5>5', title: 'Déprotonation : carbanion stabilisé|Deprotonation: stabilised carbanion' },
    { drop: [6], add: [['[O:8]=[CH:7][C:10]1=[CH:12][CH:13]=[CH:14][CH:15]=[CH:16]1', [8, 7]]], go: '5>5-4 4-2>2-7 7-8>8', link: eq, title: 'Addition sur l’aldéhyde|Addition to the aldehyde' },
    { go: '8>1 1-9>9', link: eq, title: 'L’alcoolate attaque le phosphore : oxaphosphétane|The alkoxide attacks phosphorus: oxaphosphetane' },
    { wedge: [[2, 4, 'up'], [7, 10, 'down']], go: '9>9-1 1-2>2-7 7-8>8', title: 'Départ du phosphate|Phosphate leaves' },
    { at: { 1: [0, 0], 9: [0, 1], 8: [0, -1], 51: [-1, 0], 52: [-1.5, -0.87], 53: [-2.5, -0.87], 61: [1, 0], 62: [1.5, 0.87], 63: [2.5, 0.87], 7: [6.4, 0], ...poly([10, 12, 13, 14, 15, 16], [4.67, -1], 30), 2: [7.27, -0.5], 4: [8.13, 0], 5: [8.13, 1], 41: [9, -0.5], 42: [9.87, 0], 43: [10.73, -0.5] }, title: 'Alcène E et phosphate soluble dans l’eau|E alkene and water-soluble phosphate' }],
  'Énolate cinétique|Kinetic enolate': [
    { add: [['[CH3][CH]([CH3])[N-:1][CH]([CH3])[CH3]', [1, 1]], ['[H:2][CH:3]1[CH2][CH2][CH2][CH:6]([CH3])[C:4]1=[O:5]', [4, 5, 90]]], go: '1>2 2-3>3-4 4-5>5', over: 'THF, –78 °C', title: 'Le LDA, encombré, prend le H le plus accessible|Bulky LDA takes the more accessible H' },
    { title: 'Énolate le moins substitué|Less substituted enolate' }],
  'Énolate thermodynamique|Thermodynamic enolate': [
    { add: [['[O-:1][C:2]1=[CH:3][CH2][CH2][CH2][CH]1[CH3]', [2, 1, 90]], ['[H:7][C:6]1([CH3])[CH2][CH2][CH2][CH2][C:4]1=[O:5]', [4, 5, 90]]], go: '1>1-2 2-3>3-7 7-6>6-4 4-5>5', link: eq, over: '20 °C', title: 'Un excès de cétone rend l’échange de proton réversible|Excess ketone makes proton exchange reversible' },
    { title: 'L’énolate le plus substitué, plus stable, domine|The more substituted, more stable enolate prevails' }],
  'Aldolisation dirigée par le LDA|Directed aldol with LDA': [
    { add: [['[O-:2][C:3]([C:31]([CH3:32])([CH3:33])[CH3:34])=[CH:4][CH3:41]'], ['[O:8]=[CH:7][C:9]1=[CH:12][CH:13]=[CH:14][CH:15]=[CH:16]1']], at: { ...ALDOL, 41: [0, 0], 8: [3.4, 1], 7: [3.4, 0], ...poly([9, 12, 13, 14, 15, 16], [5.13, -1], 150) }, go: '2>2-3 3-4>4-7 7-8>8', over: 'THF, –78 °C', title: 'L’énolate Z attaque, dans un cycle à six autour de Li+|The Z enolate attacks through a six-membered ring around Li+' },
    { add: [H3O], at: { ...ALDOL, 41: [-0.87, -1.5], 7: [0, 0], 8: [0, 1], ...poly([9, 12, 13, 14, 15, 16], [1.73, -1], 150), 90: [2.2, 1.6], 91: [3.2, 1.6] }, wedge: [[4, 41, 'up'], [7, 8, 'up']], go: '8>90 90-91>91', title: 'Hydrolyse|Hydrolysis' },
    { drop: [91], at: { ...ALDOL, 41: [-0.87, -1.5], 7: [0, 0], 8: [0, 1], ...poly([9, 12, 13, 14, 15, 16], [1.73, -1], 150), 90: [0.87, 1.5] }, wedge: [[4, 41, 'up'], [7, 8, 'up']], title: 'Aldol syn majoritaire|Mainly the syn aldol' }],
  'Réaction de Claisen-Schmidt|Claisen–Schmidt reaction': [
    { add: [['[OH-:1]'], ['[H:2][CH:3]([H:6])[C:4](=[O:5])[CH3:10]', [3, 4]]], go: '1>2 2-3>3-4 4-5>5', link: eq, title: 'Formation de l’énolate|Enolate forms' },
    { add: [['[CH:12]1=[CH:13][CH:14]=[CH:15][CH:16]=[C:9]1[CH:7]=[O:8]', [7, 8, 90]]], first: true, left: [1], go: '5>4-5 3-4>3-7 7-8>8', link: eq, title: 'Addition sur l’aldéhyde, qui n’est pas énolisable|Addition to the aldehyde, which cannot enolise' },
    { go: '8>2 2-1>1', link: eq, title: 'Protonation : aldol croisé|Protonation: crossed aldol' },
    { go: '1>6 6-3>3-4 4-5>5', link: eq, title: 'Nouvel énolate|New enolate' },
    { at: { 1: [-4.8, 0], 6: [-4.3, 0.87], 7: [0, 0], ...poly([9, 12, 13, 14, 15, 16], [-1.73, -1], 30), 8: [0, 1], 2: [-0.87, 1.5], 3: [0.87, -0.5], 4: [1.73, 0], 5: [1.73, 1], 10: [2.6, -0.5] }, go: '5>4-5 3-4>3-7 7-8>8', title: 'Départ de l’ion hydroxyde (E1cB)|Hydroxide leaves (E1cB)' },
    { title: 'Énone E conjuguée|Conjugated E enone' }],
  'Modèle de Felkin-Anh|Felkin–Anh model': [
    { add: [['[Li:1][CH3:2]'], ['[O:4]=[CH:3][CH:5]([CH3:6])[C:9]1=[CH:12][CH:13]=[CH:14][CH:15]=[CH:16]1']], at: { 1: [-4.2, -0.5], 2: [-3.2, -0.5], 4: [0, 1], ...FELKIN }, wedge: [[5, 6, 'down']], go: '1-2>2-3 3-4>4', over: 'THF', title: 'Attaque à l’opposé du phényle, du côté de H|Attack opposite the phenyl, on the H side' },
    { drop: [1], add: [H3O], at: { 2: [-0.87, -0.5], 4: [0, 1], ...FELKIN, 90: [-2.2, 1.6], 91: [-3.2, 1.6] }, wedge: [[3, 4, 'down'], [5, 6, 'down']], go: '4>90 90-91>91', title: 'Hydrolyse|Hydrolysis' },
    { drop: [91], at: { 2: [-0.87, -0.5], 4: [0, 1], ...FELKIN, 90: [-0.87, 1.5] }, wedge: [[3, 4, 'down'], [5, 6, 'down']], title: 'Alcool syn majoritaire|Mainly the syn alcohol' }],
  'Felkin-Anh polaire|Polar Felkin–Anh': [
    { add: [['[Li:1][CH2:2][CH2:21][CH2:22][CH3:23]'], ['[O:4]=[CH:3][CH:5]([N:6]([CH3:61])[CH3:62])[CH2:7][CH2:8][CH3:9]']], at: { 1: [-3, 0.5], 2: [-3, -0.5], 21: [-3.87, -1], 22: [-4.73, -0.5], 23: [-5.6, -1], ...POLAR }, wedge: [[5, 6, 'up']], go: '1-2>2-3 3-4>4', over: 'THF', title: 'Attaque à l’opposé du groupe électroattracteur|Attack opposite the electron-withdrawing group' },
    { drop: [1], add: [H3O], at: { ...POLAR, 2: [-0.87, -0.5], 21: [-1.73, 0], 22: [-2.6, -0.5], 23: [-3.46, 0], 90: [-2.2, 1.6], 91: [-3.2, 1.6] }, wedge: [[3, 4, 'down'], [5, 6, 'up']], go: '4>90 90-91>91', title: 'Hydrolyse|Hydrolysis' },
    { drop: [91], at: { ...POLAR, 2: [-0.87, -0.5], 21: [-1.73, 0], 22: [-2.6, -0.5], 23: [-3.46, 0], 90: [-0.87, 1.5] }, wedge: [[3, 4, 'down'], [5, 6, 'up']], title: 'Amino-alcool anti majoritaire|Mainly the anti amino alcohol' }],
  'Modèle de Cram chélaté|Chelated Cram model': [
    { add: [['[CH3:21][Zn:20][CH3:22]'], ['[O:4]=[CH:3][CH:5]([O:6][CH3:61])[CH3:7]']], at: { ...CHELATE, 20: [0.5, 2.6], 21: [-0.37, 3.1], 22: [1.37, 3.1] }, wedge: [[5, 7, 'down']], go: '4>20 6>20', link: eq, title: 'Le zinc se lie aux deux oxygènes|Zinc binds both oxygens' },
    { add: [['[CH3:2][Zn:1][CH3:11]']], at: { ...CHELATE, 2: [-2.6, -0.8], 1: [-3.6, -0.8], 11: [-4.6, -0.8] }, wedge: [[5, 7, 'down']], go: '1-2>2-3 3-4>4', title: 'Attaque du côté opposé au méthyle|Attack on the face opposite the methyl' },
    { drop: [1], add: [H3O], at: { ...CHELATE, 2: [-0.6, -0.8], 90: [-2.2, 1.2], 91: [-3.2, 1.2] }, wedge: [[3, 2, 'up'], [5, 7, 'down']], go: '4-20>4-90 90-91>91 6-20>6', title: 'Hydrolyse|Hydrolysis' },
    { drop: [20, 91], at: { 3: [0, 0], 4: [0, 1], 90: [0.87, 1.5], 5: [0.87, -0.5], 6: [0.87, -1.5], 61: [1.73, -2], 7: [1.73, 0], 2: [-0.87, -0.5] }, wedge: [[3, 2, 'none'], [5, 7, 'none'], [3, 4, 'up'], [5, 6, 'up']], title: 'Alcool syn majoritaire|Mainly the syn alcohol' }],
},
'Acides et dérivés|Acids and derivatives': {
  'Estérification de Fischer|Fischer esterification': [
    { add: [['[CH3][C:1](=[O:2])[OH:3]', [1, 2, 90]], H3O], go: '2>90 90-91>91', link: 'equilibrium', title: 'Protonation du carbonyle|Carbonyl protonation' },
    { add: [['[H:5][O:6][CH3]', [6, 5, 90]]], first: true, go: '6>1 1-2>2', link: 'equilibrium', title: 'Attaque de l’alcool|Alcohol attacks' },
    { go: '91>5 5-6>6', link: 'equilibrium', title: 'Déprotonation|Deprotonation' },
    { go: '3>5 5-91>91', link: 'equilibrium', title: 'Protonation d’un groupe OH|An OH group is protonated' },
    { go: '2>1-2 1-3>3', link: 'equilibrium', title: 'Départ de l’eau|Water leaves' },
    { go: '91>90 90-2>2', link: 'equilibrium', title: 'Déprotonation|Deprotonation' },
    { title: 'Ester, eau et catalyseur régénéré|Ester, water and regenerated catalyst' }],
  'Saponification d’un ester|Saponification of an ester': [
    { add: [['[H:6][O-:7]', [6, 7]], ['[CH3][C:1](=[O:2])[O:3][CH2][CH3]', [1, 2, 90]]], go: '7>1 1-2>2', link: 'equilibrium', title: 'Addition de l’ion hydroxyde|Hydroxide adds' },
    { go: '2>1-2 1-3>3', link: 'equilibrium', title: 'Départ de l’alcoolate|Alkoxide leaves' },
    { go: '3>6 6-7>7', title: 'Réaction acide-base : elle rend la réaction totale|Acid–base reaction: it drives the reaction to completion' },
    { title: 'Produits|Products' }],
  'Transestérification basique|Base-catalysed transesterification': [
    { add: [['[CH3][O-:1]'], ['[CH3][C:2](=[O:3])[O:4][CH2][CH3]', [2, 3, 90]]], go: '1>2 2-3>3', link: eq, title: 'Addition du méthanolate|Methoxide adds' },
    { go: '3>2-3 2-4>4', link: eq, title: 'Départ de l’éthanolate|Ethoxide leaves' }, END],
  'Condensation de Claisen|Claisen condensation': [
    { add: [['[CH3][CH2][O-:1]', [1, 1]], ['[H:2][CH:3]([H:10])[C:4](=[O:5])[O][CH2][CH3]', [3, 4]]], go: '1>2 2-3>3-4 4-5>5', link: eq, title: 'Formation de l’énolate|Enolate forms' },
    { add: [['[CH3][C:7](=[O:8])[O:9][CH2][CH3]', [7, 8, 90]]], first: true, left: [1], go: '5>4-5 3-4>3-7 7-8>8', link: eq, title: 'Addition sur un second ester|Addition to a second ester' },
    { go: '8>7-8 7-9>9', link: eq, title: 'Départ de l’éthanolate|Ethoxide leaves' },
    { go: '9>10 10-3>3-4 4-5>5', title: 'Déprotonation du β-cétoester : étape motrice|The β-keto ester is deprotonated: driving step' },
    { title: 'Énolate stabilisé, acidifié ensuite|Stabilised enolate, then acidified' }],
  'Chlorure d’acyle par SOCl2|Acyl chloride with SOCl2': [
    { add: [['[CH3][C:1](=[O:2])[O:3][H:4]', [1, 2, 90]], ['[Cl:5][S:6](=[O:7])[Cl:8]', [6, 7, 90]]], go: '3>6 6-7>7', title: 'Attaque sur le soufre|Attack on sulfur' },
    { go: '7>6-7 6-5>5', title: 'Départ d’un ion chlorure|A chloride leaves' },
    { go: '5>4 4-3>3', title: 'Perte de HCl : anhydride mixte|HCl is lost: mixed anhydride' },
    { drop: [5], add: [['[Cl-:9]']], first: true, go: '9>1 1-2>2', title: 'Addition de l’ion chlorure|Chloride adds' },
    { go: '2>1-2 1-3>3-6 6-8>8', title: 'Départ de SO2 et d’un chlorure|SO2 and a chloride leave' }, END],
  'Amide à partir d’un chlorure d’acyle|Amide from an acyl chloride': [
    { add: [['[H:4][N:5]([H])[CH3]', [5, 4, 90]], ['[CH3][C:1](=[O:2])[Cl:3]', [1, 2, 90]]], go: '5>1 1-2>2', title: 'Attaque de l’amine|The amine attacks' },
    { go: '2>1-2 1-3>3', title: 'Départ de l’ion chlorure|Chloride leaves' },
    { add: [['[NH2:6][CH3]']], first: true, go: '6>4 4-5>5', title: 'Déprotonation par une seconde amine|Deprotonation by a second amine' }, END],
  'Anhydride et alcool|Anhydride and alcohol': [
    { add: [['[H:5][O:6][CH2][CH3]', [6, 5, 90]], ['[CH3][C:1](=[O:2])[O:3][C:4](=[O])[CH3]', [1, 4]]], go: '6>1 1-2>2', title: 'Attaque de l’alcool|The alcohol attacks' },
    { go: '2>1-2 1-3>3', title: 'Départ de l’éthanoate|Acetate leaves' },
    { go: '3>5 5-6>6', title: DEPROT },
    { title: 'Ester et acide éthanoïque|Ester and acetic acid' }],
  'Hydrolyse acide d’un amide|Acid hydrolysis of an amide': [
    { add: [['[CH3][C:1](=[O:2])[NH2:3]', [1, 2, 90]], H3O], go: '2>90 90-91>91', link: eq, title: 'Protonation du carbonyle|Carbonyl protonation' },
    { add: [['[H:5][O:6][H]', [6, 5, 90]]], first: true, go: '6>1 1-2>2', link: eq, title: 'Attaque de l’eau|Water attacks' },
    { go: '91>5 5-6>6', link: eq, title: DEPROT },
    { go: '3>5 5-91>91', link: eq, title: 'Protonation de l’azote|Nitrogen is protonated' },
    { go: '2>1-2 1-3>3', link: eq, title: 'Départ de l’ammoniac|Ammonia leaves' },
    { go: '3>90 90-2>2', title: 'L’ammoniac capte le proton : étape totale|Ammonia takes the proton: irreversible' },
    { title: 'Acide et ion ammonium|Acid and ammonium ion' }],
  'Hydrolyse basique d’un nitrile|Base hydrolysis of a nitrile': [
    { add: [['[H:3][O-:4]', [3, 4]], ['[CH3][C:1]#[N:2]', [1, 2, 90]]], go: '4>1 1-2>2', title: 'Addition de l’ion hydroxyde|Hydroxide adds' },
    { add: [['[H:5][OH:6]', [5, 6]]], go: '2>5 5-6>6', title: 'Protonation de l’azote|Nitrogen is protonated' },
    { left: [6], go: '6>3 3-4>4-1 1-2>2', title: 'Déprotonation : l’amide prend forme|Deprotonation: the amide takes shape' },
    { add: [['[H:7][OH:8]', [7, 8]]], go: '2>7 7-8>8', title: 'Protonation de l’azote|Nitrogen is protonated' },
    { title: 'Amide, hydrolysé ensuite en carboxylate|Amide, then hydrolysed to the carboxylate' }],
  'Réduction d’un ester par LiAlH4|Ester reduction with LiAlH4': [
    { add: [['[AlH3-:1][H:2]', [1, 2]], ['[CH3][C:3](=[O:4])[O:5][CH3]', [3, 4, 90]]], go: '1-2>2-3 3-4>4', title: 'Transfert d’un premier hydrure|First hydride transfer' },
    { drop: [1], go: '4>3-4 3-5>5', title: 'Départ du méthanolate : un aldéhyde|Methoxide leaves: an aldehyde' },
    { drop: [5], add: [['[AlH3-:6][H:7]', [6, 7]]], first: true, go: '6-7>7-3 3-4>4', title: 'Transfert d’un second hydrure|Second hydride transfer' },
    { drop: [6], add: [H3O], go: '4>90 90-91>91', title: 'Hydrolyse acide|Acidic work-up' },
    { title: 'Alcool primaire|Primary alcohol' }],
  'Décarboxylation d’un acide β-cétonique|Decarboxylation of a β-keto acid': [
    { add: [['[CH3:8][C:1](=[O:2])[CH2:3][C:4](=[O:7])[O:5][H:6]']], at: { ...ring([2, 1, 3, 4, 5, 6]), 8: [-1.73, 1], 7: [0.87, -1.5] }, go: '1-2>2-6 5-6>5-4 4-3>3-1', over: 'Δ', title: 'Transfert cyclique de six électrons|Cyclic six-electron transfer' },
    { title: 'CO2 et énol, qui redonne la cétone|CO2 and the enol, which returns to the ketone' }],
  'Chlorure d’acyle par PCl5|Acyl chloride with PCl5': [
    { add: [[`${PHB}[C:1](=[O:2])[O:3][H:4]`, [1, 2, 90]], ['[P:6]([Cl:5])([Cl:8])([Cl])([Cl])[Cl]', [6, 6]]], go: '3>6 6-5>5', title: 'L’acide se lie au phosphore|The acid binds phosphorus' },
    { go: '5>4 4-3>3', title: 'Perte de HCl|HCl is lost' },
    { drop: [5], add: [['[Cl-:9]']], first: true, go: '9>1 1-2>2', title: 'Addition de l’ion chlorure|Chloride adds' },
    { go: '2>1-2 1-3>3-6 6-8>8', title: 'Départ de POCl3|POCl3 leaves' },
    { title: 'Chlorure de benzoyle et POCl3|Benzoyl chloride and POCl3' }],
},
'Groupes protecteurs|Protecting groups': {
  'Protection d’un alcool en THP|THP protection of an alcohol': [
    { add: [['[CH2]1[CH2][CH2][O:2][CH:3]=[CH:4]1', [2, 3, -90]], H3O], go: '2>2-3 3-4>4-90 90-91>91', link: eq, title: 'Protonation du dihydropyrane, aidée par l’oxygène|Dihydropyran is protonated with help from oxygen' },
    { add: [['[H:5][O:6][CH2][CH3]', [6, 5, 90]]], first: true, go: '6>3 2-3>2', link: eq, title: 'Attaque de l’alcool|The alcohol attacks' },
    { go: '91>5 5-6>6', link: eq, title: DEPROT },
    { title: 'Acétal : stable en base, coupé en milieu acide|Acetal: stable to base, cleaved by acid' }],
  'Protection d’un alcool en éther silylé|Silyl ether protection of an alcohol': [
    { add: [['[H:4][O:1][CH2][CH3]', [1, 4, 90]], ['[C]([CH3])([CH3])([CH3])[Si:2]([CH3])([CH3])[Cl:3]', [2, 3]]], go: '1>2 2-3>3', title: 'Attaque de l’alcool sur le silicium (TBSCl)|The alcohol attacks silicon (TBSCl)' },
    { add: [['[N:8]1=[CH][NH][CH]=[CH]1', [8, 8]]], first: true, go: '8>4 4-1>1', title: 'L’imidazole capte le proton|Imidazole takes the proton' },
    { title: 'Éther de TBS|TBS ether' }],
  'Déprotection d’un éther silylé|Silyl ether deprotection': [
    { add: [['[F-:9]'], ['[C]([CH3])([CH3])([CH3])[Si:2]([CH3])([CH3])[O:1][CH2][CH3]', [2, 1]]], go: '9>2 2-1>1', over: 'TBAF', title: 'La liaison Si–F, très forte, se forme|The very strong Si–F bond forms' },
    { drop: [9], add: [['[H:5][OH:6]', [5, 6]]], go: '1>5 5-6>6', title: 'Hydrolyse|Hydrolysis' }, END],
  'Déprotection d’un éther tert-butylique|tert-Butyl ether deprotection': [
    { add: [['[CH3][CH2][O:4][C:5]([CH3])([CH3])[CH2:6][H:7]', [4, 5]], TFA], go: '4>8 8-9>9', link: eq, title: 'Protonation par l’acide trifluoroéthanoïque|Protonation by trifluoroacetic acid' },
    { go: '5-4>4', title: 'Départ du cation tert-butyle|The tert-butyl cation leaves' },
    { go: '9>7 7-6>6-5', title: 'Le cation donne le 2-méthylpropène (E1)|The cation gives 2-methylpropene (E1)' }, END],
  'Déprotection d’un ester tert-butylique|tert-Butyl ester deprotection': [
    { add: [['[CH3][C:2](=[O:3])[O:4][C:5]([CH3])([CH3])[CH2:6][H:7]', [2, 5]], TFA], go: '3>8 8-9>9', link: eq, title: 'Protonation par l’acide trifluoroéthanoïque|Protonation by trifluoroacetic acid' },
    { go: '5-4>4-2 2-3>3', title: 'Départ du cation tert-butyle|The tert-butyl cation leaves' },
    { go: '9>7 7-6>6-5', title: 'Le cation donne le 2-méthylpropène (E1)|The cation gives 2-methylpropene (E1)' }, END],
  'Protection d’une amine en Boc|Boc protection of an amine': [
    { add: [['[H:9][N:1]([H])[CH2][CH3]', [1, 9, 90]], ['[CH3][C]([CH3])([CH3])[O][C:2](=[O:3])[O:4][C:5](=[O])[O:6][C]([CH3])([CH3])[CH3]', [2, 5]]], go: '1>2 2-3>3', title: 'Attaque de l’amine sur Boc2O|The amine attacks Boc2O' },
    { go: '3>3-2 2-4>4', title: 'Départ d’un carbonate|A carbonate leaves' },
    { go: '4>4-5 5-6>6', title: 'Le carbonate perd CO2|The carbonate loses CO2' },
    { left: [6], go: '6>9 9-1>1', title: DEPROT },
    { title: 'Carbamate de tert-butyle, CO2 et tBuOH|tert-Butyl carbamate, CO2 and tBuOH' }],
  'Déprotection d’un Boc|Boc deprotection': [
    { add: [['[CH3][CH2][N:1]([H])[C:2](=[O:3])[O:4][C:5]([CH3])([CH3])[CH2:6][H:7]', [2, 5]], TFA], go: '3>8 8-9>9', link: eq, title: 'Protonation du carbonyle|Carbonyl protonation' },
    { go: '5-4>4-2 2-3>3', title: 'Départ du cation tert-butyle|The tert-butyl cation leaves' },
    { go: '9>7 7-6>6-5', title: 'Le cation donne le 2-méthylpropène (E1)|The cation gives 2-methylpropene (E1)' },
    { drop: [5], go: '1>7 7-9>9', link: eq, title: 'Protonation de l’azote de l’acide carbamique|The carbamic acid nitrogen is protonated' },
    { go: '9>8 8-3>3-2 2-1>1', title: 'Départ de CO2|CO2 leaves' },
    { title: 'Amine libre, isolée sous forme de sel|Free amine, isolated as its salt' }],
  'Déprotection d’un Fmoc|Fmoc deprotection': [
    { add: [['[H][N:1]1[CH2][CH2][CH2][CH2][CH2]1', [1, 1]], ['[H:2][C:3]1([CH2:4][O:5][C:6](=[O:7])[N:8]([H])[CH2][CH3])[C]2=[CH][CH]=[CH][CH]=[C]2[C]2=[CH][CH]=[CH][CH]=[C]12', [3, 4]]], go: '1>2 2-3>3', title: 'La pipéridine arrache le H acide du fluorène|Piperidine removes the acidic fluorene H' },
    { go: '3>3-4 4-5>5', title: 'Élimination E1cB|E1cB elimination' },
    { drop: [3], go: '5>5-6 6-8>8-2 2-1>1', title: 'Le carbamate perd CO2|The carbamate loses CO2' },
    { title: 'Amine libre et CO2|Free amine and CO2' }],
  'Protection d’un alcyne vrai|Protection of a terminal alkyne': [
    { add: [['[Li:5][CH2:4][CH2][CH2][CH3]', [5, 4]], ['[H:2][C:1]#[C][CH3]', [2, 1]]], go: '5-4>4-2 2-1>1', title: 'Déprotonation de l’alcyne|The alkyne is deprotonated' },
    { drop: [4, 5], turn: [[1, 1, 0]], add: [['[CH3][Si:6]([CH3])([CH3])[Cl:7]', [6, 7]]], go: '1>6 6-7>7', title: 'Substitution sur le silicium|Substitution at silicon' },
    { title: 'Alcyne silylé, libéré par F– ou K2CO3 et méthanol|Silyl alkyne, freed by F– or K2CO3 in methanol' }],
},
'Noyaux aromatiques|Aromatic rings': {
  'Formation de l’ion nitronium|Nitronium ion formation': [
    { add: [['[O:6]=[N+:1]([O-:5])[OH:2]', [1, 2]], ['[H:3][O:4][S](=[O])(=[O])[OH]', [3, 4]]], go: '2>3 3-4>4', link: eq, title: 'L’acide sulfurique protone l’acide nitrique|Sulfuric acid protonates nitric acid' },
    { go: '5>5-1 1-2>2', link: eq, title: 'Départ de l’eau|Water leaves' }, END],
  'Nitration du benzène|Nitration of benzene': [
    { add: [['[H:1][C:2]1=[CH:3][CH]=[CH][CH]=[CH]1', [1, 2, -90]], ['[O:9]=[N+:8]=[O]', [9, 8, -90]]], go: '2-3>2-8 8-9>9', title: 'Attaque de l’ion nitronium, formé par HNO3 et H2SO4|Attack on the nitronium ion, formed from HNO3 and H2SO4' },
    { add: [['[OH2:10]']], go: '10>1 1-2>2-3', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { title: 'Produits|Products' }],
  'Bromation du benzène|Bromination of benzene': [
    { add: [['[Br:2][Br:1]', [2, 1]], ['[Fe:3]([Br])([Br])[Br]', [3, 3]]], go: '1>3', link: eq, title: 'FeBr3 active le dibrome|FeBr3 activates bromine' },
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]]], first: true, turn: [[2, 1, 0]], go: '5-6>5-2 2-1>1', title: 'Attaque du noyau aromatique|The aromatic ring attacks' },
    { go: '3-1>1-4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' }, END],
  'Alkylation de Friedel-Crafts|Friedel–Crafts alkylation': [
    { add: [['[CH3][CH:1]([CH3])[Cl:2]', [1, 2]], ['[Al:3]([Cl])([Cl])[Cl]', [3, 3]]], go: '2>3', link: eq, title: 'AlCl3 se lie au chlore|AlCl3 binds chlorine' },
    { go: '1-2>2', link: eq, title: 'Formation du carbocation|The carbocation forms' },
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]]], first: true, go: '5-6>5-1', title: 'Attaque du noyau aromatique|The aromatic ring attacks' },
    { go: '3-2>2-4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' }, END],
  'Acylation de Friedel-Crafts|Friedel–Crafts acylation': [
    { add: [['[CH3][C:1](=[O:7])[Cl:2]', [1, 2]], ['[Al:3]([Cl])([Cl])[Cl]', [3, 3]]], go: '2>3', link: eq, title: 'AlCl3 se lie au chlore|AlCl3 binds chlorine' },
    { go: '7>7-1 1-2>2', link: eq, title: 'Formation de l’ion acylium|The acylium ion forms' },
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]]], first: true, go: '5-6>5-1 1-7>7', title: 'Attaque du noyau aromatique|The aromatic ring attacks' },
    { go: '3-2>2-4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' }, END],
  'Sulfonation du benzène|Sulfonation of benzene': [
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]], ['[S:1](=[O:2])(=[O])=[O]', [1, 2, 90]]], go: '5-6>5-1 1-2>2', link: eq, title: 'Attaque sur SO3|Attack on SO3' },
    { add: [['[OH2:8]']], go: '8>4 4-5>5-6', link: eq, title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { go: '2>4 4-8>8', link: eq, title: 'Protonation du sulfonate|The sulfonate is protonated' }, END],
  'Diazotation de l’aniline|Diazotisation of aniline': [
    { add: [['[H:4][N:3]([H:5])[C]1=[CH][CH]=[CH][CH]=[CH]1', [3, 4, 90]], ['[N:1]#[O+:2]', [1, 2, 90]]], go: '3>1 1-2>2', title: 'Attaque sur l’ion nitrosonium|Attack on the nitrosonium ion' },
    { add: [['[OH2:6]']], first: true, go: '6>4 4-3>3', title: DEPROT },
    { go: '3>3-1 1-2>2-4 4-6>6', link: eq, title: 'Protonation de l’oxygène|Oxygen is protonated' },
    { go: '6>5 5-3>3', link: eq, title: DEPROT },
    { go: '2>5 5-6>6', link: eq, title: 'Protonation du groupe OH|The OH group is protonated' },
    { go: '3>3-1 1-2>2', title: 'Départ de l’eau|Water leaves' },
    { title: 'Ion diazonium|Diazonium ion' }],
  'Copulation diazoïque|Azo coupling': [
    { add: [['[O-:3][C:4]1=[CH:5][CH:6]=[C:7]([H:8])[CH]=[CH]1', [4, 7]], ['[N:1]#[N+:2][C]1=[CH][CH]=[CH][CH]=[CH]1', [1, 2]]], go: '3>3-4 4-5>5-6 6-7>7-1 1-2>2', title: 'Le phénolate attaque en para|The phenolate attacks in para' },
    { add: [['[OH-:9]']], go: '9>8 8-7>7-6 6-5>5-4 4-3>3', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { title: 'Colorant azoïque|Azo dye' }],
  'Substitution nucléophile aromatique|Nucleophilic aromatic substitution': [
    { add: [['[CH3][O-:8]'], ['[F:1][C:2]1=[CH:3][CH:4]=[C:5]([CH]=[CH]1)[N+:6](=[O:7])[O-]', [2, 5]]], go: '8>2 2-3>3-4 4-5>5-6 6-7>7', title: 'Addition : complexe de Meisenheimer|Addition: Meisenheimer complex' },
    { go: '7>6-7 5-6>4-5 3-4>2-3 2-1>1', title: 'Départ de l’ion fluorure|Fluoride leaves' }, END],
  'Substitution par un aryne|Substitution via benzyne': [
    { add: [['[NH2-:5]'], ['[H:4][C:3]1=[C:2]([Cl:1])[CH]=[CH][CH]=[CH]1', [3, 4, 180]]], go: '5>4 4-3>3', title: 'Déprotonation en ortho|Deprotonation in ortho' },
    { go: '3>3-2 2-1>1', title: 'Départ du chlorure : l’aryne se forme|Chloride leaves: benzyne forms' },
    { drop: [5, 1], add: [['[NH2-:6]']], go: '6>2 2-3>3', title: 'Addition de l’amidure|Amide ion adds' },
    { add: [['[H:7][NH2:8]', [8, 7]]], first: true, go: '3>7 7-8>8', title: 'Protonation|Protonation' }, END],
  'Bromation par le NBS|Bromination with NBS': [
    { add: [['[CH3][O:1][C:2]1=[CH:3][CH:4]=[C:5]([H:6])[CH]=[CH]1', [2, 5]], ['[Br:8][N:9]1[C](=[O])[CH2][CH2][C]1=[O]', [8, 9]]], go: '1>1-2 2-3>3-4 4-5>5-8 8-9>9', title: 'Le noyau activé attaque le brome du NBS|The activated ring attacks the bromine of NBS' },
    { go: '9>6 6-5>5-4 4-3>3-2 2-1>1', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { title: 'Dérivé para et succinimide|Para product and succinimide' }],
  'Chloration du benzène|Chlorination of benzene': [
    { add: [['[Cl:2][Cl:1]', [2, 1]], ['[Fe:3]([Cl])([Cl])[Cl]', [3, 3]]], go: '1>3', link: eq, title: 'FeCl3 active le dichlore|FeCl3 activates chlorine' },
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]]], first: true, turn: [[2, 1, 0]], go: '5-6>5-2 2-1>1', title: 'Attaque du noyau aromatique|The aromatic ring attacks' },
    { go: '3-1>1-4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' }, END],
  'Iodation du benzène|Iodination of benzene': [
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]], ['[I+:1]']], go: '5-6>5-1', title: 'Attaque sur I+, formé par I2 et CuCl2|Attack on I+, formed from I2 and CuCl2' },
    { add: [['[Cl-:2]']], go: '2>4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' }, END],
  'Désulfonation|Desulfonation': [
    { add: [['[C:5]1([S:1](=[O:2])(=[O])[O:3][H:4])=[CH:6][CH]=[CH][CH]=[CH]1', [5, 1, 90]], H3O], go: '5-6>5-90 90-91>91', link: eq, over: 'H2O, Δ', title: 'Protonation du carbone qui porte le soufre|The carbon bearing sulfur is protonated' },
    { go: '91>4 4-3>3-1 1-5>5-6', link: eq, title: 'Départ de SO3 : l’aromaticité revient|SO3 leaves: aromaticity is restored' }, END],
  'Acylation par un anhydride|Acylation with an anhydride': [
    { add: [['[CH3][C:1](=[O:7])[O:2][C:9](=[O:8])[CH3]', [1, 9]], ['[Al:3]([Cl])([Cl])[Cl]', [3, 3]]], go: '8>3', link: eq, title: 'AlCl3 se lie à un carbonyle|AlCl3 binds a carbonyl' },
    { go: '7>7-1 1-2>2-9 9-8>8', link: eq, title: 'Formation de l’ion acylium|The acylium ion forms' },
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]]], first: true, go: '5-6>5-1 1-7>7', title: 'Attaque du noyau aromatique|The aromatic ring attacks' },
    { go: '8-3>8-4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { title: 'Cétone, acide éthanoïque et AlCl3|Ketone, acetic acid and AlCl3' }],
  'Alkylation avec réarrangement|Alkylation with rearrangement': [
    { add: [['[CH3][CH2][C:1]([H:9])([H])[CH2:10][Br:2]', [1, 2]], ['[Al:3]([Cl])([Cl])[Cl]', [3, 3]]], go: '2>3', link: eq, title: 'AlCl3 se lie au brome|AlCl3 binds bromine' },
    { go: '1-9>9-10 10-2>2', title: 'Migration d’hydrure pendant le départ du brome|Hydride shift as bromine leaves' },
    { add: [['[H:4][C:5]1=[CH:6][CH]=[CH][CH]=[CH]1', [5, 4, 90]]], first: true, go: '5-6>5-1', title: 'Attaque sur le carbocation secondaire|Attack on the secondary carbocation' },
    { go: '3-2>2-4 4-5>5-6', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { title: 'Produit ramifié majoritaire (65 %)|Mainly the branched product (65%)' }],
  'Mononitration du m-xylène|Mononitration of m-xylene': [
    { add: [['[H:1][C:2]1=[C:3]([CH3])[CH]=[C]([CH3])[CH]=[CH]1', [2, 1, 90]], ['[O:9]=[N+:8]=[O]', [9, 8, -90]]], go: '2-3>2-8 8-9>9', title: 'Attaque en ortho d’un CH3 et en para de l’autre|Attack ortho to one CH3 and para to the other' },
    { add: [['[OH2:10]']], go: '10>1 1-2>2-3', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' },
    { title: 'Entre les deux CH3, la place manque|Between the two CH3 there is too little room' }],
  'Chloration d’un anilide|Chlorination of an anilide': [
    { add: [['[CH3][C](=[O])[N:1]([H])[C:2]1=[C:3]([H:6])[CH]=[C]([CH3])[CH]=[CH]1', [2, 3]], ['[Cl:7][Cl:8]', [7, 8]]], go: '1>1-2 2-3>3-7 7-8>8', over: 'AcOH', title: 'L’azote, donneur le plus fort, dirige en ortho|Nitrogen, the stronger donor, directs ortho' },
    { go: '8>6 6-3>3-2 2-1>1', title: 'Déprotonation : l’aromaticité revient|Deprotonation: aromaticity is restored' }, END],
},
'Radicaux|Radicals': {
  'Chloration radicalaire du méthane|Radical chlorination of methane': [
    { add: [['[Cl:1][Cl:2]', [1, 2]]], go: '~1-2>1 ~1-2>2', over: 'hν', title: 'Amorçage|Initiation' },
    { drop: [2], add: [['[H:3][CH3:4]', [3, 4]]], go: '~1>1-3 ~3-4>1-3 ~3-4>4', title: 'Propagation : un radical méthyle se forme|Propagation: a methyl radical forms' },
    { drop: [1], add: [['[Cl:5][Cl:6]', [5, 6]]], go: '~4>4-5 ~5-6>4-5 ~5-6>6', title: 'Propagation : le radical chlore est régénéré|Propagation: the chlorine radical is regenerated' },
    { title: 'Produits|Products' }],
  'Bromation allylique|Allylic bromination': [
    { add: [['[Br:1]'], ['[H:2][CH:3]1[CH]=[CH][CH2][CH2][CH2]1', [3, 2, 180]]], go: '~1>1-2 ~2-3>1-2 ~2-3>3', title: 'Arrachement d’un H allylique|An allylic H is removed' },
    { drop: [1], add: [['[Br:5][Br:4]', [5, 4]]], first: true, go: '~3>3-4 ~4-5>3-4 ~4-5>5', title: 'Br2, libéré peu à peu par le NBS|Br2, slowly released by NBS' },
    { title: 'Le radical brome repart dans la chaîne|The bromine radical carries the chain' }],
  'Addition radicalaire de HBr|Radical addition of HBr': [
    { add: [['[CH3][O:1]', [1, 1]], ['[H:2][Br:3]', [2, 3]]], go: '~1>1-2 ~2-3>1-2 ~2-3>3', title: 'Amorçage par un peroxyde|Initiation by a peroxide' },
    { drop: [1], add: [['[CH2:4]=[CH:5][CH3]', [4, 5]]], go: '~3>3-4 ~4-5>3-4 ~4-5>5', title: 'Le brome va au bout de la chaîne|Bromine goes to the chain end' },
    { add: [['[H:6][Br:7]', [6, 7]]], go: '~5>5-6 ~6-7>5-6 ~6-7>7', title: 'Propagation|Propagation' },
    { title: 'Produit anti-Markovnikov|Anti-Markovnikov product' }],
  'Réduction par un hydrure d’étain|Tin hydride reduction': [
    { add: [['[CH3][Sn:1]([CH3])[CH3]', [1, 1]], ['[Br:2][CH2:3][CH3]', [2, 3]]], go: '~1>1-2 ~2-3>1-2 ~2-3>3', title: 'L’étain arrache le brome|Tin removes bromine' },
    { drop: [1], add: [['[H:4][Sn:5]([CH3])([CH3])[CH3]', [4, 5]]], go: '~3>3-4 ~4-5>3-4 ~4-5>5', title: 'Transfert d’hydrogène|Hydrogen transfer' },
    { title: 'Alcane, et radical régénéré|Alkane, and regenerated radical' }],
  'Polymérisation radicalaire|Radical polymerisation': [
    { add: [['[CH3][O:1]', [1, 1]], ['[CH2:2]=[CH2:3]', [2, 3]]], go: '~1>1-2 ~2-3>1-2 ~2-3>3', title: 'Amorçage par un radical alcoxyle|Initiation by an alkoxy radical' },
    { add: [['[CH2:4]=[CH2:5]', [4, 5]]], go: '~3>3-4 ~4-5>3-4 ~4-5>5', title: 'Propagation : la chaîne s’allonge|Propagation: the chain grows' },
    { add: [['[CH3:6]']], go: '~5>5-6 ~6>5-6', title: 'Terminaison par couplage|Termination by coupling' },
    { title: 'Chaîne terminée|Finished chain' }],
},
'Réarrangements et réactions péricycliques|Rearrangements and pericyclic reactions': {
  'Réaction de Diels-Alder|Diels–Alder reaction': [
    { add: [['[CH2:1]=[CH:2][CH:3]=[CH2:4]'], ['[CH2:5]=[CH2:6]']], at: { 1: [0, 1.732], 2: [-0.866, 1.366], 3: [-0.866, 0.366], 4: [0, 0], 5: [1.5, 0.366], 6: [1.5, 1.366] }, go: '1-2>2-3 3-4>4-5 5-6>6-1', title: 'Trois doublets tournent ensemble|Three pairs move in a circle' },
    { title: 'Cyclohexène|Cyclohexene' }],
  'Cycloaddition azoture-alcyne|Azide–alkyne cycloaddition': [
    { add: [['[N-:1]=[N+:2]=[N:3][CH3:6]'], ['[CH:4]#[CH:5]']], at: { 2: [-0.3, 0], 1: [0, 0.95], 3: [0, -0.95], 6: [-0.6, -1.75], 4: [1.9, 0.5], 5: [1.9, -0.5] }, go: '1>1-4 4-5>5-3 3-2>2', title: 'Cycloaddition dipolaire 1,3|1,3-Dipolar cycloaddition' },
    { title: 'Triazole|Triazole' }],
  'Réarrangement de Claisen|Claisen rearrangement': [
    { add: [['[CH2:1]=[CH:2][O:3][CH2:4][CH:5]=[CH2:6]']], at: ring([1, 2, 3, 4, 5, 6], { 1: [0.25, 0.2], 6: [0.25, 0.1] }), go: '1-2>1-6 6-5>5-4 4-3>3-2', over: 'Δ', title: 'Transposition [3,3]|[3,3] shift' },
    { title: 'Aldéhyde insaturé|Unsaturated aldehyde' }],
  'Réarrangement de Cope|Cope rearrangement': [
    { add: [['[CH2:1]=[CH:2][CH:3]([CH3:7])[CH:4]([CH3:8])[CH:5]=[CH2:6]']], at: { ...ring([1, 2, 3, 4, 5, 6]), 7: [-1.73, -1], 8: [0, -2] }, go: '1-2>2-3 3-4>4-5 5-6>6-1', over: 'Δ', link: eq, title: 'Transposition [3,3]|[3,3] shift' },
    { title: 'Diène plus substitué, plus stable|More substituted, more stable diene' }],
  'Électrocyclisation d’un triène|Electrocyclisation of a triene': [
    { add: [['[CH2:1]=[CH:2][CH:3]=[CH:4][CH:5]=[CH2:6]']], at: ring([1, 2, 3, 4, 5, 6]), go: '1-2>2-3 3-4>4-5 5-6>6-1', over: 'Δ', title: 'Fermeture à six électrons|Six-electron ring closure' },
    { title: 'Cyclohexa-1,3-diène|Cyclohexa-1,3-diene' }],
  'Réarrangement pinacolique|Pinacol rearrangement': [
    { add: [['[CH3][C:1]([CH3])([OH:2])[C:3]([CH3:4])([CH3])[O:5][H:6]', [3, 1]], H3O], go: '2>90 90-91>91', link: eq, title: 'Protonation d’un groupe OH|An OH group is protonated' },
    { go: '1-2>2', title: 'Départ de l’eau|Water leaves' },
    { go: '5>5-3 3-4>4-1', title: 'Migration d’un méthyle|A methyl group migrates' },
    { go: '91>6 6-5>5', title: DEPROT },
    { title: 'Pinacolone|Pinacolone' }],
  'Réarrangement de Beckmann|Beckmann rearrangement': [
    { add: [['[CH3:1][C:2]([CH3])=[N:3][OH:4]', [2, 3]], H3O], go: '4>90 90-91>91', link: eq, title: 'Protonation de l’oxime|The oxime is protonated' },
    { go: '2-1>1-3 3-4>4 3>3-2', title: 'Le groupe opposé à l’eau migre : ion nitrilium|The group anti to water migrates: nitrilium ion' },
    { add: [['[H:5][O:6][H:7]', [6, 5, 90]]], first: true, go: '6>2 2-3>3', title: 'Attaque de l’eau|Water attacks' },
    { go: '91>5 5-6>6', link: eq, title: DEPROT },
    { go: '3>5 5-91>91', link: eq, title: 'Protonation de l’azote|Nitrogen is protonated' },
    { go: '91>7 7-6>6-2 2-3>3', link: eq, title: DEPROT },
    { title: 'Amide|Amide' }],
  'Réarrangement d’Hofmann|Hofmann rearrangement': [
    { add: [['[OH-:7]'], ['[CH3:1][C:2](=[O:3])[N:4]([H:5])[Br:6]', [2, 3, 90]]], go: '7>5 5-4>4', title: 'Déprotonation du N-bromoamide|The N-bromoamide is deprotonated' },
    { drop: [7], go: '4>4-2 2-1>1-4 4-6>6', title: 'Migration et départ du bromure|Migration and loss of bromide' },
    { drop: [6], add: [['[H:8][O-:9]', [8, 9]]], first: true, go: '9>2 2-4>4', title: 'L’ion hydroxyde attaque l’isocyanate|Hydroxide attacks the isocyanate' },
    { add: [['[H:10][OH:11]', [10, 11]]], go: '4>10 10-11>11', title: 'Protonation de l’azote : acide carbamique|Nitrogen is protonated: carbamic acid' },
    { left: [11], go: '11>8 8-9>9-2 2-4>4', title: 'Décarboxylation|Decarboxylation' },
    { drop: [11], add: [['[H:12][OH:13]', [12, 13]]], go: '4>12 12-13>13', title: 'Protonation|Protonation' },
    { title: 'Amine à un carbone de moins, et CO2|Amine with one carbon less, and CO2' }],
},
'Oxydations et réductions|Oxidations and reductions': {
  'Oxydation d’un alcool par le chrome(VI)|Alcohol oxidation by chromium(VI)': [
    { add: [['[CH3][C:1]([CH3])([H:2])[O:3][H:4]', [1, 3]], ['[Cr:6](=[O:5])(=[O])=[O]', [6, 5, 90]]], go: '3>6 6-5>5', title: 'Attaque de l’alcool sur le chrome|The alcohol attacks chromium' },
    { go: '5>4 4-3>3', title: 'Transfert de proton : ester chromique|Proton transfer: chromate ester' },
    { add: [['[OH2:7]']], first: true, go: '7>2 2-1>1-3 3-6>6', title: 'Élimination : le chrome gagne deux électrons|Elimination: chromium gains two electrons' },
    { title: 'Cétone et chrome(IV)|Ketone and chromium(IV)' }],
  'Oxydation de Swern|Swern oxidation': [
    { add: [['[CH3][N:7]([CH3])[CH3]', [7, 7]], ['[H:3][O:4][C:5]([H:6])([H])[CH3]', [3, 4]], ['[H:10][CH2:9][S+:1]([CH3])[Cl:2]', [1, 2]]], go: '7>3 3-4>4 4>1 1-2>2', title: 'L’alcool remplace le chlore, une base capte H|The alcohol replaces chlorine, a base takes H' },
    { drop: [7, 2], add: [['[CH3][N:8]([CH3])[CH3]', [8, 8]]], first: false, go: '8>10 10-9>9', title: 'Formation de l’ylure|The ylide forms' },
    { drop: [8], go: '9>6 6-5>5-4 4-1>1', title: 'Transfert de H dans un cycle à cinq|H transfer through a five-membered ring' },
    { title: 'Aldéhyde et sulfure de diméthyle|Aldehyde and dimethyl sulfide' }],
  'Oxydation de Dess-Martin|Dess–Martin oxidation': [
    { add: [['[CH3][C:20]([CH3])([H:12])[O:10][H:11]', [20, 10]], ['[I:1]1([O:2][C](=[O])[CH3])([O:7][C](=[O])[CH3])([O][C](=[O])[CH3])[O][C](=[O])[C]2=[CH][CH]=[CH][CH]=[C]12', [1, 1]]], go: '10>1 1-2>2', title: 'L’alcool remplace un éthanoate sur l’iode|The alcohol replaces an acetate on iodine' },
    { go: '2>11 11-10>10', title: DEPROT },
    { drop: [2], add: [['[CH3][C](=[O])[O-:5]', [5, 5]]], first: true, go: '5>12 12-20>20-10 10-1>1 1-7>7', title: 'Élimination : l’iode(V) devient iode(III)|Elimination: iodine(V) becomes iodine(III)' },
    { title: 'Cétone, sans suroxydation des aldéhydes|Ketone; aldehydes are not over-oxidised' }],
  'Oxydation de Ley-Griffith (schéma simplifié)|Ley–Griffith oxidation (simplified scheme)': [
    { add: [['[CH3][C:1]([H:2])([H])[O:3][H:4]', [1, 3]], ['[Ru:6](=[O:5])(=[O])(=[O])[O-]', [6, 5, 90]]], go: '3>6 6-5>5', title: 'L’alcool se lie au ruthénium(VII)|The alcohol binds ruthenium(VII)' },
    { go: '5>4 4-3>3', title: 'Transfert de proton|Proton transfer' },
    { add: [['[OH2:7]']], first: true, go: '7>2 2-1>1-3 3-6>6', title: 'Élimination : le ruthénium gagne deux électrons|Elimination: ruthenium gains two electrons' },
    { title: 'Aldéhyde ; la NMO régénère le ruthénium(VII)|Aldehyde; NMO regenerates ruthenium(VII)' }],
  'Suroxydation d’un aldéhyde en acide|Over-oxidation of an aldehyde to an acid': [
    { add: [['[CH3][C:1]([H:2])=[O:3]', [1, 3, 90]], H3O], go: '3>90 90-91>91', link: eq, title: 'Protonation de l’aldéhyde|The aldehyde is protonated' },
    { add: [['[H:5][O:6][H]', [6, 5, 90]]], first: true, go: '6>1 1-3>3', link: eq, title: 'Attaque de l’eau|Water attacks' },
    { go: '91>5 5-6>6', link: eq, title: 'Déprotonation : hydrate de l’aldéhyde|Deprotonation: aldehyde hydrate' },
    { drop: [91], add: [['[Cr:16](=[O:15])(=[O])=[O]', [16, 15, 90]]], go: '3>16 16-15>15', title: 'L’hydrate se lie au chrome comme un alcool|The hydrate binds chromium like an alcohol' },
    { go: '15>90 90-3>3', title: 'Transfert de proton : ester chromique|Proton transfer: chromate ester' },
    { add: [['[OH2:17]']], first: true, go: '17>2 2-1>1-3 3-16>16', title: 'Élimination|Elimination' },
    { title: 'Acide carboxylique : sans eau, on s’arrête à l’aldéhyde|Carboxylic acid: without water, it stops at the aldehyde' }],
  'Préparation d’un N-oxyde|Preparation of an N-oxide': [
    { add: [['[CH3][N:1]([CH3])[CH3]', [1, 1]], ['[H:2][O:3][O:4][H]', [3, 4]]], go: '1>3 3-4>4', title: 'L’azote attaque le peroxyde d’hydrogène|Nitrogen attacks hydrogen peroxide' },
    { go: '4>2 2-3>3', title: DEPROT },
    { title: 'N-oxyde et eau|N-oxide and water' }],
  'Acide carboxylique et BH3|Carboxylic acid and BH3': [
    { add: [['[CH3][C:1](=[O:2])[O:3][H:4]', [1, 3]], ['[H:6][BH2:5]', [6, 5, -90]]], go: '3>5 5-6>6-4 4-3>3', title: 'Dégagement de H2 : acyloxyborane|H2 is released: acyloxyborane' },
    { drop: [6], add: [['[H:9][BH2:8]', [9, 8]]], go: '2>8', link: eq, title: 'Un second BH3 se lie au carbonyle|A second BH3 binds the carbonyl' },
    { go: '8-9>9-1 1-2>2', title: 'Transfert d’un hydrure|Hydride transfer' },
    { add: [['[H:11][BH2:10]', [11, 10]]], go: '3>10', link: eq, title: 'Un troisième BH3 active la liaison C–O|A third BH3 activates the C–O bond' },
    { go: '10-11>11-1 1-3>3', title: 'Second hydrure : la liaison C–O se rompt|Second hydride: the C–O bond breaks' },
    { drop: [3], add: [H3O], go: '2>90 90-91>91', title: 'Hydrolyse : protonation|Hydrolysis: protonation' },
    { left: [91], go: '91>8 8-2>2', title: 'L’eau prend le bore|Water takes boron' },
    { title: 'Alcool primaire ; un ester ne réagit presque pas|Primary alcohol; an ester hardly reacts' }],
  'Réduction d’un amide en amine|Reduction of an amide to an amine': [
    { add: [['[AlH3-:1][H:2]', [1, 2]], ['[CH3][C:3](=[O:4])[N:5]([CH3])[CH3]', [3, 4, 90]]], go: '1-2>2-3 3-4>4', title: 'Transfert d’un premier hydrure|First hydride transfer' },
    { go: '4>1', title: 'L’aluminium se lie à l’oxygène|Aluminium binds oxygen' },
    { go: '5>5-3 3-4>4', title: 'Départ de l’oxygène : ion iminium|Oxygen leaves: iminium ion' },
    { drop: [4], add: [['[AlH3-:6][H:7]', [6, 7]]], first: true, go: '6-7>7-3 3-5>5', title: 'Transfert d’un second hydrure|Second hydride transfer' },
    { drop: [6], title: 'Amine|Amine' }],
  'Ester et DIBAL-H|Ester and DIBAL-H': [
    { add: [['[CH3][C:3](=[O:4])[O:5][CH3]', [3, 4, 90]], [`[H:2]${DIBAL}`, [1, 1]]], go: '4>1', link: eq, over: '–78 °C', title: 'L’aluminium se lie au carbonyle|Aluminium binds the carbonyl' },
    { go: '1-2>2-3 3-4>4', title: 'Transfert d’hydrure : intermédiaire stable à froid|Hydride transfer: intermediate stable when cold' },
    { add: [H3O], go: '4-1>4-90 90-91>91', title: 'Hydrolyse : hémiacétal|Hydrolysis: hemiacetal' },
    { drop: [1, 91], add: [['[H:92][OH2+:93]', [93, 92, 180]]], go: '5>92 92-93>93', link: eq, title: 'Protonation du groupe OCH3|The OCH3 group is protonated' },
    { go: '4>4-3 3-5>5', link: eq, title: 'Départ du méthanol|Methanol leaves' },
    { go: '93>90 90-4>4', link: eq, title: DEPROT },
    { title: 'Aldéhyde : réduction partielle|Aldehyde: partial reduction' }],
  'Nitrile et DIBAL-H|Nitrile and DIBAL-H': [
    { add: [['[CH3][C:3]#[N:4]', [3, 4]], [`[H:2]${DIBAL}`, [1, 1]]], go: '4>1', link: eq, title: 'L’aluminium se lie à l’azote|Aluminium binds nitrogen' },
    { go: '1-2>2-3 3-4>4', title: 'Transfert d’un seul hydrure|A single hydride is transferred' },
    { add: [H3O], go: '4-1>4-90 90-91>91', title: 'Hydrolyse|Hydrolysis' },
    { drop: [1, 91], title: 'Imine, hydrolysée ensuite en aldéhyde|Imine, then hydrolysed to the aldehyde' }],
  'Amide de Weinreb et LiAlH4|Weinreb amide and LiAlH4': [
    { add: [['[AlH3-:1][H:2]', [1, 2]], ['[CH3][C:3](=[O:4])[N:5]([CH3])[O:6][CH3]', [3, 4, 90]]], go: '1-2>2-3 3-4>4', title: 'Transfert d’un hydrure|Hydride transfer' },
    { go: '4>1 6>1', title: 'Le chélate à cinq chaînons bloque l’étape suivante|The five-membered chelate blocks the next step' },
    { add: [H3O], go: '4-1>4-90 90-91>91 6-1>6', title: 'Hydrolyse|Hydrolysis' },
    { drop: [1, 91], add: [['[H:92][OH2+:93]', [93, 92, 180]]], go: '5>92 92-93>93', link: eq, title: 'Protonation de l’azote|Nitrogen is protonated' },
    { go: '4>4-3 3-5>5', link: eq, title: 'Départ de l’hydroxylamine|The hydroxylamine leaves' },
    { go: '93>90 90-4>4', link: eq, title: DEPROT },
    { title: 'Aldéhyde, sans réduction en alcool|Aldehyde, without reduction to the alcohol' }],
},
'Formes mésomères|Resonance forms': {
  'Ion éthanoate|Acetate ion': [
    { add: [['[CH3][C:1](=[O:2])[O-:3]', [1, 1]]], go: '3>1-3 1-2>2', link: me, title: 'La charge est sur un oxygène…|The charge sits on one oxygen…' },
    { title: '… puis sur l’autre|… then on the other' }],
  'Benzène|Benzene': [
    { add: [['[CH:1]1=[CH:2][CH:3]=[CH:4][CH:5]=[CH:6]1', [1, 4, 90]]], go: '1-2>2-3 3-4>4-5 5-6>6-1', link: me, title: 'Première forme de Kekulé|First Kekulé form' },
    { title: 'Seconde forme de Kekulé|Second Kekulé form' }],
  'Cation allyle|Allyl cation': [
    { add: [['[CH2:1]=[CH:2][CH2+:3]', [1, 3]]], go: '1-2>2-3', link: me, title: 'Charge à droite|Charge on the right' },
    { title: 'Charge à gauche|Charge on the left' }],
  'Amide : azote peu basique|Amide: weakly basic nitrogen': [
    { add: [['[CH3][C:1](=[O:2])[NH2:3]', [1, 2, 90]]], go: '3>3-1 1-2>2', link: me, title: 'Le doublet de l’azote se délocalise|The nitrogen lone pair is delocalised' },
    { title: 'Forme chargée : C–N a un caractère double|Charged form: C–N has double-bond character' }],
  'Énolate|Enolate': [
    { add: [['[O-:1][C:2]([CH3])=[CH2:3]', [2, 1, 90]]], go: '1>1-2 2-3>3', link: me, title: 'Charge sur l’oxygène|Charge on oxygen' },
    { title: 'Charge sur le carbone : le site nucléophile|Charge on carbon: the nucleophilic site' }],
  'Phénolate|Phenolate': [
    { add: [['[O-:1][C:2]1=[CH:3][CH:4]=[CH:5][CH:6]=[CH:7]1', [2, 1, 90]]], go: '1>1-2 2-3>3', link: me, title: 'Charge sur l’oxygène|Charge on oxygen' },
    { go: '3>3-4 4-5>5', link: me, title: 'Charge en ortho|Charge in ortho' },
    { go: '5>5-6 6-7>7', link: me, title: 'Charge en para|Charge in para' },
    { title: 'Charge sur l’autre ortho|Charge on the other ortho' }],
  'Cation benzylique|Benzyl cation': [
    { add: [['[CH2+:1][C:2]1=[CH:3][CH:4]=[CH:5][CH:6]=[CH:7]1', [2, 1, 90]]], go: '2-3>1-2', link: me, title: 'Charge hors du noyau|Charge outside the ring' },
    { go: '4-5>3-4', link: me, title: 'Charge en ortho|Charge in ortho' },
    { go: '6-7>5-6', link: me, title: 'Charge en para|Charge in para' },
    { title: 'Charge sur l’autre ortho|Charge on the other ortho' }],
  'Wheland : donneur, attaque en para|Wheland: donor, para attack': [
    { add: [['[CH3][O:1][C:2]1=[CH:7][CH+:6][CH:5]([Br])[CH:4]=[CH:3]1', [2, 5, 180]]], go: '2-7>6-7', link: me, title: 'Charge à côté du carbone attaqué|Charge next to the attacked carbon' },
    { go: '1>1-2', link: me, title: 'Charge sur le carbone qui porte OCH3|Charge on the carbon bearing OCH3' },
    { go: '1-2>1 3-4>2-3', link: me, title: 'Quatrième forme : l’oxygène stabilise|Fourth form: oxygen stabilises' },
    { title: 'Ortho et para sont donc favorisés|So ortho and para are favoured' }],
  'Wheland : accepteur, attaque en para|Wheland: acceptor, para attack': [
    { add: [['[O]=[N+:1]([O-])[C:2]1=[CH:7][CH+:6][CH:5]([Br])[CH:4]=[CH:3]1', [2, 5, 180]]], go: '2-7>6-7', link: me, title: 'Charge à côté du carbone attaqué|Charge next to the attacked carbon' },
    { go: '3-4>2-3', link: me, title: 'Forme défavorable : deux charges + voisines|Unfavourable form: two adjacent + charges' },
    { title: 'Ortho et para sont donc défavorisés|So ortho and para are disfavoured' }],
  'Wheland : accepteur, attaque en méta|Wheland: acceptor, meta attack': [
    { add: [['[O]=[N+:1]([O-])[C:2]1=[CH:3][CH:4]([Br])[CH+:5][CH:6]=[CH:7]1', [4, 2, 120]]], go: '6-7>5-6', link: me, title: 'Charge à côté du carbone attaqué|Charge next to the attacked carbon' },
    { go: '2-3>2-7', link: me, title: 'Charge en para du carbone attaqué|Charge para to the attacked carbon' },
    { title: 'La charge n’est jamais sur le carbone qui porte NO2|The charge never sits on the carbon bearing NO2' }],
},
'Organométalliques|Organometallics': {
  'Métathèse croisée (Chauvin)|Cross metathesis (Chauvin)': [
    { add: [['[Ru:1]=[CH2:2]'], ['[CH2:3]=[CH:4][CH3:5]']], at: { 1: [0, 0], 2: [0, 1], 3: [1.7, 1], 4: [1.7, 0], 5: [2.57, -0.5] }, go: '1-2>2-3 3-4>4-1', title: 'Cycloaddition [2+2] : l’alcène se lie au carbène|[2+2] cycloaddition: the alkene binds the carbene' },
    { at: { 1: [0, 0], 2: [0, 1], 3: [1, 1], 4: [1, 0], 5: [1.87, -0.5] }, go: '1-2>2-3 3-4>4-1', title: 'Cycloréversion : l’éthène s’en va|Cycloreversion: ethene leaves' },
    { drop: [2], add: [['[CH:6]([CH3:7])=[CH2:8]']], at: { 1: [0, 0], 4: [0, 1], 5: [-0.87, 1.5], 6: [1.7, 1], 7: [2.57, 1.5], 8: [1.7, 0] }, go: '1-4>4-6 6-8>8-1', title: 'Nouvelle cycloaddition [2+2]|A new [2+2] cycloaddition' },
    { at: { 1: [0, 0], 4: [0, 1], 5: [-0.5, 1.87], 6: [1, 1], 7: [1.5, 1.87], 8: [1, 0] }, go: '1-4>4-6 6-8>8-1', title: 'Cycloréversion : le nouvel alcène se forme|Cycloreversion: the new alkene forms' },
    { at: { 1: [4.2, 0], 8: [4.2, 1], 4: [0, 0.25], 5: [-0.87, -0.25], 6: [0.87, 0.75], 7: [1.73, 0.25] }, title: 'Alcène E et catalyseur régénéré|E alkene and regenerated catalyst' }],
  'Métathèse cyclisante (RCM)|Ring-closing metathesis (RCM)': [
    { add: [['[Ru:1]=[CH2:2]'], ['[CH2:3]=[CH:4][CH2:5][O:6][CH2:7][CH:8]=[CH2:9]']], at: { 1: [0, 0], 2: [0, 1], 3: [1.7, 1], 4: [1.7, 0], 5: [2.57, -0.5], 6: [3.43, 0], 7: [4.3, -0.5], 8: [5.17, 0], 9: [5.17, 1] }, go: '1-2>2-3 3-4>4-1', title: 'Cycloaddition [2+2] sur une des deux doubles liaisons|[2+2] cycloaddition on one of the two double bonds' },
    { at: { 1: [0, 0], 2: [0, 1], 3: [1, 1], 4: [1, 0], 5: [1.87, -0.5], 6: [2.73, 0], 7: [3.6, -0.5], 8: [4.46, 0], 9: [4.46, 1] }, go: '1-2>2-3 3-4>4-1', title: 'Cycloréversion : l’éthène s’en va|Cycloreversion: ethene leaves' },
    { drop: [2], at: { 1: [0, 0], 4: [1, 0], 5: [1.5, 0.87], 6: [2.45, 0.56], 7: [2.45, -0.44], 8: [1.6, -1], 9: [0.7, -1.3] }, go: '1-4>4-8 8-9>9-1', title: 'Cycloaddition [2+2] intramoléculaire|Intramolecular [2+2] cycloaddition' },
    { at: { 1: [0, 1], 4: [1, 1], 8: [1, 0], 9: [0, 0], 5: [1.95, 1.31], 6: [2.54, 0.5], 7: [1.95, -0.31] }, go: '1-4>4-8 8-9>9-1', title: 'Cycloréversion : le cycle se libère|Cycloreversion: the ring is released' },
    { at: { 1: [3.6, 0], 9: [3.6, 1], 4: [0, 1], 8: [0, 0], 5: [0.95, 1.31], 6: [1.54, 0.5], 7: [0.95, -0.31] }, title: 'Cycle à cinq insaturé et catalyseur régénéré|Unsaturated five-membered ring and regenerated catalyst' }],
  'Addition oxydante SN2|SN2 oxidative addition': [
    { add: [['[Pd:1]'], ['[CH3:2][Br:3]', [2, 3]]], go: '1>2 2-3>3', title: 'Pd(0) attaque le carbone : un doublet d sert de nucléophile|Pd(0) attacks carbon: a d electron pair acts as the nucleophile' },
    { go: '3>1', title: 'Le bromure se lie au métal|Bromide binds the metal' },
    { title: 'Pd(II) : le degré d’oxydation a gagné deux unités|Pd(II): the oxidation state has risen by two' }],
  'Élimination réductrice|Reductive elimination': [
    { add: [[`[Pd:1]([CH3:2])[C:3]9=[CH:4][CH:5]=[CH:6][CH:7]=[CH:8]9`]], at: { 1: [0, 0], 2: [-0.71, 0.71], 3: [0.71, 0.71], ...poly([3, 4, 5, 6, 7, 8], [1.42, 1.42], 225) }, go: '1-2>2-3 1-3>1', title: 'Deux ligands cis se lient ; Pd reprend un doublet|Two cis ligands couple; Pd takes back an electron pair' },
    { title: 'Produit de couplage et Pd(0)|Coupling product and Pd(0)' }],
  'Transmétallation avec un acide boronique|Transmetallation with a boronic acid': [
    { add: [['[Pd:1]([CH3:9])[OH:2]'], [`[B:3]([OH:4])([OH:5])[C:6]9=[CH:10][CH:11]=[CH:12][CH:13]=[CH:14]9`]], at: { 1: [0, 0], 9: [-1, 0], 2: [0, 1], 3: [1.7, 1], 4: [1.7, 2], 5: [2.7, 1], 6: [1.7, 0], ...poly([6, 10, 11, 12, 13, 14], [2.4, -0.71], 135) }, go: '2>3', title: 'L’oxygène de Pd–OH se lie au bore|The Pd–OH oxygen binds boron' },
    { at: { 1: [0, 0], 9: [-0.87, -0.5], 2: [0, 1.1], 3: [1.1, 1.1], 4: [1.1, 2.1], 5: [2.1, 1.1], ...poly([6, 10, 11, 12, 13, 14], [1.6, -0.77], 120), 6: [1.1, 0.1] }, go: '3-6>6-1 1-2>2', title: 'Le phényle passe du bore au palladium|The phenyl moves from boron to palladium' },
    { title: 'Deux groupes sur Pd : prêts pour l’élimination réductrice|Two groups on Pd: ready for reductive elimination' }],
},
'Orbitales et recouvrement|Orbitals and overlap': {
  'Hyperconjugaison d’un carbocation|Hyperconjugation in a carbocation': [
    { add: [['[H:3][CH2:1][CH2+:2]']], at: { 1: [0, 0], 2: [1.1, 0], 3: [0, 1] }, orb: 'sigma:1-3 p:2@90', go: '1-3>1-2', link: me, title: 'σ(C–H) pleine et p vide, parallèles : deux électrons se délocalisent|Filled σ(C–H) and empty p, parallel: two electrons delocalise' },
    { at: { 1: [0, 0], 2: [1.1, 0], 3: [0, 1.5] }, title: 'Forme limite : plus il y a de C–H voisines, plus le cation est stable|Limiting form: the more neighbouring C–H bonds, the more stable the cation' }],
  'Liaison π de l’éthène|π bond of ethene': [
    { add: [['[CH2:1]=[CH2:2]']], at: { 1: [0, 0], 2: [1.2, 0] }, orb: 'p:1@90,e1 p:2@90,e1', title: 'Deux orbitales p en phase se recouvrent côte à côte|Two p orbitals in phase overlap side by side' },
    { orb: 'pi:1-2', title: 'Combinaison liante π : les deux électrons y sont|Bonding combination π: it holds both electrons' },
    { orb: 'pi*:1-2', title: 'Combinaison antiliante π* : un plan nodal, vide|Antibonding combination π*: one nodal plane, empty' }],
  'SN2 : attaque dans σ*(C–Br)|SN2: attack into σ*(C–Br)': [
    { add: [['[CH3:9][S-:1]'], ['[CH3:2][Br:3]']], at: { 9: [-0.87, -0.5], 1: [0, 0], 2: [2.2, 0], 3: [3.3, 0] }, orb: 'sp3:1@0,e2 sigma*:2-3,-', go: '1>2 2-3>3', title: 'Le doublet entre dans σ*, à l’opposé de Br : d’où l’inversion|The pair enters σ*, opposite Br: hence inversion' },
    { title: 'Remplir σ* rompt la liaison C–Br|Filling σ* breaks the C–Br bond' }],
  'Attaque nucléophile dans π*(C=O)|Nucleophilic attack into π*(C=O)': [
    { add: [['[OH-:1]'], ['[CH3:5][C:3]([CH3:6])=[O:4]']], at: { 1: [-0.62, 2], 3: [0, 0], 4: [1.1, 0], 5: [-1, -0.08], 6: [-0.72, -0.76] }, wedge: [[3, 6, 'up'], [3, 5, 'down']], orb: 'sp3:1@287,e2 pi*:3-4', go: '1>3 3-4>4', title: 'Angle de Bürgi-Dunitz, environ 107° : là où π* est la plus grosse|Bürgi–Dunitz angle, about 107°: where π* is largest' },
    { title: 'Remplir π* rompt la liaison π : alcoolate|Filling π* breaks the π bond: alkoxide' }],
  'E2 : σ(C–H) vers σ*(C–Br)|E2: σ(C–H) into σ*(C–Br)': [
    { add: [['[OH-:5]'], ['[H:1][CH2:2][CH2:3][Br:4]']], at: { 5: [-1.9, 1.6], 1: [0, 1], 2: [0, 0], 3: [1.15, 0], 4: [1.15, -1.1] }, orb: 'sigma:2-1 sigma*:3-4,-', go: '5>1 1-2>2-3 3-4>4', title: 'H et Br antipériplanaires : les deux orbitales sont parallèles|H and Br antiperiplanar: the two orbitals are parallel' },
    { title: 'Produits|Products' }],
  'Système allyle : ψ1, ψ2, ψ3|Allyl system: ψ1, ψ2, ψ3': [
    { add: [['[CH2:1]=[CH:2][CH2+:3]']], at: { 1: [0, 0], 2: [1.1, 0.3], 3: [2.2, 0] }, orb: 'p:1@90,x0.75 p:2@90 p:3@90,x0.75', title: 'ψ1 liante : aucun nœud, deux électrons dans le cation|ψ1 bonding: no node, two electrons in the cation' },
    { orb: 'p:1@90 p:3@90,-', title: 'ψ2 non liante : un nœud sur le carbone central|ψ2 non-bonding: a node on the central carbon' },
    { orb: 'p:1@90,x0.75 p:2@90,- p:3@90,x0.75', title: 'ψ3 antiliante : deux nœuds|ψ3 antibonding: two nodes' }],
  'Diels-Alder : HO du diène, BV du diénophile|Diels–Alder: diene HOMO, dienophile LUMO': [
    { add: [['[CH2:1]=[CH:2][CH:3]=[CH2:4]'], ['[CH2:5]=[CH2:6]']], at: { 1: [0, 0], 2: [0.55, -0.85], 3: [1.75, -0.85], 4: [2.3, 0], 5: [0.45, 2.3], 6: [1.85, 2.3] }, orb: 'p:1@90 p:4@90,- p:5@90,- p:6@90', title: 'Les lobes en regard ont la même phase aux deux bouts : permis par symétrie|Facing lobes share the same phase at both ends: symmetry-allowed' },
    { at: { 1: [0.5, 1.37], 2: [0, 0.5], 3: [0.5, -0.37], 4: [1.5, -0.37], 5: [2, 1.37], 6: [2.5, 0.5] }, go: '1-2>2-3 3-4>4-6 5-6>5-1', title: 'Trois doublets tournent ensemble|Three electron pairs move together' },
    { title: 'Cyclohexène|Cyclohexene' }],
  'Effet anomère : n(O) vers σ*(C–Cl)|Anomeric effect: n(O) into σ*(C–Cl)': [
    { add: [['[CH3:4][O:1][CH2:2][Cl:3]']], at: { 4: [-0.95, -0.3], 1: [0, 0], 2: [1.15, 0], 3: [1.15, -1.1] }, orb: 'sp3:1@90,e2 sigma*:2-3,-', go: '1>1-2 2-3>3', link: me, title: 'Un doublet de O antipériplanaire à C–Cl stabilise la molécule|An O lone pair antiperiplanar to C–Cl stabilises the molecule' },
    { at: { 4: [-0.95, -0.3], 1: [0, 0], 2: [1.15, 0], 3: [1.15, -1.5] }, title: 'Forme limite : C–Cl s’allonge, C–O raccourcit|Limiting form: C–Cl lengthens, C–O shortens' }],
  'Amide : n(N) vers π*(C=O)|Amide: n(N) into π*(C=O)': [
    { add: [['[NH2:1][CH:2]=[O:3]']], at: { 1: [0, 0], 2: [1.2, 0], 3: [2.4, 0] }, orb: 'p:1@90,e2 pi*:2-3', go: '1>1-2 2-3>3', link: me, title: 'Le doublet de N se délocalise : N reste plan|The N lone pair delocalises: N stays planar' },
    { title: 'La liaison C–N a un caractère double|The C–N bond has double-bond character' }],
  'Carbonyle métallique : donation et rétrodonation|Metal carbonyl: donation and back-donation': [
    { add: [['[Ni:1]'], ['[C-:2]#[O+:3]']], at: { 1: [0, 0], 2: [2.1, 0], 3: [3.1, 0] }, orb: 'dz2:1@0 sp:2@180,e2', go: '2>1', title: 'Donation σ : le doublet de C va dans une orbitale vide du métal|σ donation: the C lone pair goes into an empty metal orbital' },
    { at: { 1: [0, 0], 2: [1.7, 0], 3: [2.8, 0] }, orb: 'd:1@45,e2 pi*:2-3', go: '1>1-2 2-3>3', link: me, title: 'Rétrodonation π : une orbitale d pleine remplit π*(C–O)|π back-donation: a filled d orbital feeds π*(C–O)' },
    { title: 'M=C se renforce et C–O s’affaiblit : ν(CO) baisse en IR|M=C strengthens and C–O weakens: ν(CO) drops in the IR' }],
  'Recouvrement nul par symétrie|Zero overlap by symmetry': [
    { add: [['[H:1][CH3:2]']], at: { 1: [0, 0], 2: [1.3, 0] }, orb: 's:1,e1 p:2@180,e1', title: 'p pointe vers s : recouvrement σ|p points at s: σ overlap' },
    { orb: 's:1,e1 p:2@90,e1', title: 'p perpendiculaire : + et − s’annulent, aucune liaison|p perpendicular: + and − cancel out, no bond' }],
},
};
