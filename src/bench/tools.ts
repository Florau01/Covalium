// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { arc, box, built, circle, coneM, F, female, inside, J, type Kind, line, male, marks, nozzle, outline, port, pt, type Pt, RAD, type Shape, shape, shift, spin, vessel, W } from './shapes';

/** Pièce posée sur la table. */
const foot = (y: number) => port('pied', 'flat', true, 0, y, 90);
/** Outil tenu dans un col ouvert, à la hauteur donnée. */
const held = (y: number) => port('tige', 'open', true, 0, y, 90);
const mouth = (y = 0) => port('col', 'open', false, 0, y, -90);
const screen = (x: number, y: number, w: number, h: number): Shape => box('dark', x, y, w, h, 2);
/** Poire en caoutchouc au bout d'une tige. */
const bulb = (y: number, r: number, h: number): Shape => shape('rubber', [pt(-3.4, y), ...arc(0, y - h * 0.55, r, 130, 410, h * 0.45), pt(3.4, y)], true);
const bottle = (w: number, h: number, neck: number, top: number): Pt[] => [pt(neck, top), pt(neck, top + 12), pt(neck + 2, top + 16), ...arc(w - 9, top + 28, 9, -80, 0), pt(w, h - 5), ...arc(w - 5, h - 5, 5, 0, 90), pt(0, h)];
const label = (y: number, w: number, h: number) => box('body', -w / 2, y, w, h, 1);

export const TOOLS = {
  // ------------------------------------------------------------ récipients
  crystallizer: {
    name: 'Cristallisoir', category: 'vessels', layer: 2, level: 0.4, holds: true,
    build: (o) => vessel([pt(54, 0), pt(52, 3), pt(52, 38), ...arc(47, 39, 5, 0, 90), pt(0, 44)], o, 44, { ports: [mouth(), port('intérieur', 'flat', false, 0, 42, -90)] }),
  },
  pear: {
    name: 'Ballon poire', category: 'vessels', layer: 2, level: 0.35, holds: true,
    build: (o) => { const pts = outline([pt(F, 0), pt(W, J), pt(W, 30), ...arc(0, 56, 27, -72, 20), pt(7, 98), ...arc(0, 98, 7, 0, 90)]); return built({ shapes: [shape('glass', pts)], over: [line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), ...inside(o.inside, 102)], cavity: pts, ports: [female('centre', 0, 0), port('fond', 'round', true, 0, 105, 90), port('col', 'grip', false, 0, 26, 180)] }); },
  },
  schlenk: {
    name: 'Tube de Schlenk', category: 'vessels', layer: 2, level: 0.35, holds: true,
    build: (o) => { const pts = outline([pt(F, 0), pt(W, J), pt(W, 36), pt(15, 48), pt(15, 128), ...arc(0, 128, 15, 0, 90)]); return built({ shapes: [...nozzle(W, 29, 1), shape('glass', pts), circle('body', 14, 29, 5), box('knob', 11.5, 16, 5, 9, 2)], over: [line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), ...inside(o.inside, 141)], cavity: pts, ports: [female('centre', 0, 0), port('fond', 'round', true, 0, 143, 90), port('pince', 'grip', false, 0, 44, 180)], nozzles: [{ x: 21, y: 29, along: 29, dir: 0, flow: 'gas' }] }); },
  },
  vial: {
    name: 'Pilulier', category: 'vessels', layer: 2, level: 0.45, holds: true,
    build: (o) => vessel([pt(9, 0), pt(9, 8), pt(13, 12), pt(13, 48), ...arc(11, 48, 2, 0, 90), pt(0, 50)], o, 50, { over: [box('body', -10.5, -8, 21, 11, 2)], ports: [mouth(-8)] }),
  },
  reagent: {
    name: 'Flacon à réactif', category: 'vessels', layer: 2, level: 0.6, text: { label: 'Étiquette', start: 'THF' },
    build: (o) => { const b = vessel(bottle(27, 86, 9, 0), o, 86, { over: [box('knob', -11, -10, 22, 13, 2), label(44, 46, 24)], ports: [mouth(-10)] }, false); return { ...b, texts: [{ at: pt(0, 60), text: o.text, anchor: 'middle' as const }] }; },
  },
  amber: {
    name: 'Flacon brun', category: 'vessels', layer: 2, text: { label: 'Étiquette', start: 'AgNO₃' },
    build: (o) => built({ shapes: [shape('amber', outline(bottle(27, 86, 9, 0)), true)], over: [box('dark', -11, -10, 22, 13, 2), label(44, 46, 24)], texts: [{ at: pt(0, 60), text: o.text, anchor: 'middle' }], ports: [mouth(-10), foot(86)] }),
  },
  centrifuge: {
    name: 'Tube de centrifugation', category: 'vessels', layer: 2, level: 0.5,
    build: (o) => vessel([pt(10, 0), pt(9, 2), pt(9, 62), pt(2.5, 84), ...arc(0, 84, 2.5, 0, 90)], o, 87, { over: [...marks(9, 14, 58, 11), box('knob', -11.5, -10, 23, 13, 2)], ports: [mouth(-10), port('pince', 'grip', false, 0, 16, 180)] }, false),
  },
  nmr: {
    name: 'Tube RMN', category: 'vessels', layer: 2, level: 0.28,
    build: (o) => vessel([pt(3.4, 0), pt(3.4, 128), ...arc(0, 128, 3.4, 0, 90)], o, 131, { over: [box('knob', -5, -9, 10, 13, 2)], ports: [mouth(-9), port('pince', 'grip', false, 0, 20, 180)] }, false),
  },
  petri: {
    name: 'Boîte de Petri', category: 'vessels', layer: 2, level: 0.3,
    build: (o) => vessel([pt(36, 0), pt(36, 11), ...arc(34, 11, 2, 0, 90), pt(0, 13)], o, 13, { over: [shape('edge', [pt(-39, 6), pt(-39, -4), pt(39, -4), pt(39, 6)])], ports: [mouth(-4)] }, false),
  },
  trap: {
    name: 'Piège à froid', category: 'vessels', layer: 2, level: 0.1,
    build: () => { const pts = outline([pt(16, 0), pt(16, 96), ...arc(0, 96, 16, 0, 90)]); return built({ shapes: [...nozzle(16, 14, 1), shape('glass', pts), shape('glass', [pt(-4, -14), pt(-4, 74), pt(4, 74), pt(4, -14)])], over: [box('frost', -18, -8, 36, 12, 2), line('edge', -4, -14, -4, 74), line('edge', 4, -14, 4, 74)], cavity: pts, ports: [port('fond', 'round', true, 0, 112, 90), port('pince', 'grip', false, 0, 26, 180), port('entrée', 'open', false, 0, -14, -90)], nozzles: [{ x: 29, y: 14, along: 14, dir: 0, flow: 'vacuum' }] }); },
  },
  dewar: {
    name: 'Vase Dewar', category: 'vessels', layer: 4, level: 0.75,
    build: () => built({ shapes: [shape('metal', outline([pt(38, 0), pt(38, 92), ...arc(33, 93, 5, 0, 90), pt(0, 98)]), true), shape('glass', outline([pt(30, 0), pt(30, 68), ...arc(0, 68, 30, 0, 90, 20)]))], cavity: outline([pt(30, 0), pt(30, 68), ...arc(0, 68, 30, 0, 90, 20)]), over: [line('edge', -38, 0, -30, 0), line('edge', 30, 0, 38, 0)], ports: [foot(98), port('intérieur', 'round', false, 0, 86, -90), mouth()] }),
  },
  lid: {
    name: 'Couvercle de calorimètre', category: 'measure', layer: 5,
    // Posé sans être serré : la pression reste celle de l'air. Deux trous : la sonde et un agitateur ou un ajout.
    build: () => built({
      shapes: [box('body', -42, -9, 84, 9, 3), box('body', -28.500, 0, 57, 8, 2)], over: [-13, 13].map((x) => box('rubber', x - 5, -13, 10, 5, 1.500)),
      ports: [port('bord', 'open', true, 0, 0, 90), port('gauche', 'open', false, -13, -13, -90), port('droite', 'open', false, 13, -13, -90)],
    }),
  },

  // ------------------------------------------------------------ pesée et solides
  spatula: {
    name: 'Spatule plate', category: 'weighing', layer: 6,
    build: () => built({ shapes: [box('metal', -2, 0, 4, 82, 2), shape('metal', [pt(-2.4, 78), pt(-6, 88), pt(-6, 118), ...arc(0, 118, 6, 180, 0), pt(6, 118), pt(6, 88), pt(2.4, 78)], true)], ports: [held(74)] }),
  },
  spoonula: {
    name: 'Spatule double, cuillère et lame', category: 'weighing', layer: 6,
    build: () => built({ shapes: [shape('metal', [pt(-4.5, 22), pt(-4.5, 4), pt(-3, 0), pt(3, 0), pt(4.5, 4), pt(4.5, 22), pt(1.8, 30), pt(-1.8, 30)], true), box('metal', -1.8, 28, 3.6, 66, 1), shape('metal', [pt(-1.8, 92), ...arc(0, 108, 7.5, 200, -20, 14).reverse().reverse(), pt(1.8, 92)], true)], over: [shape('thin', arc(0, 107, 4.5, 20, 160, 9))], ports: [held(80)] }),
  },
  microspatula: {
    name: 'Micro-spatule', category: 'weighing', layer: 6,
    build: () => built({ shapes: [box('metal', -1.1, 0, 2.2, 96, 1), shape('metal', [pt(-1.4, 92), pt(-3, 98), pt(-3, 112), pt(0, 116), pt(3, 112), pt(3, 98), pt(1.4, 92)], true)], ports: [held(74)] }),
  },
  boat: {
    name: 'Coupelle de pesée en plastique', category: 'weighing', layer: 2, level: 0.35, tint: 'white',
    build: () => { const pts = [pt(-30, 0), pt(-20, 13), pt(20, 13), pt(30, 0)]; return built({ shapes: [shape('body', pts, true)], over: [line('thin', -20, 13, -14, 0), line('thin', 20, 13, 14, 0), line('edge', -32, 0, 32, 0)], cavity: pts, ports: [foot(13)] }); },
  },
  glassdish: {
    name: 'Coupelle en verre', category: 'weighing', layer: 2, level: 0.35, tint: 'white',
    build: () => { const pts = arc(0, -4, 27, 172, 8, 20); return built({ shapes: [shape('glass', pts)], over: [line('edge', -10, 16, 10, 16)], cavity: pts, ports: [foot(16)] }); },
  },
  watchglass: {
    name: 'Verre de montre', category: 'weighing', layer: 6,
    build: () => built({ shapes: [shape('glass', [...arc(0, -42, 52, 128, 52), ...arc(0, -42, 49.500, 52, 128)], true)], ports: [foot(10), port('dessus', 'flat', false, 0, 6, -90)] }),
  },
  tare: {
    name: 'Vase à tare', category: 'weighing', layer: 2, level: 0.4, tint: 'white',
    build: (o) => vessel([pt(17, 0), pt(16, 3), pt(16, 34), ...arc(14, 34, 2, 0, 90), pt(0, 36)], o, 36, { over: [shape('frost', [pt(-18, 3), pt(-18, -3), pt(18, -3), pt(18, 3)], true), circle('glass', 0, -8, 5)] }, false),
  },
  sample: {
    name: 'Solide en tas', category: 'weighing', layer: 5,
    build: () => built({ shapes: [shape('powder', [pt(-17, 0), pt(-9, -7), pt(-3, -12), pt(3, -11), pt(10, -6), pt(17, 0)], true)], over: [[-6, -4], [2, -7], [7, -3], [-1, -3]].map(([x, y]) => circle('dark', x, y, 0.7)), ports: [foot(0)] }),
  },
  balance: {
    name: 'Balance de précision', category: 'weighing', layer: 1, text: { label: 'Affichage', start: '0,000 g' },
    build: (o) => built({ shapes: [shape('body', [pt(-56, 22), pt(56, 22), pt(62, 52), pt(-62, 52)], true), box('metal', -36, 0, 72, 6, 2), box('metal', -6, 6, 12, 16)], over: [box('paper', -30, 29, 60, 16, 2), circle('knob', 42, 37, 4), circle('knob', -42, 37, 4)], texts: [{ at: pt(0, 41), text: o.text, anchor: 'middle' }], ports: [port('plateau', 'flat', false, 0, 0, -90), foot(52)] }),
  },
  analytical: {
    name: 'Balance d’analyse sous cage', category: 'weighing', layer: 1, text: { label: 'Affichage', start: '0,0000 g' },
    build: (o) => built({ shapes: [shape('glass', [pt(-50, -96), pt(50, -96), pt(50, 22), pt(-50, 22)], true), shape('body', [pt(-54, 22), pt(54, 22), pt(62, 54), pt(-62, 54)], true), box('metal', -27, 0, 54, 5, 2), box('metal', -4, 5, 8, 17)], over: [line('edge', 0, -96, 0, -104), box('body', -54, -100, 108, 6, 1), box('paper', -32, 30, 64, 16, 2)], texts: [{ at: pt(0, 42), text: o.text, anchor: 'middle' }], ports: [port('plateau', 'flat', false, 0, 0, -90), foot(54)] }),
  },
  mortar: {
    name: 'Mortier et pilon', category: 'weighing', layer: 2,
    build: () => built({ shapes: [spin(shape('body', [pt(-3.5, -58), pt(3.500, -58), pt(5, 0), ...arc(0, 0, 8, -40, 220), pt(-5, 0)], true), 28, 0, 26), shape('body', [pt(-36, 0), pt(-42, -4), pt(-30, 0), pt(36, 0), ...arc(0, 0, 36, 0, 40), pt(17, 38), pt(21, 44), pt(-21, 44), pt(-17, 38), ...arc(0, 0, 36, 140, 180)], true)], ports: [foot(44)] }),
  },
  crucible: {
    name: 'Creuset et couvercle', category: 'weighing', layer: 2,
    build: () => built({ shapes: [shape('body', [pt(-19, 0), pt(19, 0), ...arc(8, 24, 6, 10, 90), pt(-8, 30), ...arc(-8, 24, 6, 90, 170)], true)], over: [shape('body', [pt(-21, 0), pt(-16, -5), pt(16, -5), pt(21, 0)], true), box('body', -4, -9, 8, 4, 1.500)], ports: [foot(30)] }),
  },
  tweezers: {
    name: 'Pince brucelles', category: 'weighing', layer: 6,
    build: () => built({ shapes: [shape('metal', [pt(-1.5, 0), pt(1.5, 0), pt(8, 40), pt(2, 100), pt(0.6, 100), pt(4.5, 42), pt(0, 8), pt(-4.500, 42), pt(-0.6, 100), pt(-2, 100), pt(-8, 40)], true)], ports: [held(80)] }),
  },
  desiccator: {
    name: 'Dessiccateur', category: 'weighing', layer: 1,
    build: () => built({ shapes: [shape('glass', [pt(-52, 0), ...arc(0, 0, 50, 180, 360, 44), pt(52, 0), pt(52, 6), pt(48, 44), pt(34, 58), pt(34, 84), pt(-34, 84), pt(-34, 58), pt(-48, 44), pt(-52, 6)], true)], over: [box('frost', -56, -3, 112, 7, 2), box('plate', -46, 40, 92, 4), shape('spot', [pt(-32, 84), pt(-32, 66), pt(-18, 62), pt(0, 65), pt(18, 61), pt(32, 66), pt(32, 84)], true), circle('glass', 0, -50, 7)], ports: [port('plateau', 'flat', false, 0, 40, -90), foot(84)] }),
  },

  // ------------------------------------------------------------ prélever et verser
  pasteur: {
    name: 'Pipette Pasteur', category: 'liquids', layer: 6, level: 0.3,
    build: () => { const pts = [pt(-3.6, 28), pt(-3.600, 74), pt(-1.200, 84), pt(-0.9, 140), pt(0.9, 140), pt(1.2, 84), pt(3.6, 74), pt(3.6, 28)]; return built({ shapes: [shape('glass', pts), bulb(32, 6, 34)], cavity: pts, ports: [held(100)] }); },
  },
  dropper: {
    name: 'Pipette compte-gouttes en plastique', category: 'liquids', layer: 6,
    build: () => built({ shapes: [shape('body', [pt(-7, 4), ...arc(0, 6, 7, 180, 360, 8), pt(7, 34), pt(3, 42), pt(2.600, 118), pt(1, 126), pt(-1, 126), pt(-2.6, 118), pt(-3, 42), pt(-7, 34)], true)], over: marks(2.8, 56, 104, 5), ports: [held(88)] }),
  },
  graduated: {
    name: 'Pipette graduée', category: 'liquids', layer: 6, level: 0.5,
    build: () => { const pts = outline([pt(4, 0), pt(4, 180), pt(1, 196), pt(1, 204)]); return built({ shapes: [shape('glass', pts)], over: marks(4, 24, 172, 20), cavity: pts, ports: [port('haut', 'bulb', false, 0, 0, -90), held(150)] }); },
  },
  volumetricPipette: {
    name: 'Pipette jaugée', category: 'liquids', layer: 6, level: 0.72,
    build: () => { const pts = outline([pt(3, 0), pt(3, 66), pt(10, 78), pt(10, 116), pt(3, 128), pt(3, 186), pt(1, 198), pt(1, 204)]); return built({ shapes: [shape('glass', pts)], over: [line('edge', -3, 36, 3, 36), line('edge', -3, 172, 3, 172)], cavity: pts, ports: [port('haut', 'bulb', false, 0, 0, -90), held(158)] }); },
  },
  pump: {
    name: 'Poire à pipeter à trois valves', category: 'liquids', layer: 7,
    build: () => built({ shapes: [shape('rubber', arc(0, -44, 21, 0, 360, 24).slice(0, -1), true), box('rubber', -5, -82, 10, 18, 3), box('rubber', -5, -24, 10, 24, 3), box('rubber', 4, -16, 16, 7, 3)], over: [circle('knob', 0, -75, 3.200), circle('knob', 0, -15, 3.2), circle('knob', 14, -12.500, 2.6)], ports: [port('embout', 'bulb', true, 0, 0, 90)] }),
  },
  bulbSimple: {
    name: 'Propipette à molette', category: 'liquids', layer: 7,
    build: () => built({ shapes: [box('body', -8, -86, 16, 70, 4), shape('rubber', [pt(-6, -16), pt(6, -16), pt(5, 0), pt(-5, 0)], true), box('metal', -3, -106, 6, 22, 1)], over: [circle('knob', 9, -52, 8), line('thin', 9, -58, 9, -46), line('thin', 3, -52, 15, -52)], ports: [port('embout', 'bulb', true, 0, 0, 90)] }),
  },
  micropipette: {
    name: 'Micropipette', category: 'liquids', layer: 6, text: { label: 'Réglage en µL', start: '100' },
    build: (o) => built({ shapes: [box('metal', -3, 0, 6, 16, 2), shape('body', [pt(-9, 14), pt(9, 14), pt(13, 24), pt(8, 32), pt(8, 78), pt(4, 98), pt(4, 126), pt(-4, 126), pt(-4, 98), pt(-8, 78), pt(-8, 32)], true), shape('glass', [pt(-3.5, 124), pt(3.5, 124), pt(0.8, 156), pt(-0.8, 156)], true)], over: [box('paper', -5.5, 42, 11, 24, 1), box('knob', -5, -4, 10, 6, 2)], texts: [{ at: pt(16, 58), text: o.text, anchor: 'start' }], ports: [held(136)] }),
  },
  syringe: {
    name: 'Seringue et aiguille', category: 'liquids', layer: 6, level: 0.35,
    build: () => { const pts = outline([pt(7, 34), pt(7, 92), pt(2, 97), pt(2, 101)]); return built({ shapes: [box('metal', -1.800, 0, 3.6, 52), shape('glass', pts), box('rubber', -6.600, 50, 13.2, 7, 1), box('metal', -0.7, 106, 1.400, 46), box('body', -3, 100, 6, 8, 1)], over: [box('body', -9, -3, 18, 4, 1.500), box('body', -13, 32, 26, 4, 1.5), ...marks(7, 60, 90, 6)], cavity: pts, ports: [held(120)] }); },
  },
  cannula: {
    name: 'Canule', category: 'liquids', layer: 6,
    build: () => built({ shapes: [shape('edge', [pt(0, 90), pt(0, 0), ...arc(40, 0, 40, 180, 360, 34), pt(80, 90)]), shape('thin', [pt(3, 90), pt(3, 0), ...arc(40, 0, 37, 180, 360, 31), pt(77, 90)])], ports: [port('gauche', 'open', true, 0, 40, 90), port('droite', 'open', true, 80, 40, 90)] }),
  },
  wash: {
    name: 'Pissette', category: 'liquids', layer: 2, level: 0.55, text: { label: 'Étiquette', start: 'eau' },
    build: (o) => { const b = vessel(bottle(26, 82, 10, 0), o, 82, { over: [box('knob', -12, -9, 24, 12, 2), shape('edge', [pt(0, 74), pt(0, -20), ...arc(8, -20, 8, 180, 300), pt(40, -8)]), label(42, 40, 20)] }, false); return { ...b, texts: [{ at: pt(0, 56), text: o.text, anchor: 'middle' as const }] }; },
  },
  dropBottle: {
    name: 'Flacon compte-gouttes', category: 'liquids', layer: 2, level: 0.5,
    build: (o) => vessel(bottle(18, 58, 7, 0), o, 58, { over: [box('knob', -9, -9, 18, 12, 2), bulb(-8, 6, 22), line('edge', -1.5, 3, -1.5, 46), line('edge', 1.5, 3, 1.5, 46)] }, false),
  },
  rod: {
    name: 'Baguette de verre', category: 'liquids', layer: 3,
    build: () => built({ shapes: [box('glass', -2, 0, 4, 140, 2)], ports: [held(84)] }),
  },
  powderFunnel: {
    name: 'Entonnoir à solides', category: 'liquids', layer: 3,
    build: () => built({ shapes: [shape('body', [pt(-30, -34), pt(-8, -4), pt(-7, 20), pt(7, 20), pt(8, -4), pt(30, -34)], true)], over: [line('edge', -32, -34, 32, -34)], ports: [held(0)] }),
  },

  // ------------------------------------------------------------ réfrigérants et colonnes
  graham: {
    name: 'Réfrigérant à serpentin', category: 'columns', layer: 2,
    build: () => { const coil = Array.from({ length: 97 }, (_, i) => pt(9.5 * Math.sin((i / 96) * Math.PI * 14), 44 + (i / 96) * 104)); return built({ shapes: [...nozzle(16, 146, 1), ...nozzle(-16, 48, -1), shape('glass', outline([pt(W, 36), pt(16, 41), pt(16, 152), pt(W, 157)]), true), shape('glass', outline([pt(F, 0), pt(W, J), pt(W, 36)])), shape('glass', outline([pt(W, 157), pt(W, 180)]))], over: [shape('edge', [pt(0, 36), pt(0, 42), ...coil, pt(0, 150), pt(0, 157)]), line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, 180)], ports: [female('haut', 0, 0), male('bas', 0, 180), port('milieu', 'grip', false, 0, 96, 180)], nozzles: [{ x: 29, y: 146, along: 152, dir: 0, flow: 'water' }, { x: -29, y: 48, along: 41, dir: 180, flow: 'water' }] }); },
  },
  aircooler: {
    name: 'Réfrigérant à air', category: 'columns', layer: 2,
    build: () => built({ shapes: [shape('glass', outline([pt(F, 0), pt(W, J), pt(W, 150)]))], over: [line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, 150)], ports: [female('haut', 0, 0), male('bas', 0, 150), port('milieu', 'grip', false, 0, 80, 180)] }),
  },
  coldfinger: {
    name: 'Doigt froid', category: 'columns', layer: 3,
    build: () => built({ shapes: [...nozzle(10, -24, 1), ...nozzle(-10, -30, -1), shape('glass', [pt(-10, -40), pt(10, -40), pt(10, 0), pt(6, 4), pt(6, 62), ...arc(0, 62, 6, 0, 180), pt(-6, 4), pt(-10, 0)], true)], over: [line('thin', 0, -30, 0, 56), coneM(0, 0)], ports: [male('rodage', 0, 0)], nozzles: [{ x: 23, y: -24, along: -20, dir: 0, flow: 'water' }, { x: -23, y: -30, along: -34, dir: 180, flow: 'water' }] }),
  },
  packed: {
    name: 'Colonne garnie', category: 'columns', layer: 2,
    build: () => built({ shapes: [shape('glass', outline([pt(F, 0), pt(W, J), pt(13, 32), pt(13, 142), pt(W, 154), pt(W, 166)]))], over: [...Array.from({ length: 44 }, (_, i) => circle('body', -9 + (i % 4) * 6 + (Math.floor(i / 4) % 2 ? 1.500 : -0.5), 46 + Math.floor(i / 4) * 9, 3)), line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, 166)], ports: [female('haut', 0, 0), male('bas', 0, 166), port('milieu', 'grip', false, 0, 36, 180)] }),
  },
  soxhlet: {
    name: 'Extracteur de Soxhlet', category: 'columns', layer: 2, level: 0.4,
    build: () => { const pts = outline([pt(F, 0), pt(W, J), pt(20, 34), pt(20, 118), ...arc(0, 118, 20, 0, 60, 14), pt(W, 134)]); return built({ shapes: [shape('glass', [pt(20, 42), pt(34, 42), pt(34, 138), pt(W, 150), pt(W, 142), pt(27, 132), pt(27, 50), pt(20, 50)]), shape('glass', pts), shape('glass', outline([pt(W, 134), pt(W, 160)]))], over: [shape('edge', [pt(-20, 112), pt(-27, 112), pt(-27, 62), ...arc(-30.500, 62, 3.500, 0, -180), pt(-34, 144), pt(-4, 152)]), box('paper', -14, 44, 28, 72, 3), shape('powder', [pt(-13, 66), pt(13, 66), pt(13, 114), pt(-13, 114)], true), line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, 160)], cavity: pts, ports: [female('haut', 0, 0), male('bas', 0, 160), port('milieu', 'grip', false, 0, 30, 180)] }); },
  },

  // ------------------------------------------------------------ raccords
  bleed: {
    name: 'Capillaire d’ébullition', category: 'adapters', layer: 3, size: { label: 'Longueur plongée', min: 60, max: 200, start: 104 },
    // Tube étiré : large en haut, très fin au fond ; un tuyau pincé règle l'entrée d'air.
    build: (o) => built({ shapes: [box('rubber', -3.5, -46, 7, 22, 2), box('metal', -9, -38, 18, 5, 1.5), shape('glass', [pt(-2.4, -28), pt(-2.4, o.size * 0.55), pt(-0.7, o.size * 0.8), pt(-0.7, o.size), pt(0.7, o.size), pt(0.7, o.size * 0.8), pt(2.4, o.size * 0.55), pt(2.4, -28)], true)], over: [box('rubber', -9, -8, 18, 8, 2), coneM(0, 0), line('edge', -0.7, o.size * 0.8, -0.7, o.size), line('edge', 0.7, o.size * 0.8, 0.7, o.size)], ports: [male('rodage', 0, 0)] }),
  },
  gauge: {
    name: 'Manomètre', category: 'measure', layer: 3, size: { label: 'Hauteur', min: 40, max: 220, start: 90 },
    build: (o) => built({ shapes: [box('metal', -2.5, 4, 5, o.size - 10, 1), box('metal', -26, o.size - 6, 52, 6, 2), ...nozzle(5, 0, 1), ...nozzle(-5, 0, -1), box('glass', -5, -3.200, 10, 6.4), box('metal', -3, -14, 6, 12), circle('body', 0, -34, 22)], over: [...[150, 185, 220, 255, 290, 325, 360, 390].map((a) => { const [c, d] = [Math.cos(a * RAD), Math.sin(a * RAD)]; return line('thin', 18 * c, -34 + 18 * d, 14 * c, -34 + 14 * d); }), line('red', 0, -34, -12, -42), circle('dark', 0, -34, 2.2)], ports: [foot(o.size)], nozzles: [{ x: 18, y: 0, along: 0, dir: 0, flow: 'vacuum' }] }),
  },
  hose: {
    name: 'Tuyau souple', category: 'adapters', layer: 1, size: { label: 'Longueur', min: 40, max: 420, start: 140 },
    build: (o) => { const sag = Math.min(16, o.size * 0.12); const at = (side: number) => Array.from({ length: 13 }, (_, i) => { const t = i / 12; return pt(o.size * t, 4 * sag * t * (1 - t) + side); }); return built({ shapes: [shape('rubber', [...at(-3.4), ...at(3.4).reverse()], true)], ports: [port('milieu', 'grip', false, o.size / 2, sag, 180)] }); },
  },
  septum: {
    name: 'Septum', category: 'adapters', layer: 4,
    build: () => built({ shapes: [shape('rubber', [pt(-8, 0), pt(8, 0), pt(6.500, 14), pt(-6.5, 14)], true), shape('rubber', [pt(-13, 10), pt(-13, -6), pt(-9, -10), pt(9, -10), pt(13, -6), pt(13, 10), pt(10.8, 10), pt(10.8, 0), pt(-10.8, 0), pt(-10.8, 10)], true)], ports: [male('rodage', 0, 0)] }),
  },
  vacuumTap: {
    name: 'Robinet à vide rodé', category: 'adapters', layer: 3,
    build: () => built({ shapes: [...nozzle(6, -40, 1), shape('glass', [pt(-W, 0), pt(-W, -8), pt(-5, -16), pt(-5, -46), pt(5, -46), pt(5, -16), pt(W, -8), pt(W, 0)], true)], over: [circle('body', 0, -26, 7), box('knob', -20, -29, 14, 6, 2), coneM(0, 0)], ports: [male('rodage', 0, 0)], nozzles: [{ x: 19, y: -40, along: -40, dir: 0, flow: 'vacuum' }] }),
  },
  vacuumTake: {
    name: 'Allonge droite à prise de vide', category: 'adapters', layer: 2,
    build: () => built({ shapes: [...nozzle(W, 34, 1), shape('glass', outline([pt(F, 0), pt(W, J), pt(W, 48)]))], over: [line('thin', -W, J, W, J), line('edge', -F, 0, F, 0), coneM(0, 48)], ports: [female('haut', 0, 0), male('bas', 0, 48)], nozzles: [{ x: W + 13, y: 34, along: 34, dir: 0, flow: 'vacuum' }] }),
  },
  claisen: {
    name: 'Tête de Claisen', category: 'adapters', layer: 2,
    build: () => built({ shapes: [shape('glass', [pt(-W, 0), pt(-W, -46), pt(-F, -66), pt(F, -66), pt(W, -46), pt(W, -30), ...arc(30, -30, 30 - W, 180, 90, -8).slice(1, 3), pt(30 - W, -34), pt(30 - W, -58), pt(30 - F, -78), pt(30 + F, -78), pt(30 + W, -58), pt(30 + W, -26), pt(24, -12), pt(W, -6), pt(W, 0)], true)], over: [line('thin', -W, -46, W, -46), line('thin', 30 - W, -58, 30 + W, -58), coneM(0, 0)], ports: [female('droit', 0, -66), female('côté', 30, -78), male('bas', 0, 0)] }),
  },
  reducer: {
    name: 'Réduction rodée', category: 'adapters', layer: 2,
    build: () => built({ shapes: [shape('glass', [pt(-F - 4, -30), pt(-W - 4, -10), pt(-W, 0), pt(W, 0), pt(W + 4, -10), pt(F + 4, -30)], true)], over: [line('thin', -W - 4, -10, W + 4, -10), coneM(0, 0)], ports: [female('haut', 0, -30), male('bas', 0, 0)] }),
  },
  bubbler: {
    name: 'Bulleur', category: 'adapters', layer: 2, level: 0.35,
    build: () => { const pts = outline([pt(13, 0), pt(13, 48), ...arc(0, 48, 13, 0, 90)]); return built({ shapes: [...nozzle(13, 10, 1), shape('glass', pts), shape('glass', [pt(-3, -22), pt(-3, 46), pt(3, 46), pt(3, -22)])], over: [box('frost', -15, -6, 30, 9, 2), line('edge', -3, -22, -3, 46), line('edge', 3, -22, 3, 46), circle('thin', 7, 40, 2), circle('thin', 9, 33, 1.500)], cavity: pts, ports: [port('entrée', 'open', false, 0, -22, -90), port('pince', 'grip', false, 0, 22, 180), port('fond', 'round', true, 0, 61, 90)], nozzles: [{ x: 26, y: 10, along: 10, dir: 0, flow: 'gas' }] }); },
  },
  washBottle: {
    name: 'Flacon laveur', category: 'adapters', layer: 2, level: 0.45,
    build: () => { const pts = outline([pt(22, 0), pt(22, 72), ...arc(18, 72, 4, 0, 90), pt(0, 76)]); return built({ shapes: [...nozzle(6, -16, 1), shape('glass', pts), shape('glass', [pt(-3, -34), pt(-3, 66), pt(3, 66), pt(3, -34)])], over: [shape('rubber', [pt(-24, -10), pt(24, -10), pt(21, 6), pt(-21, 6)], true), line('edge', -3, -34, -3, 66), line('edge', 3, -34, 3, 66), circle('thin', 9, 58, 2.5), circle('thin', 12, 48, 2)], cavity: pts, ports: [foot(76), port('entrée', 'open', false, 0, -34, -90)], nozzles: [{ x: 19, y: -16, along: -16, dir: 0, flow: 'gas' }] }); },
  },
  keck: {
    name: 'Clip pour rodage', category: 'adapters', layer: 6,
    build: () => built({ shapes: [shape('red', [pt(-12, -6), pt(-14, 0), pt(-11, 8)]), shape('red', [pt(12, -6), pt(14, 0), pt(11, 8)]), box('balloon', -13, -7, 26, 5, 2), box('balloon', -11, 5, 22, 5, 2)], ports: [port('joint', 'grip', true, 0, 0, 0)] }),
  },
  overhead: {
    name: 'Agitateur mécanique', category: 'adapters', layer: 3, size: { label: 'Hauteur du moteur', min: 88, max: 260, start: 88 },
    build: (o) => { const m = o.size; return built({ shapes: [box('body', -19, -m - 62, 38, 62, 5), box('metal', -2.200, -m, 4.400, m + 84, 1), shape('metal', [pt(-20, 78), pt(20, 78), pt(16, 90), pt(-16, 90)], true)], over: [circle('knob', 0, -m - 22, 8), screen(-13, -m - 54, 26, 13), coneM(0, 0)], ports: [male('rodage', 0, 0), port('noix', 'grip', false, 0, -m - 8, 180)] }); },
  },

  // ------------------------------------------------------------ séparation
  frit: {
    name: 'Entonnoir à verre fritté', category: 'separation', layer: 3, level: 0.4,
    build: () => built({ shapes: [shape('glass', [pt(-26, -72), pt(-26, -22), pt(-6, -8), pt(-5, 34), pt(5, 26), pt(6, -8), pt(26, -22), pt(26, -72)]), shape('rubber', [pt(-15, -6), pt(15, -6), pt(9.500, 12), pt(-9.5, 12)], true)], over: [box('sand', -25.5, -28, 51, 6)], cavity: [pt(-26, -72), pt(-26, -28), pt(26, -28), pt(26, -72)], ports: [held(0)] }),
  },
  hirsch: {
    name: 'Entonnoir de Hirsch', category: 'separation', layer: 3, level: 0.35,
    build: () => built({ shapes: [shape('body', [pt(-26, -50), pt(26, -50), pt(11, -18), pt(5, -10), pt(4.500, 30), pt(-4.5, 24), pt(-5, -10), pt(-11, -18)], true), shape('rubber', [pt(-14, -6), pt(14, -6), pt(9.5, 10), pt(-9.5, 10)], true)], over: [line('paper', -11, -21, 11, -21), ...[-8, -4, 0, 4, 8].map((x) => line('thin', x, -18, x, -14))], cavity: [pt(-26, -50), pt(-12, -21), pt(12, -21), pt(26, -50)], ports: [held(0)] }),
  },
  aspirator: {
    name: 'Trompe à eau', category: 'separation', layer: 2,
    build: () => built({ shapes: [...nozzle(6, 34, 1), shape('metal', [pt(-7, 0), pt(7, 0), pt(7, 16), pt(3, 28), pt(8, 40), pt(5, 92), pt(-5, 92), pt(-8, 40), pt(-3, 28), pt(-7, 16)], true)], over: [box('knob', -10, -10, 20, 12, 2)], ports: [port('col', 'grip', false, 0, 10, 180)], nozzles: [{ x: 19, y: 34, along: 34, dir: 0, flow: 'vacuum' }] }),
  },
  vacuumPump: {
    name: 'Pompe à vide', category: 'separation', layer: 1,
    build: () => built({ shapes: [box('metal', -60, 6, 120, 42, 5), box('body', -52, -28, 62, 34, 4), box('metal', 18, -18, 34, 24, 3), ...nozzle(-30, -34, 1).map((s) => spin(shift(s, 30, 34), -90, -30, -28))], over: [...[24, 30, 36, 42].map((x) => line('thin', x, -14, x, 2)), circle('knob', -4, -12, 7), line('thin', -4, -12, 0, -16), box('rubber', -52, 48, 16, 6, 1), box('rubber', 36, 48, 16, 6, 1)], ports: [foot(54)], nozzles: [{ x: -30, y: -41, along: -41, dir: -90, flow: 'vacuum' }] }),
  },
  rotavap: {
    name: 'Évaporateur rotatif', category: 'separation', layer: 1,
    build: () => built({
      shapes: [
        box('body', -20, 150, 150, 14, 3), box('metal', 78, -36, 14, 188, 3), shape('metal', [pt(-94, 104), pt(-94, 160), pt(-22, 160), pt(-22, 104)]),
        spin(shape('glass', [pt(-W, 0), pt(-W, 34), ...arc(0, 66, 33, -105, 285 - 30).slice(1), pt(W, 34), pt(W, 0)], true), 52, 6, 62),
        spin(box('body', -17, -36, 34, 38, 4), 52, 14, 56), shape('glass', [pt(34, 34), pt(34, -96), pt(66, -96), pt(66, 34)], true), shape('glass', [pt(44, 34), pt(44, 58), ...arc(50, 92, 33, -100, 260).slice(1, -1), pt(56, 58), pt(56, 34)], true),
      ],
      over: [...nozzle(0, 0, 1).map((q) => spin(q, -90, 50, -96)), shape('edge', Array.from({ length: 73 }, (_, i) => pt(50 + 11 * Math.sin((i / 72) * Math.PI * 12), -86 + (i / 72) * 104))), line('edge', -90, 118, -26, 118), box('frost', 42, 34, 16, 14, 1), screen(92, 128, 30, 14)],
      ports: [port('pied', 'flat', true, 50, 164, 90)], nozzles: [{ x: 50, y: -96, along: -96, dir: -90, flow: 'vacuum' }],
    }),
  },
  uv: {
    name: 'Lampe UV', category: 'separation', layer: 3, text: { label: 'Longueur d’onde', start: '254 nm' },
    build: (o) => built({ shapes: [box('dark', -52, 0, 104, 22, 4)], over: [box('spot', -42, 20, 84, 6, 1), ...[-34, -17, 0, 17, 34].map((x) => line('arrow', x, 30, x, 42))], texts: [{ at: pt(0, -8), text: o.text, anchor: 'middle' }], ports: [foot(26)] }),
  },
  capillary: {
    name: 'Capillaire', category: 'separation', layer: 6,
    build: () => built({ shapes: [box('glass', -1, 0, 2, 74)], ports: [held(50)] }),
  },
  filterPaper: {
    name: 'Papier filtre plissé', category: 'separation', layer: 4,
    build: () => built({ shapes: [shape('body', [pt(-28, -40), pt(-23, -44), pt(-18, -40), pt(-12, -44), pt(-6, -40), pt(0, -44), pt(6, -40), pt(12, -44), pt(18, -40), pt(23, -44), pt(28, -40), pt(0, 0)], true)], over: [-18, -6, 6, 18].map((x) => line('thin', x, -40, 0, 0)), ports: [held(-6)] }),
  },

  // ------------------------------------------------------------ chauffage
  bunsen: {
    name: 'Bec Bunsen', category: 'heating', layer: 1,
    build: () => built({ shapes: [shape('flame', [pt(0, -72), pt(6, -48), pt(9, -28), pt(6, -10), pt(-6, -10), pt(-9, -28), pt(-6, -48)], true), box('metal', -6, -10, 12, 62, 1), shape('metal', [pt(-8, 50), pt(8, 50), pt(28, 62), pt(28, 68), pt(-28, 68), pt(-28, 62)], true), ...nozzle(8, 55, 1)], over: [shape('thin', [pt(-3, -12), pt(0, -36), pt(3, -12)]), box('knob', -8, 36, 16, 9, 1)], ports: [foot(68)], nozzles: [{ x: 21, y: 55, along: 55, dir: 0, flow: 'gas' }] }),
  },
  tripod: {
    name: 'Trépied et toile', category: 'heating', layer: 0,
    build: () => built({ shapes: [line('edge', -34, 6, -46, 150), line('edge', 34, 6, 46, 150), line('edge', 0, 6, 0, 150), box('metal', -42, 2, 84, 5, 1)], over: [box('body', -38, -2, 76, 4, 1), line('thin', -48, 0, -38, 0), line('thin', 38, 0, 48, 0)], ports: [port('plateau', 'flat', false, 0, -2, -90), foot(150)] }),
  },
  heatgun: {
    name: 'Décapeur thermique', category: 'heating', layer: 3,
    build: () => built({ shapes: [shape('knob', [pt(-28, -16), pt(30, -16), pt(36, -8), pt(36, 8), pt(30, 16), pt(14, 16), pt(22, 62), pt(4, 62), pt(-4, 16), pt(-28, 16)], true), box('metal', -52, -10, 25, 20, 1)], over: [...[-8, 0, 8].map((y) => line('red', -58, y, -74, y)), box('dark', 2, 22, 7, 14, 2)], ports: [port('poignée', 'grip', false, 12, 40, 0)] }),
  },
  sandbath: {
    name: 'Bain de sable', category: 'heating', layer: 4,
    build: () => built({ shapes: [shape('sand', [pt(-52, 14), pt(-30, 11), pt(0, 15), pt(30, 11), pt(52, 14), pt(52, 50), pt(-52, 50)], true), shape('metal', [pt(-56, 0), pt(-52, 0), pt(-52, 50), pt(52, 50), pt(52, 0), pt(56, 0), pt(56, 54), pt(-56, 54)], true)], ports: [port('ballon', 'round', false, 0, 44, -90), foot(54)] }),
  },
  block: {
    name: 'Bloc chauffant pour ballon', category: 'heating', layer: 1,
    build: () => built({ shapes: [shape('metal', [pt(-54, -26), ...arc(0, -36, 38, 165, 15), pt(54, -26), pt(54, 12), pt(-54, 12)], true)], over: [circle('dark', 46, -6, 3)], ports: [port('fond', 'round', false, 0, 2, -90), foot(12)] }),
  },
  oven: {
    name: 'Étuve', category: 'heating', layer: 0, text: { label: 'Température', start: '105 °C' },
    build: (o) => built({ shapes: [box('metal', -70, 0, 140, 130, 5), box('glass', -58, 34, 116, 86, 3)], over: [line('edge', -58, 76, 58, 76), box('paper', -24, 9, 48, 16, 2), box('knob', 60, 66, 5, 26, 2)], texts: [{ at: pt(0, 21), text: o.text, anchor: 'middle' }], ports: [port('étagère', 'flat', false, 0, 76, -90), foot(130)] }),
  },

  // ------------------------------------------------------------ supports
  rack: {
    name: 'Portoir à tubes', category: 'supports', layer: 3,
    build: () => built({ shapes: [box('sand', -62, 14, 6, 66), box('sand', 56, 14, 6, 66), box('sand', -62, 14, 124, 7, 1), box('sand', -62, 72, 124, 8, 1)], over: [-42, -21, 0, 21, 42].map((x) => line('thin', x - 9, 17.500, x + 9, 17.5)), ports: [...[-42, -21, 0, 21, 42].map((x, i) => port(`trou ${i + 1}`, 'grip', false, x, 16, 180)), foot(80)] }),
  },
  boss: {
    name: 'Noix de serrage', category: 'supports', layer: 5,
    build: () => built({ shapes: [box('metal', -9, -9, 18, 18, 3), box('knob', 8, -2.500, 12, 5, 1), box('knob', -2.5, -20, 5, 12, 1)], over: [circle('dark', 0, 0, 3)], ports: [port('centre', 'grip', true, 0, 0, 0)] }),
  },
  woodclamp: {
    name: 'Pince en bois', category: 'supports', layer: 6,
    build: () => built({ shapes: [shape('sand', [pt(-9, -5), pt(9, -8), pt(96, -6), pt(96, -1), pt(12, -1), pt(6, 0), pt(12, 1), pt(96, 1), pt(96, 6), pt(9, 8), pt(-9, 5)], true)], over: [line('edge', 38, -9, 38, 9), line('edge', 42, -9, 42, 9)], ports: [port('mors', 'grip', true, 0, 0, 180)] }),
  },
  cork: {
    name: 'Valet en liège', category: 'supports', layer: 1,
    build: () => built({ shapes: [shape('sand', [pt(-34, 0), pt(-22, 0), pt(-16, 7), pt(16, 7), pt(22, 0), pt(34, 0), pt(34, 16), pt(-34, 16)], true)], over: [[-26, 9], [-12, 12], [8, 11], [25, 8]].map(([x, y]) => circle('dark', x, y, 1)), ports: [port('fond', 'round', false, 0, 6, -90), foot(16)] }),
  },
  stirbar: {
    name: 'Barreau aimanté', category: 'supports', layer: 5,
    build: () => built({ shapes: [box('body', -13, -7, 26, 7, 3.500)], over: [line('thin', 0, -7, 0, 0)], ports: [foot(0)] }),
  },
  retriever: {
    name: 'Tige porte-aimant', category: 'supports', layer: 6,
    build: () => built({ shapes: [box('body', -2.5, 0, 5, 150, 2.5), box('knob', -4, 138, 8, 14, 2)], ports: [held(110)] }),
  },

  // ------------------------------------------------------------ mesure et analyse
  phmeter: {
    name: 'pH-mètre', category: 'measure', layer: 1, text: { label: 'Affichage', start: 'pH 7,00' },
    build: (o) => built({ shapes: [shape('edge', [pt(44, 20), pt(62, 20), ...arc(62, -24, 26, 90, -90, 44), pt(76, -68)]), shape('body', [pt(-46, 0), pt(46, 0), pt(52, 46), pt(-52, 46)], true)], over: [box('paper', -34, 7, 68, 18, 2), ...[-24, -8, 8, 24].map((x) => circle('knob', x, 35, 4))], texts: [{ at: pt(0, 20), text: o.text, anchor: 'middle' }], ports: [foot(46)] }),
  },
  electrode: {
    name: 'Électrode de pH', category: 'measure', layer: 6,
    build: () => built({ shapes: [shape('edge', [pt(0, 0), pt(0, -22), ...arc(14, -22, 14, 180, 300)]), box('dark', -5, 0, 10, 18, 2), box('glass', -4, 18, 8, 88, 1)], over: [circle('glass', 0, 109, 5), line('thin', 0, 24, 0, 106)], ports: [held(72)] }),
  },
  phpaper: {
    name: 'Papier pH', category: 'measure', layer: 3,
    build: () => built({ shapes: [circle('body', 0, 0, 20), circle('paper', 0, 0, 7), shape('sand', [pt(14, 14), pt(20, 8), pt(58, 30), pt(54, 38)], true)], over: [...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => circle(a % 90 ? 'spot' : 'red', 13 * Math.cos((a * Math.PI) / 180), 13 * Math.sin((a * Math.PI) / 180), 2.400))], ports: [foot(20)] }),
  },
  conductivity: {
    name: 'Cellule de conductimétrie', category: 'measure', layer: 6,
    build: () => built({ shapes: [shape('edge', [pt(0, 0), pt(0, -22), ...arc(-14, -22, 14, 0, -120)]), box('dark', -5, 0, 10, 16, 2), box('glass', -5, 16, 10, 82, 1)], over: [box('metal', -3, 84, 1.600, 12), box('metal', 1.4, 84, 1.6, 12)], ports: [held(66)] }),
  },
  probe: {
    name: 'Sonde de température', category: 'measure', layer: 6, text: { label: 'Affichage', start: '25,0 °C' },
    build: (o) => built({ shapes: [box('body', -18, -34, 36, 34, 4), box('metal', -1.500, 0, 3, 116, 1)], over: [box('paper', -14, -28, 28, 14, 2), circle('knob', 0, -7, 3.500)], texts: [{ at: pt(24, -18), text: o.text, anchor: 'start' }], ports: [held(78), port('tige haute', 'open', true, 0, 34, 90)] }),
  },
  kofler: {
    name: 'Banc Kofler', category: 'measure', layer: 1,
    build: () => built({ shapes: [box('metal', -92, 0, 184, 14, 2), box('body', -92, 14, 184, 12, 1), box('rubber', -80, 26, 14, 8), box('rubber', 66, 26, 14, 8)], over: [...Array.from({ length: 23 }, (_, i) => line('thin', -84 + i * 7.6, 16, -84 + i * 7.6, i % 5 ? 20 : 24)), box('knob', 10, -8, 12, 22, 2), line('red', 16, 14, 16, 24)], texts: [{ at: pt(-86, 48), text: '50 °C', anchor: 'start' }, { at: pt(86, 48), text: '260 °C', anchor: 'end' }], ports: [port('plaque', 'flat', false, 0, 0, -90), foot(34)] }),
  },
  melting: {
    name: 'Appareil à point de fusion', category: 'measure', layer: 1, text: { label: 'Affichage', start: '122 °C' },
    build: (o) => built({ shapes: [shape('body', [pt(-34, 0), pt(20, 0), pt(34, 26), pt(38, 92), pt(-38, 92), pt(-38, 10)], true), spin(box('metal', -7, -26, 14, 30, 2), 28, 14, 4)], over: [box('paper', -26, 44, 52, 17, 2), circle('knob', -18, 77, 5), circle('knob', 18, 77, 5), ...[-14, -8, -2].map((x) => line('edge', x, -14, x, 2))], texts: [{ at: pt(0, 57), text: o.text, anchor: 'middle' }], ports: [foot(92)] }),
  },
  refractometer: {
    name: 'Réfractomètre d’Abbe', category: 'measure', layer: 1, text: { label: 'Indice lu', start: 'n = 1,3614' },
    build: (o) => built({ shapes: [box('metal', -44, 82, 88, 12, 3), shape('metal', [pt(-16, 82), pt(-20, 30), pt(20, 22), pt(26, 82)], true), spin(box('body', -10, -54, 20, 58, 4), 34, 6, 30), box('metal', -38, 38, 26, 13, 2), box('metal', -38, 52, 26, 13, 2)], over: [line('edge', -38, 51.500, -12, 51.5), circle('knob', 6, 60, 8), spin(box('dark', -7, -62, 14, 9, 2), 34, 6, 30)], texts: [{ at: pt(0, 112), text: o.text, anchor: 'middle' }], ports: [foot(94)] }),
  },
  polarimeter: {
    name: 'Polarimètre', category: 'measure', layer: 1, text: { label: 'Angle lu', start: 'α = +13,2°' },
    build: (o) => built({ shapes: [box('metal', -10, 26, 20, 52), box('metal', -44, 78, 88, 10, 3), box('metal', -78, 0, 156, 26, 5), box('knob', -96, 5, 20, 16, 2), circle('body', 82, 13, 20)], over: [box('glass', -54, 7, 104, 12, 1), box('dark', 96, 8, 14, 10, 2), ...Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return line('thin', 82 + 15 * Math.cos(a), 13 + 15 * Math.sin(a), 82 + 19 * Math.cos(a), 13 + 19 * Math.sin(a)); })], texts: [{ at: pt(0, 106), text: o.text, anchor: 'middle' }], ports: [foot(88)] }),
  },
  jacketed: {
    name: 'Bécher à double enveloppe', category: 'measure', layer: 2, level: 0.7, holds: true,
    build: (o) => {
      const b = vessel([pt(31, 0), pt(29, 4), pt(29, 66), ...arc(25, 67, 4, 0, 90), pt(0, 71)], o, 80, { ports: [mouth(), port('gauche', 'open', false, -15, 0, -90), port('droite', 'open', false, 15, 0, -90), port('pince', 'grip', false, 0, 14, 180)], nozzles: [{ x: 52, y: 66, along: 66, dir: 0, flow: 'thermostat' }, { x: -52, y: 18, along: 18, dir: 180, flow: 'thermostat' }] });
      return { ...b, shapes: [...nozzle(39, 66, 1), ...nozzle(-39, 18, -1), shape('glass', outline([pt(31, 6), pt(39, 10), pt(39, 76), ...arc(35, 76, 4, 0, 90), pt(0, 80)])), ...b.shapes] };
    },
  },
  cell3: {
    name: 'Cellule à trois électrodes', category: 'measure', layer: 2, level: 0.62, holds: true,
    build: (o) => vessel([pt(36, 0), pt(36, 60), ...arc(14, 60, 22, 0, 90), pt(0, 82)], o, 82, {
      over: [box('body', -41, -7, 82, 9, 2), ...[-24, 0, 24].map((x) => box('rubber', x - 6.500, -12, 13, 6, 1.500))],
      ports: [port('centre', 'open', false, 0, -12, -90), port('gauche', 'open', false, -24, -12, -90), port('droite', 'open', false, 24, -12, -90), port('pince', 'grip', false, 0, 12, 180)],
    }),
  },
  working: {
    name: 'Électrode de travail à disque', category: 'measure', layer: 6,
    build: () => built({ shapes: [shape('red', [pt(0, 0), pt(0, -18), ...arc(16, -18, 16, 180, 290)]), box('metal', -2, 0, 4, 12), box('body', -6, 12, 12, 96, 2)], over: [box('dark', -2.600, 104, 5.200, 4)], ports: [held(52)] }),
  },
  cell5: {
    name: 'Cellule à électrodes avec arrivée de gaz', category: 'measure', layer: 2, level: 0.62, holds: true,
    // Cinq passages : trois électrodes, l'arrivée du gaz et un évent toujours ouvert, sinon la pression monterait.
    build: (o) => vessel([pt(50, 0), pt(50, 60), ...arc(28, 60, 22, 0, 90), pt(0, 82)], o, 82, {
      over: [shape('glass', [pt(-43, 6), pt(-43, -24), pt(-37, -24), pt(-37, 6)]), box('body', -55, -7, 110, 9, 2), ...[-20, 0, 20].map((x) => box('rubber', x - 6.500, -12, 13, 6, 1.500)), box('rubber', -44, -12, 9, 6, 1.500), box('rubber', 35.500, -12, 9, 6, 1.500)],
      ports: [port('centre', 'open', false, 0, -12, -90), port('gauche', 'open', false, -20, -12, -90), port('droite', 'open', false, 20, -12, -90), port('gaz', 'open', false, 40, -12, -90), port('pince', 'grip', false, 0, 12, 180)],
    }),
  },
  sparger: {
    name: 'Tube de barbotage', category: 'measure', layer: 6, size: { label: 'Longueur plongée', min: 20, max: 140, start: 66 }, text: { label: 'Gaz', start: 'N₂' },
    build: (o) => { const e = o.size; return built({
      shapes: [shape('glass', [pt(2.500, e - 8), pt(2.500, -30), ...arc(-8, -30, 10.500, 0, -90), pt(-34, -40.500), pt(-34, -35.500), ...arc(-8, -30, 5.500, -90, 0), pt(-2.500, e - 8)], true), ...nozzle(-21, -38, -1).slice(1)],
      over: [box('sand', -3.500, e - 9, 7, 9, 2), ...[[-7, -4], [7, -8], [-6, -17], [8, -20], [-8, -28]].map(([x, y]) => circle('thin', x, e + y, 1.600))],
      ports: [held(0)], nozzles: [{ x: -34, y: -38, along: -38, dir: 180, flow: 'supply' }],
    }); },
  },
  rotating: {
    name: 'Électrode tournante', category: 'measure', layer: 6, text: { label: 'Vitesse', start: '1000 tr/min' },
    build: (o) => built({ shapes: [box('metal', -20, -76, 40, 58, 4), box('dark', -8, -18, 16, 10, 2), box('metal', -2.400, -8, 4.800, 30), box('body', -6, 22, 12, 86, 2)], over: [box('dark', -2.600, 104, 5.200, 4), circle('knob', 0, -56, 6), line('arrow', -13, -30, 13, -30, 7, -34), line('arrow', 13, -30, 7, -26)], texts: [{ at: pt(0, -84), text: o.text, anchor: 'middle' }], ports: [held(52), port('pince', 'grip', false, 0, -48, 180)] }),
  },
  reference: {
    name: 'Électrode de référence', category: 'measure', layer: 6, text: { label: 'Type', start: 'ECS' },
    build: (o) => built({ shapes: [shape('edge', [pt(0, 0), pt(0, -18), ...arc(16, -18, 16, 180, 290)]), box('dark', -5, 0, 10, 12, 2), box('glass', -5.500, 12, 11, 94, 2)], over: [box('metal', -1.200, 14, 2.400, 44), box('powder', -3.500, 58, 7, 13, 1), box('frost', -2.500, 103, 5, 5, 1)], texts: [{ at: pt(-9, 24), text: o.text, anchor: 'end' }], ports: [held(52)] }),
  },
  counter: {
    name: 'Contre-électrode en platine', category: 'measure', layer: 6,
    build: () => built({ shapes: [shape('edge', [pt(0, 0), pt(0, -18), ...arc(16, -18, 16, 180, 290)]), box('dark', -4, 0, 8, 10, 2), box('glass', -3, 10, 6, 66, 1)], over: [shape('edge', [pt(0, 12), pt(0, 82), ...Array.from({ length: 6 }, (_, i) => pt(i % 2 ? -4.500 : 4.5, 85 + i * 4)), pt(0, 109)])], ports: [held(52)] }),
  },
  selective: {
    name: 'Électrode spécifique', category: 'measure', layer: 6, text: { label: 'Ion', start: 'Cu²⁺' },
    build: (o) => built({ shapes: [shape('edge', [pt(0, 0), pt(0, -18), ...arc(16, -18, 16, 180, 290)]), box('dark', -5, 0, 10, 14, 2), box('body', -5.500, 14, 11, 92, 2)], over: [box('amber', -4, 104, 8, 4, 1)], texts: [{ at: pt(9, 24), text: o.text, anchor: 'start' }], ports: [held(52)] }),
  },
  potentiostat: {
    name: 'Potentiostat', category: 'measure', layer: 1, text: { label: 'Affichage', start: 'E = 0,40 V' },
    build: (o) => built({ shapes: [box('body', -64, 0, 128, 58, 4), box('rubber', -54, 58, 14, 5), box('rubber', 40, 58, 14, 5)], over: [box('paper', -52, 10, 72, 20, 2), circle('knob', 42, 21, 9), line('thin', 42, 21, 47, 15), circle('red', -40, 44, 4), circle('dark', -20, 44, 4), circle('spot', 0, 44, 4)], texts: [{ at: pt(-16, 24), text: o.text, anchor: 'middle' }], ports: [foot(63)] }),
  },
  conductimeter: {
    name: 'Conductimètre', category: 'measure', layer: 1, text: { label: 'Affichage', start: '2,49 mS/cm' },
    build: (o) => built({ shapes: [shape('body', [pt(-50, 0), pt(50, 0), pt(56, 46), pt(-56, 46)], true)], over: [box('paper', -42, 7, 84, 18, 2), ...[-24, -8, 8, 24].map((x) => circle('knob', x, 35, 4))], texts: [{ at: pt(0, 20), text: o.text, anchor: 'middle' }], ports: [foot(46)] }),
  },
  multimeter: {
    name: 'Multimètre', category: 'measure', layer: 1, text: { label: 'Affichage', start: '0,281 V' },
    build: (o) => built({ shapes: [box('dark', -30, 0, 60, 92, 6)], over: [box('body', -24, 9, 48, 20, 2), circle('knob', 0, 53, 14), line('thin', 0, 53, 8, 44), circle('red', 13, 79, 4), circle('body', -13, 79, 4)], texts: [{ at: pt(0, 23), text: o.text, anchor: 'middle' }], ports: [foot(92)] }),
  },
  thermostat: {
    name: 'Thermostat à circulation', category: 'heating', layer: 1, text: { label: 'Affichage', start: '25,0 °C' },
    build: (o) => built({ shapes: [box('metal', -58, 30, 116, 62, 3), box('body', -34, -14, 68, 44, 4), ...nozzle(58, 46, 1), ...nozzle(58, 66, 1)], over: [box('paper', -27, -7, 54, 18, 2), circle('knob', -14, 20, 4), circle('knob', 4, 20, 4), line('thin', -50, 40, 50, 40), box('rubber', -50, 92, 14, 5), box('rubber', 36, 92, 14, 5)], texts: [{ at: pt(0, 6), text: o.text, anchor: 'middle' }], ports: [foot(97)] }),
  },
  hamilton: {
    name: 'Seringue de précision (Hamilton)', category: 'liquids', layer: 6, level: 0.4,
    build: () => { const pts = outline([pt(2, 34), pt(2, 98)]); return built({ shapes: [box('metal', -0.800, -4, 1.600, 60), shape('glass', outline([pt(4.5, 30), pt(4.5, 100), pt(2, 104)])), box('metal', -5.500, 98, 11, 9, 1), box('metal', -0.600, 107, 1.200, 46), circle('metal', 0, -7, 6)], over: [box('metal', -10, 28, 20, 4, 1), ...marks(4.5, 38, 94, 10)], cavity: pts, ports: [held(120)] }); },
  },
  press: {
    name: 'Presse à pastilles (KBr)', category: 'measure', layer: 1,
    build: () => built({ shapes: [box('metal', -52, 104, 104, 14, 3), box('metal', -40, 14, 8, 90), box('metal', 32, 14, 8, 90), box('metal', -48, 0, 96, 14, 3), box('metal', -13, 78, 26, 26, 2)], over: [box('dark', -5, 14, 10, 34), box('metal', -15, 56, 30, 7, 1), box('powder', -8, 63, 16, 15, 1), circle('body', 62, 84, 14), line('thin', 62, 84, 70, 76), line('edge', 40, 110, 62, 98)], ports: [foot(118)] }),
  },
  cuvette: {
    name: 'Cuve de spectrophotométrie', category: 'measure', layer: 2, level: 0.75,
    build: (o) => vessel([pt(9, 0), pt(9, 46), pt(0, 46)], o, 46, { over: [line('thin', -6.500, 2, -6.5, 43), line('thin', 6.5, 2, 6.5, 43)], ports: [mouth()] }, false),
  },
  spectro: {
    name: 'Spectrophotomètre UV-visible', category: 'measure', layer: 1, text: { label: 'Affichage', start: 'A = 0,532' },
    build: (o) => built({ shapes: [shape('body', [pt(-84, 0), pt(30, 0), pt(84, 26), pt(84, 72), pt(-84, 72)], true), box('metal', -68, -9, 60, 9, 3)], over: [box('paper', 9, 34, 68, 18, 2), ...[24, 38, 52, 66].map((x) => circle('knob', x, 62, 3.200)), line('thin', -76, 36, 0, 36)], texts: [{ at: pt(43, 47), text: o.text, anchor: 'middle' }], ports: [foot(72)] }),
  },
  timer: {
    name: 'Chronomètre', category: 'measure', layer: 3, text: { label: 'Affichage', start: '10:00' },
    build: (o) => built({ shapes: [box('metal', -4, -34, 8, 10, 1), circle('body', 0, 0, 25)], over: [box('paper', -18, -9, 36, 17, 2), circle('knob', -9, 16, 2.500), circle('knob', 9, 16, 2.5)], texts: [{ at: pt(0, 4), text: o.text, anchor: 'middle' }], ports: [foot(25)] }),
  },
  centrifugeMachine: {
    name: 'Centrifugeuse', category: 'measure', layer: 1,
    build: () => built({ shapes: [shape('body', [pt(-52, 28), pt(52, 28), pt(56, 78), pt(-56, 78)], true), shape('metal', arc(0, 28, 50, 180, 360, 26), true)], over: [circle('glass', 0, 14, 7), screen(-34, 42, 34, 16), circle('knob', 24, 50, 7), line('thin', 24, 50, 28, 46)], ports: [foot(78)] }),
  },

  // ------------------------------------------------------------ sécurité
  goggles: {
    name: 'Lunettes de protection', category: 'safety', layer: 3,
    build: () => built({ shapes: [shape('glass', [pt(-34, -10), pt(-6, -11), pt(-4, 0), pt(-8, 11), pt(-30, 10)], true), shape('glass', [pt(34, -10), pt(6, -11), pt(4, 0), pt(8, 11), pt(30, 10)], true)], over: [line('edge', -5, -4, 5, -4), line('paper', -34, -8, -44, -5), line('paper', 34, -8, 44, -5)], ports: [foot(11)] }),
  },
  gloves: {
    name: 'Gants', category: 'safety', layer: 3,
    build: () => built({ shapes: [shape('flame', [pt(-13, 46), pt(-14, 14), pt(-26, 2), pt(-23, -5), pt(-12, 2), pt(-12, -26), pt(-7, -28), pt(-6, -4), pt(-4, -34), pt(1, -34), pt(1, -4), pt(4, -30), pt(9, -29), pt(8, -2), pt(12, -18), pt(17, -16), pt(14, 14), pt(13, 46)], true)], over: [line('thin', -13, 40, 13, 40)], ports: [foot(46)] }),
  },
  hood: {
    name: 'Sorbonne (hotte)', category: 'safety', layer: 0,
    build: () => built({ shapes: [box('body', -240, -430, 480, 40, 4), box('metal', -240, -390, 14, 390), box('metal', 226, -390, 14, 390), box('metal', -240, 0, 480, 16, 2)], over: [box('glass', -226, -390, 452, 120), line('edge', -40, -276, 40, -276), box('metal', -46, -470, 92, 40, 2), line('arrow', 0, -440, 0, -462), line('arrow', -5, -455, 0, -462), line('arrow', 5, -455, 0, -462)], ports: [port('paillasse', 'flat', false, 0, 0, -90), foot(16)] }),
  },
  waste: {
    name: 'Bidon de récupération', category: 'safety', layer: 2, text: { label: 'Étiquette', start: 'halogénés' },
    build: (o) => built({ shapes: [shape('body', [pt(-38, 10), pt(-30, 0), pt(8, 0), pt(8, -12), pt(26, -12), pt(26, 0), pt(38, 10), pt(38, 92), pt(-38, 92)], true)], over: [box('red', 6, -20, 22, 10, 2), box('paper', -32, 36, 64, 24, 2), box('glass', -26, 8, 26, 12, 5)], texts: [{ at: pt(0, 52), text: o.text, anchor: 'middle' }], ports: [foot(92), port('col', 'open', false, 17, -20, -90)] }),
  },
  sharps: {
    name: 'Poubelle à verre cassé', category: 'safety', layer: 1,
    build: () => built({ shapes: [shape('sand', [pt(-34, 0), pt(34, 0), pt(29, 76), pt(-29, 76)], true)], over: [box('dark', -22, 5, 44, 5, 2), shape('glass', [pt(-12, 52), pt(-4, 30), pt(4, 40), pt(12, 32), pt(9, 54)], true)], ports: [foot(76)] }),
  },
  extinguisher: {
    name: 'Extincteur', category: 'safety', layer: 1,
    build: () => built({ shapes: [shape('alert', [pt(-15, 14), ...arc(0, 14, 15, 180, 360, 12), pt(15, 104), pt(-15, 104)], true), box('metal', -5, -9, 10, 13, 1), shape('edge', [pt(5, -4), pt(26, 0), pt(28, 50)])], over: [shape('red', [pt(-14, -14), pt(12, -14), pt(6, -9), pt(-5, -9)], true), box('body', -11, 40, 22, 26, 1), shape('knob', [pt(25, 50), pt(31, 50), pt(34, 68), pt(22, 68)], true)], ports: [foot(104)] }),
  },
} as const satisfies Record<string, Kind>;
