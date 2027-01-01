// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Matériel de laboratoire : géométrie de chaque pièce, axe vertical et y vers le bas. */
import { arc, box, built, circle, coneM, F, inside, J, line, male, female, marks, nozzle, outline, port, pt, RAD, revolve, shape, shift, tap, turn, vessel, W, type Built, type Category, type Kind, type Look3, type Port, type Pt, type Shape } from './shapes';
import { TOOLS } from './tools';

export { turn } from './shapes';
export type { Built, Category, Fit, Inside, Kind, Look, Look3, Nozzle, Port, Pt, Shape, Text } from './shapes';

/** Ballon à fond rond dont les cols partent dans les directions données (degrés depuis la verticale). */
function flask(r: number, necks: readonly number[], o: Look3): Built {
  const d0 = Math.sqrt(r * r - W * W);
  const length = r + 36;
  const gap = Math.asin(W / r) / RAD;
  const ring: Pt[] = [];
  const ports: Port[] = [];
  const over: Shape[] = [];
  necks.forEach((t, i) => {
    const at = (side: number, along: number) => turn(pt(side, -along), t);
    ring.push(at(-W, d0), at(-W, length - J), at(-F, length), at(F, length), at(W, length - J), at(W, d0));
    ring.push(...arc(0, 0, r, t - 90 + gap, (necks[i + 1] ?? necks[0] + 360) - 90 - gap));
    over.push(shape('thin', [at(-W, length - J), at(W, length - J)]));
    const rim = at(0, length);
    ports.push(female(['centre', 'droite', 'gauche'][necks.length === 3 ? [2, 0, 1][i] : i] ?? 'centre', rim.x, rim.y, t - 90));
  });
  return built({
    shapes: [shape('glass', ring, true)], over: [...inside(o.inside, r - 2), ...over], cavity: ring,
    ports: [...ports, port('fond', 'round', true, 0, r, 90), port('col', 'grip', false, 0, -(d0 + 7), 180)],
  });
}

/** Ballon tricol à cols verticaux : les cols de côté sont décalés de `gap`, sans pencher. */
function parallel(r: number, gap: number, o: Look3): Built {
  const [top, low] = [-(r + 36), -(r + 26)];
  const on = (x: number) => -Math.sqrt(r * r - x * x);
  const neck = (x: number, y: number) => [pt(x - W, on(x - W)), pt(x - W, y + J), pt(x - F, y), pt(x + F, y), pt(x + W, y + J), pt(x + W, on(x + W))];
  const deg = (x: number) => Math.atan2(on(x), x) / RAD;
  const ring = [
    ...neck(-gap, low), ...arc(0, 0, r, deg(-gap + W), deg(-W)), ...neck(0, top), ...arc(0, 0, r, deg(W), deg(gap - W)), ...neck(gap, low),
    ...arc(0, 0, r, deg(gap + W), 360 + deg(-gap - W)),
  ];
  const rims = [[0, top], [gap, low], [-gap, low]] as const;
  return built({
    shapes: [shape('glass', ring, true)], over: [...inside(o.inside, r - 2), ...rims.map(([x, y]) => line('thin', x - W, y + J, x + W, y + J))], cavity: ring,
    ports: [...rims.map(([x, y], i) => female(['centre', 'droite', 'gauche'][i], x, y)), port('fond', 'round', true, 0, r, 90), port('col', 'grip', false, 0, -r - 7, 180)],
  });
}

/** Réfrigérant : tube intérieur (droit ou à boules) dans son manchon à eau, embouts opposés ou du même côté. */
function condenser(inner: readonly Pt[], length: number, half: number, upper: 1 | -1 = -1): Built {
  const [top, bottom] = [36, length - 22];
  return built({
    shapes: [
      ...nozzle(half, bottom - 13, 1), ...nozzle(upper * half, top + 13, upper),
      shape('glass', outline([pt(W, top), pt(half, top + 5), pt(half, bottom - 5), pt(W, bottom)]), true),
      ...revolve('glass', [pt(F, 0), pt(W, J), pt(W, top - 2), ...inner, pt(W, bottom + 2), pt(W, length)], true),
    ],
    over: [line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, length)],
    ports: [female('haut', 0, 0), male('bas', 0, length), port('milieu', 'grip', false, 0, (top + bottom) / 2, 180)],
    nozzles: [{ x: half + 13, y: bottom - 13, along: bottom, dir: 0, flow: 'water' }, { x: upper * (half + 13), y: top + 13, along: top, dir: upper < 0 ? 180 : 0, flow: 'water' }],
  });
}

const bulbs = Array.from({ length: 5 }, (_, i) => arc(5, 52 + i * 21, 9, -76, 76)).flat().map((p) => pt(Math.min(p.x, 14), p.y));

/** Pente du bras de distillation, en degrés sous l'horizontale. */
const SLOPE = 20;
/** Du rodage du thermomètre au milieu de la tubulure latérale : le réservoir doit se trouver juste là. */
export const HEAD = 34;

function readLanes(text: string): { name: string; rf: number[] }[] {
  return text.split('|').slice(0, 6).map((part, i) => {
    const [name, values] = part.includes(':') ? part.split(':', 2) : [String.fromCharCode(65 + i), part];
    return { name: name.trim().slice(0, 8), rf: (values.match(/\d+(?:[.,]\d+)?/g) ?? []).map((v) => Number(v.replace(',', '.'))).filter((v) => v >= 0 && v <= 1).slice(0, 6) };
  });
}

const erlenmeyer = [pt(13, 0), pt(10.5, 3), pt(10.5, 24), pt(37, 82), ...arc(33, 86, 5, -10, 90), pt(0, 91)];

export const KINDS = {
  // ------------------------------------------------------------ récipients
  flask1: { name: 'Ballon', category: 'vessels', layer: 2, level: 0.45, holds: true, build: (o) => flask(36, [0], o) },
  flask2: { name: 'Ballon bicol', category: 'vessels', layer: 2, level: 0.45, holds: true, build: (o) => flask(38, [0, 42], o) },
  flask3: { name: 'Ballon tricol', category: 'vessels', layer: 2, level: 0.45, holds: true, build: (o) => flask(40, [-48, 0, 48], o) },
  flask3p: { name: 'Ballon tricol à cols parallèles', category: 'vessels', layer: 2, level: 0.45, holds: true, build: (o) => parallel(44, 34, o) },
  erlenmeyer: {
    name: 'Erlenmeyer', category: 'vessels', layer: 2, level: 0.35, holds: true,
    build: (o) => vessel(erlenmeyer, o, 91, { ports: [port('col', 'open', false, 0, 0, -90), port('pince', 'grip', false, 0, 14, 180)] }),
  },
  beaker: {
    name: 'Bécher', category: 'vessels', layer: 2, level: 0.45, holds: true,
    build: (o) => vessel([pt(33, 0), pt(31, 4), pt(31, 72), ...arc(27, 73, 4, 0, 90), pt(0, 77)], o, 77, { over: marks(31, 62, 22, 4), ports: [port('col', 'open', false, 0, 0, -90)] }),
  },
  cylinder: {
    name: 'Éprouvette graduée', category: 'vessels', layer: 2, level: 0.6,
    build: (o) => {
      const b = vessel([pt(14, 0), pt(11, 4), pt(11, 112), pt(0, 114)], o, 122, { over: [...marks(11, 104, 18, 15)], ports: [port('col', 'open', false, 0, 0, -90)] }, false);
      return { ...b, shapes: [...b.shapes, shape('glass', [pt(-9, 114), pt(9, 114), pt(24, 122), pt(-24, 122)], true)] };
    },
  },
  volumetric: {
    name: 'Fiole jaugée', category: 'vessels', layer: 2, level: 0.62,
    build: (o) => vessel([pt(8, 0), pt(6, 3), pt(6, 56), ...arc(0, 84, 32, -79.2, 60), pt(12, 114), pt(0, 114)], o, 114, { over: [line('edge', -6, 43, 6, 43)], ports: [port('col', 'open', false, 0, 0, -90), port('pince', 'grip', false, 0, 26, 180)] }, false),
  },
  tube: {
    name: 'Tube à essai', category: 'vessels', layer: 2, level: 0.4,
    build: (o) => vessel([pt(9.5, 0), pt(8, 2), pt(8, 78), ...arc(0, 78, 8, 0, 90)], o, 86, { ports: [port('col', 'open', false, 0, 0, -90), port('pince', 'grip', false, 0, 16, 180)] }, false),
  },
  // ------------------------------------------------------------ colonnes et réfrigérants
  liebig: { name: 'Réfrigérant droit', category: 'columns', layer: 2, build: () => condenser([], 176, 14) },
  allihn: {
    name: 'Réfrigérant à boules', category: 'columns', layer: 2,
    build: () => condenser(bulbs, 188, 20),
  },
  allihnSide: { name: 'Réfrigérant à boules, embouts du même côté', category: 'columns', layer: 2, build: () => condenser(bulbs, 188, 20, 1) },
  vigreux: {
    name: 'Colonne de Vigreux', category: 'columns', layer: 2,
    build: () => {
      const side = [pt(F, 0), pt(W, J), pt(10.5, 28), ...Array.from({ length: 5 }, (_, i) => { const y = 42 + i * 18; return [pt(10.5, y), pt(3.500, y + 7), pt(10.5, y + 5)]; }).flat(), pt(10.5, 140), pt(W, 148), pt(W, 150)];
      const left = side.map((p, i) => (i > 2 && i < 18 ? pt(-p.x, p.y + 9) : pt(-p.x, p.y)));
      return built({
        shapes: [shape('glass', [...left, ...[...side].reverse()]), shape('edge', left), shape('edge', side)], over: [line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, 150)],
        ports: [female('haut', 0, 0), male('bas', 0, 150), port('milieu', 'grip', false, 0, 34, 180)],
      });
    },
  },
  // ------------------------------------------------------------ raccords
  head: {
    name: 'Tête de distillation', category: 'adapters', layer: 2,
    build: () => {
      const u = turn(pt(1, 0), SLOPE); const v = turn(pt(0, 1), SLOPE);
      const y0 = -HEAD; const L = 46;
      const on = (s: number, w: number) => pt(u.x * s + v.x * w, y0 + u.y * s + v.y * w);
      // Bords du bras prolongés jusqu'à la paroi droite de la colonne.
      const cut = (w: number) => on((W - v.x * w) / u.x, w);
      const body = [pt(-F, -2 * HEAD), pt(-W, -2 * HEAD + J), pt(-W, 0), pt(W, 0), cut(W), on(L, W), on(L, -W), cut(-W), pt(W, -2 * HEAD + J), pt(F, -2 * HEAD)];
      const end = on(L, 0);
      return built({
        shapes: [shape('glass', body, true)], over: [line('thin', -W, -2 * HEAD + J, W, -2 * HEAD + J), coneM(0, 0), coneM(end.x, end.y, SLOPE)],
        ports: [male('bas', 0, 0), female('haut', 0, -2 * HEAD), male('bras', end.x, end.y, SLOPE)],
      });
    },
  },
  thermometer: {
    name: 'Thermomètre', category: 'adapters', layer: 3, size: { label: 'Longueur plongée', min: 24, max: 150, start: HEAD },
    build: (o) => {
      const end = o.size;
      return built({
        shapes: [
          shape('glass', [pt(-3, -68), ...arc(0, -68, 3, 180, 360), pt(3, end - 7), ...arc(0, end, 3.8, -50, 230), pt(-3, end - 7)], true),
          ...marks(1.5, -62, -14, 10).map((m) => shift(m, 1.4, 0)), line('red', 0, -46, 0, end - 2), circle('red', 0, end, 2.4),
        ],
        over: [box('rubber', -9, -8, 18, 8, 2), coneM(0, 0), line('red', 0, 0, 0, J)],
        ports: [male('rodage', 0, 0)],
      });
    },
  },
  bend: {
    name: 'Allonge coudée', category: 'adapters', layer: 2,
    build: () => {
      const back = turn(pt(-1, 0), SLOPE); const n = turn(pt(0, 1), SLOPE);
      const at = (s: number, w: number) => pt(back.x * s + n.x * w, back.y * s + n.y * w);
      // Coude au point (0, 0), sortie verticale.
      const cutLow = pt(-W, W * Math.tan((SLOPE / 2) * RAD) + 5);
      const rim = at(46, 0);
      return built({
        shapes: [
          shape('glass', [pt(7, 13), pt(22, 13), pt(22, 19), pt(7, 19)]),
          shape('glass', [at(46, F), at(26, W), cutLow, pt(-W, 46), pt(W, 46), pt(W, 6), ...arc(-1, 3, 10.5, 0, -70), at(26, -W), at(46, -F)], true),
        ],
        over: [shape('thin', [at(26, W), at(26, -W)]), line('thin', 14, 11.8, 14, 20.2), line('thin', 18, 11.8, 18, 20.2), coneM(0, 46)],
        ports: [female('entrée', rim.x, rim.y, 180 + SLOPE), male('sortie', 0, 46)],
        nozzles: [{ x: 22, y: 16, along: 16, dir: 0, flow: 'gas' }],
      });
    },
  },
  cow: {
    name: 'Allonge à trois ballons', category: 'adapters', layer: 2,
    // Trois sorties écartées de 40° : la tourner autour du réfrigérant change de ballon sans casser le vide.
    build: () => {
      const back = turn(pt(-1, 0), SLOPE); const n = turn(pt(0, 1), SLOPE);
      const at = (s: number, w: number) => pt(back.x * s + n.x * w, back.y * s + n.y * w);
      const [L, R] = [44, 17]; const lean = [40, 0, -40]; const half = Math.asin(W / R) / RAD; const root = Math.sqrt(R * R - W * W);
      const out = (t: number, side: number, along: number) => turn(pt(side, along), t);
      const rim = at(46, 0);
      const ring = [
        at(46, F), at(26, W), at(root, W), ...arc(0, 0, R, 180 + SLOPE - half, 130 + half),
        // Entre deux sorties voisines, les parois se rejoignent.
        ...lean.flatMap((t) => [out(t, -W, L), out(t, W, L), ...(t > -40 ? [turn(pt(0, W / Math.sin(20 * RAD)), t - 20)] : [])]),
        ...arc(0, 0, R, 50 - half, SLOPE - 180 + half), at(root, -W), at(26, -W), at(46, -F),
      ];
      const ends = lean.map((t) => ({ t, ...out(t, 0, L) }));
      return built({
        shapes: [...nozzle(R - 1, -4, 1), shape('glass', ring, true)], over: [shape('thin', [at(26, W), at(26, -W)]), ...ends.map((e) => coneM(e.x, e.y, 90 + e.t))],
        ports: [female('entrée', rim.x, rim.y, 180 + SLOPE), ...ends.map((e, i) => male(`sortie ${i + 1}`, e.x, e.y, 90 + e.t)), port('pince', 'grip', false, at(20, 0).x, at(20, 0).y, 180), ...ends.map((e, i) => port(`clip ${i + 1}`, 'grip', false, e.x, e.y, 180))],
        nozzles: [{ x: R + 12, y: -4, along: -4, dir: 0, flow: 'vacuum' }],
      });
    },
  },
  deanstark: {
    name: 'Dean-Stark', category: 'adapters', layer: 2, level: 0.8, phases: true,
    build: () => {
      const X = 62;
      const trap = [pt(X - W, -52), pt(X - W, 38), pt(X - 3, 48), pt(X + 3, 48), pt(X + W, 38), pt(X + W, -52)];
      return built({
        shapes: [
          shape('glass', [pt(-W, 0), pt(-W, -46), ...arc(0, -46, W, 180, 222), pt(X - W, -84), pt(X - W, -98), pt(X - F, -118), pt(X + F, -118), pt(X + W, -98), pt(X + W, 38), pt(X + 3, 48), pt(X + 3, 72), pt(X - 3, 72), pt(X - 3, 48), pt(X - W, 38), pt(X - W, -66), pt(W, -38), pt(W, 0)], true),
        ],
        over: [...marks(X + W, 34, -46, 10), line('thin', X - W, -98, X + W, -98), coneM(0, 0), ...tap(57).map((s) => shift(s, X, 0))],
        ports: [male('bas', 0, 0), female('haut', X, -118)], cavity: trap,
      });
    },
  },
  dropping: {
    name: 'Ampoule de coulée', category: 'adapters', layer: 2, level: 0.6,
    build: () => {
      const right = [pt(F, 0), pt(W, J), pt(W, 26), ...arc(9, 38, 11, -80, 0), pt(20, 92), pt(4, 108), pt(4, 118)];
      const pts = outline(right);
      return built({
        shapes: [shape('glass', [...pts.slice(0, pts.length / 2), pt(-4, 142), pt(-W, 148), pt(-W, 150), pt(W, 150), pt(W, 148), pt(4, 142), ...pts.slice(pts.length / 2)])],
        over: [line('thin', -W, J, W, J), ...marks(20, 92, 46, 5), ...tap(126), coneM(0, 150)], cavity: pts,
        ports: [female('haut', 0, 0), male('bas', 0, 150), port('milieu', 'grip', false, 0, 34, 180)],
      });
    },
  },
  stopper: {
    name: 'Bouchon', category: 'adapters', layer: 3,
    build: () => built({ shapes: [box('body', -9, -11, 18, 9, 4), box('body', -5, -3, 10, 3)], over: [coneM(0, 0)], ports: [male('rodage', 0, 0)] }),
  },
  guard: {
    name: 'Garde desséchante', category: 'adapters', layer: 2,
    build: () => built({
      shapes: [shape('glass', outline([pt(5, -72), pt(5, -58), ...arc(0, -38, 14, -66, 66), pt(5, -20), pt(W, -8), pt(W, 0)]), false)],
      over: [
        shape('cotton', arc(0, -27, 9, 200, -20, 4), true),
        ...[[-7, -42], [0, -46], [7, -41], [-3, -37], [4, -36], [-9, -35], [9, -34], [0, -31]].map(([x, y]) => circle('powder', x, y, 2.6)), coneM(0, 0),
      ],
      ports: [male('rodage', 0, 0)], nozzles: [],
    }),
  },
  balloon: {
    name: 'Ballon de gaz inerte', category: 'adapters', layer: 2, text: { label: 'Gaz', start: 'N₂' },
    build: (o) => built({
      shapes: [shape('balloon', [pt(-3, -12), ...arc(0, -48, 26, 100, 440, 30), pt(3, -12)], true), box('rubber', -6, -12, 12, 12, 2)], over: [coneM(0, 0)],
      ports: [male('rodage', 0, 0)], texts: [{ at: pt(0, -44), text: o.text, anchor: 'middle' }],
    }),
  },
  // ------------------------------------------------------------ séparation
  decanter: {
    name: 'Ampoule à décanter', category: 'separation', layer: 2, level: 0.72, phases: true,
    build: () => {
      const right = [pt(F, 0), pt(W, J), pt(W, 25), ...arc(0, 58, 32, -72, 28), pt(4, 128)];
      const pts = outline(right);
      return built({
        shapes: [shape('glass', [...pts.slice(0, pts.length / 2), pt(-3.500, 150), pt(-3.5, 196), pt(3.5, 188), pt(3.5, 150), ...pts.slice(pts.length / 2)])],
        over: [line('thin', -W, J, W, J), ...tap(140)], cavity: pts,
        ports: [female('haut', 0, 0), port('tige', 'open', true, 0, 178, 90), port('anneau', 'grip', false, 0, 84, 180)],
      });
    },
  },
  buchner: {
    name: 'Entonnoir Büchner', category: 'separation', layer: 3, level: 0.35,
    build: () => built({
      shapes: [
        shape('body', [pt(-36, -62), pt(36, -62), pt(34, -56), pt(34, -28), pt(7, -14), pt(5, 34), pt(-5, 26), pt(-7, -14), pt(-34, -28), pt(-34, -56)], true),
        shape('rubber', [pt(-15, -8), pt(15, -8), pt(9.5, 10), pt(-9.5, 10)], true),
      ],
      over: [line('paper', -32, -31, 32, -31), ...Array.from({ length: 9 }, (_, i) => line('thin', -28 + i * 7, -28, -28 + i * 7, -24)), line('thin', -34, -28, 34, -28)],
      cavity: [pt(-33, -56), pt(-33, -32), pt(33, -32), pt(33, -56)], ports: [port('tige', 'open', true, 0, 0, 90)],
    }),
  },
  suction: {
    name: 'Fiole à vide', category: 'separation', layer: 2, level: 0.2,
    build: (o) => {
      const b = vessel(erlenmeyer, o, 91, { ports: [port('col', 'open', false, 0, 0, -90), port('pince', 'grip', false, 0, 20, 180)], nozzles: [{ x: 25, y: 18, along: 18, dir: 0, flow: 'vacuum' }] }, false);
      return { ...b, shapes: [...nozzle(10.5, 18, 1).map((s) => shift(s, 1, 0)), ...b.shapes] };
    },
  },
  funnel: {
    name: 'Entonnoir et filtre', category: 'separation', layer: 3, level: 0.5,
    build: () => built({
      shapes: [shape('glass', [pt(-32, -46), pt(-4, -6), pt(-4, 40), pt(4, 34), pt(4, -6), pt(32, -46)])],
      over: [shape('paper', [pt(-27, -44), pt(0, -7), pt(27, -44)])], cavity: [pt(-26, -44), pt(0, -9), pt(26, -44)],
      ports: [port('tige', 'open', true, 0, 0, 90), port('anneau', 'grip', false, 0, -22, 180)],
    }),
  },
  column: {
    name: 'Colonne de chromatographie', category: 'separation', layer: 2, level: 0.86, text: { label: 'Bandes, de 0 (haut) à 1 (bas)', start: '0,25 | 0,6' },
    build: (o) => {
      const right = [pt(18, 0), pt(18, 30), pt(12, 44), pt(12, 206), pt(4, 218), pt(4, 222)];
      const pts = outline(right);
      const bands = readLanes(o.text).flatMap((l) => l.rf);
      return built({
        shapes: [shape('glass', [...pts.slice(0, pts.length / 2), pt(-3, 244), pt(-3, 258), pt(3, 254), pt(3, 244), ...pts.slice(pts.length / 2)])],
        over: [
          shape('powder', [pt(-11.200, 88), pt(11.2, 88), pt(11.2, 200), pt(-11.2, 200)], true), shape('sand', [pt(-11.2, 80), pt(11.2, 80), pt(11.2, 88), pt(-11.2, 88)], true),
          ...bands.map((v) => { const y = 92 + v * 100; return shape('spot', [pt(-11.2, y - 3.500), pt(11.2, y - 3.5), pt(11.2, y + 3.5), pt(-11.2, y + 3.5)], true); }),
          shape('sand', [pt(-11.2, 200), pt(11.2, 200), pt(11.2, 206), pt(-11.2, 206)], true), shape('cotton', [pt(-11, 207), pt(11, 207), pt(4.5, 216), pt(-4.5, 216)], true), ...tap(233),
        ],
        cavity: pts, ports: [port('haut', 'open', false, 0, 0, -90), port('tige', 'open', true, 0, 246, 90), port('pince', 'grip', false, 0, 62, 180)],
      });
    },
  },
  chamber: {
    name: 'Cuve pour CCM', category: 'separation', layer: 2, level: 0.09,
    build: (o) => {
      const b = vessel([pt(33, 0), pt(31, 4), pt(31, 90), ...arc(27, 92, 4, 0, 90), pt(0, 96)], o, 96, {}, false);
      const plate = [pt(-17, 16), pt(17, 16), pt(17, 92), pt(-17, 92)];
      return { ...b, shapes: [...b.shapes, shape('plate', plate, true)], over: [line('thin', -17, 80, 17, 80), line('thin', -17, 26, 17, 26), ...[-10, 0, 10].map((x) => circle('spot', x, 80, 2)), box('body', -36, -6, 72, 6, 2)] };
    },
  },
  tlc: {
    name: 'Plaque CCM', category: 'separation', layer: 2, text: { label: 'Dépôts et Rf', start: 'A: 0,30 | B: 0,65 | C: 0,30 0,65' },
    build: (o) => {
      const lanes = readLanes(o.text);
      const w = Math.max(76, lanes.length * 26 + 14);
      const [base, front] = [134, 14];
      const x = (i: number) => -w / 2 + ((i + 0.5) * w) / lanes.length;
      return built({
        shapes: [box('plate', -w / 2, 0, w, 150)],
        over: [
          line('thin', -w / 2 + 4, base, w / 2 - 4, base), line('thin', -w / 2 + 4, front, w / 2 - 4, front),
          ...lanes.flatMap((l, i) => [line('thin', x(i) - 3, base, x(i) + 3, base), ...l.rf.map((v) => shape('spot', arc(x(i), base - v * (base - front), 6, 0, 360, 4.5).slice(0, -1), true))]),
        ],
        texts: lanes.map((l, i) => ({ at: pt(x(i), 166), text: l.name, anchor: 'middle' as const })), ports: [port('fond', 'flat', true, 0, 150, 90)],
      });
    },
  },
  burette: {
    name: 'Burette graduée', category: 'separation', layer: 2, level: 0.94,
    build: () => {
      const pts = outline([pt(7, 0), pt(6, 3), pt(6, 192), pt(3, 200)]);
      return built({
        shapes: [shape('glass', [...pts.slice(0, pts.length / 2), pt(-3, 220), pt(-1.500, 238), pt(1.5, 238), pt(3, 220), ...pts.slice(pts.length / 2)])],
        over: [...marks(6, 14, 184, 25), ...tap(210)], cavity: pts, ports: [port('haut', 'open', false, 0, 0, -90), port('tige', 'open', true, 0, 224, 90), port('pince', 'grip', false, 0, 120, 180)],
      });
    },
  },
  // ------------------------------------------------------------ chauffage et bains
  mantle: {
    name: 'Chauffe-ballon', category: 'heating', layer: 1,
    build: () => built({
      shapes: [shape('metal', [pt(-60, -40), ...arc(0, -40, 42, 180, 0), pt(60, -40), pt(60, 14), pt(54, 20), pt(-54, 20), pt(-60, 14)], true)],
      over: [shape('red', arc(0, -40, 46, 160, 20)), circle('knob', 40, 9, 5), line('thin', 40, 9, 43, 5.500)],
      ports: [port('fond', 'round', false, 0, 0, -90), port('pied', 'flat', true, 0, 20, 90)],
    }),
  },
  stirrer: {
    name: 'Agitateur magnétique chauffant', category: 'heating', layer: 1,
    build: () => built({
      shapes: [box('metal', -52, 0, 104, 6, 1), shape('metal', [pt(-44, 6), pt(44, 6), pt(60, 40), pt(-60, 40)], true)],
      over: [circle('knob', -26, 25, 6), line('thin', -26, 25, -22, 21), circle('knob', 26, 25, 6), line('thin', 26, 25, 26, 19.500)],
      ports: [port('plateau', 'flat', false, 0, 0, -90), port('pied', 'flat', true, 0, 40, 90)],
    }),
  },
  bath: {
    name: 'Bain (eau, huile, glace)', category: 'heating', layer: 4, level: 0.72,
    build: (o) => vessel([pt(56, 0), pt(54, 3), pt(54, 48), ...arc(49, 49, 5, 0, 90), pt(0, 54)], o, 54, { ports: [port('ballon', 'round', false, 0, 46, -90), port('intérieur', 'flat', false, 0, 52, -90)] }, false),
  },
  jack: {
    name: 'Support élévateur', category: 'supports', layer: 0, size: { label: 'Hauteur', min: 22, max: 170, start: 44 },
    build: (o) => {
      const h = o.size;
      return built({
        shapes: [line('edge', -40, 6, 40, h - 6), line('edge', 40, 6, -40, h - 6), box('metal', -54, 0, 108, 6, 1), box('metal', -54, h - 6, 108, 6, 1), circle('knob', 0, h / 2, 5)],
        ports: [port('plateau', 'flat', false, 0, 0, -90), port('pied', 'flat', true, 0, h, 90)],
      });
    },
  },
  valet: {
    name: 'Valet', category: 'supports', layer: 1,
    build: () => built({ shapes: [shape('sand', [pt(-30, 0), pt(-20, 0), ...arc(0, -26, 38, 122, 58), pt(20, 0), pt(30, 0), pt(33, 14), pt(-33, 14)], true)], ports: [port('fond', 'round', false, 0, 12, -90), port('pied', 'flat', true, 0, 14, 90)] }),
  },
  stand: {
    name: 'Potence', category: 'supports', layer: 0, size: { label: 'Hauteur', min: 160, max: 620, start: 380 },
    build: (o) => built({ shapes: [box('metal', -3, -o.size, 6, o.size, 2), box('metal', -38, 0, 76, 9, 2)], ports: [port('pied', 'flat', true, 0, 9, 90)] }),
  },
  clamp: {
    name: 'Pince', category: 'supports', layer: 5, size: { label: 'Longueur', min: 40, max: 220, start: 80 },
    build: (o) => built({
      shapes: [box('metal', -o.size, -2.200, o.size - 14, 4.4), box('metal', -o.size - 8, -8, 16, 16, 2), circle('knob', -o.size, 0, 3.2)],
      over: [shape('metal', [pt(-18, -4), pt(-11, -9), pt(11, -9), pt(11, -5.5), pt(-10, -5.5), pt(-14, 0), pt(-10, 5.5), pt(11, 5.5), pt(11, 9), pt(-11, 9), pt(-18, 4)], true)],
      ports: [port('mors', 'grip', true, 0, 0, 0)],
    }),
  },
  ring: {
    name: 'Anneau', category: 'supports', layer: 1, size: { label: 'Longueur', min: 40, max: 220, start: 80 },
    build: (o) => built({
      shapes: [box('metal', -o.size, -2.200, o.size - 24, 4.4), box('metal', -o.size - 8, -8, 16, 16, 2), circle('knob', -o.size, 0, 3.2), box('metal', -27, -2.6, 54, 5.2, 2.6)],
      ports: [port('centre', 'grip', true, 0, 0, 0)],
    }),
  },
  ...TOOLS,
} as const satisfies Record<string, Kind>;

export type PieceKind = keyof typeof KINDS;
export const kindOf = (k: PieceKind): Kind => KINDS[k];
export const isKind = (v: unknown): v is PieceKind => typeof v === 'string' && Object.hasOwn(KINDS, v);
export const CATEGORIES: ReadonlyArray<readonly [Category, string]> = [
  ['vessels', 'Récipients'], ['weighing', 'Pesée et solides'], ['liquids', 'Prélever et verser'], ['columns', 'Réfrigérants et colonnes'], ['adapters', 'Raccords'], ['separation', 'Séparation et dosage'], ['heating', 'Chauffage et bains'], ['supports', 'Supports'], ['measure', 'Mesure et analyse'], ['safety', 'Sécurité'],
];
