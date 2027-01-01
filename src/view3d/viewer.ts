// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AmbientLight, BackSide, BufferAttribute, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Quaternion, Ray, Scene, SphereGeometry, type Texture, Vector2, Vector3,
  WebGLRenderer,
} from 'three';
import type { Model3D } from '../worker/protocol';

export type Style3D = 'balls' | 'sticks' | 'space';

const COLOR: Readonly<Record<string, number>> = {
  H: 0xf2f5f5, C: 0x46525a, N: 0x3565dd, O: 0xd9352c, F: 0x4fb573, Cl: 0x3aa655, Br: 0x9c4a2f, I: 0x7b3fb0,
  S: 0xe2b71f, P: 0xe07b24, B: 0xe0a39a, Si: 0xc9ab7c, Na: 0x8f6bd6, K: 0x7a51c4, Li: 0xa77be0, Mg: 0x5f9e3f,
  Fe: 0xc2622d, Co: 0xd97f94, Ni: 0x5fb85f, Cu: 0xbf7a3a, Zn: 0x7f86ad, Pt: 0xb9bcc6, Pd: 0x4f7f8c, Ag: 0xb8bfc4, Au: 0xd9b23a,
};
const COVALENT: Readonly<Record<string, number>> = { H: 0.31, C: 0.76, N: 0.71, O: 0.66, F: 0.57, P: 1.07, S: 1.05, Cl: 1.02, Br: 1.2, I: 1.39 };
const VDW: Readonly<Record<string, number>> = { H: 1.1, C: 1.7, N: 1.55, O: 1.52, F: 1.47, P: 1.8, S: 1.8, Cl: 1.75, Br: 1.85, I: 1.98 };

export interface Tag3D {
  readonly atom: number; readonly text: string; readonly cls: string;
  /** Autre bout de la liaison au milieu de laquelle l'étiquette se place. */
  readonly mid?: number;
  /** Atome dont l'étiquette s'écarte. */
  readonly from?: number;
}
interface Vec { readonly x: number; readonly y: number; readonly z: number }
/** Repères ajoutés autour de la molécule : axes, plans, centre, orbitale, lettres. */
export interface Decor {
  readonly axes?: ReadonlyArray<{ readonly dir: Vec; readonly color: string; readonly thin?: boolean }>;
  readonly planes?: ReadonlyArray<{ readonly normal: Vec; readonly color: string; /** Plan du repère : bien plus transparent qu'un plan de symétrie. */ readonly faint?: boolean }>;
  readonly center?: string;
  /** Segments, comme les arêtes d'un polyèdre. */
  readonly lines?: ReadonlyArray<{ readonly a: Vec; readonly b: Vec; readonly color: string; readonly width: number }>;
  readonly labels?: ReadonlyArray<{ readonly at: Vec; readonly text: string }>;
  /** Partie angulaire d'une orbitale, dessinée en surface ; `matrix` la transforme (lignes d'une 3 × 3). */
  readonly orbital?: { readonly key: string; readonly value: (dir: Vec) => number; readonly size: number; readonly colors: readonly [string, string]; readonly matrix: readonly [Vec, Vec, Vec] };
  /** Taille du décor, en ångströms. */
  readonly size: number;
}
export interface Sight {
  /** Centre et substituants a, b, c, d (indices du modèle 3D ; -1 pour un doublet). */
  readonly center: number;
  readonly order: readonly number[];
  /** Autre bout d'un axe chiral : on regarde alors le long de l'axe. */
  readonly far?: number;
}
export interface ViewerOptions {
  readonly onPick: (atom: number | null) => void;
  readonly onHover: (atom: number | null) => void;
  /** Vrai pour un appui qui déplace la molécule au lieu de la tourner. */
  readonly grabs: (e: PointerEvent) => boolean;
}

const UP = new Vector3(0, 1, 0);

/** Oriente la molécule de face : sa plus grande étendue à l'horizontale, la plus petite vers l'observateur. */
function bestView(model: Model3D): Quaternion {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const a of model.atoms) {
    const p = [a.x, a.y, a.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += p[i] * p[j];
  }
  // Diagonalisation de Jacobi de la matrice d'inertie, 3 × 3 et symétrique.
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 24; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(m[p][q]) < 1e-9) continue;
      const t = 0.5 * Math.atan2(2 * m[p][q], m[q][q] - m[p][p]);
      const [c, s] = [Math.cos(t), Math.sin(t)];
      for (let k = 0; k < 3; k++) [m[k][p], m[k][q]] = [c * m[k][p] - s * m[k][q], s * m[k][p] + c * m[k][q]];
      for (let k = 0; k < 3; k++) [m[p][k], m[q][k]] = [c * m[p][k] - s * m[q][k], s * m[p][k] + c * m[q][k]];
      for (let k = 0; k < 3; k++) [v[k][p], v[k][q]] = [c * v[k][p] - s * v[k][q], s * v[k][p] + c * v[k][q]];
    }
  }
  const order = [0, 1, 2].sort((a, b) => m[b][b] - m[a][a]);
  const [x, y] = order.map((k) => new Vector3(v[0][k], v[1][k], v[2][k]));
  const z = new Vector3().crossVectors(x, y).normalize();
  // La matrice de passage envoie les axes propres sur x, y, z ; une légère inclinaison donne du relief.
  const face = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y.crossVectors(z, x), z).transpose());
  return new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.35).multiply(face);
}

/** Étiquette posée sur la 3D, placée hors du cadre jusqu'au prochain dessin. */
function label(text: string, cls: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.textContent = text;
  s.className = cls;
  s.style.transform = 'translate(-999px, 0)';
  return s;
}

/**
 * Moteur de rendu, avec son éclairage et ses formes de base. Le créer et compiler ses programmes coûte cher :
 * une vue qui se ferme le rend, la suivante le reprend.
 */
class Engine {
  private static readonly idle: Engine[] = [];
  static take(): Engine { return Engine.idle.pop() ?? new Engine(); }
  readonly renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  readonly ball = new SphereGeometry(1, 40, 28);
  readonly rod = new CylinderGeometry(1, 1, 1, 18, 1, true);
  readonly glow = new SphereGeometry(1, 28, 18);
  readonly matter = new MeshStandardMaterial({ roughness: 0.3, metalness: 0 });
  environment!: Texture;
  /** Appelé quand le système a repris puis rendu la carte graphique, comme au retour d'une application mise de côté. */
  onRestored: () => void = () => {};

  private constructor() {
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.light();
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { this.light(); this.onRestored(); });
  }

  /** Reflets d'une pièce éclairée, calculés une seule fois : ils donnent du volume aux boules. */
  private light(): void {
    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
  }

  release(): void {
    this.onRestored = () => {};
    this.renderer.domElement.remove();
    // Un navigateur limite le nombre de cartes ouvertes : on n'en garde que deux de côté.
    if (Engine.idle.length < 2 && !this.renderer.getContext().isContextLost()) { Engine.idle.push(this); return; }
    for (const x of [this.ball, this.rod, this.glow, this.matter, this.environment]) x.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Vue 3D dessinée à la demande : aucune boucle ne tourne quand rien ne bouge. */
export class Viewer {
  private readonly engine = Engine.take();
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(32, 1, 0.1, 500);
  private readonly pivot = new Group();
  private readonly overlay: HTMLDivElement;
  private readonly arrow: SVGSVGElement;
  private readonly observer: ResizeObserver;
  private atoms: InstancedMesh | null = null;
  private rods: InstancedMesh | null = null;
  private halo: Group = new Group();
  private readonly decor = new Group();
  private orbital: { key: string; mesh: Mesh } | null = null;
  private decorLabels: { at: Vector3; node: HTMLSpanElement }[] = [];
  private visible: number[] = [];
  private model: Model3D | null = null;
  private style: Style3D = 'balls';
  private dark = false;
  private hydrogens = true;
  private marked: ReadonlySet<number> = new Set();
  private tags: readonly Tag3D[] = [];
  private tagNodes: HTMLSpanElement[] = [];
  private sight: Sight | null = null;
  private radius = 5;
  private distance = 20;
  private frame = 0;
  private gone = false;
  private animation: { from: Quaternion; to: Quaternion; t0: number; /** Zoom au départ et à l'arrivée, quand il change aussi. */ near?: readonly [number, number]; /** Décalage de départ, ramené à zéro. */ shift?: { x: number; y: number } } | null = null;
  /** Orientation à l'ouverture, retrouvée par « Recentrer ». */
  private readonly home = new Quaternion();
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private travelled = 0;
  private spread = 0;
  /** Milieu des deux doigts. */
  private middle = { x: 0, y: 0 };
  /** Déplacement de l'image, en pixels ; la molécule garde sa forme et tourne toujours autour d'elle-même. */
  private readonly shift = { x: 0, y: 0 };
  /** Hauteur prise en haut et en bas par des boutons : la molécule se cadre entre les deux. */
  private readonly edge = { top: 0, bottom: 0 };
  /** Le geste en cours déplace au lieu de tourner. */
  private dragging = false;

  constructor(private readonly host: HTMLElement, private readonly options: ViewerOptions) {
    this.renderer = this.engine.renderer;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    host.append(this.renderer.domElement);
    this.scene.environment = this.engine.environment;
    this.scene.environmentIntensity = 0.55;
    this.engine.onRestored = () => { this.scene.environment = this.engine.environment; this.invalidate(); };
    this.arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arrow.classList.add('sense');
    this.overlay = document.createElement('div');
    this.overlay.className = 'tags3d';
    host.append(this.arrow, this.overlay);
    const key = new DirectionalLight(0xffffff, 1.9);
    key.position.set(-4, 6, 8);
    const rim = new DirectionalLight(0xcfe3ff, 0.8);
    rim.position.set(6, -3, -4);
    this.camera.add(key, rim);
    this.scene.add(this.camera, new AmbientLight(0xffffff, 0.25), new HemisphereLight(0xffffff, 0x8fa3ab, 0.8), this.pivot);
    this.pivot.add(this.halo, this.decor);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    const c = this.renderer.domElement;
    c.addEventListener('pointerdown', this.down);
    c.addEventListener('pointermove', this.moved);
    c.addEventListener('pointerup', this.up);
    c.addEventListener('pointercancel', this.up);
    c.addEventListener('pointerleave', this.left);
    c.addEventListener('wheel', this.wheel, { passive: false });
  }

  dispose(): void {
    this.gone = true;
    this.observer.disconnect();
    this.setDecor(null);
    this.clear();
    cancelAnimationFrame(this.frame);
    const c = this.renderer.domElement;
    c.removeEventListener('pointerdown', this.down);
    c.removeEventListener('pointermove', this.moved);
    c.removeEventListener('pointerup', this.up);
    c.removeEventListener('pointercancel', this.up);
    c.removeEventListener('pointerleave', this.left);
    c.removeEventListener('wheel', this.wheel);
    this.engine.release();
    this.overlay.remove();
    this.arrow.remove();
  }

  setModel(model: Model3D | null): void {
    if (model === this.model) return;
    this.model = model;
    this.sight = null;
    this.build();
    if (!model) return;
    this.radius = Math.max(2, ...model.atoms.map((a) => Math.hypot(a.x, a.y, a.z) + 0.9));
    this.animation = null;
    this.shift.x = this.shift.y = 0;
    this.pivot.quaternion.copy(this.home.copy(bestView(model)));
    this.fit();
  }

  /** Remplace les positions des atomes sans changer ni l'orientation ni le zoom : pour une rotation interne. */
  moveModel(model: Model3D, keepFrame = false): void {
    const changed = model.atoms.length !== this.model?.atoms.length;
    this.model = model;
    this.build();
    if (keepFrame) return;
    // Pendant une rotation, la vue ne recule que si la molécule sort du cadre ; quand un groupe change, elle se recadre.
    const radius = Math.max(2, ...model.atoms.map((a) => Math.hypot(a.x, a.y, a.z) + 0.9));
    if (changed || radius > this.radius * 1.04) { this.radius = radius; this.fit(); }
  }

  /** Tourne la vue pour que `right` pointe vers la droite et `up` vers le haut (vecteurs du modèle, perpendiculaires). */
  orient(right: { x: number; y: number; z: number }, up: { x: number; y: number; z: number }, animate = true): void {
    const x = new Vector3(right.x, right.y, right.z).normalize();
    const y = new Vector3(up.x, up.y, up.z);
    y.addScaledVector(x, -y.dot(x)).normalize();
    const to = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)).transpose());
    this.forgetSight();
    if (animate) this.turnTo(to);
    else { this.pivot.quaternion.copy(this.home.copy(to)); this.invalidate(); }
  }

  /** Rend la vue de l'ouverture, zoom et position compris. La flèche de lecture R/S n'y a plus de sens : elle s'efface. */
  recentre(): void {
    this.forgetSight();
    this.turnTo(this.home.clone(), [this.distance, this.whole()], { ...this.shift });
  }

  /** Zoom des boutons : au-dessus de 1, on s'éloigne. */
  zoomBy(f: number): void {
    if (this.animation?.near) this.animation = null;
    this.zoom(f);
  }

  setAppearance(style: Style3D, hydrogens: boolean, dark: boolean): void {
    if (style === this.style && hydrogens === this.hydrogens && dark === this.dark) return;
    this.dark = dark;
    this.style = style;
    this.hydrogens = hydrogens;
    this.build();
  }

  setMarks(marked: ReadonlySet<number>, tags: readonly Tag3D[]): void {
    this.marked = marked;
    // Pendant une animation, les mêmes étiquettes sont gardées : sans cela elles clignoteraient à chaque image.
    const same = tags.length === this.tags.length && tags.every((t, i) => t.text === this.tags[i].text && t.cls === this.tags[i].cls);
    this.tags = tags;
    if (!same) {
      this.tagNodes = tags.map((t) => label(t.text, t.cls));
      this.overlay.replaceChildren(...this.tagNodes, ...this.decorLabels.map((l) => l.node));
    }
    this.buildHalo();
    this.invalidate();
  }

  setDecor(d: Decor | null): void {
    for (const o of [...this.decor.children] as Mesh[]) {
      if (o === this.orbital?.mesh && d?.orbital?.key === this.orbital.key) continue;
      o.geometry.dispose();
      (o.material as MeshBasicMaterial).dispose();
      this.decor.remove(o);
    }
    if (d?.orbital?.key !== this.orbital?.key) this.orbital = null;
    const flat = (color: string, opacity: number) => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: DoubleSide, depthWrite: opacity === 1, toneMapped: false });
    const size = d?.size ?? 1;
    for (const a of d?.axes ?? []) {
      const rod = new Mesh(new CylinderGeometry(1, 1, 1, 12, 1), flat(a.color, 1));
      const v = new Vector3(a.dir.x, a.dir.y, a.dir.z).normalize().multiplyScalar(size);
      rod.applyMatrix4(this.rod(v.clone().negate(), v, a.thin ? 0.012 : 0.035));
      this.decor.add(rod);
    }
    for (const l of d?.lines ?? []) {
      const rod = new Mesh(new CylinderGeometry(1, 1, 1, 10, 1), flat(l.color, 1));
      rod.applyMatrix4(this.rod(new Vector3(l.a.x, l.a.y, l.a.z), new Vector3(l.b.x, l.b.y, l.b.z), l.width));
      this.decor.add(rod);
    }
    for (const p of d?.planes ?? []) {
      const disc = new Mesh(new CircleGeometry(size * 0.96, 64), flat(p.color, p.faint ? 0.13 : 0.24));
      disc.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(p.normal.x, p.normal.y, p.normal.z).normalize());
      this.decor.add(disc);
    }
    if (d?.center) this.decor.add(new Mesh(new SphereGeometry(0.16, 24, 16), flat(d.center, 1)));
    if (d?.orbital) {
      const { orbital: o } = d;
      if (!this.orbital) { this.orbital = { key: o.key, mesh: this.orbitalMesh(o) }; this.decor.add(this.orbital.mesh); }
      const [r0, r1, r2] = o.matrix;
      const { mesh } = this.orbital;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.set(r0.x, r0.y, r0.z, 0, r1.x, r1.y, r1.z, 0, r2.x, r2.y, r2.z, 0, 0, 0, 0, 1);
    }
    const labels = d?.labels ?? [];
    if (labels.length === this.decorLabels.length && labels.every((l, i) => l.text === this.decorLabels[i].node.textContent)) labels.forEach((l, i) => this.decorLabels[i].at.set(l.at.x, l.at.y, l.at.z));
    else {
      this.decorLabels = labels.map((l) => ({ at: new Vector3(l.at.x, l.at.y, l.at.z), node: label(l.text, 'axis-name') }));
      this.overlay.replaceChildren(...this.tagNodes, ...this.decorLabels.map((l) => l.node));
    }
    this.invalidate();
  }

  /** Surface |f(direction)|, colorée selon le signe de f. */
  private orbitalMesh(o: NonNullable<Decor['orbital']>): Mesh {
    const g = new SphereGeometry(1, 112, 72);
    const p = g.getAttribute('position') as BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const [plus, minus] = o.colors.map((c) => new Color(c));
    for (let i = 0; i < p.count; i++) {
      const v = { x: p.getX(i), y: p.getY(i), z: p.getZ(i) };
      const f = o.value(v);
      const r = Math.max(0.001, Math.abs(f)) * o.size;
      p.setXYZ(i, v.x * r, v.y * r, v.z * r);
      (f >= 0 ? plus : minus).toArray(colors, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: DoubleSide, transparent: true, opacity: 0.9 }));
  }

  /** Demande un cadrage pour un contenu de cette taille, même sans atome. */
  frameFor(radius: number): void {
    this.radius = radius;
    this.fit();
  }

  /** Laisse la place des boutons posés sur la vue. */
  reserve(top: number, bottom: number): void {
    if (this.edge.top === top && this.edge.bottom === bottom) return;
    Object.assign(this.edge, { top, bottom });
    this.fit();
  }

  /** Distance d'où l'on voit tout. */
  private whole(): number {
    const h = this.host.clientHeight || 1;
    const free = Math.max(0.4, 1 - (this.edge.top + this.edge.bottom) / h);
    return ((this.radius * 0.98) / Math.sin((this.camera.fov * Math.PI) / 360)) * Math.max(1 / free, 1 / this.camera.aspect);
  }

  fit(): void {
    this.distance = this.whole();
    this.invalidate();
  }

  /** Oriente la molécule pour regarder le centre à l'opposé du groupe d. */
  lookAway(sight: Sight): void {
    const { model } = this;
    if (!model) return;
    this.sight = sight;
    this.clearSense();
    const at = (i: number) => new Vector3(model.atoms[i].x, model.atoms[i].y, model.atoms[i].z);
    const c = at(sight.center);
    const [a, , , d] = sight.order;
    const away = sight.far !== undefined ? at(sight.far).sub(c) : d >= 0
      ? at(d).sub(c)
      : sight.order.slice(0, 3).reduce((v, i) => v.sub(at(i).sub(c)), new Vector3());
    const turn = new Quaternion().setFromUnitVectors(away.normalize(), new Vector3(0, 0, -1));
    // Le groupe a est placé en haut pour que la lecture parte toujours du même endroit.
    const top = at(a).sub(c).applyQuaternion(turn);
    const roll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2 - Math.atan2(top.y, top.x));
    this.turnTo(roll.multiply(turn));
  }

  /** Efface la flèche de rotation. */
  forgetSight(): void {
    this.sight = null;
    this.clearSense();
  }

  private turnTo(to: Quaternion, near?: readonly [number, number], shift?: { x: number; y: number }): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.pivot.quaternion.copy(to);
      if (near) this.distance = near[1];
      if (shift) this.shift.x = this.shift.y = 0;
      this.invalidate();
      return;
    }
    this.animation = { from: this.pivot.quaternion.clone(), to, t0: performance.now(), ...(near ? { near } : {}), ...(shift ? { shift } : {}) };
    this.invalidate();
  }

  // -------------------------------------------------------------- construction

  private clear(): void {
    for (const o of [this.atoms, this.rods]) if (o) { this.pivot.remove(o); o.dispose(); }
    this.atoms = this.rods = null;
    this.clearHalo();
  }

  private clearHalo(): void {
    for (const o of [...this.halo.children] as Mesh[]) {
      (o.material as MeshBasicMaterial).dispose();
      this.halo.remove(o);
    }
  }

  /** Une série de formes identiques. Pendant une rotation, leur nombre ne change pas : la même série est repositionnée. */
  private series(old: InstancedMesh | null, geometry: SphereGeometry | CylinderGeometry, count: number): InstancedMesh {
    if (old?.count === count) return old;
    if (old) { this.pivot.remove(old); old.dispose(); }
    const next = new InstancedMesh(geometry, this.engine.matter, count);
    // Les bornes ne servent qu'à écarter ce qui sort du champ ; la molécule y est toujours.
    next.frustumCulled = false;
    this.pivot.add(next);
    return next;
  }

  /** Sur fond sombre, le carbone s'éclaircit pour rester visible. */
  private color(el: string): number {
    return el === 'C' && this.dark ? 0x72818a : (COLOR[el] ?? 0xb58ad0);
  }

  private size(el: string): number {
    if (this.style === 'space') return VDW[el] ?? 2;
    if (this.style === 'sticks') return 0.16;
    return el === 'H' ? 0.24 : 0.16 + 0.3 * (COVALENT[el] ?? 1.35);
  }

  private build(): void {
    const { model } = this;
    if (!model) {
      this.clear();
      this.setMarks(new Set(), []);
      this.invalidate();
      return;
    }
    // Un hydrogène dessiné explicitement reste visible même quand les autres sont masqués.
    this.visible = model.atoms.flatMap((a, i) => (this.hydrogens || a.el !== 'H' || a.id !== null ? [i] : []));
    const shown = new Set(this.visible);
    const balls = (this.atoms = this.series(this.atoms, this.engine.ball, this.visible.length));
    const m = new Matrix4();
    const tint = new Color();
    this.visible.forEach((i, k) => {
      const a = model.atoms[i];
      const r = this.reach(i);
      balls.setMatrixAt(k, m.makeScale(r, r, r).setPosition(a.x, a.y, a.z));
      balls.setColorAt(k, tint.setHex(a.tint ?? this.color(a.el)));
    });
    const parts: { m: Matrix4; color: number }[] = [];
    if (this.style !== 'space') {
      for (const b of model.bonds) {
        if (!shown.has(b.a) || !shown.has(b.b)) continue;
        const p = this.position(b.a);
        const q = this.position(b.b);
        const r = b.order === 1 ? (this.style === 'sticks' ? 0.16 : 0.11) : b.order === 2 ? 0.075 : 0.06;
        const side = b.order === 1 ? new Vector3() : this.sideways(b.a, b.b);
        for (const s of b.order === 1 ? [0] : b.order === 2 ? [-0.13, 0.13] : [-0.19, 0, 0.19]) {
          const o = side.clone().multiplyScalar(s);
          const mid = p.clone().add(q).multiplyScalar(0.5);
          parts.push({ m: this.rod(p.clone().add(o), mid.clone().add(o), r), color: model.atoms[b.a].tint ?? this.color(model.atoms[b.a].el) });
          parts.push({ m: this.rod(mid.clone().add(o), q.clone().add(o), r), color: model.atoms[b.b].tint ?? this.color(model.atoms[b.b].el) });
        }
      }
    }
    const rods = (this.rods = this.series(this.rods, this.engine.rod, parts.length));
    parts.forEach((x, k) => {
      rods.setMatrixAt(k, x.m);
      rods.setColorAt(k, tint.setHex(x.color));
    });
    for (const o of [balls, rods]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    this.buildHalo();
    this.invalidate();
  }

  private reach(i: number): number {
    const a = this.model!.atoms[i];
    return a.r ?? this.size(a.el);
  }

  private position(i: number): Vector3 {
    const a = this.model!.atoms[i];
    return new Vector3(a.x, a.y, a.z);
  }

  private rod(p: Vector3, q: Vector3, r: number): Matrix4 {
    const d = q.clone().sub(p);
    const l = d.length() || 1e-6;
    return new Matrix4().compose(
      p.clone().add(q).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), new Vector3(r, l, r),
    );
  }

  /** Direction d'écartement d'une liaison multiple, dans le plan des voisins. */
  private sideways(a: number, b: number): Vector3 {
    const axis = this.position(b).sub(this.position(a)).normalize();
    for (const [end, other] of [[a, b], [b, a]]) {
      for (const k of this.model!.bonds) {
        const n = k.a === end ? k.b : k.b === end ? k.a : -1;
        if (n < 0 || n === other) continue;
        const v = this.position(n).sub(this.position(end));
        v.addScaledVector(axis, -v.dot(axis));
        if (v.length() > 0.2) return v.normalize();
      }
    }
    return new Vector3(Math.abs(axis.x) > 0.8 ? 0 : 1, Math.abs(axis.x) > 0.8 ? 1 : 0, 0).cross(axis).normalize();
  }

  private buildHalo(): void {
    this.clearHalo();
    if (!this.model) return;
    const color = getComputedStyle(this.host).getPropertyValue('--halo').trim() || '#1c4fa0';
    for (const i of this.marked) {
      if (!this.visible.includes(i)) continue;
      const a = this.model.atoms[i];
      const h = new Mesh(this.engine.glow, new MeshBasicMaterial({ color, side: BackSide }));
      h.scale.setScalar(this.size(a.el) + 0.1);
      h.position.set(a.x, a.y, a.z);
      this.halo.add(h);
    }
  }

  // -------------------------------------------------------------- rendu

  invalidate(): void {
    if (this.gone) return;
    if (!this.frame) this.frame = requestAnimationFrame(this.render);
  }

  private readonly render = (now: number): void => {
    this.frame = 0;
    if (this.animation) {
      const t = Math.min(1, (now - this.animation.t0) / 650);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      this.pivot.quaternion.slerpQuaternions(this.animation.from, this.animation.to, Math.max(0, e));
      if (this.animation.near) this.distance = this.animation.near[0] + (this.animation.near[1] - this.animation.near[0]) * Math.max(0, e);
      if (this.animation.shift) { this.shift.x = this.animation.shift.x * (1 - Math.max(0, e)); this.shift.y = this.animation.shift.y * (1 - Math.max(0, e)); }
      if (t >= 1) this.animation = null;
      else this.invalidate();
    }
    this.camera.position.z = this.distance;
    this.camera.updateMatrixWorld();
    this.pivot.updateMatrixWorld();
    this.place();
    this.renderer.render(this.scene, this.camera);
    this.placeTags();
    this.drawSense();
  };

  /** Décale l'image, en gardant toujours un morceau de la molécule dans le cadre. */
  private place(): void {
    const { shift, camera } = this;
    const { clientWidth: w, clientHeight: h } = this.host;
    if (camera.view?.enabled) camera.clearViewOffset();
    const rise = (this.edge.top - this.edge.bottom) / 2;
    if ((!shift.x && !shift.y && !rise) || !w || !h) return;
    const scale = h / (2 * Math.tan((camera.fov * Math.PI) / 360) * this.distance);
    const spots = this.visible.length ? this.visible.map((i) => ({ ...this.project(i), r: this.reach(i) * scale })) : [{ x: w / 2, y: h / 2, r: this.radius * 0.4 * scale }];
    const margin = 14;
    const seen = () => spots.some((p) => p.x + shift.x + p.r > margin && p.x + shift.x - p.r < w - margin && p.y + rise + shift.y + p.r > margin && p.y + rise + shift.y - p.r < h - margin);
    for (let i = 0; i < 80 && (shift.x || shift.y) && !seen(); i++) { shift.x *= 0.95; shift.y *= 0.95; }
    camera.setViewOffset(w, h, -shift.x, -shift.y - rise, w, h);
  }

  private project(i: number): { x: number; y: number; z: number } {
    const v = this.position(i).applyMatrix4(this.pivot.matrixWorld);
    const { z } = v;
    v.project(this.camera);
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight, z };
  }

  private placeTags(): void {
    for (const l of this.decorLabels) {
      const v = l.at.clone().applyMatrix4(this.pivot.matrixWorld).project(this.camera);
      l.node.style.transform = `translate(${(((v.x + 1) / 2) * this.host.clientWidth).toFixed(1)}px, ${(((1 - v.y) / 2) * this.host.clientHeight).toFixed(1)}px) translate(-50%, -50%)`;
    }
    if (!this.model) return;
    const center = this.sight ? this.project(this.sight.center) : null;
    // Taille d'un ångström à l'écran, pour écarter les lettres des boules à toutes les échelles.
    const scale = this.host.clientHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance);
    const ball = (i: number) => this.size(this.model!.atoms[i].el) * scale;
    this.tags.forEach((t, k) => {
      const p = this.project(t.atom);
      if (t.mid !== undefined) {
        // Au milieu d'une liaison, décalé pour ne pas la cacher.
        const q = this.project(t.mid);
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const l = Math.hypot(dx, dy) || 1;
        const s = dx < 0 ? -1 : 1;
        this.tagNodes[k].style.transform = `translate(${((p.x + q.x) / 2 + (s * dy * 24) / l).toFixed(1)}px, ${((p.y + q.y) / 2 - (s * dx * 24) / l).toFixed(1)}px) translate(-50%, -50%)`;
        return;
      }
      // Sur une double liaison, chaque rang s'écarte de sa propre extrémité.
      if (t.from !== undefined) {
        const o = this.project(t.from);
        const d = Math.hypot(p.x - o.x, p.y - o.y);
        const out = Math.max(17, ball(t.atom) * 0.75);
        if (d > 4) { p.x += ((p.x - o.x) / d) * out; p.y += ((p.y - o.y) / d) * out; }
      }
      if (center && t.cls.includes('rank')) {
        // Écarte la lettre du centre pour ne pas masquer l'atome.
        const d = Math.hypot(p.x - center.x, p.y - center.y);
        const behind = this.sight!.far === undefined && t.atom === this.sight!.order[3] && d < 16 && p.z < center.z;
        this.tagNodes[k].classList.toggle('behind', behind);
        this.tagNodes[k].dataset.behind = this.host.dataset.behind;
        if (behind) {
          // d est caché par le centre : on l'écrit dans l'espace libre entre c et a.
          const [a, , c] = this.sight!.order.map((i) => (i < 0 ? center : this.project(i)));
          const v = { x: (a.x + c.x) / 2 - center.x, y: (a.y + c.y) / 2 - center.y };
          const l = Math.hypot(v.x, v.y) || 1;
          const away = Math.max(40, ball(this.sight!.center) + 26);
          p.x = center.x + (v.x / l) * away - (v.x < 0 ? 34 : 0);
          p.y = center.y + (v.y / l) * away;
        } else if (d > 4) { const out = Math.max(17, ball(t.atom) * 0.75); p.x += ((p.x - center.x) / d) * out; p.y += ((p.y - center.y) / d) * out; }
      }
      this.tagNodes[k].style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }

  /** Flèche a → b → c, tracée d'après la géométrie 3D elle-même. */
  private drawSense(): void {
    this.clearSense();
    const { sight, model } = this;
    if (!sight || !model || this.animation) return;
    const [a, b, c, d] = sight.order;
    const o = this.position(sight.center);
    const away = sight.far !== undefined ? this.position(sight.far).sub(o) : d >= 0
      ? this.position(d).sub(o)
      : [a, b, c].reduce((v, i) => v.sub(this.position(i).sub(o)), new Vector3());
    const facing = -away.normalize().applyQuaternion(this.pivot.quaternion).z;
    if (facing < 0.75) return;
    const [O, A, B, C] = [sight.center, a, b, c].map((i) => this.project(i));
    const angle = (p: { x: number; y: number }) => Math.atan2(p.y - O.y, p.x - O.x);
    const tau = 2 * Math.PI;
    const from = angle(A);
    const wrap = (x: number) => ((x % tau) + tau) % tau;
    const clockwise = wrap(angle(B) - from) < wrap(angle(C) - from);
    const sweep = clockwise ? wrap(angle(C) - from) : wrap(from - angle(C));
    const r = Math.max(26, Math.min(...[A, B, C].map((p) => Math.hypot(p.x - O.x, p.y - O.y))) * 0.62);
    const s = clockwise ? 1 : -1;
    const at = (t: number, k = r) => ({ x: O.x + k * Math.cos(from + s * t), y: O.y + k * Math.sin(from + s * t) });
    const p = at(0.25);
    const q = at(sweep - 0.28);
    const tip = at(sweep - 0.02);
    const w1 = at(sweep - 0.3, r + 6);
    const w2 = at(sweep - 0.3, r - 6);
    const ns = 'http://www.w3.org/2000/svg';
    const arc = document.createElementNS(ns, 'path');
    const f = (v: number) => v.toFixed(1);
    arc.setAttribute('d', `M${f(p.x)} ${f(p.y)}A${f(r)} ${f(r)} 0 ${sweep - 0.53 > Math.PI ? 1 : 0} ${clockwise ? 1 : 0} ${f(q.x)} ${f(q.y)}`);
    const head = document.createElementNS(ns, 'path');
    head.setAttribute('d', `M${f(tip.x)} ${f(tip.y)}L${f(w1.x)} ${f(w1.y)}L${f(w2.x)} ${f(w2.y)}Z`);
    head.setAttribute('class', 'head');
    this.arrow.setAttribute('data-sense', clockwise ? 'horaire' : 'antihoraire');
    this.arrow.append(arc, head);
  }

  private clearSense(): void {
    this.arrow.replaceChildren();
    this.arrow.removeAttribute('data-sense');
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    const old = this.renderer.getSize(new Vector2()).y;
    if (old) { this.shift.x *= h / old; this.shift.y *= h / old; }
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fit();
  }

  // -------------------------------------------------------------- gestes

  private readonly down = (e: PointerEvent): void => {
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.travelled = 0;
    this.animation = null;
    this.dragging = this.options.grabs(e);
    if (this.pointers.size === 2) { this.spread = this.fingerSpread(); this.middle = this.fingerMiddle(); }
  };

  private fingerSpread(): number {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  }

  /** Milieu des deux doigts, compté depuis la place ordinaire de la molécule. */
  private fingerMiddle(): { x: number; y: number } {
    const [a, b] = [...this.pointers.values()];
    const box = this.host.getBoundingClientRect();
    return { x: (a.x + b.x - 2 * box.left - box.width) / 2, y: (a.y + b.y - 2 * box.top - box.height - this.edge.top + this.edge.bottom) / 2 };
  }

  private readonly moved = (e: PointerEvent): void => {
    // Bouton relâché hors de la fenêtre, sans que la page l'ait su : le geste est fini, et la souris rendue aux autres boutons.
    if (e.pointerType === 'mouse' && !e.buttons && this.pointers.delete(e.pointerId)) this.renderer.domElement.releasePointerCapture(e.pointerId);
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'touch') this.options.onHover(this.pick(e));
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.travelled += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 2) {
      // Le point tenu entre les doigts reste entre les doigts : on déplace et on zoome d'un même geste.
      const [s, m, before] = [this.fingerSpread(), this.fingerMiddle(), this.distance];
      this.zoom(this.spread / s);
      const k = before / this.distance;
      this.shift.x = m.x - (this.middle.x - this.shift.x) * k;
      this.shift.y = m.y - (this.middle.y - this.shift.y) * k;
      [this.spread, this.middle] = [s, m];
      return;
    }
    if (this.dragging) {
      this.shift.x += dx;
      this.shift.y += dy;
      this.invalidate();
      return;
    }
    if (this.travelled < 4) return;
    const l = Math.hypot(dx, dy);
    if (!l) return;
    const spin = e.shiftKey
      ? new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -dx * 0.01)
      : new Quaternion().setFromAxisAngle(new Vector3(dy / l, dx / l, 0), l * 0.009);
    this.pivot.quaternion.premultiply(spin).normalize();
    this.invalidate();
  };

  private readonly up = (e: PointerEvent): void => {
    if (this.pointers.delete(e.pointerId) && e.type === 'pointerup' && !this.dragging && this.travelled < 4 && !this.pointers.size) {
      this.options.onPick(this.pick(e));
    }
  };

  private readonly wheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016));
  };

  private zoom(f: number): void {
    this.distance = Math.min(this.radius * 14, Math.max(this.radius * 0.9 + 1, this.distance * f));
    this.invalidate();
  }

  private readonly left = (): void => this.options.onHover(null);

  /** Boule la plus proche sous le pointeur, par le calcul exact rayon contre sphère. */
  private pick(e: PointerEvent): number | null {
    if (!this.model) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const eye = new Vector3().setFromMatrixPosition(this.camera.matrixWorld);
    const to = new Vector3(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, 0.5).unproject(this.camera);
    const ray = new Ray(eye, to.sub(eye).normalize()).applyMatrix4(this.pivot.matrixWorld.clone().invert());
    let best: number | null = null;
    let near = Infinity;
    for (const i of this.visible) {
      const p = this.position(i);
      const along = p.clone().sub(ray.origin).dot(ray.direction);
      const gap = ray.distanceSqToPoint(p);
      const size = this.reach(i) ** 2;
      if (along <= 0 || gap > size) continue;
      const depth = along - Math.sqrt(size - gap);
      if (depth < near) [near, best] = [depth, i];
    }
    return best;
  }
}
