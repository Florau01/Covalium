// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { confLines, family, FAMILY_NAMES, lifetime, oxidations, type Line, phaseAt, seriesOf, type Sheet, superscript, valenceElectrons, valences } from '../core/atoms';
import type { Cell } from '../core/periodic';
import { celsius, Named, prefs, say, sheetOf, write10 } from './atoms';
import { lang, percent, tr } from './i18n';

/** Une grandeur de la fiche. La comparaison reprend la même liste : chaque valeur n'est décrite qu'ici. */
export interface Field {
  readonly key: string; readonly label: string;
  readonly text: (s: Sheet) => string | null;
  readonly value?: (s: Sheet) => number | undefined;
  /** Précision affichée au survol. */
  readonly help?: string;
}
const unit = (key: keyof Sheet, label: string, suffix: string, digits = 3, help?: string): Field => ({
  key, label, help, value: (s) => s[key] as number | undefined,
  text: (s) => { const v = s[key] as number | undefined; return v === undefined ? null : `${write10(v, digits)}${suffix && `\u00a0${suffix}`}`; },
});
const hundredths = (key: 'en' | 'ena', label: string, help?: string): Field => ({ key, label, help, value: (s) => s[key], text: (s) => s[key]?.toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.') ?? null });
export const PHASES = { s: 'Solide', l: 'Liquide', g: 'Gaz', '?': 'Inconnu' } as const;
const kelvin = (key: 'mp' | 'bp' | 'sub', label: string, help?: string): Field => ({
  key, label, help, value: (s) => s[key], text: (s) => (s[key] === undefined ? null : `${celsius(s[key]!)}\u00a0°C (${write10(s[key]!, 4)}\u00a0K)`),
});
export const oxText = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
/** Configuration avec exposants : [Ar] 3d⁶ 4s². */
export const confText = (conf: string) => conf.replace(/([spdf])(\d+)/g, (_, l: string, n: string) => l + superscript(n));

export const FIELDS = {
  electrons: [
    { key: 'conf', label: 'Configuration électronique', text: (s) => confText(s.conf) },
    { key: 've', label: 'Électrons de valence', value: (s) => valenceElectrons(s.conf), text: (s) => String(valenceElectrons(s.conf)), help: 'Électrons de la couche la plus externe et des sous-couches encore incomplètes' },
    { key: 'val', label: 'Valence', text: (s) => valences(s).join(', ') || null, help: 'Nombre de liaisons usuel, tiré des degrés d’oxydation courants' },
  ],
  radii: [
    unit('ra', 'Rayon atomique', 'pm', 3, 'Mesuré dans des cristaux et des molécules (Slater)'), unit('rk', 'Rayon atomique calculé', 'pm', 3, 'Distance du maximum de densité de la couche externe (Clementi)'),
    unit('rc', 'Rayon covalent', 'pm', 3, 'Moitié d’une liaison simple entre deux atomes identiques'), unit('rw', 'Rayon de van der Waals', 'pm', 3, 'Moitié de la distance entre deux atomes voisins non liés'), unit('rm', 'Rayon métallique', 'pm'),
  ],
  reactivity: [
    hundredths('en', 'Électronégativité (Pauling)'), hundredths('ena', 'Électronégativité (Allen)', 'Moyenne des énergies des électrons de valence ; elle existe aussi pour les gaz nobles'),
    { key: 'ea', label: 'Affinité électronique', value: (s) => s.ea, help: 'Énergie libérée quand l’atome isolé capte un électron', text: (s) => (s.ea === undefined ? null : s.ea === 0 ? tr('négative : l’anion est instable') : `${write10(s.ea * 96.485, 4)}\u00a0kJ/mol (${write10(s.ea, 4)}\u00a0eV)`) },
    { key: 'ei1', label: 'Première énergie d’ionisation', value: (s) => s.ei[0], text: (s) => `${write10(s.ei[0] * 96.485, 4)}\u00a0kJ/mol (${write10(s.ei[0], 4)}\u00a0eV)` },
  ],
  matter: [
    { key: 'ph', label: 'État à 25 °C', text: (s) => tr(PHASES[phaseAt(s, 298.15) === '?' ? s.ph : (phaseAt(s, 298.15) as 's')]) },
    { key: 'rho', label: 'Masse volumique', value: (s) => s.rho, text: (s) => (s.rho === undefined ? null : s.rho < 0.05 ? `${write10(s.rho * 1000, 4)}\u00a0g/L` : `${write10(s.rho, 4)}\u00a0g/cm³`), help: 'À 25 °C et sous une atmosphère' },
    kelvin('mp', 'Point de fusion'), kelvin('bp', 'Point d’ébullition'), kelvin('sub', 'Sublimation', 'Passe directement du solide au gaz sous une atmosphère ; la fusion demande de la pression'),
    unit('hf', 'Chaleur de fusion', 'kJ/mol', 4), unit('hv', 'Chaleur de vaporisation', 'kJ/mol', 4),
    { key: 'cp', label: 'Chaleur massique', value: (s) => s.cp, text: (s) => (s.cp === undefined ? null : `${write10(s.cp, 4)}\u00a0J/(g·K)`), help: 'À pression constante, à 25 °C' }, unit('cpm', 'Capacité thermique molaire', 'J/(mol·K)', 4),
    unit('k', 'Conductivité thermique', 'W/(m·K)', 4), unit('dil', 'Dilatation thermique', '× 10⁻⁶/K', 3, 'Allongement relatif par degré, à 25 °C'),
    unit('mohs', 'Dureté (Mohs)', ''), unit('young', 'Module d’Young', 'GPa', 3, 'Rigidité : contrainte nécessaire pour étirer le matériau'),
  ],
  field: [
    { key: 'res', label: 'Conductivité électrique', value: (s) => (s.res ? 1 / s.res : undefined), text: (s) => (s.res ? `${write10(1 / s.res)}\u00a0S/m` : null) },
    { key: 'mag', label: 'Magnétisme', text: (s) => (s.mag ? tr(MAGNETISM[s.mag][0]) : null) },
    unit('tc', 'Température de Curie', 'K', 4, 'Au-dessous, le matériau est ferromagnétique'), unit('tn', 'Température de Néel', 'K', 3, 'Au-dessous, il est antiferromagnétique'),
    unit('sc', 'Supraconducteur au-dessous de', 'K', 3, 'À pression ambiante'),
    { key: 'ind', label: 'Indice de réfraction', value: (s) => s.ind, text: (s) => (s.ind === undefined ? null : `${s.ind.toFixed(s.ind > 1.1 ? 3 : 6).replace('.', lang.value === 'fr' ? ',' : '.')} (${tr(s.s === 'C' ? 'diamant' : s.ph === 'g' ? 'gaz' : 'vapeur')})`), help: 'À 589 nm ; pour les gaz et les vapeurs, à 0 °C sous une atmosphère' },
  ],
} as const satisfies Record<string, readonly Field[]>;
export const MAGNETISM = {
  dia: ['Diamagnétique', 'Très faiblement repoussé par un aimant.'], para: ['Paramagnétique', 'Très faiblement attiré par un aimant.'],
  ferro: ['Ferromagnétique', 'Fortement attiré par un aimant, et peut rester aimanté.'], antiferro: ['Antiferromagnétique', 'Ses atomes sont de petits aimants opposés deux à deux.'],
} as const;
export const isPredicted = (s: Sheet, key: string): boolean => (s.pred ?? []).includes(key === 'ei1' ? 'ei' : key);

// ---------------------------------------------------------------- ligne du bas

export const LINE_NAMES: Readonly<Record<Line, readonly [string, string]>> = {
  name: ['Nom', 'Nom de l’élément'], mass: ['Masse molaire', 'Masse molaire en g/mol ; entre crochets, nombre de masse de l’isotope le plus stable'], config: ['Configuration', 'Configuration électronique, exceptions comprises'], valence: ['Valence', 'Valences usuelles'], block: ['Bloc', 'Bloc s, p, d ou f, selon la dernière sous-couche remplie'],
  radius: ['Rayon', 'Rayon atomique en picomètres ; calculé pour les gaz nobles'], en: ['Électronégativité', 'Électronégativité sur l’échelle de Pauling'], halflife: ['Demi-vie', 'Demi-vie de l’isotope le plus stable'], year: ['Découverte', 'Année de découverte'],
  isotope: ['Isotope', 'Isotope le plus abondant dans la nature, ou le plus stable'], density: ['Densité', 'Masse volumique en g/cm³ (g/L pour les gaz)'], melting: ['Fusion', 'Point de fusion en °C'],
  ionisation: ['Ionisation', 'Première énergie d’ionisation en kJ/mol'], affinity: ['Affinité', 'Affinité électronique en kJ/mol ; « négative » quand l’anion est instable'], oxidation: ['Oxydation', 'Degrés d’oxydation courants'], price: ['Prix', 'Ordre de grandeur du prix en dollars par kilogramme'],
};
/** Clé des valeurs prédites, pour l'italique du tableau. */
const PRED: Partial<Record<Line, string>> = { config: 'conf', radius: 'ra', density: 'rho', melting: 'mp', ionisation: 'ei', affinity: 'ea', oxidation: 'ox' };
/** Précision d'une ligne ; le prix suit la monnaie choisie. */
export const lineHelp = (l: Line): string => tr(l === 'price' && prefs.value.euro ? 'Ordre de grandeur du prix en euros par kilogramme' : LINE_NAMES[l][1]);
const inMoney = (usd: number): number => (prefs.value.euro ? usd / prefs.value.rate : usd);
export const money = (usd: number): string => { const t = write10(inMoney(usd)); return prefs.value.euro ? (lang.value === 'fr' ? `${t}\u00a0€` : `€${t}`) : lang.value === 'fr' ? `${t}\u00a0$` : `$${t}`; };
/** Degrés opposés réunis : ±1 +3 +5 +7. */
export const oxShort = (l: readonly number[]): string => [...new Set(l.map(Math.abs))].sort((a, b) => a - b).map((n) => (n === 0 ? '0' : l.includes(n) && l.includes(-n) ? `±${n}` : oxText(l.includes(n) ? n : -n))).join(' ');
export const linePredicted = (s: Sheet, line: Line): boolean => PRED[line] !== undefined && isPredicted(s, PRED[line]!);
const REAL_MASS = ['Bi', 'Th', 'Pa', 'U'];
/** Masses abrégées du CIAAW dont le dernier chiffre significatif est un zéro : nombre de décimales. Un nombre seul le perdrait. */
const FINAL_ZERO: Readonly<Record<string, number>> = { H: 4, Ne: 3, Na: 3, Ge: 3, Te: 2, I: 2, Dy: 2 };
export const massText = (s: Sheet): string => (s.radio && !REAL_MASS.includes(s.s) ? `[${s.m}]` : (FINAL_ZERO[s.s] ? s.m.toFixed(FINAL_ZERO[s.s]) : String(s.m)).replace('.', lang.value === 'fr' ? ',' : '.'));
export const lifeText = (sec: number): string => { if (sec < 0) return tr('stable'); if (sec === 0) return tr('non mesurée'); const [n, u] = lifetime(sec); const [m, p] = n.split(' × '); return `${write10N(m)}${p ? ` × ${p}` : ''}\u00a0${tr(u)}`; };
const write10N = (t: string) => (/^[\d.]+$/.test(t) ? write10(Number(t), 6) : t);
/** Millions et milliards d'années, plus parlants dans une case étroite. */
export function lifeShort(sec: number): string {
  const y = sec / 31556926;
  if (y >= 1e9) return tr('{n} Ga', { n: write10(y / 1e9) });
  if (y >= 1e6) return tr('{n} Ma', { n: write10(y / 1e6) });
  if (y >= 1e3) return tr('{n} ka', { n: write10(y / 1e3) });
  return lifeText(sec);
}
export function lineText(c: Cell, line: Line = prefs.value.line): string {
  const s = sheetOf(c.z);
  switch (line) {
    case 'name': return Named(c);
    case 'mass': return massText(s);
    case 'config': return confText(s.conf);
    case 'valence': return valences(s).join(', ') || '—';
    case 'block': return c.block;
    case 'halflife': return s.vie < 0 ? tr('stable') : lifeShort(s.vie);
    case 'year': return typeof s.an === 'number' ? String(s.an) : say(s.an);
    case 'isotope': return `${superscript(s.iso[0])}${s.s}${s.iso[1] ? ` ${percent(write10(s.iso[1], s.iso[1] > 99 ? 3 : 2))}` : ''}`;
    case 'radius': { const r = s.ra ?? s.rk; return r === undefined ? '—' : write10(r); }
    case 'en': return s.en === undefined ? '—' : s.en.toFixed(2).replace('.', lang.value === 'fr' ? ',' : '.');
    case 'density': return s.rho === undefined ? '—' : write10(s.ph === 'g' ? s.rho * 1000 : s.rho);
    case 'melting': return s.mp === undefined ? '—' : celsius(s.mp);
    case 'ionisation': return write10(Math.round(s.ei[0] * 96.485), 4);
    case 'affinity': return s.ea === undefined ? '—' : s.ea === 0 ? tr('négative') : write10(s.ea * 96.485);
    case 'oxidation': return oxShort(oxidations(s)) || '—';
    case 'price': return !s.prix ? '—' : s.prix[0] === s.prix[1] ? write10(inMoney(s.prix[0])) : `${write10(inMoney(s.prix[0]))}–${write10(inMoney(s.prix[1]))}`;
  }
}
/** Ce que montre la case : une ligne, ou deux pour une configuration longue. */
export const cellLines = (c: Cell, line: Line = prefs.value.line): string[] => (line === 'config' ? confLines(sheetOf(c.z).conf).map(confText) : [lineText(c, line)]);
/** « Groupe 16, chalcogènes » ; `null` pour les lanthanides et les actinides. */
export const groupText = (c: Cell): string | null => (c.group ? `${tr('Groupe {g}', { g: c.group })}${seriesOf(c) ? `, ${say(seriesOf(c)!)}` : ''}` : null);
export const familyName = (z: number) => tr(FAMILY_NAMES[family(z)]);
