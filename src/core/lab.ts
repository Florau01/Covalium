// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Calculs de travaux pratiques : solutions, droites, cinétique, électrochimie. Unités SI usuelles du laboratoire, précisées à chaque fonction. */
export const R = 8.314462618;
export const FARADAY = 96485.33212;
const ok = (...x: (number | null)[]): boolean => x.every((v) => v !== null && Number.isFinite(v));
const finite = (x: number): number | null => (Number.isFinite(x) ? x : null);

// ---------------------------------------------------------------- solutions

/** Masse à peser (g) pour V (mL) à C (mol/L), pureté en %. */
export const massFor = (c: number | null, v: number | null, m: number | null, purity: number | null): number | null => (ok(c, v, m) && (purity ?? 100) > 0 ? finite((c! * v! * m!) / 1000 / ((purity ?? 100) / 100)) : null);
/** Concentration (mol/L) d'une solution commerciale : titre massique (%), masse volumique (g/mL), masse molaire (g/mol). */
export const stockOf = (percent: number | null, density: number | null, m: number | null): number | null => (ok(percent, density, m) && m! > 0 ? (percent! / 100) * density! * 1000 / m! : null);
/** Volume de solution mère à prélever, dans la même unité que le volume final. */
export const takeFor = (stock: number | null, c: number | null, v: number | null): number | null => (ok(stock, c, v) && stock! > 0 ? (c! * v!) / stock! : null);
/** Verrerie à un trait courante, en mL. */
export const PIPETTES = [1, 2, 5, 10, 20, 25, 50, 100] as const;
export const isPipette = (v: number): boolean => PIPETTES.some((p) => Math.abs(p - v) < 0.005 * p);

// ---------------------------------------------------------------- lecture d'un tableau et droite

export const MAX_POINTS = 500;
export interface Table { readonly points: readonly (readonly [number, number])[]; /** Lignes illisibles, comptées à partir de 1. */ readonly bad: readonly number[] }
/** Deux colonnes collées d'un tableur ou tapées : séparées par une tabulation, un point-virgule ou des espaces. */
export function readTable(text: string): Table {
  const points: [number, number][] = [];
  const bad: number[] = [];
  text.slice(0, 40000).split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (!t || points.length >= MAX_POINTS) return;
    // « 1,5, 2,3 » est ambigu : la virgule n'est jamais lue comme un séparateur de colonnes.
    const cells = t.split(/[\t;]+|\s+/).filter(Boolean).map((c) => c.replace(',', '.').replace(/−/g, '-'));
    const n = cells.slice(0, 2).map((c) => (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d{1,2})?$/i.test(c) ? Number(c) : NaN));
    // Une première ligne de titres est tolérée.
    if (n.length < 2 || !n.every((x) => Number.isFinite(x) && Math.abs(x) < 1e12)) { if (points.length || i > 0) bad.push(i + 1); return; }
    points.push([n[0], n[1]]);
  });
  return { points, bad };
}
export interface Fit { readonly slope: number; readonly intercept: number; readonly r2: number; /** Écarts-types ; null avec deux points. */ readonly sSlope: number | null; readonly sIntercept: number | null; readonly residual: number | null; readonly n: number; readonly mean: number; readonly sxx: number }
/** Moindres carrés ; null si tous les x sont égaux ou s'il y a moins de deux points. */
export function line(points: readonly (readonly [number, number])[]): Fit | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p[0], 0) / n; const my = points.reduce((s, p) => s + p[1], 0) / n;
  const sxx = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0); const sxy = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0); const syy = points.reduce((s, p) => s + (p[1] - my) ** 2, 0);
  if (!(sxx > 1e-300)) return null;
  const slope = sxy / sxx; const intercept = my - slope * mx;
  const sse = Math.max(0, points.reduce((s, p) => s + (p[1] - slope * p[0] - intercept) ** 2, 0));
  const residual = n > 2 ? Math.sqrt(sse / (n - 2)) : null;
  return { slope, intercept, n, mean: mx, sxx, r2: syy > 0 ? 1 - sse / syy : 1, residual, sSlope: residual === null ? null : residual / Math.sqrt(sxx), sIntercept: residual === null ? null : residual * Math.sqrt(1 / n + (mx * mx) / sxx) };
}
/** Valeur de x lue sur la droite pour une mesure y, avec son écart-type (une seule mesure). */
export function readBack(f: Fit, y: number): { readonly x: number; readonly s: number | null } | null {
  if (!f.slope) return null;
  const x = (y - f.intercept) / f.slope;
  return { x, s: f.residual === null ? null : (f.residual / Math.abs(f.slope)) * Math.sqrt(1 + 1 / f.n + (x - f.mean) ** 2 / f.sxx) };
}

// ---------------------------------------------------------------- cinétique

export type Order = 0 | 1 | 2;
export interface Kinetic { readonly order: Order; readonly points: readonly (readonly [number, number])[]; readonly fit: Fit; /** Constante de vitesse : mol/L/s, 1/s ou L/mol/s si t est en secondes. */ readonly k: number; readonly half: number | null }
/**
 * Lois intégrées d'un réactif unique, ou de deux réactifs introduits à la même concentration C0.
 * `data` : temps et grandeur suivie ; y0 et yInf encadrent la réaction (concentration : C0 et 0).
 */
export function kinetics(data: readonly (readonly [number, number])[], c0: number, y0: number, yInf: number): Kinetic[] {
  if (!(c0 > 0) || y0 === yInf) return [];
  return ([0, 1, 2] as const).flatMap((order): Kinetic[] => {
    const points = data.flatMap(([t, y]): [number, number][] => {
      const left = (y - yInf) / (y0 - yInf);
      if (!(left > 0) && order) return [];
      const v = order === 0 ? c0 * left : order === 1 ? Math.log(c0 * left) : 1 / (c0 * left);
      return Number.isFinite(v) ? [[t, v]] : [];
    });
    const fit = line(points);
    if (!fit || points.length < 3) return [];
    const k = order === 2 ? fit.slope : -fit.slope;
    return [{ order, points, fit, k, half: k > 0 ? (order === 0 ? c0 / (2 * k) : order === 1 ? Math.LN2 / k : 1 / (k * c0)) : null }];
  });
}
/** Loi d'Arrhenius : températures en °C et constantes de vitesse. Énergie d'activation en J/mol. */
export function arrhenius(data: readonly (readonly [number, number])[]): { readonly points: readonly (readonly [number, number])[]; readonly fit: Fit; readonly ea: number; readonly sEa: number | null; readonly lnA: number } | null {
  const points = data.flatMap(([t, k]): [number, number][] => (k > 0 && t > -273.15 ? [[1 / (t + 273.15), Math.log(k)]] : []));
  const fit = line(points);
  return fit && { points, fit, ea: -fit.slope * R, sEa: fit.sSlope === null ? null : fit.sSlope * R, lnA: fit.intercept };
}

// ---------------------------------------------------------------- électrochimie

/** Potentiels des références à 25 °C, en V par rapport à l'électrode standard à hydrogène. */
export const REFERENCES = [
  { key: 'esh', name: 'ESH', long: 'électrode standard à hydrogène', e: 0 }, { key: 'ecs', name: 'ECS', long: 'calomel, KCl saturé', e: 0.241 },
  { key: 'agsat', name: 'Ag/AgCl, KCl sat.', long: 'Ag/AgCl, KCl saturé', e: 0.197 }, { key: 'ag3', name: 'Ag/AgCl, KCl 3 M', long: 'Ag/AgCl, KCl 3 mol par kg', e: 0.21 },
] as const;
export const convert = (e: number, from: number, to: number): number => e + from - to;
/** E = E° + (RT/nF) ln(ox/red), température en °C. */
export const nernst = (e0: number, n: number, ratio: number, t = 25): number | null => (n > 0 && ratio > 0 ? finite(e0 + ((R * (t + 273.15)) / (n * FARADAY)) * Math.log(ratio)) : null);
/** Aire d'un disque (cm²) de diamètre donné en mm. */
export const discArea = (mm: number): number => (Math.PI * (mm / 20) ** 2);
/** Facteur de Levich : A en cm², D et ν en cm²/s, ω en tr/min, C en mol/L. Courant limite en A. */
export const levich = (n: number, area: number, d: number, nu: number, rpm: number, c: number): number => 0.62 * n * FARADAY * area * d ** (2 / 3) * nu ** (-1 / 6) * Math.sqrt((rpm * 2 * Math.PI) / 60) * (c / 1000);
/** Randles-Ševčík pour un système rapide à 25 °C : balayage en V/s, C en mol/L. Courant de pic en A. */
export const randles = (n: number, area: number, d: number, v: number, c: number): number => 2.69e5 * n ** 1.5 * area * Math.sqrt(d) * Math.sqrt(v) * (c / 1000);
/** Coefficient de diffusion (cm²/s) tiré de la pente I/√v, ou I/√ω avec ω en rad/s. */
export const diffusionFromRandles = (slope: number, n: number, area: number, c: number): number => (slope / (2.69e5 * n ** 1.5 * area * (c / 1000))) ** 2;
export const diffusionFromLevich = (slope: number, n: number, area: number, nu: number, c: number): number => (slope / (0.62 * n * FARADAY * area * nu ** (-1 / 6) * (c / 1000))) ** 1.5;

/** Conductivités molaires ioniques limites à 25 °C dans l'eau, en mS·m²/mol, avec la charge. */
export const IONS: readonly (readonly [formula: string, lambda: number, charge: number])[] = [
  ['H⁺', 34.96, 1], ['Li⁺', 3.87, 1], ['Na⁺', 5.01, 1], ['K⁺', 7.35, 1], ['Mg²⁺', 10.61, 2], ['Ca²⁺', 11.9, 2], ['Ba²⁺', 12.73, 2],
  ['OH⁻', 19.91, -1], ['Cl⁻', 7.63, -1], ['Br⁻', 7.84, -1], ['I⁻', 7.68, -1], ['NO3⁻', 7.14, -1], ['CH3COO⁻', 4.09, -1], ['SO4²⁻', 15.96, -2],
];
/** κ = Σ λ·C en mS/m, concentrations en mmol/L (soit mol/m³), et bilan de charge. */
export const conductivity = (c: Readonly<Record<string, number>>): { readonly kappa: number; readonly balance: number } => IONS.reduce((s, [f, l, q]) => ({ kappa: s.kappa + l * (c[f] ?? 0), balance: s.balance + q * (c[f] ?? 0) }), { kappa: 0, balance: 0 });
