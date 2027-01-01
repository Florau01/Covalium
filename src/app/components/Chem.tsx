// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { parseFormula } from '../../core/formula';

/** Formule avec ses vrais indices et sa charge en exposant. */
export const Chem = ({ text }: { text: string }) => {
  // « CH2… » : premier atome d'un groupe qui se referme en cycle.
  if (text.endsWith('…')) return <><Chem text={text.slice(0, -1)} />…</>;
  const c = parseFormula(text);
  if (!c) return <>{text}</>;
  // Les indices suivent un élément ou une parenthèse ; un nombre en tête (·5H₂O) reste sur la ligne.
  const m = /(?:\^(\d*[+-])|([+-]+))$/.exec(text.replace(/−/g, '-'));
  const body = m ? text.slice(0, m.index) : text;
  return <>{body.split(/(?<=[A-Za-z)\]])(\d+)/).map((p, i) => (i % 2 ? <sub key={i}>{p}</sub> : p.replace('*', '·')))}{m && <sup>{(m[1] ?? m[2]).replace('-', '−')}</sup>}</>;
};
