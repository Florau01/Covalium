// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { kindOf, KINDS, type PieceKind, type Pt } from './pieces';
import { extent } from './render';
import { addNote, attach, EMPTY_SCHEME, newPiece, nozzlesOf, type Piece, place, type Scheme } from './scheme';

type Tr = (fr: string) => string;
const DOWN = -70; // incline un réfrigérant de 20° sous l'horizontale

/** Construit un montage pièce par pièce, uniquement par emboîtement. */
class Kit {
  s: Scheme = EMPTY_SCHEME;
  constructor(private readonly tr: Tr) {}
  /** Texte de départ d'une pièce, dans la langue choisie. */
  private words(kind: PieceKind): Partial<Piece> { const t = kindOf(kind).text?.start; return t ? { text: this.tr(t) } : {}; }
  root(kind: PieceKind, at: Pt, patch: Partial<Piece> = {}): number {
    const id = this.s.nextId;
    this.s = { ...this.s, pieces: [...this.s.pieces, newPiece(kind, id, { ...at, ...this.words(kind), ...patch })], nextId: id + 1 };
    return id;
  }
  on(to: number, their: string, kind: PieceKind, own: string, patch: Partial<Piece> = {}): number {
    const r = attach(this.s, kind, own, to, their, { ...this.words(kind), ...patch });
    this.s = r.scheme;
    return r.id;
  }
  get(id: number): Piece { return this.s.pieces.find((p) => p.id === id)!; }
  /** Potence posée au niveau `floor`, derrière les noix des pinces données. */
  stand(clamps: readonly number[], floor: number): number {
    const [first, ...rest] = clamps.map((c) => { const p = this.get(c); return place(p, { x: -p.size, y: 0 }); });
    for (const p of rest) if (Math.abs(p.x - first.x) > 0.5) throw new Error('Pinces non alignées');
    const top = Math.min(...[first, ...rest].map((p) => p.y)) - 40;
    return this.root('stand', { x: first.x, y: floor - 9 }, { size: Math.max(KINDS.stand.size.min, floor - 9 - top) });
  }
  /** Légende décalée de (dx, dy) par rapport au point montré, donné dans le repère de la pièce. */
  note(id: number, to: Pt, dx: number, dy: number, text: string): void {
    const w = place(this.get(id), to);
    const t = this.tr(text);
    const width = Math.max(...t.split('\n').map((l) => l.length)) * 7.1;
    this.s = addNote(this.s, { text: t, x: dx < 0 ? w.x + dx - width : w.x + dx, y: w.y + dy, to: { piece: id, ...to }, reagent: null }).scheme;
  }
  /** Tuyau souple tendu entre deux points de la scène. */
  hose(from: Pt, to: Pt): number { return this.root('hose', from, { size: Math.hypot(to.x - from.x, to.y - from.y), angle: Math.round(Math.atan2(to.y - from.y, to.x - from.x) * 1440 / Math.PI) / 8 }); }
  bottom(id: number): number { const e = extent(this.get(id)); return e.y + e.h; }
}

const heat = (k: Kit, flask: number, lift = 44) => {
  const mantle = k.on(flask, 'fond', 'mantle', 'fond');
  const jack = k.on(mantle, 'pied', 'jack', 'plateau', { size: lift });
  return { mantle, jack, floor: k.bottom(jack) };
};

function reflux(k: Kit): void {
  const flask = k.root('flask1', { x: 0, y: 0 }, { level: 0.42, tint: 'yellow', inside: 'stones' });
  const cooler = k.on(flask, 'centre', 'allihn', 'bas', { flow: true });
  const { mantle, jack, floor } = heat(k, flask);
  k.stand([k.on(flask, 'col', 'clamp', 'mors', { size: 100 }), k.on(cooler, 'milieu', 'clamp', 'mors', { size: 100 })], floor);
  k.note(cooler, { x: 20, y: 90 }, 60, -8, 'Réfrigérant à boules');
  k.note(flask, { x: 14, y: 8 }, 90, -30, 'Mélange réactionnel\net pierre ponce');
  k.note(mantle, { x: 58, y: -10 }, 46, -8, 'Chauffe-ballon\nθ = … °C');
  k.note(jack, { x: 52, y: 41 }, 52, -20, 'Support élévateur');
}

function addition(k: Kit): void {
  const flask = k.root('flask3', { x: 0, y: 0 }, { level: 0.4, tint: 'yellow', inside: 'bar' });
  const cooler = k.on(flask, 'centre', 'allihn', 'bas', { flow: true, flip: true });
  const drop = k.on(flask, 'droite', 'dropping', 'bas', { level: 0.75 });
  const thermo = k.on(flask, 'gauche', 'thermometer', 'rodage', { size: 74 });
  const bath = k.on(flask, 'fond', 'bath', 'ballon', { tint: 'orange', level: 0.8 });
  const plate = k.on(bath, 'fond', 'stirrer', 'plateau');
  const jack = k.on(plate, 'pied', 'jack', 'plateau', { size: 40 });
  k.stand([k.on(cooler, 'milieu', 'clamp', 'mors', { size: 200 })], k.bottom(jack));
  k.note(drop, { x: 18, y: 70 }, 60, -30, 'Réactif ajouté\ngoutte à goutte');
  k.note(cooler, { x: -20, y: 88 }, 40, -8, 'Réfrigérant à boules');
  k.note(thermo, { x: -3, y: -30 }, -4, 40, 'Thermomètre\nθ = … °C');
  k.note(bath, { x: 50, y: 30 }, 60, -8, 'Bain d’huile');
  k.note(plate, { x: 56, y: 30 }, 60, -8, 'Agitation et chauffage');
}

function dry(k: Kit): void {
  const flask = k.root('flask2', { x: 0, y: 0 }, { level: 0.35, tint: 'white', inside: 'bar' });
  const cooler = k.on(flask, 'centre', 'allihn', 'bas', { flow: true, flip: true });
  const guard = k.on(cooler, 'haut', 'guard', 'rodage');
  const drop = k.on(flask, 'droite', 'dropping', 'bas', { level: 0.75, tint: 'yellow' });
  k.on(drop, 'haut', 'guard', 'rodage');
  const bath = k.on(flask, 'fond', 'bath', 'ballon', { level: 0.7 });
  const plate = k.on(bath, 'fond', 'stirrer', 'plateau');
  k.stand([k.on(cooler, 'milieu', 'clamp', 'mors', { size: 130 })], k.bottom(plate));
  k.note(guard, { x: 12, y: -38 }, 50, -10, 'Garde à CaCl₂');
  k.note(drop, { x: 18, y: 70 }, 60, 6, 'Réactif en solution\ndans un solvant anhydre');
  k.note(cooler, { x: -20, y: 80 }, 34, -8, 'Réfrigérant');
  k.note(bath, { x: 50, y: 30 }, 60, -8, 'Bain\nθ = … °C');
}

/** Ligne de vide : piège froid, manomètre et pompe, posés sur la table à droite de l'allonge. */
function vacuumLine(k: Kit, bend: number, floor: number): void {
  const { x, y } = nozzlesOf(k.get(bend))[0]; const from = { x, y };
  const X = from.x + 196;
  const trap = k.root('trap', { x: X, y: floor - 124 }, { level: 0 });
  const cold = k.on(trap, 'fond', 'dewar', 'intérieur', { level: 0.75 });
  k.hose(from, { x: X, y: floor - 138 });
  const gauge = k.root('gauge', { x: X + 118, y: floor - 110 }, { size: 110 });
  k.hose({ x: X + 29, y: floor - 110 }, { x: X + 100, y: floor - 110 });
  const pump = k.root('vacuumPump', { x: X + 250, y: floor - 54 });
  k.hose({ x: X + 136, y: floor - 110 }, { x: X + 220, y: floor - 95 });
  k.note(cold, { x: 34, y: 70 }, -112, 62, 'Piège à froid : il retient les\nvapeurs avant la pompe');
  k.note(gauge, { x: 12, y: -50 }, 24, -34, 'Manomètre\nP = … mbar');
  k.note(pump, { x: 40, y: 30 }, -40, 62, 'Pompe à vide');
}

function distil(k: Kit, column: boolean, special: 'vacuum' | 'bleed' | 'steam' | null = null, cuts = false): void {
  const pumped = special === 'vacuum' || special === 'bleed';
  const flask = k.root('flask1', { x: 0, y: 0 }, { level: 0.45, tint: special === 'steam' ? 'green' : 'yellow', inside: special === 'vacuum' ? 'bar' : special === 'bleed' ? 'none' : 'stones' });
  const vigreux = column ? k.on(flask, 'centre', 'vigreux', 'bas') : special === 'bleed' || cuts ? k.on(flask, 'centre', 'claisen', 'bas') : flask;
  const bleed = special === 'bleed' ? k.on(vigreux, 'droit', 'bleed', 'rodage', { size: 172 }) : null;
  const head = k.on(vigreux, column ? 'haut' : bleed || cuts ? 'côté' : 'centre', 'head', 'bas');
  const thermo = k.on(head, 'haut', 'thermometer', 'rodage');
  const cooler = k.on(head, 'bras', 'liebig', 'haut', { flow: true, flip: !cuts, angle: DOWN });
  if (cuts) { k.on(vigreux, 'droit', 'stopper', 'rodage'); return fractions(k, flask, thermo, cooler, vigreux); }
  const bend = k.on(cooler, 'bas', 'bend', 'entrée', { flow: !pumped });
  const receiver = k.on(bend, 'sortie', 'flask1', 'centre', { level: special === 'steam' ? 0.4 : 0.2 });
  const cork = k.on(receiver, 'fond', 'valet', 'fond');
  // Le ballon chauffé est surélevé juste assez pour que le ballon récepteur repose sur la paillasse.
  const low = k.bottom(cork);
  const high = k.bottom(flask) + 18;
  const lift = Math.max(44, low - high);
  const { mantle, floor } = heat(k, flask, lift);
  if (floor - low >= KINDS.jack.size.min) k.on(cork, 'pied', 'jack', 'plateau', { size: floor - low });
  k.stand([k.on(flask, 'col', 'clamp', 'mors', { size: 90 })], floor);
  const grip = k.on(receiver, 'col', 'clamp', 'mors', { size: 130, flip: true });
  k.stand([grip], floor);
  k.note(thermo, { x: 3, y: -50 }, 30, -20, 'Thermomètre\nθ = … °C en tête');
  k.note(cooler, { x: 14, y: 110 }, 34, -60, 'Réfrigérant droit');
  k.note(flask, { x: 20, y: 10 }, 72, 46, special === 'steam' ? 'Plante et eau' : 'Mélange\nà distiller');
  k.note(receiver, { x: -10, y: 22 }, -44, -30, special === 'steam' ? 'Eau et\nhuile essentielle' : 'Distillat');
  if (pumped) vacuumLine(k, bend, floor);
  if (bleed) k.note(bleed, { x: -3, y: -30 }, -46, -40, 'Capillaire : un filet de bulles\nremplace la pierre ponce,\ninefficace sous vide');
  if (special === 'vacuum') k.note(flask, { x: -8, y: 34 }, -96, -70, 'Agitation magnétique,\ncontre les à-coups');
  if (column) k.note(vigreux, { x: -10, y: 80 }, -110, -20, 'Colonne\nde Vigreux');
  k.note(mantle, { x: -58, y: 0 }, -60, 40, 'Chauffe-ballon');
}

/** Fin d'une distillation sous vide à plusieurs fractions : les ballons pendent, tenus par des clips, pour que l'allonge puisse tourner. */
function fractions(k: Kit, flask: number, thermo: number, cooler: number, claisen: number): void {
  const cow = k.on(cooler, 'bas', 'cow', 'entrée');
  const tilt = [40, 0, -40];
  const [first, now, last] = tilt.map((_, i) => k.on(cow, `sortie ${i + 1}`, 'flask1', 'centre', { level: [0.22, 0.12, 0][i] }));
  tilt.forEach((angle, i) => k.on(cow, `clip ${i + 1}`, 'keck', 'joint', { angle }));
  const { mantle, floor } = heat(k, flask, Math.max(44, k.bottom(now) + 34 - k.bottom(flask) - 18));
  k.stand([k.on(flask, 'col', 'clamp', 'mors', { size: 90 })], floor);
  k.stand([k.on(cow, 'pince', 'clamp', 'mors', { size: 104 })], floor);
  vacuumLine(k, cow, floor);
  k.note(thermo, { x: 3, y: -50 }, 30, -20, 'Thermomètre\nθ = … °C en tête');
  k.note(cooler, { x: 14, y: 90 }, 60, -84, 'Réfrigérant droit');
  k.note(flask, { x: -8, y: 34 }, -96, -70, 'Agitation magnétique,\ncontre les à-coups');
  k.note(claisen, { x: -6, y: -30 }, -70, -40, 'Tête de Claisen : elle arrête\nles projections');
  k.note(mantle, { x: -58, y: 0 }, -60, 40, 'Chauffe-ballon');
  k.note(cow, { x: 0, y: -16 }, 40, -96, 'Tourner l’allonge change de ballon\nsans casser le vide');
  k.note(first, { x: 0, y: 26 }, 4, 42, 'Fraction 1'); k.note(now, { x: 0, y: 28 }, 12, 44, 'Fraction 2'); k.note(last, { x: 0, y: 26 }, 22, 34, 'Fraction 3');
}

function deanStark(k: Kit): void {
  const flask = k.root('flask1', { x: 0, y: 0 }, { level: 0.5, tint: 'yellow', inside: 'stones' });
  const trap = k.on(flask, 'centre', 'deanstark', 'bas', { level: 0.86, tint: 'yellow', level2: 0.4, tint2: 'water' });
  const cooler = k.on(trap, 'haut', 'allihn', 'bas', { flow: true });
  const { floor } = heat(k, flask);
  k.stand([k.on(flask, 'col', 'clamp', 'mors', { size: 100 }), k.on(cooler, 'milieu', 'clamp', 'mors', { size: 162 })], floor);
  k.note(trap, { x: 66, y: -20 }, 50, -22, 'Phase organique\n(revient au ballon)');
  k.note(trap, { x: 66, y: 24 }, 50, 6, 'Eau formée :\nV = … mL');
  k.note(cooler, { x: 20, y: 90 }, 56, -8, 'Réfrigérant à boules');
  k.note(flask, { x: 20, y: 14 }, 76, 6, 'Mélange réactionnel');
}

function extraction(k: Kit): void {
  const funnel = k.root('decanter', { x: 0, y: 0 }, { level: 0.74, tint: 'yellow', level2: 0.44, tint2: 'water' });
  const ring = k.on(funnel, 'anneau', 'ring', 'centre', { size: 110 });
  const beaker = k.root('beaker', { x: 0, y: 204 }, { level: 0.25 });
  const floor = k.bottom(beaker);
  k.stand([ring], floor);
  // Bouchon ôté : sinon l'air n'entre pas et la phase du bas ne coule plus.
  const cap = k.root('stopper', { x: 96, y: floor });
  k.s = { ...k.s, pieces: k.s.pieces.map((p) => (p.id === cap ? { ...p, y: p.y + floor - k.bottom(cap) } : p)) };
  k.note(cap, { x: 9, y: -6 }, 22, -8, 'Bouchon ôté avant\nd’ouvrir le robinet');
  k.note(funnel, { x: 24, y: 56 }, 60, -22, 'Phase la moins dense :\n…');
  k.note(funnel, { x: 12, y: 96 }, 72, 0, 'Phase la plus dense :\n…');
  k.note(beaker, { x: 26, y: 40 }, 60, -30, 'Bécher');
}

function vacuum(k: Kit): void {
  const flask = k.root('suction', { x: 0, y: 0 }, { level: 0.22, tint: 'yellow', flow: true });
  const funnel = k.on(flask, 'col', 'buchner', 'tige', { tint: 'white', level: 0.4 });
  k.stand([k.on(flask, 'pince', 'clamp', 'mors', { size: 100 })], k.bottom(flask));
  k.note(funnel, { x: 26, y: -38 }, 60, -34, 'Solide');
  k.note(funnel, { x: 30, y: -31 }, 56, -6, 'Papier filtre');
  k.note(flask, { x: 24, y: 80 }, 60, -8, 'Filtrat');
}

function gravity(k: Kit): void {
  const funnel = k.root('funnel', { x: 0, y: 0 }, { level: 0.6, tint: 'yellow' });
  const ring = k.on(funnel, 'anneau', 'ring', 'centre', { size: 110 });
  const flask = k.root('erlenmeyer', { x: 0, y: 24 }, { level: 0.3, tint: 'yellow' });
  k.stand([ring], k.bottom(flask));
  k.note(funnel, { x: 20, y: -34 }, 60, -10, 'Papier filtre plissé');
  k.note(flask, { x: 24, y: 80 }, 60, -8, 'Filtrat');
}

function columnPreset(k: Kit): void {
  const col = k.root('column', { x: 0, y: 0 }, { level: 0.86 });
  const tube = k.root('tube', { x: 0, y: 246 }, { level: 0.3, tint: 'pink' });
  k.stand([k.on(col, 'pince', 'clamp', 'mors', { size: 100 })], k.bottom(tube) + 8);
  k.note(col, { x: 10, y: 60 }, 60, -14, 'Éluant : …');
  k.note(col, { x: 9, y: 84 }, 60, -4, 'Sable');
  k.note(col, { x: 9, y: 150 }, 60, -8, 'Silice, m = … g');
  k.note(col, { x: 8, y: 211 }, 60, -8, 'Coton');
  k.note(tube, { x: 6, y: 72 }, 60, -8, 'Fraction n° …');
}

function tlcPreset(k: Kit): void {
  const chamber = k.root('chamber', { x: 0, y: 54 }, {});
  const plate = k.root('tlc', { x: 220, y: 0 });
  k.note(chamber, { x: 17, y: 84 }, 40, 40, 'Éluant : …');
  k.note(chamber, { x: 12, y: 40 }, 40, -40, 'Plaque de silice');
  k.note(plate, { x: 42, y: 14 }, 40, -8, 'Front du solvant');
  k.note(plate, { x: 42, y: 134 }, 40, -8, 'Ligne de dépôt');
}

function titration(k: Kit): void {
  const burette = k.root('burette', { x: 0, y: 0 }, { level: 0.92, tint: 'violet' });
  const flask = k.root('erlenmeyer', { x: 0, y: 236 }, { level: 0.35, inside: 'bar' });
  const plate = k.on(flask, 'fond', 'stirrer', 'plateau');
  k.stand([k.on(burette, 'pince', 'clamp', 'mors', { size: 100 })], k.bottom(plate));
  k.note(burette, { x: 5, y: 60 }, 60, -14, 'Solution titrante :\nC = … mol/L');
  k.note(burette, { x: 5, y: 150 }, 60, -14, 'Volume à l’équivalence :\nVéq = … mL');
  k.note(flask, { x: 24, y: 78 }, 60, -14, 'Solution titrée :\nV = … mL');
  k.note(plate, { x: 56, y: 30 }, 40, -8, 'Agitateur magnétique');
}

function voltammetry(k: Kit): void {
  const cell = k.root('cell5', { x: 0, y: 0 }, { level: 0.6, tint: 'yellow' });
  const disc = k.on(cell, 'centre', 'rotating', 'tige');
  const ref = k.on(cell, 'gauche', 'reference', 'tige');
  const pt = k.on(cell, 'droite', 'counter', 'tige');
  const gas = k.on(cell, 'gaz', 'sparger', 'tige', { flow: true, flip: true });
  const floor = k.bottom(cell);
  k.stand([k.on(cell, 'pince', 'clamp', 'mors', { size: 120 })], floor);
  const box = k.root('potentiostat', { x: 440, y: floor - 63 });
  k.note(disc, { x: 20, y: -50 }, 60, -34, 'Électrode de travail\n(carbone vitreux)');
  k.note(ref, { x: -5, y: 6 }, -40, -70, 'Référence');
  k.note(pt, { x: 3, y: 30 }, 56, -72, 'Contre-électrode\n(fil de platine)');
  k.note(cell, { x: 40, y: 62 }, 66, -6, 'Analyte, C = … mol/L\net sel de fond 0,1 mol/L');
  k.note(gas, { x: 0, y: 40 }, 66, -52, 'Diazote : barbotage avant la mesure,\npuis balayage au-dessus de la solution');
  k.note(cell, { x: -40, y: -20 }, -100, -14, 'Évent : sortie du gaz');
  k.note(box, { x: 0, y: 0 }, 10, -30, 'Potentiostat');
}

function conductimetry(k: Kit): void {
  const cell = k.root('jacketed', { x: 0, y: 0 }, { level: 0.84, inside: 'bar', flow: true });
  const probe = k.on(cell, 'droite', 'conductivity', 'tige', { flip: true });
  const temp = k.on(cell, 'gauche', 'probe', 'tige', { flip: true });
  const plate = k.on(cell, 'fond', 'stirrer', 'plateau');
  const floor = k.bottom(plate);
  const meter = k.root('conductimeter', { x: 260, y: floor - 46 });
  k.note(probe, { x: -5, y: 10 }, 60, -40, 'Cellule de\nconductimétrie');
  k.note(temp, { x: 0, y: 24 }, -60, 10, 'Température');
  k.note(meter, { x: 0, y: 0 }, 10, -30, 'Conductimètre');
}

function potentiometry(k: Kit): void {
  const beaker = k.root('jacketed', { x: 0, y: 0 }, { level: 0.68, tint: 'blue', inside: 'bar', flow: true });
  const ion = k.on(beaker, 'droite', 'selective', 'tige');
  const ref = k.on(beaker, 'gauche', 'reference', 'tige');
  const plate = k.on(beaker, 'fond', 'stirrer', 'plateau');
  const floor = k.bottom(plate);
  const meter = k.root('multimeter', { x: 340, y: floor - 92 });
  k.note(ion, { x: 5, y: 10 }, 60, -60, 'Électrode spécifique');
  k.note(ref, { x: -5, y: 44 }, -50, -10, 'Référence');
  k.note(beaker, { x: 26, y: 36 }, 60, -34, 'Étalon ou échantillon\ndans KNO₃ 0,1 mol/L');
  k.note(meter, { x: 0, y: 0 }, 14, -30, 'E = … V');
}

function phTitration(k: Kit): void {
  const burette = k.root('burette', { x: 0, y: 0 }, { level: 0.92 });
  const beaker = k.root('beaker', { x: 14, y: 250 }, { level: 0.5, inside: 'bar' });
  const plate = k.on(beaker, 'fond', 'stirrer', 'plateau');
  const probe = k.root('electrode', { x: 34, y: 205 });
  k.stand([k.on(burette, 'pince', 'clamp', 'mors', { size: 100 })], k.bottom(plate));
  const meter = k.root('phmeter', { x: 280, y: k.bottom(plate) - 46 });
  k.note(burette, { x: 5, y: 60 }, 60, -14, 'Solution titrante :\nC = … mol/L');
  k.note(probe, { x: 4, y: 20 }, 60, -24, 'Électrode de pH');
  k.note(beaker, { x: 26, y: 60 }, 56, -20, 'Solution titrée :\nV = … mL');
  k.note(meter, { x: 0, y: 0 }, 10, -30, 'pH-mètre');
}

function inertReflux(k: Kit): void {
  const flask = k.root('flask2', { x: 0, y: 0 }, { level: 0.4, tint: 'yellow', inside: 'bar' });
  const cooler = k.on(flask, 'centre', 'allihn', 'bas', { flow: true, flip: true });
  const balloon = k.on(cooler, 'haut', 'balloon', 'rodage');
  const septum = k.on(flask, 'droite', 'septum', 'rodage');
  const bath = k.on(flask, 'fond', 'bath', 'ballon', { tint: 'orange', level: 0.75 });
  const plate = k.on(bath, 'fond', 'stirrer', 'plateau');
  k.stand([k.on(cooler, 'milieu', 'clamp', 'mors', { size: 130 })], k.bottom(plate));
  k.note(balloon, { x: 22, y: -46 }, 50, -10, 'Ballon de diazote\nou d’argon');
  k.note(septum, { x: 8, y: -4 }, 60, -40, 'Septum : ajout\nà la seringue');
  k.note(cooler, { x: -20, y: 80 }, 34, -8, 'Réfrigérant');
  k.note(bath, { x: 50, y: 30 }, 60, -8, 'Bain d’huile\nθ = … °C');
}

function cold(k: Kit): void {
  const flask = k.root('flask3', { x: 0, y: 0 }, { level: 0.35, tint: 'white', inside: 'bar' });
  const drop = k.on(flask, 'centre', 'dropping', 'bas', { level: 0.7, tint: 'yellow' });
  k.on(drop, 'haut', 'septum', 'rodage');
  const balloon = k.on(flask, 'gauche', 'balloon', 'rodage', { text: 'Ar' });
  const thermo = k.on(flask, 'droite', 'thermometer', 'rodage', { size: 74 });
  const bath = k.on(flask, 'fond', 'bath', 'ballon', { level: 0.85 });
  const plate = k.on(bath, 'fond', 'stirrer', 'plateau');
  k.stand([k.on(drop, 'milieu', 'clamp', 'mors', { size: 150 })], k.bottom(plate));
  k.note(drop, { x: 18, y: 70 }, 64, -24, 'Réactif (n-BuLi, LDA…)\ngoutte à goutte');
  k.note(balloon, { x: -20, y: -54 }, -50, -34, 'Argon');
  k.note(thermo, { x: 3, y: -50 }, 40, -10, 'Température\ninterne');
  k.note(bath, { x: 50, y: 30 }, 60, -14, 'Acétone et carboglace,\n−78 °C');
}

function mechanical(k: Kit): void {
  const flask = k.root('flask3p', { x: 0, y: 0 }, { level: 0.42, tint: 'yellow' });
  // Le moteur passe au-dessus du réfrigérant.
  const motor = k.on(flask, 'centre', 'overhead', 'rodage', { size: 196 });
  const cooler = k.on(flask, 'droite', 'allihnSide', 'bas', { flow: true });
  const drop = k.on(flask, 'gauche', 'dropping', 'bas', { level: 0.7, flip: true });
  const { mantle, floor } = heat(k, flask);
  k.stand([k.on(motor, 'noix', 'clamp', 'mors', { size: 130 }), k.on(flask, 'col', 'clamp', 'mors', { size: 130 })], floor);
  k.stand([k.on(cooler, 'milieu', 'clamp', 'mors', { size: 220, flip: true })], floor);
  k.note(motor, { x: 18, y: -240 }, 60, -20, 'Agitateur mécanique');
  k.note(cooler, { x: 20, y: 96 }, 40, 14, 'Réfrigérant à boules');
  k.note(drop, { x: 18, y: 80 }, -100, -10, 'Ampoule de coulée');
  k.note(mantle, { x: 58, y: -10 }, 46, -8, 'Chauffe-ballon\nθ = … °C');
}

function hydrogenation(k: Kit): void {
  const flask = k.root('flask2', { x: 0, y: 0 }, { level: 0.4, inside: 'bar' });
  const balloon = k.on(flask, 'centre', 'balloon', 'rodage', { text: 'H₂' });
  const tap = k.on(flask, 'droite', 'vacuumTap', 'rodage');
  const plate = k.on(k.on(flask, 'fond', 'valet', 'fond'), 'pied', 'stirrer', 'plateau');
  k.stand([k.on(flask, 'col', 'clamp', 'mors', { size: 110 })], k.bottom(plate));
  k.note(balloon, { x: 22, y: -46 }, 60, -24, 'Ballon de dihydrogène');
  k.note(tap, { x: 14, y: -30 }, 50, 0, 'Purge : vide puis H₂,\ntrois fois');
  k.note(flask, { x: 22, y: 14 }, 80, 6, 'Substrat et Pd/C\ndans un alcool');
}

function soxhlet(k: Kit): void {
  const flask = k.root('flask1', { x: 0, y: 0 }, { level: 0.5, tint: 'green', inside: 'stones' });
  const body = k.on(flask, 'centre', 'soxhlet', 'bas', { tint: 'green' });
  const cooler = k.on(body, 'haut', 'allihn', 'bas', { flow: true });
  const { mantle, floor } = heat(k, flask);
  k.stand([k.on(flask, 'col', 'clamp', 'mors', { size: 110 }), k.on(cooler, 'milieu', 'clamp', 'mors', { size: 110 })], floor);
  k.note(cooler, { x: 20, y: 90 }, 60, -8, 'Réfrigérant à boules');
  k.note(body, { x: 14, y: 70 }, 64, -14, 'Cartouche contenant\nle solide à extraire');
  k.note(flask, { x: 20, y: 12 }, 80, -26, 'Solvant : …');
  k.note(mantle, { x: 58, y: -10 }, 46, 10, 'Chauffe-ballon');
}

function rotary(k: Kit): void {
  const vap = k.root('rotavap', { x: 0, y: 0 }, {});
  const pump = k.root('vacuumPump', { x: 290, y: 110 });
  // La pompe aspire par le haut du réfrigérant.
  const [a, b] = [nozzlesOf(k.get(vap))[0], nozzlesOf(k.get(pump))[0]];
  k.hose({ x: a.x, y: a.y - 9 }, { x: b.x, y: b.y - 2 });
  k.note(vap, { x: -60, y: 100 }, -60, 30, 'Bain thermostaté\nθ = … °C');
  k.note(vap, { x: 60, y: 110 }, 20, 84, 'Solvant récupéré');
  k.note(pump, { x: 0, y: -30 }, 10, -50, 'Pompe à vide\nP = … mbar');
}

function recrystallisation(k: Kit): void {
  const hot = k.root('erlenmeyer', { x: 0, y: 0 }, { level: 0.35, tint: 'yellow', inside: 'stones' });
  const plate = k.on(hot, 'fond', 'stirrer', 'plateau');
  const floor = k.bottom(plate);
  const icy = k.root('erlenmeyer', { x: 330, y: 0 }, { level: 0.35, tint: 'white' });
  const bath = k.root('crystallizer', { x: 330, y: floor - 44 }, { level: 0.7 });
  k.s = { ...k.s, pieces: k.s.pieces.map((p) => (p.id === icy ? { ...p, y: floor - 44 + 42 - 91 } : p)) };
  k.note(hot, { x: 22, y: 78 }, 60, -30, '1. Dissoudre à chaud dans\nle minimum de solvant');
  k.note(plate, { x: 56, y: 30 }, 40, 24, 'Plaque chauffante');
  k.note(icy, { x: 14, y: 40 }, 60, -30, '2. Laisser refroidir à l’air :\nles cristaux se forment');
  k.note(bath, { x: 50, y: 30 }, 40, 0, '3. Finir dans un bain de glace');
}

function hotFilter(k: Kit): void {
  const funnel = k.root('funnel', { x: 0, y: 0 }, { level: 0.6, tint: 'yellow' });
  const ring = k.on(funnel, 'anneau', 'ring', 'centre', { size: 120 });
  const flask = k.root('erlenmeyer', { x: 0, y: 24 }, { level: 0.25, tint: 'yellow' });
  const plate = k.on(flask, 'fond', 'stirrer', 'plateau');
  k.stand([ring], k.bottom(plate));
  k.note(funnel, { x: 20, y: -34 }, 60, -20, 'Solution bouillante');
  k.note(funnel, { x: 12, y: -14 }, 68, 10, 'Entonnoir préchauffé,\npapier plissé');
  k.note(plate, { x: 56, y: 26 }, 40, -14, 'Plaque chauffante :\nrien ne cristallise');
}

function celite(k: Kit): void {
  const flask = k.root('suction', { x: 0, y: 0 }, { level: 0.25, tint: 'yellow', flow: true });
  const funnel = k.on(flask, 'col', 'frit', 'tige', { level: 0.5, tint: 'white' });
  k.stand([k.on(flask, 'pince', 'clamp', 'mors', { size: 100 })], k.bottom(flask));
  k.note(funnel, { x: 20, y: -40 }, 60, -30, 'Célite tassée');
  k.note(funnel, { x: 18, y: -12 }, 62, 0, 'Verre fritté n° …');
  k.note(flask, { x: 24, y: 80 }, 60, -8, 'Filtrat');
}

function drying(k: Kit): void {
  const first = k.root('erlenmeyer', { x: 0, y: 0 }, { level: 0.4, tint: 'yellow' });
  const funnel = k.root('funnel', { x: 370, y: -26 }, { level: 0.45, tint: 'yellow' });
  const ring = k.on(funnel, 'anneau', 'ring', 'centre', { size: 110 });
  const flask = k.root('flask1', { x: 370, y: 0 }, { level: 0.35, tint: 'yellow' });
  const cork = k.on(flask, 'fond', 'valet', 'fond');
  const floor = k.bottom(cork);
  k.s = { ...k.s, pieces: k.s.pieces.map((p) => (p.id === first ? { ...p, y: floor - 91 } : p)) };
  k.stand([ring], floor);
  k.note(first, { x: 20, y: 76 }, 44, -40, 'Phase organique\net MgSO₄ anhydre');
  k.note(funnel, { x: 20, y: -34 }, 60, -10, 'Le desséchant hydraté\nreste sur le filtre');
  k.note(flask, { x: 22, y: 12 }, 60, 0, 'Ballon taré, prêt\nà évaporer');
}

function weighing(k: Kit): void {
  const scale = k.root('balance', { x: 0, y: 0 }, {});
  const boat = k.on(scale, 'plateau', 'boat', 'pied');
  const floor = k.bottom(scale);
  const flask = k.root('volumetric', { x: 260, y: floor - 114 }, { level: 0.62, tint: 'blue' });
  const wash = k.root('wash', { x: 530, y: floor - 82 });
  k.note(boat, { x: 10, y: 4 }, 40, -60, '1. Peser m = C·V·M');
  k.note(flask, { x: 0, y: 6 }, 40, -30, '2. Dissoudre, puis compléter\njusqu’au trait de jauge');
  k.note(flask, { x: 24, y: 90 }, 30, 30, 'Fiole jaugée, V = … mL');
  k.note(wash, { x: 18, y: 50 }, 40, -10, 'Eau distillée');
}

function dilution(k: Kit): void {
  const beaker = k.root('beaker', { x: 0, y: 0 }, { level: 0.6, tint: 'blue' });
  const pipette = k.root('volumetricPipette', { x: 0, y: -132 }, { tint: 'blue' });
  const pump = k.on(pipette, 'haut', 'pump', 'embout');
  const floor = k.bottom(beaker);
  const flask = k.root('volumetric', { x: 250, y: floor - 114 }, { tint: 'blue', level: 0.62 });
  k.note(pump, { x: 14, y: -50 }, 40, -8, 'Poire à pipeter');
  k.note(pipette, { x: 8, y: 80 }, 50, -14, 'Pipette jaugée\nV₀ = … mL');
  k.note(beaker, { x: 26, y: 60 }, 40, 30, 'Solution mère, C₀');
  k.note(flask, { x: 24, y: 90 }, 40, -20, 'Solution fille\nC = C₀·V₀/V');
}

function standards(k: Kit): void {
  const levels = [0, 1, 2, 3, 4];
  const flasks = levels.map((i) => k.root('volumetric', { x: i * 78, y: 0 }, { level: 0.62, tint: 'blue', strength: i / 4 }));
  const floor = k.bottom(flasks[0]);
  const cell = k.root('cuvette', { x: 470, y: floor - 46 }, { tint: 'blue', strength: 0.6 });
  const device = k.root('spectro', { x: 700, y: floor - 72 });
  k.note(flasks[0], { x: 0, y: 40 }, 20, -80, 'Gamme d’étalonnage : du blanc à la solution la plus concentrée');
  k.note(cell, { x: 0, y: 6 }, 6, -44, 'Cuve, ℓ = 1 cm');
  k.note(device, { x: 0, y: 4 }, 20, -50, 'A = ε·ℓ·C\nλ = … nm');
}

function bunsenPreset(k: Kit): void {
  const tripod = k.root('tripod', { x: 0, y: 0 });
  const beaker = k.on(tripod, 'plateau', 'beaker', 'fond', { level: 0.6, inside: 'stones' });
  const floor = k.bottom(tripod);
  const flame = k.root('bunsen', { x: 0, y: floor - 68 });
  k.note(beaker, { x: 26, y: 50 }, 60, -20, 'Solution aqueuse\n(jamais un solvant inflammable)');
  k.note(tripod, { x: 40, y: 0 }, 50, 20, 'Toile métallique');
  k.note(flame, { x: 6, y: 20 }, 80, 0, 'Bec Bunsen');
}

function calorimeter(k: Kit): void {
  const jar = k.root('dewar', { x: 0, y: 0 }, { level: 0.6 });
  const lid = k.on(jar, 'col', 'lid', 'bord');
  const probe = k.on(lid, 'droite', 'probe', 'tige haute');
  const bar = k.root('stirbar', { x: 0, y: 84 });
  const plate = k.on(jar, 'pied', 'stirrer', 'plateau');
  k.note(probe, { x: 2, y: 12 }, 60, -14, 'Sonde : θ = f(t)');
  k.note(lid, { x: 38, y: -4 }, 56, 4, 'Couvercle : il limite\nles pertes de chaleur');
  k.note(jar, { x: 34, y: 56 }, 60, -2, 'Vase Dewar :\nC = … J/K');
  k.note(bar, { x: 8, y: -3 }, 90, 16, 'Barreau aimanté');
  k.note(plate, { x: 56, y: 30 }, 40, 10, 'Agitateur');
}

function developTlc(k: Kit): void {
  const plate = k.root('tlc', { x: 0, y: 0 });
  const lamp = k.root('uv', { x: 220, y: 124 });
  const dip = k.root('beaker', { x: 400, y: 73 }, { level: 0.35, tint: 'violet' });
  k.note(plate, { x: 42, y: 60 }, 30, -40, 'Taches : Rf = d/D');
  k.note(lamp, { x: 0, y: 2 }, -30, -40, '1. Lampe UV');
  k.note(dip, { x: 10, y: 60 }, 40, -60, '2. Révélateur :\nKMnO₄, vanilline…');
}

function quench(k: Kit): void {
  const flask = k.root('erlenmeyer', { x: 0, y: 0 }, { level: 0.35, inside: 'bar' });
  const bath = k.root('crystallizer', { x: 0, y: 49 }, { level: 0.75 });
  const floor = k.bottom(bath);
  const plate = k.root('stirrer', { x: 0, y: floor });
  const drop = k.root('dropping', { x: 0, y: -196 }, { level: 0.6, tint: 'yellow' });
  k.stand([k.on(drop, 'milieu', 'clamp', 'mors', { size: 110 })], k.bottom(plate));
  k.note(drop, { x: 18, y: 70 }, 60, -14, 'Mélange réactionnel,\nversé lentement');
  k.note(flask, { x: 16, y: 40 }, 70, -30, 'Eau glacée\nou NH₄Cl saturé');
  k.note(bath, { x: 52, y: 30 }, 50, -8, 'Bain de glace');
}

export const PRESET_KINDS = ['Synthèse', 'Distillation et extraction', 'Filtration et purification', 'Chromatographie', 'Dosages et mesures', 'Solutions'] as const;
export interface Preset { readonly name: string; readonly kind: (typeof PRESET_KINDS)[number]; /** Autres mots qui y mènent. */ readonly words: string; readonly build: (tr: Tr) => Scheme }
const preset = (kind: Preset['kind'], name: string, run: (k: Kit) => void, words = ''): Preset => ({ name, kind, words, build: (tr) => { const k = new Kit(tr); run(k); return k.s; } });
export const PRESETS: readonly Preset[] = [
  preset('Synthèse', 'Chauffage à reflux', reflux, 'reflux heating'),
  preset('Synthèse', 'Reflux avec ampoule de coulée', addition, 'addition goutte à goutte dropwise'),
  preset('Synthèse', 'Reflux en milieu anhydre', dry, 'grignard organomagnésien CaCl2 sec dry'),
  preset('Synthèse', 'Reflux sous atmosphère inerte', inertReflux, 'azote argon N2 schlenk suzuki couplage nitrogen'),
  preset('Synthèse', 'Addition à −78 °C', cold, 'basse température BuLi LDA carboglace acétone low temperature dry ice'),
  preset('Synthèse', 'Agitation mécanique', mechanical, 'visqueux grande échelle overhead reflux'),
  preset('Synthèse', 'Hydrogénation sous ballon', hydrogenation, 'H2 Pd/C dihydrogène réduction'),
  preset('Synthèse', 'Dean-Stark', deanStark, 'estérification acétal eau azéotrope water'),
  preset('Synthèse', 'Hydrolyse sur bain de glace', quench, 'quench arrêt traitement NH4Cl workup'),
  preset('Synthèse', 'Chauffage au bec Bunsen', bunsenPreset, 'trépied flamme tripod flame'),
  preset('Distillation et extraction', 'Distillation simple', (k) => distil(k, false), 'distiller'),
  preset('Distillation et extraction', 'Distillation fractionnée', (k) => distil(k, true), 'vigreux colonne'),
  preset('Distillation et extraction', 'Distillation sous pression réduite', (k) => distil(k, false, 'bleed'), 'vide vacuum capillaire claisen'),
  preset('Distillation et extraction', 'Distillation sous pression réduite, avec agitation', (k) => distil(k, false, 'vacuum'), 'vide vacuum magnétique barreau stirring'),
  preset('Distillation et extraction', 'Distillation sous pression réduite, plusieurs fractions', (k) => distil(k, false, 'vacuum', true), 'vide vacuum allonge trois ballons cow recettes fractions'),
  preset('Distillation et extraction', 'Hydrodistillation', (k) => distil(k, false, 'steam'), 'huile essentielle vapeur lavande limonène eugénol essential oil steam'),
  preset('Distillation et extraction', 'Évaporateur rotatif', rotary, 'rotavap évaporation solvant concentrer'),
  preset('Distillation et extraction', 'Extraction liquide-liquide', extraction, 'ampoule à décanter lavage phase'),
  preset('Distillation et extraction', 'Extraction au Soxhlet', soxhlet, 'solide liquide cartouche'),
  preset('Filtration et purification', 'Filtration sous vide', vacuum, 'büchner'),
  preset('Filtration et purification', 'Filtration par gravité', gravity, 'plissé'),
  preset('Filtration et purification', 'Filtration à chaud', hotFilter, 'impuretés insolubles recristallisation'),
  preset('Filtration et purification', 'Filtration sur célite', celite, 'fritté Pd/C catalyseur frit'),
  preset('Filtration et purification', 'Recristallisation', recrystallisation, 'cristaux purifier'),
  preset('Filtration et purification', 'Séchage sur MgSO₄', drying, 'desséchant Na2SO4 phase organique MgSO4'),
  preset('Chromatographie', 'Chromatographie sur colonne', columnPreset, 'silice flash'),
  preset('Chromatographie', 'Chromatographie sur couche mince', tlcPreset, 'CCM TLC'),
  preset('Chromatographie', 'Révélation d’une plaque CCM', developTlc, 'UV KMnO4 vanilline TLC stain'),
  preset('Dosages et mesures', 'Titrage', titration, 'dosage colorimétrique burette équivalence'),
  preset('Dosages et mesures', 'Titrage pH-métrique', phTitration, 'dosage acide base'),
  preset('Dosages et mesures', 'Suivi par conductimétrie, thermostaté', conductimetry, 'cinétique conductivité'),
  preset('Dosages et mesures', 'Potentiométrie avec électrode spécifique', potentiometry, 'nernst ion'),
  preset('Dosages et mesures', 'Voltampérométrie à trois électrodes', voltammetry, 'électrochimie levich disque tournant'),
  preset('Dosages et mesures', 'Dosage par étalonnage UV-visible', standards, 'beer lambert spectrophotométrie absorbance gamme'),
  preset('Dosages et mesures', 'Calorimétrie', calorimeter, 'enthalpie dewar chaleur'),
  preset('Solutions', 'Préparer une solution par dissolution', weighing, 'peser fiole jaugée'),
  preset('Solutions', 'Diluer une solution', dilution, 'pipette jaugée solution fille mère'),
];
