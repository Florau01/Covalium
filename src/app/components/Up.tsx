// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
const HIGH = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ᵐ';
const LOW = '₀₁₂₃₄₅₆₇₈₉';
/** Exposants et indices écrits avec la police du texte : la police de l'application n'a pas tous ces caractères. */
export function Up({ t }: { t: string }) {
  return <>{t.split(/([⁰¹²³⁴-⁹⁺⁻ᵐ]+|[₀-₉]+)/).map((p, i) => (i % 2 === 0 ? p : LOW.includes(p[0]) ? <sub key={i}>{[...p].map((c) => LOW.indexOf(c)).join('')}</sub> : <sup key={i}>{[...p].map((c) => '0123456789+−m'[HIGH.indexOf(c)]).join('')}</sup>))}</>;
}
