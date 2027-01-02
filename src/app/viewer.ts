// Zeichenfläche: 3D und drei orthografische Ansichten, Auswählen und Ziehen.
import { AmbientLight, Box3, BoxGeometry, BufferAttribute, BufferGeometry, type Camera, type ColorRepresentation, Color, DoubleSide, CurvePath, CylinderGeometry, DirectionalLight, EdgesGeometry, Group, GridHelper, HemisphereLight, LineBasicMaterial, LineCurve3, LineSegments, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, MOUSE, type Object3D, OrthographicCamera, PerspectiveCamera, Plane, PlaneGeometry, Points, PointsMaterial, QuadraticBezierCurve3, Quaternion, type Ray, Raycaster, Scene, SphereGeometry, Sprite, SpriteMaterial, CanvasTexture, SRGBColorSpace, TubeGeometry, Vector2, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Need } from "../core/docs.ts";
import type { Pic } from "../core/paper.ts";
import { slicer } from "../core/floor.ts";
import { type Body, Hull, pushOut } from "../core/hull.ts";
import { settleShell, type Shell } from "../core/house.ts";
import type { Room } from "../core/rooms.ts";
import { activeItems, AROUND, extent, type Item, type Layer, type Part, type Plan, type Vec3 } from "../core/plan.ts";
import { only as assemblyOf, whole } from "../core/build.ts";
import type { Driven } from "../core/dmx.ts";
import { onTube, points, tubes, type Point } from "../core/points.ts";
import { feet } from "../core/feet.ts";
import { hitchBox, hitchOf, partMatrix } from "../core/joints.ts";
import { connected, findSnap, freeDocks, moved, mates, seated, type Pose } from "../core/snap.ts";
import { cargo, number, railOf, slotOf } from "../core/rack.ts";
import { drawnCase, drawnKit, plainCase } from "./kit.ts";
import { frontTexture } from "./front.ts";
import { parseGlb } from "./own.ts";
import { adjust, axesOf, rigid, type Axis as Motion } from "../core/axes.ts";
import { AXES, type Axis, Gizmo, type Handle, MOTION, Rings } from "./gizmo.ts";
import type { Shown, Trace } from "./trace.ts";
import { Live } from "./live.ts";
import type { Bodies } from "../core/gdtfwrite.ts";
import type { Tris } from "../core/mesh.ts";
import { need, read, type Reading, type Way } from "../core/measure.ts";
import type { Connectors, Face } from "../core/panel.ts";
import { dressed, dressOf } from "./plugs.ts";
import { deviceForm } from "./forms.ts";
import { Intro } from "./intro.ts";
import { AGAIN, START } from "../core/intro.ts";
import { soundCones } from "./soundcone.ts";
import { arrayOf, chainOf } from "../core/array.ts";
import { guide, guides, membersOf, type MirrorPlane } from "../core/groups.ts";
import { outline } from "../core/arrange.ts";
import type { Grip, Marks, Reading as Size } from "../core/grips.ts";
import { LOOK } from "../core/light.ts";
import { boxOf } from "../core/rooms.ts";
import { alarmOf, loads, type Alarm } from "../core/load.ts";
import { aimLamp, blacken, device, FINISH, legs, type Lit, mountLamp, setJoint, shape } from "./shapes.ts";

export type View = "live" | "3d" | "oben" | "vorn" | "seite" | "hinten";
const DIR: Record<Exclude<View, "3d" | "live">, { look: Vec3; up: Vec3 }> = {
  oben: { look: [0, -1, 0], up: [0, 0, -1] }, vorn: { look: [0, 0, -1], up: [0, 1, 0] }, seite: { look: [-1, 0, 0], up: [0, 1, 0] }, hinten: { look: [0, 0, 1], up: [0, 1, 0] },
};
const FAR = 60000;
/** So viel Höhe zeigt ein Rack von vorn mindestens, etwa 12 HE */
const TALL = 600;
/** Kamera und Ansicht, zu denen es nach dem Bearbeiten zurückgeht */
export interface Spot { view: View; pos: Vector3; target: Vector3; flat: Vector3; half: number; zoom: number; look: Vector3 | null }
/** Kräftige Umrandung: heller Strich auf dunklem Grund, damit sie sich von jedem Hintergrund abhebt */
const EDGES = new LineSegmentsGeometry().fromEdgesGeometry(new EdgesGeometry(new BoxGeometry(1, 1, 1)));
const line = (color: number, linewidth: number, opacity = 1) => new LineMaterial({ color, linewidth, opacity, transparent: true, depthTest: false });
const CASING = line(0x06142a, 5.5, 0.75), LINES = { on: line(0x7cc4ff, 2.8), locked: line(0xf2b13b, 2.8), snap: line(0x4fcf83, 2.8), pair: line(0x3fd0d8, 2.2), over: line(0xff4136, 2.8), warn: line(0xff9f1c, 2.4) };
const THIN = { pair: line(0x3fd0d8, 1.2, 0.8), on: line(0x7cc4ff, 1.2, 0.8), locked: line(0xf2b13b, 1.2, 0.8), over: line(0xff4136, 1.4), warn: line(0xff9f1c, 1.2) };
const tint = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const TINTS = { pair: tint(0x3fd0d8, 0.28), on: tint(0x2f8dff, 0.5), locked: tint(0xf2b13b, 0.35), over: tint(0xff2418, 0.62), warn: tint(0xff9100, 0.4) };
type Look = "on" | "locked" | "snap" | "pair" | Alarm;
const MIRROR = { on: line(0x3fd0d8, 2.6), off: line(0x3fd0d8, 1.2, 0.5) };
/** Linien, an denen etwas angeordnet ist oder werden kann */
const TRACE = { now: line(0x4fcf83, 4), may: line(0xffd34d, 1.6, 0.55), way: line(0xffd34d, 2.6), own: line(0x3fd0d8, 2.2), read: line(0x4fcf83, 1.8) };
const HALL = new LineBasicMaterial({ color: 0x2b3446, transparent: true, opacity: 0.7 });
const CHAIN = new CylinderGeometry(1, 1, 1, 8), STEEL = new MeshStandardMaterial({ color: 0x8d9299, metalness: 0.7, roughness: 0.4 });
const BALL = new SphereGeometry(1, 12, 8), WAY = ["links/rechts", "Höhe", "vorn/hinten"], FLAT = ["Senkrecht, von der Seite gesehen", "Waagerecht", "Senkrecht, von vorn gesehen"];
const signed = (mm: number) => `${mm < 0 ? "−" : "+"}${(Math.abs(mm) / 1000).toLocaleString("de", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} m`;
const metres = (mm: number) => `${(mm / 1000).toLocaleString("de", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} m`;
const wipe = (g: Group) => { g.traverse((n) => { if (n.userData.own) { (n as Mesh).geometry.dispose(); ((n as Mesh).material as Material).dispose(); } }); g.clear(); };
let round: CanvasTexture | null = null;
const disc = () => { if (!round) { const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d")!; g.fillStyle = "white"; g.beginPath(); g.arc(16, 16, 15, 0, 7); g.fill(); round = new CanvasTexture(c); } return round; };
/** Schild mit gleichbleibender Größe im Bild */
/** Runder Griff, immer gleich groß */
let knob: SpriteMaterial | null = null;
const KNOB = () => { if (!knob) { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.fillStyle = "white"; g.fill(); g.lineWidth = 9; g.strokeStyle = "#12808a"; g.stroke(); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; knob = new SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }); } return knob; };
function label(text: string): Sprite {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, font = `600 40px ${getComputedStyle(document.body).fontFamily}`; g.font = font; c.width = Math.ceil(g.measureText(text).width) + 40; c.height = 64;
  g.font = font; g.fillStyle = "rgb(15 19 27 / 0.72)"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#e8eaeb"; g.textBaseline = "middle"; g.fillText(text, 20, 34);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; const s = new Sprite(new SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true })); s.center.set(0, 0); s.userData.sign = c.width / c.height; s.raycast = () => {}; return s;
}
const corners = (p: Part) => { const { min, max } = extent(p); return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new Vector3(...([0, 1, 2].map((j) => (k >> j & 1 ? max : min)[j]) as Vec3))); };

export interface ViewerEvents {
  /** Griff einer Anordnung oder eines Pfads gezogen. `free`: ohne Raster */
  grip?(id: string, to: Vector3, free: boolean, done: boolean): void;
  select(ids: string[]): void;
  /** nach dem Loslassen */
  move(poses: Map<string, Pose>, snapped?: boolean): void;
  hint(text: string): void;
  /** Zielpunkte aus der Live-Ansicht, `done` nach dem Loslassen */
  aim(points: Map<string, Vec3>, done: boolean): void;
  /** Doppelklick. true: ist schon behandelt, sonst wählt er alles Verbundene */
  open(id: string): boolean;
  /** Doppelklick auf den Boden eines Raums */
  room(id: string): void;
  /** Spiegelebene angeklickt, und ihr neuer Stand beim Ziehen */
  pickPlane?(id: string): void;
  plane?(id: string, at: Vec3, by: Vec3, done: boolean): void;
  /** Doppelklick neben die geöffnete Gruppe */
  exit?(): void;
  /** Messung fertig oder Messen beendet */
  measured?(): void;
  /** Rechtsklick an dieser Stelle des Fensters */
  menu(x: number, y: number): void;
}

/** Woher Modelle und Frontansichten kommen */
export interface Source { modelUrl(file: string): string; viewUrl(id: string): string; drawUrl(): string; connectors(): Promise<Connectors>; forms(): Promise<unknown>; /** Eigene 3D-Datei, auch das Modell aus einer GDTF-Datei */ ownData(key: string): ArrayBuffer | null | Promise<ArrayBuffer | null>; /** Gobo aus einer GDTF-Datei */ image?(file: string, name: string): Uint8Array | null }

/** Verlegtes Kabel: Weg im Raum, Durchmesser und das Teil, an dem es beginnt */
export interface Cable { id: string; item: string; way: Vec3[]; color: number; d: number }
/** Runder Schlauch entlang eines Wegs, Ecken mit bis zu 25 mm Radius */
function tube(way: Vec3[], r: number): TubeGeometry {
  const p = way.map((x) => new Vector3(...x)), path = new CurvePath<Vector3>(); let from = p[0];
  for (let k = 1; k < p.length - 1; k++) { const a = p[k - 1].clone().sub(p[k]), b = p[k + 1].clone().sub(p[k]), cut = Math.min(25, a.length() / 2, b.length() / 2), s = p[k].clone().addScaledVector(a.normalize(), cut), e = p[k].clone().addScaledVector(b.normalize(), cut); if (from.distanceTo(s) > 0.01) path.add(new LineCurve3(from, s)); if (cut > 0.01) path.add(new QuadraticBezierCurve3(s, p[k], e)); from = e; }
  path.add(new LineCurve3(from, p[p.length - 1])); return new TubeGeometry(path, Math.max(24, Math.min(120, Math.round(path.getLength() / 8))), r, 7);
}

export class Viewer {
  view: View = "3d";
  /** Nur ansehen: Ein Finger auf einem Teil dreht die Ansicht, Tippen wählt aus, nichts lässt sich ziehen */
  safe = false;
  snap = true;
  grid = 100;
  beams = true;
  /** Öffnungswinkel der Lautsprecher zeigen */
  coverage = false; private cones: Object3D | null = null;
  /** Griffe folgen den Achsen des Teils statt denen des Raums */
  local = false;
  hidden = new Set<Layer>();
  /** Einzeln ausgeblendete Teile, nur für diese Sitzung */
  veiled = new Set<string>();
  seen(i: Item) { return !this.hidden.has(this.plan.parts[i.part].layer) && !this.veiled.has(i.id); }
  /** Geöffnete Gruppe: Nur ihr Inhalt ist greifbar, alles andere liegt blass dahinter */
  focus: string | undefined; /** Liegt blass dahinter, solange ein Traversenkonstrukt für sich offen ist */ pale: Set<string> | null = null; private lit: Set<string> | null = null;
  private get scope() { return { groups: this.plan.groups, focus: this.focus }; }
  /** Ausgewählte Spiegelebene und die, die zur Auswahl gehört. `pair`: die andere Seite der Auswahl */
  plane: { on: string; shown: string; pair: string[] } = { on: "", shown: "", pair: [] };
  /** Offener Raum und die Objekte darin. null: die ganze Venue */
  inside: { room: string; ids: Set<string> } | null = null;
  private plan!: Plan;
  private sel = new Set<string>();
  private scene = new Scene();
  private renderer: WebGLRenderer;
  private persp = new PerspectiveCamera(45, 1, 50, 200000);
  private ortho = new OrthographicCamera(-1, 1, 1, -1, 10, FAR * 2);
  private c3: OrbitControls;
  private c2: OrbitControls | null = null;
  private room = new Group(); private objs = new Map<string, Group>(); private marks = new Group(); private glows = new Group(); private guide = new Group(); private alerts = new Group(); private tapes = new Group(); private planes = new Group(); private gizmo = new Gizmo(); private rings = new Rings();
  private ambient = new AmbientLight(0xffffff, 1); private hemi = new HemisphereLight(0xffffff, 0x3a4152, 1); private sun = new DirectionalLight(0xffffff, 1.6);
  private live: Live | null = null; private overlay = new Scene(); private kept: { pos: Vector3; target: Vector3 } | null = null;
  private models = new Map<string, Promise<Object3D | null>>();
  /** Teile, deren Modell oder Bild noch lädt */
  private pending = new Map<Object3D, number>(); private stale = false;
  /** Läuft bei jedem geladenen Plan, beim ersten nach dem Laden der Seite etwas länger. Nicht bei „weniger Bewegung“ */
  private intro: Intro | null = null; private calm = matchMedia("(prefers-reduced-motion: reduce)").matches; private first = true;
  private queued = false;
  private host: HTMLElement; private src: Source; private on: ViewerEvents;

  constructor(host: HTMLElement, src: Source, on: ViewerEvents) {
    this.host = host; this.src = src; this.on = on;
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.append(this.renderer.domElement);
    this.sun.position.set(4000, 9000, 6000);
    this.marks.add(this.alerts, this.glows, this.guide, this.tapes);
    this.scene.add(this.room, this.planes, this.marks, this.gizmo, this.rings, this.ambient, this.hemi, this.sun);
    this.renderer.domElement.addEventListener("wheel", (e) => { if (!this.lane) return; e.preventDefault(); this.ride(e.deltaY * (e.deltaMode ? 33 : 1) * this.px(new Vector3())); }, { passive: false });
    this.drag();   // vor den Kamerasteuerungen anmelden: Ein Griff auf ein Teil bewegt das Teil, nicht die Kamera
    this.c3 = this.controls(this.persp);
    new ResizeObserver(() => this.resize()).observe(host);
    if (!this.calm) this.intro = new Intro(this.scene, START);
    this.light(80);
  }
  private controls(cam: PerspectiveCamera | OrthographicCamera) {
    const c = new OrbitControls(cam, this.renderer.domElement);
    c.addEventListener("change", () => { this.keepLane(); this.draw(); }); c.zoomToCursor = true;
    if (cam === this.ortho) { c.enableRotate = false; c.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN }; c.touches.ONE = 1; } else c.maxPolarAngle = Math.PI / 2 + 0.1;
    return c;
  }
  /** Rack von vorn oder hinten: 19 Zoll sind fest, die Ansicht fährt nur senkrecht durch die HE. Beim Verkabeln bleibt sie frei, sonst sind kleine Buchsen nicht zu treffen */
  get lane() { return this.plan?.level === "baugruppe" && this.plan.kind === "rack" && !this.frozen && (this.view === "vorn" || this.view === "hinten"); }
  private way = { x: 0, low: 0, high: 0 };
  private keepLane() {
    const c = this.c2; if (!c || !this.lane) return; const half = this.ortho.top / this.ortho.zoom, { x, high } = this.way, low = this.way.low - ((this.host.querySelector<HTMLElement>(".bar")?.offsetHeight ?? 0) + 12) * this.px(c.target), y = high - low <= 2 * half ? (low + high) / 2 : Math.max(low + half, Math.min(high - half, c.target.y));
    this.ortho.position.x += x - c.target.x; this.ortho.position.y += y - c.target.y; c.target.x = x; c.target.y = y;
  }
  /** Fährt im Rack auf und ab, `mm` nach unten */
  private ride(mm: number) { const c = this.c2!; c.target.y -= mm; this.ortho.position.y -= mm; this.keepLane(); c.update(); this.draw(); }
  /** 3D-Ansicht und Live-Ansicht teilen sich die Kamera */
  private get deep() { return this.view === "3d" || this.view === "live"; }
  private get cam() { return this.deep ? this.persp : this.ortho; }
  private scaleSigns() { const k = this.deep ? 0.028 : (0.068 * this.ortho.top) / this.ortho.zoom; for (const g of [this.room, this.tapes, this.planes, this.guide]) for (const s of g.children) if (s.userData.sign) s.scale.set(k * s.userData.sign, k, 1); else if (s.userData.knob) s.scale.setScalar(k * 1.2); }
  draw() { if (this.queued) return; this.queued = true; requestAnimationFrame((t) => { this.queued = false; if (this.pilot) { this.pilot(t); this.draw(); } if (this.view === "live") { if (!this.saving) this.drawLive(t); } else if (this.scaleSigns(), !this.playIntro(t)) { if (this.stale) this.refresh(); this.scaleGizmo(); this.paint(); } for (const f of this.after) f(); }); }
  private veil: { scene: Scene; cam: OrthographicCamera; mat: MeshBasicMaterial } | null = null;
  /** Ist eine Gruppe geöffnet, kommt erst alles andere ins Bild, dann ein Schleier, dann die Gruppe */
  private paint() {
    const r = this.renderer, lit = this.lit, back = this.scene.background as Color; if (!lit) { r.render(this.scene, this.cam); return; }
    if (!this.veil) { const mat = new MeshBasicMaterial({ transparent: true, opacity: 0.72, depthTest: false }), scene = new Scene(); scene.add(new Mesh(new PlaneGeometry(2, 2), mat)); this.veil = { scene, cam: new OrthographicCamera(-1, 1, 1, -1, -1, 1), mat }; }
    const on: Object3D[] = [], off: Object3D[] = [], extra = [this.marks, this.gizmo, this.rings].filter((g) => g.visible); for (const [id, o] of this.objs) if (o.visible) (lit.has(id) ? on : off).push(o);
    for (const o of [...on, ...extra]) o.visible = false; r.render(this.scene, this.cam);
    this.veil.mat.color.copy(back); r.autoClear = false; r.render(this.veil.scene, this.veil.cam); r.clearDepth();
    for (const o of [...on, ...extra]) o.visible = true; for (const o of [...off, this.room]) o.visible = false; this.scene.background = null; r.render(this.scene, this.cam);
    this.scene.background = back; for (const o of [...off, this.room]) o.visible = true; r.autoClear = true;
  }
  /** Nach jedem Bild, für Zeichnungen über der Fläche */
  readonly after: (() => void)[] = [];
  /** Teile stehen fest, Ziehen bewegt nur die Ansicht */
  get frozen() { return this.still; }
  set frozen(on: boolean) { if (on === this.still) return; this.still = on; if (this.c2) { this.c2.enableZoom = !this.lane; if (this.lane) this.fit(true); } }
  private still = false;
  /** Stelle im Bild in Bildpunkten, `mm` je Bildpunkt. null hinter der Kamera */
  screen(at: Vec3): { x: number; y: number; mm: number } | null {
    const p = new Vector3(...at), mm = this.px(p); p.project(this.cam); return Math.abs(p.z) > 1 ? null : { x: ((p.x + 1) / 2) * this.host.clientWidth, y: ((1 - p.y) / 2) * this.host.clientHeight, mm };
  }
  /** Umkehrung von `screen` in den festen Ansichten, die Tiefe ist beliebig */
  flatPoint(x: number, y: number): Vector3 { return new Vector3((x / this.host.clientWidth) * 2 - 1, 1 - (y / this.host.clientHeight) * 2, 0).unproject(this.ortho); }
  /** Zeigt eine Fläche mit dieser Richtung zum Betrachter? */
  faces(at: Vec3, n: Vec3): boolean { const look = this.deep ? new Vector3(...at).sub(this.persp.position).normalize() : new Vector3(...DIR[this.view as keyof typeof DIR].look); return look.dot(new Vector3(...n)) < -0.08; }
  /** Zeichnet das nächste Bild des Intros. false: keines (mehr) */
  private playIntro(t: number): boolean {
    if (!this.intro) return false;
    if (this.view === "3d" && this.intro.render(this.renderer, this.persp, this.objs, (o) => this.pending.has(o), [this.marks, this.gizmo, this.rings, this.planes], t)) { this.draw(); return true; }
    this.endIntro(); return false;
  }
  private endIntro() { this.intro?.end(); this.intro = null; }
  private drawLive(t: number, fixed = 0) {
    const l = this.live!; l.look = this.plan.look ?? LOOK; this.keepAbove(); l.render(this.persp, t, fixed);
    if (!fixed) { this.overlay.add(this.marks); this.renderer.autoClear = false; this.renderer.render(this.overlay, this.persp); this.renderer.autoClear = true; if (l.busy) this.draw(); }
  }
  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h); this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    const s = this.ortho.top; this.ortho.left = -s * w / h; this.ortho.right = s * w / h; this.ortho.updateProjectionMatrix(); this.draw();
  }
  /** Umgebungslicht 0 bis 100, gleiche Kurve wie in der Library */
  light(v: number) {
    this.ambient.intensity = 0.35 + v * 0.008; this.hemi.intensity = 0.4 + v * 0.008; this.sun.intensity = 1 + v * 0.008;
    this.scene.background = new Color(getComputedStyle(document.documentElement).getPropertyValue("--vis-stage").trim() || "black").lerp(new Color(0x8792a6), (v / 100) * 0.45); this.draw();
  }

  setView(v: View, fit = true) {
    this.abort(); if (v === "live") this.measure(null); if (v !== "3d") this.endIntro();
    const from = this.view, live = v === "live";
    if (live && !this.live) this.live = new Live(this.renderer, (f, n) => this.src.image?.(f, n) ?? null, () => this.refresh());
    // Jede der beiden räumlichen Ansichten behält ihre Kamera
    if (live !== (from === "live")) { const now = { pos: this.persp.position.clone(), target: this.c3.target.clone() }; if (this.kept) { this.persp.position.copy(this.kept.pos); this.c3.target.copy(this.kept.target); fit = false; } this.kept = now; }
    this.view = v; this.c3.enabled = this.deep; this.c3.maxPolarAngle = live ? Math.PI * 0.8 : Math.PI / 2 + 0.1; this.c2?.dispose(); this.c2 = null; if (this.deep) this.c3.update();
    if (!live) this.live?.effects.clear();
    if (live) this.showLive(); else this.scene.add(this.marks);
    if (v !== "3d" && v !== "live") { this.ortho.up.set(...DIR[v].up); this.c2 = this.controls(this.ortho); this.c2.enableZoom = !this.lane; }
    if (fit) this.fit(true); this.style(); this.draw();
  }
  /** Kleinster gezeigter Ausschnitt: Komponenten und Racks dürfen das Bild füllen */
  private small(a: number, b: number) { return this.plan.level === "komponente" ? a : this.plan.level && this.plan.kind === "rack" ? a * 3 : b; }
  /** Hüllquader von allem, was zu sehen ist. `core`: ohne Publikum, Gelände und Bäume, damit die Bühne das Bild füllt */
  private reach(core = false): Box3 {
    const b = new Box3(), one = new Box3(); for (const [id, o] of this.objs) if (o.visible && !this.pale?.has(id)) { const p = this.plan.parts[this.plan.items.find((i) => i.id === id)!.part]; if (core && AROUND.includes(p.layer)) continue; b.union(one.setFromPoints(corners(p)).applyMatrix4(o.matrixWorld)); } return b;
  }
  /** Die Bühne mit dem, was unmittelbar zu ihr gehört. Delay-Tower, Regieplatz oder Umgebung weiter draußen schieben den Platz im Publikum nicht weg */
  private nearby(all: Box3): Box3 {
    const list = [...this.objs].filter(([, o]) => o.visible).map(([id, o]) => { const p = this.plan.parts[this.plan.items.find((i) => i.id === id)!.part]; return { p, box: new Box3().setFromPoints(corners(p)).applyMatrix4(o.matrixWorld) }; });
    const near = new Box3(), b = new Box3(); for (const x of list) if (x.p.layer === "buehne" || x.p.layer === "licht" || x.p.layer === "video") near.union(x.box); if (near.isEmpty()) return all;
    near.expandByVector(new Vector3(5000, 5000, 4000)); for (const x of list) if (near.containsPoint(x.box.getCenter(new Vector3()))) b.union(x.box); b.min.y = Math.min(b.min.y, 0); return b;
  }
  /** Zeigt Aufbau und Raum passend im Bild. `near`: nur der Aufbau ohne Umgebung, und ein hohes Rack beginnt oben und füllt die Breite, der Rest folgt beim Rollen */
  fit(near = false) {
    const core = near || this.view === "live" ? this.reach(true) : null, b = core && !core.isEmpty() ? core : this.reach();
    const r = this.plan.room; if (!this.pale) for (const x of this.plan.rooms ?? []) if (this.inside ? this.inside.room === x.id : true) b.union(boxOf(x));
    if (b.isEmpty()) b.set(new Vector3(-r.width / 2, 0, -r.depth / 2), new Vector3(r.width / 2, r.height / 2, r.depth / 2));
    b.min.y = Math.min(b.min.y, 0);
    const c = b.getCenter(new Vector3()), s = b.getSize(new Vector3()), asp = this.persp.aspect;
    if (this.view === "live") return this.seat(this.nearby(b));
    if (this.view === "3d") {
      const back = this.plan.level === "baugruppe" && this.plan.kind === "rack" ? 1.4 : 1, d = (back * Math.max(s.y, Math.max(s.x, s.z) / asp, this.small(200, 1500))) / 2 / Math.tan((this.persp.fov * Math.PI) / 360);
      this.persp.position.copy(c).add(new Vector3(0.45, 0.42, 0.95).normalize().multiplyScalar(d * 1.1 + s.z / 2)); this.c3.target.copy(c); this.c3.update();
    } else {
      const look = new Vector3(...DIR[this.view].look), [w, h] = this.view === "oben" ? [s.x, s.z] : this.view === "seite" ? [s.z, s.y] : [s.x, s.y];
      let half = Math.max(h, w / asp, this.small(100, 1000)) * 0.6;
      if (this.lane) { const gap = 60; this.way = { x: c.x, low: b.min.y - gap, high: b.max.y + gap }; if (near) { half = Math.min(half, Math.max(w / asp * 0.6, TALL / 2)); c.y = this.way.high - half; } }
      this.ortho.top = half; this.ortho.bottom = -half; this.ortho.zoom = 1; this.ortho.position.copy(c).addScaledVector(look, -FAR); this.c2!.target.copy(c); this.resize(); this.keepLane(); this.c2!.update();
    }
    this.draw();
  }
  /** Platz im Publikum: Augenhöhe, mittig vor der Bühne */
  private seat(b: Box3) {
    const c = b.getCenter(new Vector3()), s = b.getSize(new Vector3()), half = Math.tan((this.persp.fov * Math.PI) / 360), d = Math.max(s.y * 0.62 / half, (s.x * 0.52) / half / this.persp.aspect, 2500);
    // Steht schon Publikum im Plan, hinter den Leuten, die im Blick wären
    let z = b.max.z + d * 0.86; for (const i of this.active()) { const p = this.plan.parts[i.part]; if (p.layer !== "menschen" || p.size[0] < 2000) continue; const r = Math.hypot(p.size[0], p.size[2]) / 2; if (Math.abs(i.pos[0] - c.x) < r + 1000 && i.pos[2] > c.z) z = Math.max(z, i.pos[2] + r + 1200); }
    this.persp.position.set(c.x, 2700, z); this.c3.target.set(c.x, b.min.y + s.y * 0.5, c.z); this.c3.update(); this.draw();
  }
  spot(): Spot { return { view: this.view, pos: this.persp.position.clone(), target: this.c3.target.clone(), flat: this.ortho.position.clone(), half: this.ortho.top, zoom: this.ortho.zoom, look: this.c2?.target.clone() ?? null }; }
  /** Bild des Aufbaus auf weißem Grund, unabhängig vom Fenster. Die Ansicht bleibt, wie sie ist */
  shot(side: "vorn" | "hinten", width: number, as: "jpeg" | "png" = "jpeg"): string {
    const b = new Box3(), one = new Box3(); for (const [id, o] of this.objs) if (o.visible) b.union(one.setFromPoints(corners(this.plan.parts[this.plan.items.find((i) => i.id === id)!.part])).applyMatrix4(o.matrixWorld)); if (b.isEmpty()) return "";
    const c = b.getCenter(new Vector3()), s = b.getSize(new Vector3()), look = new Vector3(...DIR[side].look), W = s.x / 2 + 10, H = s.y / 2 + 10, cam = new OrthographicCamera(-W, W, H, -H, 10, FAR * 2), back = this.scene.background, ratio = this.renderer.getPixelRatio();
    cam.position.copy(c).addScaledVector(look, -FAR); cam.lookAt(c); this.scene.background = new Color(0xffffff); for (const g of [this.room, this.planes, this.marks, this.gizmo, this.rings]) { g.userData.was = g.visible; g.visible = false; }
    try { this.renderer.setPixelRatio(1); this.renderer.setSize(width, Math.round((width * H) / W), false); this.renderer.render(this.scene, cam); return this.renderer.domElement.toDataURL(`image/${as}`, 0.9); }
    finally { this.scene.background = back; for (const g of [this.room, this.planes, this.marks, this.gizmo, this.rings]) g.visible = g.userData.was; this.renderer.setPixelRatio(ratio); this.resize(); }
  }
  /** Bild für ein Dokument: nur die genannten Teile auf weißem Grund, flach im Ausschnitt `frame` (mm, rechts und oben) oder räumlich von schräg vorn */
  paper(n: Need): Pic | null {
    const on = new Set(n.ids), was = new Map<Object3D, boolean>(), off = [this.room, this.planes, this.marks, this.gizmo, this.rings, this.glows, this.guide, this.alerts], back = this.scene.background, ratio = this.renderer.getPixelRatio(), all = new Box3(), one = new Box3(), at = new Map(this.plan.items.map((i) => [i.id, i]));
    const most = Math.min(4096, this.renderer.capabilities.maxTextureSize), w = Math.max(16, Math.min(most, n.px)), high = Math.max(16, Math.min(most, Math.round(w / n.ratio))); let cam: Camera;
    for (const [id, o] of this.objs) if (on.has(id) && at.has(id)) all.union(one.setFromPoints(corners(this.plan.parts[at.get(id)!.part])).applyMatrix4(o.matrixWorld)); if (all.isEmpty()) return null; const c = all.getCenter(new Vector3());
    if (n.side === "3d") {
      const p = new PerspectiveCamera(28, n.ratio, 50, FAR * 4), dir = new Vector3(-0.42, 0.3, 1).normalize(), tan = Math.tan(14 * Math.PI / 180); p.position.copy(c).addScaledVector(dir, 1000); p.lookAt(c); p.updateMatrixWorld();
      // Nächster Abstand, bei dem alle Ecken im Bild sind
      const inv = new Quaternion().copy(p.quaternion).invert(); let far = 0; for (let k = 0; k < 8; k++) { const v = new Vector3(k & 1 ? all.max.x : all.min.x, k & 2 ? all.max.y : all.min.y, k & 4 ? all.max.z : all.min.z).sub(c).applyQuaternion(inv); far = Math.max(far, v.z + Math.abs(v.y) / tan, v.z + Math.abs(v.x) / tan / n.ratio); }
      p.position.copy(c).addScaledVector(dir, far * 1.03); cam = p;
    } else {
      const d = DIR[n.side], look = new Vector3(...d.look), { x0, x1, y0, y1 } = n.frame, W = (x1 - x0) / 2, H = (y1 - y0) / 2, u = (x0 + x1) / 2, v = (y0 + y1) / 2, o = new OrthographicCamera(-W, W, H, -H, 10, FAR * 2); o.up.set(...d.up);
      const mid = n.side === "oben" ? new Vector3(u, c.y, -v) : n.side === "seite" ? new Vector3(c.x, v, -u) : n.side === "hinten" ? new Vector3(-u, v, c.z) : new Vector3(u, v, c.z); o.position.copy(mid).addScaledVector(look, -FAR); o.lookAt(mid); cam = o;
    }
    // Lichtkegel färben sonst Geländer und Podeste im gedruckten Plan
    for (const o of this.objs.values()) if (o.userData.part.beam) o.traverse((m) => { if (m.name === "beam") { was.set(m, m.visible); m.visible = false; } });
    for (const g of off) { was.set(g, g.visible); g.visible = false; } for (const [id, o] of this.objs) { was.set(o, o.visible); o.visible = on.has(id); }
    try { this.scene.background = new Color(0xffffff); this.renderer.setPixelRatio(1); this.renderer.setSize(w, high, false); this.renderer.render(this.scene, cam); return { data: this.renderer.domElement.toDataURL("image/jpeg", 0.88), w, h: high }; }
    finally { this.scene.background = back; for (const [o, v] of was) o.visible = v; this.renderer.setPixelRatio(ratio); this.resize(); }
  }
  /** Flächen des Raummodells entlang einer Linie ab `from`, für den Boden im Publikum */
  slice(from: Vector3, ahead: Vector3, us: number[]): { u: number; ys: number[] }[] | null {
    const s = slicer(from, ahead, us), v = new Vector3(); let any = false; this.room.updateMatrixWorld(true);
    for (const g of this.room.children) if (g.userData.shell) g.traverse((m) => { if (!(m instanceof Mesh)) return; const p = m.geometry.getAttribute("position"), ix = m.geometry.index, n = ix ? ix.count : p.count, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld).toArray(out, i * 3); any = true; s.add(out); });
    return any ? s.cols : null;
  }
  /** Zurück an eine gemerkte Stelle */
  go(s: Spot) {
    this.setView(s.view, false); this.persp.position.copy(s.pos); this.c3.target.copy(s.target); if (this.deep) this.c3.update();
    if (this.c2 && s.look) { this.ortho.top = s.half; this.ortho.bottom = -s.half; this.ortho.zoom = s.zoom; this.ortho.position.copy(s.flat); this.c2.target.copy(s.look); this.resize(); this.c2.update(); }
    this.draw();
  }
  private keepAbove() { if (!this.pilot && this.persp.position.y < 300) this.persp.position.y = 300; }
  /** Netze einer Lampe für eine GDTF-Datei, getrennt nach Boden, Bügel und Kopf, ohne die Klemme */
  async bodies(part: Part): Promise<Bodies> {
    const o = await this.object(part), rig = part.rig && o.getObjectByName(part.rig.tilt.id) ? part.rig : null, pan = o.getObjectByName(rig?.pan.id ?? "pan"), tilt = o.getObjectByName(rig?.tilt.id ?? "tilt"), out: Bodies = { base: [], yoke: [], head: [], down: !rig }; o.updateMatrixWorld(true);
    // Unter einem Gelenk der Library liegen die Netze so, wie das ganze Gerät in Grundstellung gezeichnet ist
    const from = (n: Object3D) => new Matrix4().makeScale(1000, 1000, 1000).multiply(n.matrixWorld.clone().invert());
    const walk = (n: Object3D, list: Tris[], m: Matrix4) => {
      if (!n.visible || /^(beam|lens|cable|klammer)$/.test(n.name)) return; if (n === pan) { list = out.yoke; if (rig) m = from(n); } else if (n === tilt) { list = out.head; if (rig) m = from(n); }
      const x = n as Mesh, mat = (Array.isArray(x.material) ? x.material[0] : x.material) as MeshStandardMaterial | undefined;
      if (x.isMesh && mat?.isMeshStandardMaterial && x.geometry.getAttribute("position")) { const g = x.geometry.index ? x.geometry.toNonIndexed() : x.geometry, p = g.getAttribute("position"), w = m.clone().multiply(x.matrixWorld), v = new Vector3(), pos = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(w).toArray(pos, i * 3); list.push({ pos, color: [mat.color.r, mat.color.g, mat.color.b] }); }
      for (const c of n.children) walk(c, list, m);
    };
    walk(o, out.base, new Matrix4()); const lens = tilt?.getObjectByName("lens"); if (!rig && pan && lens) out.at = { tilt: pan.position.toArray() as Vec3, out: lens.userData.out, r: lens.userData.r }; return out;
  }
  /** Alles außer Lampen als GLB für den Austausch, gleiche Teile in gleicher Stellung nur einmal */
  async glbs(skip: (p: Part) => boolean): Promise<{ files: Map<string, Uint8Array>; of: Map<string, string> }> {
    const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js"), out = { files: new Map<string, Uint8Array>(), of: new Map<string, string>() }, seen = new Map<string, string>(), plain = new Map<string, MeshStandardMaterial>();
    for (const i of this.active()) {
      const o = this.objs.get(i.id), part = this.plan.parts[i.part]; if (!o || skip(part)) continue; const key = JSON.stringify([i.part, i.finish, i.joints, i.hitch, i.face, i.rail, o.userData.legs, o.userData.bare]);
      let name = seen.get(key); if (name === undefined) {
        const g = new Group(), back = o.matrixWorld.clone().invert(); g.scale.setScalar(0.001);
        o.traverseVisible((n) => { const m = n as Mesh; if (!m.isMesh || !m.geometry.getAttribute("position") || /^(beam|lens|cable)$/.test(m.name)) return; const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial; if (!mat.isMeshStandardMaterial) return; const c = `#${mat.color.getHexString()}`, t = new Mesh(m.geometry, plain.get(c) ?? plain.set(c, new MeshStandardMaterial({ color: mat.color, roughness: 0.6 })).get(c)!); t.applyMatrix4(back.clone().multiply(m.matrixWorld)); g.add(t); });
        name = ""; if (g.children.length) try { const wrap = new Group(); wrap.add(g); wrap.updateMatrixWorld(true); const b = new Uint8Array(await new GLTFExporter().parseAsync(wrap, { binary: true }) as ArrayBuffer); name = `${part.id.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60)}_${seen.size}.glb`; out.files.set(name, b); } catch (e) { console.warn("GLB", part.id, e); }
        seen.set(key, name);
      }
      if (name) out.of.set(i.id, name);
    }
    for (const m of plain.values()) m.dispose(); return out;
  }
  private urls = new Map<string, string>();
  /** Vorschaubild eines Gobos aus einer GDTF-Datei. Fehlt es, bleibt das Feld leer */
  goboUrl(file: string, name: string): string {
    const k = `${file}/${name}`; let u = this.urls.get(k); if (u === undefined) { const png = name ? this.src.image?.(file, name) : null; this.urls.set(k, (u = png ? URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: "image/png" })) : "data:image/gif;base64,R0lGODlhAQABAAAAACw=")); } return u;
  }
  static live(v: Viewer) { return Live.usable(v.renderer); }
  /** Effekte auslösen, solange `by` gedrückt ist. Nur in der Live-Ansicht */
  press(ids: string[], by: string) { if (this.view !== "live") return; this.live!.effects.press(ids, by); this.draw(); }
  release(by: string) { this.live?.effects.release(by); if (this.view === "live") this.draw(); }
  get laserOff() { return this.live?.lasers.off ?? true; }
  /** Alle Laser an oder aus, nur für die Live-Ansicht */
  switchLasers() { if (this.view !== "live") return; this.live!.lasers.off = !this.live!.lasers.off; this.live!.reset(); this.draw(); }
  /** Neue Lichtwerte zeigen, ohne die Oberfläche neu zu bauen (während an einem Regler gezogen wird) */
  relight() {
    for (const i of this.plan.items) { const p = this.plan.parts[i.part], o = this.objs.get(i.id); if ((p.beam || p.effect || p.laser) && o) this.pose(o, i, p); }
    if (this.view === "live") this.live!.show(this.objs.values(), new Map(this.plan.items.map((i) => [i.id, this.as(i)])));
    this.style(); this.draw();
  }
  /** Neue Stellungen zeigen, während an einem Regler gezogen wird */
  repose() { for (const i of this.plan.items) { const o = this.objs.get(i.id); if (o) this.pose(o, i, this.plan.parts[i.part]); } this.sound(); this.style(); this.draw(); }
  private sound() { this.cones?.removeFromParent(); this.cones?.traverse((o) => { (o as Mesh).geometry?.dispose(); }); this.cones = this.coverage && this.view !== "live" ? soundCones(this.active().filter((i) => this.seen(i)), this.plan.parts, this.sel) : null; if (this.cones) this.scene.add(this.cones); }
  head(id: string): { pan: number; tilt: number } | undefined { return this.objs.get(id)?.userData.head; }
  /** Wo der Strahl einer Lampe auftrifft */
  target(i: Item): Vector3 | null {
    if (i.aim) return new Vector3(...i.aim);
    const o = this.objs.get(i.id), t = o?.getObjectByName("tilt"); if (!o || !t) return null;
    const from = t.getWorldPosition(new Vector3()), dir = new Vector3(0, -1, 0).transformDirection(t.matrixWorld);
    return this.hit(new Raycaster(from.addScaledVector(dir, 350), dir, 0, 40000), true) ?? from.addScaledVector(dir, 6000);
  }
  /** Erster Treffer auf dem Aufbau (ohne Dachplane) oder dem Boden */
  private hit(ray: Raycaster, solid = false): Vector3 | null {
    const h = ray.intersectObjects([...this.objs.values()].filter((o) => o.visible && o.userData.part.layer !== "dach" && !(solid && o.userData.part.beam)), true)[0];
    return h?.point ?? ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
  }
  /** Fertig gerechnetes Bild in voller Auflösung */
  async picture(): Promise<Blob | null> {
    if (this.view !== "live") return null;
    this.saving = true; this.live!.reset();   // sonst mischen sich die laufenden Bilder ein
    try { for (let i = 0; i < 48; i++) { this.drawLive(performance.now(), 1); if (i % 8 === 7) { await new Promise((r) => requestAnimationFrame(r)); if ((this.view as View) !== "live") return null; } }
      this.drawLive(performance.now(), 1); return await new Promise<Blob | null>((r) => this.renderer.domElement.toBlob(r, "image/png"));
    } finally { this.saving = false; this.draw(); }
  }
  /** Neuer Plan: beide Kameras neu ausrichten. `play`: ein anderer Plan wurde geladen, seine Teile fliegen ein */
  start(play = true) {
    this.kept = null; this.fit(true); const fresh = this.first; this.first = false;
    if (fresh && this.intro && this.view === "3d") { this.intro.begin(this.objs, this.persp, this.c3.target); return; }
    this.endIntro(); if (this.calm || this.view !== "3d" || !(play || fresh)) return;
    this.intro = new Intro(this.scene, fresh ? START : AGAIN); this.intro.begin(this.objs, this.persp, this.c3.target); this.draw();
  }
  center(): Vec3 { const t = (this.deep ? this.c3 : this.c2!).target; return [t.x, t.y, t.z]; }

  // ---------- Inhalt ----------
  show(plan: Plan, sel: Iterable<string>, cables: Cable[] = this.cables) {
    this.cables = cables;
    this.plan = plan; this.sel = new Set(sel); this.lit = this.focus && this.view !== "live" ? new Set(membersOf(plan, this.focus).map((i) => i.id)) : this.pale && this.view !== "live" ? new Set(activeItems(plan).filter((i) => !this.pale!.has(i.id)).map((i) => i.id)) : null;
    const walls = JSON.stringify([plan.room, plan.rooms, this.inside?.room]); if (walls !== this.walls) { this.walls = walls; this.buildRoom(); }
    const keep = new Set(plan.items.map((i) => i.id));
    for (const [id, o] of this.objs) if (!keep.has(id)) { this.scene.remove(o); this.objs.delete(id); }
    const on = new Set(this.active().map((i) => i.id)), texts = new Map(Object.values(plan.parts).map((p) => [p.id, JSON.stringify(p)]));
    for (const i of plan.items) {
      const part = plan.parts[i.part], glass = !!part.bay && plan.level === "baugruppe", rail = part.bay ? railOf(i, part.bay) : null, text = texts.get(i.part)! + (i.finish ?? "") + rail + glass + (i.face ? JSON.stringify(i.face) : "") + (i.lids ? JSON.stringify(i.lids) : "") + (i.drawer ? JSON.stringify(i.drawer) : ""); let o = this.objs.get(i.id);
      if (o && o.userData.key !== text) { this.scene.remove(o); this.objs.delete(i.id); o = undefined; }
      if (!o) { o = this.build(part, i.finish, rail, glass, i.face, i); o.userData = { id: i.id, part, key: text, ...(glass ? { glass } : {}) }; this.objs.set(i.id, o); this.scene.add(o); }
      this.pose(o, this.as(i), part); o.visible = on.has(i.id) && this.seen(i);
    }
    this.grips(); if (this.tape) this.tape.list = [];
    this.feet(); this.chains(); this.wire(); this.sound();
    if (this.lane) { const h = this.reach(); this.way.low = h.min.y - 60; this.way.high = h.max.y + 60; this.keepLane(); }
    this.refresh();
  }
  /** Lampen an einer eigenen Klemme: Die eingebaute Klemme des Modells verschwindet */
  private grips() {
    const all = this.active(), P = this.plan.parts, held = seated(all, P), g = all.filter((i) => P[i.part].gdtf && P[i.part].beam), on = new Set(g.length ? mates([...g, ...all.filter((i) => P[i.part].rails.length)], P).filter((m) => m.system.startsWith("tube-")).map((m) => m.a.item) : []);
    for (const i of g) if (!on.has(i.id)) held.add(i.id);   // steht oder hängt ohne Rohr: GDTF kennt keine Klemme
    for (const [id, o] of this.objs) if ((o.userData.part as Part).beam) { o.userData.bare = held.has(id); const k = o.getObjectByName("klammer"); if (k) k.visible = !o.userData.bare; }
  }
  private cables: Cable[] = [];
  /** Lampen nach DMX-Werten, ohne den Plan zu ändern. null: wieder wie im Plan */
  private over = new Map<string, Driven>();
  private as(i: Item): Lit<Item> { const d = this.over.get(i.id); if (!d) return i; const { aim: _, ...rest } = i; return { ...rest, light: { ...i.light, ...d.light }, ...(d.color ? { color: d.color } : {}), ...(d.heads ? { heads: d.heads } : {}) }; }
  drive(on: Map<string, Driven> | null) {
    const was = this.over; this.over = on ?? new Map(); let n = 0;
    for (const i of this.plan.items) { const a = was.get(i.id), b = this.over.get(i.id), o = this.objs.get(i.id); if (!o || (!a && !b) || (a && b && JSON.stringify(a) === JSON.stringify(b))) continue; this.pose(o, this.as(i), this.plan.parts[i.part]); n++; }
    if (n) this.refresh();
  }
  /** Hängt jedes Kabel an das Teil, an dem es beginnt, damit es beim Bewegen des Racks mitgeht */
  private wire() {
    const by = new Map<string, Cable[]>(); for (const c of this.cables) (by.get(c.item) ?? by.set(c.item, []).get(c.item)!).push(c);
    for (const [id, o] of this.objs) {
      const list = by.get(id) ?? [], back = o.matrixWorld.clone().invert(), local = list.map((c) => ({ ...c, way: c.way.map((p) => new Vector3(...p).applyMatrix4(back).toArray().map((x) => Math.round(x * 10) / 10) as Vec3) })), key = JSON.stringify(local); if ((o.userData.cables ?? "[]") === key) continue;
      o.userData.cables = key; const old = o.getObjectByName("cables"); if (old) { wipe(old as Group); old.removeFromParent(); } if (!list.length) continue;
      const g = new Group(); g.name = "cables"; o.add(g);
      for (const c of local) { const t = new Mesh(tube(c.way, c.d / 2), new MeshStandardMaterial({ color: c.color, roughness: 0.75 })); t.name = "cable"; t.userData.own = true; t.raycast = () => {}; g.add(t); }
      o.updateMatrixWorld(true);
    }
  }
  /** Ein Modell ist da. Viele auf einmal werden zusammen beim nächsten Bild nachgezogen */
  private arrived(o: Group) { o.updateMatrixWorld(true); this.stale = true; if (this.view === "live") this.refresh(); else this.draw(); }
  private awaits(o: Group, p: Promise<unknown>) { const n = (d: number) => { const k = (this.pending.get(o) ?? 0) + d; if (k) this.pending.set(o, k); else this.pending.delete(o); }; n(1); void p.catch(() => {}).then(() => { n(-1); this.draw(); if (!this.pending.size) this.complete?.(); }); }
  /** Alle Modelle sind da */
  complete?: () => void; get loading() { return this.pending.size > 0; }
  private refresh() { this.stale = false; this.solid = null; if (this.view === "live") this.showLive(); this.style(); this.draw(); }
  /** Das Modell der Halle gehört nur beim Fliegen dazu: Von außen gesehen stünde es vor der Bühne */
  private showLive() { this.live!.show(this.objs.values(), new Map(this.plan.items.map((i) => [i.id, this.as(i)])), this.pilot ? this.shells : []); }
  private get shells() { return this.room.children.filter((g) => g.userData.shell); }

  // ---------- Fliegen (src/app/fly.ts) ----------
  private pilot: ((t: number) => void) | null = null; private ground: { pos: Vector3; quat: Quaternion; fov: number } | null = null; private solid: Body[] | null = null; private hulls = new WeakMap<BufferGeometry, Hull>();
  /** Gibt die Kamera an `pilot` ab, der vor jedem Bild gerufen wird. null: zurück an den Platz davor */
  fly(pilot: ((t: number) => void) | null) {
    if (!!pilot === !!this.pilot) { this.pilot = pilot; return; }
    if (pilot) { this.abort(); this.measure(null); this.endIntro(); this.ground = { pos: this.persp.position.clone(), quat: this.persp.quaternion.clone(), fov: this.persp.fov }; }
    else { this.persp.position.copy(this.ground!.pos); this.persp.quaternion.copy(this.ground!.quat); this.persp.fov = this.ground!.fov; this.persp.updateProjectionMatrix(); this.ground = null; }
    this.pilot = pilot; this.c3.enabled = !pilot && this.deep; for (const g of [this.marks, this.gizmo, this.rings, this.planes]) g.visible = !pilot;
    this.buildRoom(); this.refresh(); if (!pilot && this.deep) this.c3.update();
  }
  /** Kamera der Drohne, Ort in Metern */
  look(pos: Vector3, quat: Quaternion, fov: number) { const c = this.persp; c.position.copy(pos).multiplyScalar(1000); c.quaternion.copy(quat); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
  /** Startplatz in Metern: am Boden vor dem Aufbau, im selben Raum, mit Blick darauf */
  pad(): Vector3 {
    const b = this.reach(); if (b.isEmpty()) b.set(new Vector3(-1, 0, -1), new Vector3(1, 1, 1)); const c = b.getCenter(new Vector3()), at = new Vector3(c.x, 0, b.max.z + 5000);
    const rooms = this.plan.rooms ?? [], r = rooms.find((x) => x.id === this.inside?.room) ?? rooms.find((x) => boxOf(x).containsPoint(c)) ?? rooms.find((x) => x.shell);
    if (r) { const in_ = boxOf(r), edge = (v: number, k: "x" | "z") => Math.max(in_.min[k] + 1000, Math.min(in_.max[k] - 1000, v)); at.set(edge(at.x, "x"), in_.min.y, edge(at.z, "z")); }
    return at.multiplyScalar(0.001);
  }
  private solids(): Body[] {
    if (this.solid) return this.solid; const list: Body[] = []; this.room.updateMatrixWorld(true);
    for (const o of [...this.objs.values(), ...this.shells]) o.traverseVisible((n) => {
      const m = n as Mesh; if (!m.isMesh || m.name === "beam" || m.name === "lens") return; const g = m.geometry, p = g.getAttribute("position"); if (!p) return; if (!g.boundingBox) g.computeBoundingBox();
      list.push({ matrix: m.matrixWorld, inverse: m.matrixWorld.clone().invert(), box: g.boundingBox!.clone().applyMatrix4(m.matrixWorld), hull: () => { let h = this.hulls.get(g); if (!h) { let at: ArrayLike<number> = p.array; if (!(at instanceof Float32Array) || p.itemSize !== 3 || "data" in p) { const f = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { f[i * 3] = p.getX(i); f[i * 3 + 1] = p.getY(i); f[i * 3 + 2] = p.getZ(i); } at = f; } this.hulls.set(g, (h = new Hull({ at, index: g.index?.array ?? null }))); } return h; } });
    });
    return (this.solid = list);
  }
  /** Stößt eine Kugel (Meter) am Boden und mit `solid` an allem Sichtbaren an */
  bump(p: Vector3, r: number, solid: boolean): Vector3 | null {
    const at = p.clone().multiplyScalar(1000); let n = solid ? pushOut(this.solids(), at, r * 1000) : null, floor = 0;
    for (const x of this.plan.rooms ?? []) { const b = boxOf(x); if (!x.shell && b.min.y > floor && at.y > b.min.y - 500 && at.x > b.min.x && at.x < b.max.x && at.z > b.min.z && at.z < b.max.z) floor = b.min.y; }
    if (at.y < floor + r * 1000 && !(solid && at.y < floor - 1000)) { at.y = floor + r * 1000; n = n ? n.add(new Vector3(0, 1, 0)).normalize() : new Vector3(0, 1, 0); } if (n) p.copy(at).multiplyScalar(0.001); return n;
  }
  private walls = "";
  private active() { const l = activeItems(this.plan); return this.inside ? l.filter((i) => this.inside!.ids.has(i.id)) : l; }
  /** Füße hängen von den Nachbarn ab, deshalb nach jeder Änderung für alle Podeste */
  private feet() {
    const at = new Map<string, { at: [number, number][]; height: number }>();
    for (const f of feet(this.active(), this.plan.parts)) { const x = at.get(f.item) ?? { at: [], height: f.height }; x.at.push(f.at); at.set(f.item, x); }
    for (const [id, o] of this.objs) {
      const f = at.get(id), key = JSON.stringify(f);
      if (o.userData.part.origin !== "top" || o.userData.legs === key) continue;
      o.userData.legs = key; const old = o.getObjectByName("legs") as Mesh | undefined; old?.removeFromParent(); old?.geometry.dispose();
      const l = f && legs(o.userData.part, f.at, f.height); if (l) { l.name = "legs"; l.raycast = () => {}; o.add(l); }
    }
  }
  /** Kompressionsketten hinten am Line-Array. Sie hängen am Kompressionsrahmen und wandern mit ihm */
  private chains() {
    const items = this.active(), all = items.some((i) => this.plan.parts[i.part].press) ? mates(items, this.plan.parts) : [];
    for (const i of items) {
      const o = this.objs.get(i.id); if (!o || !this.plan.parts[i.part].press) continue; const a = arrayOf(i.id, items, this.plan.parts, all); let m = o.getObjectByName("kette") as Mesh | undefined; if (!a) { m?.removeFromParent(); continue; }
      if (!m) { m = new Mesh(CHAIN, STEEL); m.name = "kette"; m.raycast = () => {}; o.add(m); }
      const back = new Quaternion(...i.rot).invert(), [p, q] = chainOf(a.frame, i, this.plan.parts).map((x) => x.sub(new Vector3(...i.pos)).applyQuaternion(back)), d = q.clone().sub(p), l = d.length(); if (l < 1) continue;
      m.scale.set(11, l, 11); m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.divideScalar(l));
    }
  }
  /** Stellt bewegliche Teile und die Anschlagart im Modell ein. Nicht gewählte Anschlagarten werden ausgehängt */
  private stance(o: Group) {
    const part = o.userData.part as Part | undefined, i = o.userData.stance as Pick<Item, "joints" | "hitch"> | undefined; if (!part || !i) return;
    for (const j of part.motion ?? []) setJoint(o, j, i.joints?.[j.id] ?? 0);
    for (const [k, t] of (part.strands ?? []).entries()) {   // Kette: Strang in der aktuellen Länge
      const at = (e: typeof t.from) => new Vector3(...e.origin).applyMatrix4(partMatrix(part, i, e.part)), a = at(t.from), d = at(t.to).sub(a); let m = o.getObjectByName(`strand${k}`) as Mesh | undefined;
      if (!m) { m = new Mesh(CHAIN, STEEL); m.name = `strand${k}`; m.raycast = () => {}; o.add(m); }
      const l = d.length(); m.scale.set(t.d * 1.4, l, t.d * 1.4); m.position.copy(a).addScaledVector(d, 0.5); if (l > 0) m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.divideScalar(l));
    }
    if (!part.hitches) return;
    let all = o.userData.hitches as [Object3D, Object3D][] | undefined;
    if (!all) { all = []; o.traverse((n) => { if (n.userData.hitch) all!.push([n, n.parent!]); }); if (!all.length) return; o.userData.hitches = all; }
    const on = hitchOf(part, i)!.id; for (const [n, up] of all) if (n.userData.hitch === on) up.add(n); else n.removeFromParent();
  }
  private pose(o: Group, i: Lit<Pose & Pick<Item, "aim" | "color" | "light" | "joints" | "hitch">>, part: Part) {
    o.userData.stance = { joints: i.joints, hitch: i.hitch }; this.stance(o);
    o.position.set(...i.pos); o.quaternion.set(...i.rot); o.updateMatrixWorld(true);
    aimLamp(o, part, i, this.beams);
  }
  private build(part: Part, finish?: string, rail: number | null = null, glass = false, face?: Face, more: Pick<Item, "lids" | "drawer"> = {}): Group {
    const o = new Group(), body = part.bay ? plainCase(part, rail, glass) : shape(part, face); o.add(body); const only = part.layer === "buehne" ? FINISH.buehne : FINISH.traversen; if (finish) blacken(body, only);
    const m = part.model && "own" in part.model ? { file: part.model.own, own: true } : part.model;
    if (m && "file" in m) this.awaits(o, this.model(m.file, "own" in m).then((x) => { if (x) { body.clear(); body.add(x.clone()); if (finish) blacken(body, only); if (part.layer === "buehne") blacken(body, /^black$/); if (part.layer === "ton") { blacken(body, /^black$/, 0x2a2e35); blacken(body, /^hole$/, 0x0f1114); } if (part.hitches) blacken(body, /^black$/); this.stance(o); if (part.rig) { mountLamp(body, part); const k = body.getObjectByName("klammer"); if (k) k.visible = !o.userData.bare; const i = this.plan?.items.find((k) => k.id === o.userData.id); if (i) this.pose(o, i, part); } this.arrived(o); } }));   // bis dahin und ohne Netz: Kasten nach Maß
    if (m && "view" in m) this.awaits(o, Promise.all([frontTexture(this.src.viewUrl(m.view), part), frontTexture(this.src.viewUrl(m.view), part, "r").catch(() => null), deviceForm(this.src.viewUrl(m.view), part, () => this.src.forms()).catch(() => null)]).then(([t, back, form]) => { if (t) { body.clear(); body.add(device(part, t, back, form)); this.arrived(o); } }));
    const drawn = m && "kit" in m ? drawnKit(part, m.kit, this.src.drawUrl(), more.drawer) : part.bay?.body ? drawnCase(part, rail, glass, more.lids) : null;
    const dress = dressOf(part, face); if (dress) { const own = !!part.make, z = part.size[2] / 2; this.awaits(o, dressed(dress, z, z - (own ? part.size[2] : 2), () => this.src.connectors(), () => this.src.forms()).then((x) => { o.add(x); this.arrived(o); })); }
    if (drawn) this.awaits(o, drawn.then((x) => { if (x) { body.clear(); body.add(x); this.stance(o); this.arrived(o); } })); o.userData.drawn = drawn;
    return o;
  }
  /** Fertiges Teil für ein Vorschaubild */
  async object(part: Part): Promise<Group> { const o = this.build(part); await o.userData.drawn; o.userData = { part, stance: {} }; if (part.model && "file" in part.model) await this.model(part.model.file); if (part.model && "own" in part.model) await this.model(part.model.own, true); this.stance(o); aimLamp(o, part, { rot: [0, 0, 0, 1] }, false); return o; }
  private model(file: string, own = false) {
    let p = this.models.get(file);
    if (!p) { p = (own ? Promise.resolve().then(async () => { const d = await this.src.ownData(file); if (!d) throw new Error("fehlt"); return parseGlb(d); }) : new GLTFLoader().loadAsync(this.src.modelUrl(file)).then((g) => { g.scene.scale.setScalar(1000); return g.scene as Object3D; })).catch(() => { this.models.delete(file); return null; }); this.models.set(file, p); }
    return p;
  }
  private buildRoom() {
    const { width: w, depth: d, height: h } = this.plan.room; for (const s of this.room.children) if (s.userData.sign) ((s as Sprite).material.map!.dispose()); this.room.clear();
    const floor = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, -3, 0), new MeshBasicMaterial({ color: 0x1a202c, transparent: true, opacity: 0.55 }));
    const size = Math.ceil(Math.max(w, d) / 1000) * 1000, grid = new GridHelper(size, size / 1000, 0x4b5a78, 0x343f56); grid.position.y = -2;
    const box = new LineSegments(new EdgesGeometry(new BoxGeometry(w, h, d).translate(0, h / 2, 0)), new LineBasicMaterial({ color: 0x5f6f90 }));
    this.room.add(floor, grid, box);
    for (const r of this.plan.rooms ?? []) {
      if (this.inside && this.inside.room !== r.id) continue; const [x, y, z] = r.pos;
      const ground = new Mesh(new PlaneGeometry(r.width, r.depth).rotateX(-Math.PI / 2).translate(x, y - 1, z), new MeshBasicMaterial({ color: 0x31415f, transparent: true, opacity: 0.6, depthWrite: false })); ground.userData.room = r.id;
      const walls = new LineSegments(new EdgesGeometry(new BoxGeometry(r.width, r.height, r.depth).translate(x, y + r.height / 2, z)), new LineBasicMaterial({ color: 0x8fa3cc })), sign = label(r.name); sign.position.set(x - r.width / 2, y + r.height, z + r.depth / 2);
      this.room.add(ground, walls, sign); if (r.shell) void this.shell(r as Room & { shell: Shell });
    }
  }
  /** 3D-Modell des Raums. Im Plan durchscheinend, damit es nichts verdeckt */
  private async shell(r: Room & { shell: Shell }) {
    const now = this.walls, x = await this.model(r.shell.file, true); if (!x || now !== this.walls) return;
    const o = new Group(), body = x.clone(); body.scale.multiplyScalar(r.shell.unit); o.add(body); o.position.set(...settleShell(r)); o.userData.shell = true;
    if (this.pilot) body.traverse((m) => { if (!(m instanceof Mesh)) return; const g = m.geometry as BufferGeometry; if ((g.index ?? g.getAttribute("position")).count < 300000) queueMicrotask(() => m.add(new LineSegments(new EdgesGeometry(g, 30), HALL)));   // Kanten geben beim Fliegen Halt
      m.material = [m.material].flat().map((c: MeshStandardMaterial) => { const k = c.clone(); k.side = DoubleSide; return k; })[0]; });
    else if (!r.shell.solid) body.traverse((m) => { if (m instanceof Mesh) m.material = [m.material].flat().map((c: MeshStandardMaterial) => new MeshStandardMaterial({ color: c.color, roughness: 1, transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide }))[0]; });
    this.room.add(o); if (this.pilot) this.refresh(); this.draw();
  }
  private style() {
    wipe(this.glows); wipe(this.guide); this.gizmo.visible = false; this.rings.visible = false;
    if (!this.plan) return;
    if (this.view === "live") { wipe(this.alerts); this.aims(); return; }
    this.weigh(this.active()); this.gizmo.only = null; this.drawPlanes(); if (!this.seek && !this.task && !this.tape) { for (const r of this.handles.reads) this.sizeMark(r, this.planes); if (!this.frozen && !this.safe) for (const g of this.handles.grips) this.knob(g); } if (this.curve.length > 1) this.planes.add(this.stroke(this.curve, TRACE.own)); if (this.hub) { const u = 120, c = (x: number, y: number, z: number) => this.hub!.clone().add(new Vector3(x, y, z)); for (const d of [[u, 0, 0], [0, u, 0], [0, 0, u]]) this.planes.add(this.stroke([c(-d[0], -d[1], -d[2]), c(d[0], d[1], d[2])], TRACE.own)); }
    for (const id of this.plane.pair) { const o = this.objs.get(id); if (o?.visible && !this.sel.has(id)) this.outline(o, "pair"); }
    for (const id of this.sel) { const o = this.objs.get(id); if (o?.visible) this.outline(o); }
    const items = this.chosen();
    if (this.task) { this.showTask(); return; }
    if (this.tape) { this.showTape(); return; }
    if (this.seek) { this.showTrace(); return; }
    const plane = this.plane.on && guide(this.plan, this.plane.on), border = this.borders.find((b) => b.id === this.plane.on);
    if (plane && (plane.axis || plane.path) && border && !this.frozen && !this.safe) { this.gizmo.only = (g) => g.kind === "move"; this.gizmo.visible = true; new Box3().setFromPoints(border.q).getCenter(this.gizmo.position); this.gizmo.quaternion.identity(); return; }
    if (plane && border && !this.frozen && !this.safe) { const n = new Vector3(...plane.by).normalize(); this.gizmo.only = (g) => (g.kind === "move" && g.axis === 0) || (g.kind === "turn" && g.axis === 1); this.gizmo.visible = true; this.gizmo.position.copy(border.q[0]).add(border.q[2]).multiplyScalar(0.5); this.gizmo.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), n); return; }
    if (items.length && items.length < 30) this.dots(freeDocks(this.active(), this.plan.parts).filter((d) => this.sel.has(d.item) && this.plan.parts[items[0].part].origin !== "top").map((d) => d.at), 0x4b94f0);
    if (items.length === 1 && !this.plan.level?.startsWith("komp")) this.showRings(items[0].id);
    if (!items.length || items.some((i) => i.locked)) return;
    if (this.frozen || this.safe) return; this.gizmo.visible = true; this.gizmo.position.copy(this.pivot(items)); this.gizmo.quaternion.set(...(this.local && items.length === 1 ? items[0].rot : [0, 0, 0, 1] as Item["rot"]));
  }
  /** Umriss der Spiegelebenen, so groß wie der Aufbau. Die gewählte ist gefüllt */
  private drawPlanes() {
    for (const s of this.planes.children) if (s.userData.sign) ((s as Sprite).material.map!.dispose()); else if (!s.userData.own) (s as Mesh).geometry.dispose(); wipe(this.planes); this.borders = [];
    const list = guides(this.plan).filter(([id, p]) => !p.hidden || id === this.plane.on || id === this.plane.shown); if (!list.length || this.plan.level === "komponente") return;
    const b = new Box3(), one = new Box3(); for (const o of this.objs.values()) if (o.visible) b.union(one.setFromPoints(corners(o.userData.part)).applyMatrix4(o.matrixWorld)); if (b.isEmpty()) b.set(new Vector3(-2000, 0, -2000), new Vector3(2000, 2500, 2000)); b.expandByScalar(500); b.min.y = Math.max(b.min.y, 0);
    for (const [id, p] of list) {
      if (p.path) { const q = outline(p.path), s = label(p.name); this.planes.add(this.stroke(q, id === this.plane.on || id === this.plane.shown ? MIRROR.on : MIRROR.off)); s.position.copy(q[0]); s.visible = id !== this.plane.on || !this.handles.reads.length; this.planes.add(s); this.borders.push({ id, q, wide: s.userData.sign, sign: q[0] }); continue; }
      if (p.axis) {
        const n = new Vector3(...p.by).normalize(), at = new Vector3(...p.at), on = id === this.plane.on || id === this.plane.shown; let lo = Infinity, hi = -Infinity; for (let k = 0; k < 8; k++) { const t = new Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).sub(at).dot(n); lo = Math.min(lo, t); hi = Math.max(hi, t); }
        const from = at.clone().addScaledVector(n, lo), to = at.clone().addScaledVector(n, hi), s = label(p.name); this.planes.add(this.stroke([from, to], on ? MIRROR.on : MIRROR.off)); s.position.copy(to); this.planes.add(s); this.borders.push({ id, q: [from, to, to, to], wide: s.userData.sign }); continue;
      }
      const n = new Vector3(...p.by).normalize(), at = this.planeAt(p, b), u = Math.abs(n.y) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0).cross(n).normalize(), w = n.clone().cross(u).normalize(), on = id === this.plane.on || id === this.plane.shown; if (w.y < 0) w.negate(); let hu = 0, hw = 0;
      for (let k = 0; k < 8; k++) { const d = new Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).sub(at); hu = Math.max(hu, Math.abs(d.dot(u))); hw = Math.max(hw, Math.abs(d.dot(w))); }
      const c = (a: number, e: number) => at.clone().addScaledVector(u, a * hu).addScaledVector(w, e * hw), q = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], edge = new LineSegments2(new LineSegmentsGeometry().setPositions([0, 1, 1, 2, 2, 3, 3, 0].flatMap((k) => q[k].toArray())), on ? MIRROR.on : MIRROR.off); edge.raycast = () => {}; edge.renderOrder = 2; this.planes.add(edge);
      if (on) { const f = new Mesh(new BufferGeometry().setFromPoints([0, 1, 2, 0, 2, 3].map((k) => q[k])), new MeshBasicMaterial({ color: 0x3fd0d8, transparent: true, opacity: 0.14, side: DoubleSide, depthWrite: false })); f.userData.own = true; f.raycast = () => {}; this.planes.add(f); }
      const s = label(p.name); s.position.copy(q[3]); this.planes.add(s); this.borders.push({ id, q, wide: s.userData.sign });
    }
  }
  private borders: { id: string; q: Vector3[]; wide: number; /** Pfad: offene Linie mit dem Schild an dieser Stelle */ sign?: Vector3 }[] = [];
  /** Mitte der gezeigten Fläche: die Mitte des Aufbaus, auf die Ebene gefällt */
  private planeAt(p: MirrorPlane, b: Box3): Vector3 { const n = new Vector3(...p.by).normalize(), c = b.getCenter(new Vector3()); return c.addScaledVector(n, n.dot(new Vector3(...p.at).sub(c))); }
  /** Ebene, deren Rand oder Schild unter dem Zeiger liegt. Die Fläche selbst fängt keine Klicks ab */
  private planeHit(x: number, y: number): string | null {
    const W = this.host.clientWidth, H = this.host.clientHeight, at = (p: Vector3) => { const s = p.clone().project(this.cam); return Math.abs(s.z) > 1 ? null : new Vector2(((s.x + 1) / 2) * W, ((1 - s.y) / 2) * H); }, p = new Vector2(x, y);
    for (const b of this.borders) {
      const q = b.q.map(at), s = b.sign ? at(b.sign) : q[3], h = H * 0.036; if (s && x >= s.x && x <= s.x + h * b.wide && y <= s.y && y >= s.y - h) return b.id;
      for (let k = 0; k < (b.sign ? q.length - 1 : 4); k++) { const a = q[k], e = q[b.sign ? k + 1 : (k + 1) % 4]; if (!a || !e) continue; const d = e.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / (d.lengthSq() || 1))); if (a.addScaledVector(d, t).distanceTo(p) < 8) return b.id; }
    }
    return null;
  }
  private showRings(id: string) {
    const items = this.active(), axes = axesOf(id, items, this.plan.parts); if (!axes.length) return;
    this.rings.visible = true; this.rings.set(axes.map((axis) => {
      const o = this.objs.get(axis.kind === "turn" || axis.item !== id ? id : axis.item)!, p = new Vector3(); let reach = 0;
      for (const c of corners(this.plan.parts[(o.userData.part as Part).id])) { p.copy(c).applyMatrix4(o.matrixWorld).sub(axis.at); reach = Math.max(reach, p.addScaledVector(axis.dir, -p.dot(axis.dir)).length()); }
      return { axis, reach: Math.min(reach, 900) };
    }));
  }
  private chosen() { return this.active().filter((i) => this.sel.has(i.id) && this.seen(i)); }
  /** Auswahl samt allem, was fest damit verbunden ist oder mitfährt, die Auswahl zuerst */
  private fixedTo(ids: Iterable<string>): Item[] { const items = this.active(), first = new Set(ids), on = new Set(rigid(whole(first, items, this.scope), items)), list = items.filter((i) => on.has(i.id)); return [...list.filter((i) => first.has(i.id)), ...list.filter((i) => !first.has(i.id)), ...cargo(on, items, this.plan.parts)]; }
  /** Dreh- und Griffpunkt: bei einem Teil sein Ursprung (zum Beispiel die Rohrmitte einer Klammer), sonst die Mitte */
  pivot(items = this.chosen()): Vector3 {
    if (items.length === 1) return new Vector3(...items[0].pos);
    const b = new Box3(), one = new Box3(); for (const i of items) { const o = this.objs.get(i.id); if (o) b.union(one.setFromPoints(corners(this.plan.parts[i.part])).applyMatrix4(o.matrixWorld)); }
    return b.getCenter(new Vector3()).round();
  }
  /** Größe eines Bildpunkts in mm an dieser Stelle */
  private px(at: Vector3) {
    const h = this.host.clientHeight || 1;
    if (!this.deep) return (this.ortho.top - this.ortho.bottom) / this.ortho.zoom / h;
    return (2 * Math.tan((this.persp.fov * Math.PI) / 360) * Math.max(100, at.clone().sub(this.persp.position).dot(this.persp.getWorldDirection(new Vector3())))) / h;
  }
  private scaleGizmo() {
    if (this.rings.visible) this.rings.fit((at) => this.px(at));
    if (!this.gizmo.visible) return; const at = this.gizmo.position;
    this.gizmo.scale.setScalar(this.px(at) * 92);
    const items = this.chosen(), look = this.deep ? at.clone().sub(this.persp.position).normalize() : this.persp.getWorldDirection(new Vector3()).set(...DIR[this.view as keyof typeof DIR].look);
    this.gizmo.face(look, items.some((i) => this.plan.parts[i.part].origin === "top") ? 1 : undefined);   // Podeste bleiben waagerecht
  }
  /** Live-Ansicht: ausgewählte Lampen bekommen einen Punkt, ihr Zielpunkt einen Ring zum Ziehen */
  private aims() {
    this.ring = null; const l = this.active().filter((i) => this.sel.has(i.id) && this.plan.parts[i.part].beam), at: Vector3[] = [];
    for (const i of l) { const o = this.objs.get(i.id), t = this.target(i); if (o?.visible) this.outline(o); if (t) at.push(t); }
    if (!at.length) return;
    this.ring = at.reduce((s, x) => s.add(x), new Vector3()).divideScalar(at.length);
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; g.strokeStyle = "white"; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke(); g.fillStyle = "white"; g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill();
    const s = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), color: 0x4b94f0, depthTest: false, sizeAttenuation: false })); s.position.copy(this.ring); s.scale.setScalar(0.045); this.guide.add(s);
  }
  private ring: Vector3 | null = null; private saving = false;
  /** Markierung eines Teils: Umrandung, dazu eingefärbte Flächen. Geht beim Ziehen mit dem Teil mit */
  private outline(o: Group, look: Look = this.plan.items.find((i) => i.id === o.userData.id)?.locked ? "locked" : "on", into = this.glows, fill = true) {
    const p = o.userData.part as Part, hitch = hitchOf(p, o.userData.stance ?? {}), g = new Group(), arms = p.model && "shape" in p.model && p.model.arms, b = new Box3();
    if (arms) { b.set(new Vector3(-145, -145, -145), new Vector3(145, 145, 145)); for (const a of arms) b.expandByPoint(new Vector3(...a).multiplyScalar(355)); }
    else if (o.userData.stance?.joints && p.motion) { const back = o.matrixWorld.clone().invert(), one = new Box3(); o.traverse((n) => { const m = n as Mesh; if (!m.isMesh || m.name === "beam" || m.name.startsWith("strand")) return; m.geometry.computeBoundingBox(); b.union(one.copy(m.geometry.boundingBox!).applyMatrix4(back.clone().multiply(m.matrixWorld))); }); b.expandByScalar(4); }
    else { const e = hitch ? hitchBox(hitch) : extent(p); b.set(new Vector3(...e.min), new Vector3(...e.max)).expandByScalar(4); }
    const alarm = look === "over" || look === "warn", many = (alarm ? this.alarms.size > 12 : this.sel.size > 40) && look !== "snap";   // viele Teile: dünner, sonst deckt die Umrandung alles zu
    for (const [k, m] of (many ? [THIN[look as Exclude<Look, "snap">]] : [CASING, LINES[look]]).entries()) { const l = new LineSegments2(EDGES, m); b.getSize(l.scale); b.getCenter(l.position); l.renderOrder = 3 + k; g.add(l); }
    if (look !== "snap" && fill && (alarm || !this.alarms.has(o.userData.id)) && this.view !== "live") {
      const back = o.matrixWorld.clone().invert();
      o.traverse((n) => { const m = n as Mesh; if (!m.isMesh || m.name === "beam" || m.name === "lens" || m.name === "cable" || m.name === "form") return; const t = new Mesh(m.geometry, TINTS[look]); t.matrixAutoUpdate = false; t.matrix.multiplyMatrices(back, m.matrixWorld); t.renderOrder = 1; g.add(t); });
    }
    g.userData.of = o; g.position.copy(o.position); g.quaternion.copy(o.quaternion); into.add(g);
  }
  /** Rot auch ohne Last: mehr gesetzt als frei oder in der Materialliste gestrichen */
  flagged: string[] = [];
  private alarms = new Map<string, Alarm>(); private weighed = { key: "", took: 0, at: 0 };
  /**
   * Färbt Lasten rot, die nicht gehalten werden, und orange, was der Hersteller so nicht belegt. Das tragende Teil bekommt nur die Umrandung.
   * `items`: die Teile in ihrer Lage beim Ziehen. Ergebnis: Satz für den Hinweis
   */
  private weigh(items: Item[], moved = false, again = false): string {
    const w = this.weighed, t = performance.now(); if (moved && w.took > 12 && t - w.at < w.took * 6) { this.follow(this.alerts); return this.said; }   // große Pläne: nicht bei jedem Bild
    const list = this.plan.level === "komponente" ? [] : loads(items, this.plan.parts, this.plan.lift).filter(alarmOf), on = new Map<string, Alarm>(), by = new Map<string, Alarm>();
    for (const kind of ["warn", "over"] as const) for (const l of list) if (alarmOf(l) === kind) { for (const id of l.on) on.set(id, kind); for (const id of l.ids) by.set(id, kind); }
    for (const id of this.flagged) on.set(id, "over");
    this.alarms = new Map([...by, ...on]); w.took = performance.now() - t; w.at = t;
    const key = JSON.stringify([[...on], [...by]]);
    if (!moved || again || key !== w.key) { wipe(this.alerts); for (const [id, a] of this.alarms) { const o = this.objs.get(id); if (o?.visible) this.outline(o, a, this.alerts, on.has(id)); } w.key = key; } else this.follow(this.alerts);
    const own = list.filter((l) => [...l.ids, ...l.on].some((id) => this.sel.has(id))), worst = own.find((l) => l.state === "over") ?? own[0]; this.rings.tone = worst ? (worst.state === "over" ? 0xff4136 : 0xff9f1c) : MOTION;
    const top = moved && (own.find((l) => l.state === "over") ?? list.find((l) => l.state === "over") ?? worst);
    return (this.said = top ? `${top.state === "over" ? "Überlast" : "Nicht belegt"}: ${this.plan.parts[items.find((i) => i.id === top.ids[0])!.part].name}, ${top.kg.toLocaleString("de")} kg${top.limit ? ` von ${top.limit.toLocaleString("de")} kg` : ""}. ` : "");
  }
  private said = "";
  private follow(g: Group) { for (const x of g.children) { const o = x.userData.of as Group | undefined; if (o) { x.position.copy(o.position); x.quaternion.copy(o.quaternion); } } }
  /** Zieht die Markierungen den bewegten Teilen nach. Verstellen sich dabei Gelenke, werden sie neu gezeichnet */
  private trail(again: boolean) {
    if (again) { wipe(this.glows); for (const id of this.sel) { const o = this.objs.get(id); if (o?.visible) this.outline(o); } return; }
    this.follow(this.glows);
  }
  private dots(at: Vector3[], color: number, size = 45) {
    const m = new MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
    for (const p of at) { const s = new Mesh(BALL, m); s.position.copy(p); s.scale.setScalar(size); s.renderOrder = 5; this.guide.add(s); }
  }
  private strokes(at: Vector3[], color: ColorRepresentation, opacity = 0.9) {
    const l = new LineSegments(new BufferGeometry().setFromPoints(at), new LineBasicMaterial({ color, transparent: true, opacity, depthTest: false })); l.userData.own = true; l.renderOrder = 4; this.guide.add(l);
  }
  /** Zeigt, worin sich die Auswahl bewegt: Linie einer Achse, Netz einer Ebene oder Kreis beim Drehen, dazu das Lot auf den Boden */
  private track(kind: Handle["kind"], axis: Axis, at: Vector3, dir: Vector3, turned = 0) {
    const u = new Vector3(...([[0, 1, 0], [1, 0, 0], [1, 0, 0]] as Vec3[])[axis]), color = AXES[axis]; if (kind !== "turn" || this.local) u.applyQuaternion(this.gizmo.quaternion);
    const w = dir.clone().cross(u), l: Vector3[] = [], p = (a: number, b: number) => at.clone().addScaledVector(u, a).addScaledVector(w, b);
    if (kind === "move") l.push(at.clone().addScaledVector(dir, -20000), at.clone().addScaledVector(dir, 20000));
    else if (kind === "plane") for (let k = -4; k <= 4; k++) l.push(p(k * 500, -2000), p(k * 500, 2000), p(-2000, k * 500), p(2000, k * 500));
    else { const r = this.px(at) * 92 * 0.72; for (let k = 0; k < 72; k++) for (const j of [k, k + 1]) l.push(p(Math.cos((j * Math.PI) / 36) * r, Math.sin((j * Math.PI) / 36) * r)); for (const a of [0, turned]) l.push(at.clone(), p(r, 0).sub(at).applyAxisAngle(dir, a).add(at)); }
    this.strokes(l, color, kind === "plane" ? 0.45 : 0.9);
    if (this.view === "3d" && kind !== "turn" && at.y > 20) { const f = at.clone().setY(0), s = 120; this.strokes([at, f, f.clone().add(new Vector3(-s, 0, 0)), f.clone().add(new Vector3(s, 0, 0)), f.clone().add(new Vector3(0, 0, -s)), f.clone().add(new Vector3(0, 0, s))], 0xe8eaeb, 0.7); }
  }

  // ---------- Von Punkt zu Punkt ----------
  private task: { step: 1 | 2; list: Point[]; from?: Point; near?: Point; over: string | null } | null = null;
  /** Startet „Von Punkt zu Punkt“ mit der Auswahl */
  pointToPoint() {
    this.cancel(); const items = this.chosen(); if (!items.length || this.view === "live") return;
    this.task = { step: 1, over: null, list: items.flatMap((i) => points(i, this.plan.parts[i.part])) }; this.on.hint("Punkt am ausgewählten Teil anklicken. Escape bricht ab"); this.style(); this.draw();
  }
  /** Teil unter dem letzten Rechtsklick */
  under: string | null = null;
  get busy() { return !!this.task || this.dragging; }
  private dragging = false; private stopDrag = () => {};
  /** Bricht Ziehen oder „Von Punkt zu Punkt“ ab. Ergebnis: ob etwas lief */
  cancel(): boolean {
    if (!this.tape) return this.abort();
    if (this.tape.pts.length) { this.tape.pts = []; this.on.hint(this.askTape()); this.showTape(); this.draw(); } else { this.measure(null); this.on.measured?.(); }
    return true;
  }
  private abort(): boolean {
    const was = this.busy; if (!was) return false;
    this.stopDrag(); this.task = null; this.on.hint(""); this.show(this.plan, this.sel); return true;
  }
  private showTask() {
    const t = this.task!; wipe(this.guide);
    const list = t.step === 1 ? (this.sel.size > 12 ? t.list.filter((p) => p.item === t.over || p.rank === 0) : t.list) : t.list.filter((p) => p.item === t.over || (p.rank === 0 && this.shown.has(p)));
    const g = new BufferGeometry(), c = new Color(), rgb = new Float32Array(list.length * 3);
    g.setFromPoints(list.map((p) => p.at)); list.forEach((p, k) => c.set(p.rank === 0 ? 0xf2b13b : 0xe8eaeb).toArray(rgb, k * 3)); g.setAttribute("color", new BufferAttribute(rgb, 3));
    const m = new Points(g, new PointsMaterial({ size: 9 * this.renderer.getPixelRatio(), sizeAttenuation: false, vertexColors: true, map: disc(), alphaTest: 0.4, depthTest: false, transparent: true })); m.userData.own = true; m.renderOrder = 5; m.raycast = () => {}; this.guide.add(m);
    if (t.from) this.dots([t.from.at], 0x7cc4ff, this.px(t.from.at) * 7);
    if (t.near) { this.dots([t.near.at], 0x4fcf83, this.px(t.near.at) * 8); if (t.from) this.strokes([t.from.at, t.near.at], 0x4fcf83); }
  }
  /** Lagen der Auswahl, wenn der gewählte Punkt auf dem Ziel liegt */
  private taskPoses(): Map<string, Pose> | null {
    const t = this.task; if (t?.step !== 2 || !t.near) return null;
    const d = t.near.at.clone().sub(t.from!.at); return new Map(this.fixedTo(this.sel).map((i) => [i.id, { pos: i.pos.map((x, k) => Math.round((x + d.getComponent(k)) * 100) / 100) as Vec3, rot: i.rot }]));
  }
  /** Markanter Punkt unter dem Zeiger. `near`: Ecken und Mitten zählen nur an diesem Teil, Verbindungspunkte überall */
  private nearest(list: Point[], ray: Raycaster, near: string | null, every: boolean, onRails: boolean, x: number, y: number, reach = 16): Point | undefined {
    const r = this.renderer.domElement.getBoundingClientRect(), best: { p: Point; score: number }[] = [], seen = new Vector3(); this.shown.clear();
    const test = (p: Point) => { seen.copy(p.at).project(this.cam); if (Math.abs(seen.z) > 1) return; const d = Math.hypot(((seen.x + 1) / 2) * r.width - x, ((1 - seen.y) / 2) * r.height - y); if (d < 170) this.shown.add(p); if (d < reach) best.push({ p, score: d + p.rank * 3 + seen.z * 2 }); };
    for (const p of list) if (every || p.rank === 0 || p.item === near) test(p);
    const i = onRails && near && this.plan.items.find((k) => k.id === near);
    if (i) for (const tube of tubes(i, this.plan.parts[i.part])) test({ item: i.id, at: onTube(tube, ray.ray.origin, ray.ray.direction, this.grid), name: "Stelle auf dem Rohr", rank: 1.5 });
    return best.sort((a, b) => a.score - b.score)[0]?.p;
  }
  private overTask(ray: Raycaster, over: string | null, x: number, y: number) {
    const t = this.task!; t.over = over && (t.step === 1) === this.sel.has(over) ? over : null;
    t.near = this.nearest(t.list, ray, t.over, t.step === 1, t.step === 2, x, y);
    const name = t.near && this.plan.parts[this.plan.items.find((k) => k.id === t.near!.item)!.part].name;
    this.on.hint(t.near ? `${t.near.name}, ${name}${t.step === 1 ? "" : `, Höhe ${metres(t.near.at.y)}`}` : t.step === 1 ? "Punkt am ausgewählten Teil anklicken. Escape bricht ab" : "Zielpunkt an einem anderen Teil anklicken. Escape bricht ab");
    const poses = this.taskPoses(); for (const k of this.fixedTo(this.sel)) this.pose(this.objs.get(k.id)!, { ...k, ...poses?.get(k.id) }, this.plan.parts[k.part]);
    this.trail(false); this.showTask(); this.draw();
  }
  /** Verbindungspunkte anderer Teile erscheinen erst in der Nähe des Zeigers */
  private shown = new Set<Point>();
  private clickTask() {
    const t = this.task!; if (!t.near) return;
    if (t.step === 1) { const mine = new Set(this.fixedTo(this.sel).map((i) => i.id)); this.task = { step: 2, from: t.near, over: null, list: this.active().filter((i) => !mine.has(i.id) && this.seen(i)).flatMap((i) => points(i, this.plan.parts[i.part])) }; this.on.hint("Zielpunkt an einem anderen Teil anklicken. Escape bricht ab"); this.showTask(); this.draw(); return; }
    const poses = this.taskPoses()!; this.task = null; this.on.hint(""); this.on.move(poses, true);
  }

  // ---------- Messen ----------
  private tape: { way: Way; pts: Vector3[]; list: Point[]; near?: Point; over: string | null } | null = null;
  private readings: Reading[] = [];
  get measuring(): Way | null { return this.tape?.way ?? null; }
  /** Startet das Messen oder wechselt die Art, null beendet es und nimmt die Maße weg */
  measure(way: Way | null) {
    if (!way) { if (!this.tape) return; this.tape = null; this.readings = []; this.on.hint(""); }
    else { this.abort(); this.tape = { way, pts: [], over: null, list: this.tape?.list ?? [] }; this.on.hint(this.askTape()); }
    this.drawTapes(); this.style(); this.draw();
  }
  clearTapes() { this.readings = []; if (this.tape) this.tape.pts = []; this.drawTapes(); this.style(); this.draw(); }
  get measured() { return this.readings.length; }
  private askTape() { const t = this.tape!, n = t.pts.length; return `${t.way === "winkel" ? ["Punkt auf dem ersten Schenkel", "Scheitel des Winkels", "Punkt auf dem zweiten Schenkel"][n] : ["Ersten Punkt", "Zweiten Punkt"][n]} anklicken. Escape ${n ? "beginnt neu" : "beendet das Messen"}`; }
  private tapeList() { return this.active().filter((i) => this.seen(i)).flatMap((i) => points(i, this.plan.parts[i.part])); }
  private drawTapes() {
    for (const s of this.tapes.children) if (s.userData.sign) ((s as Sprite).material.map!.dispose()); wipe(this.tapes);
    const strokes = (l: [Vector3, Vector3][], color: number, opacity: number) => { if (!l.length) return; const m = new LineSegments(new BufferGeometry().setFromPoints(l.flat()), new LineBasicMaterial({ color, transparent: true, opacity, depthTest: false })); m.userData.own = true; m.renderOrder = 6; this.tapes.add(m); };
    for (const x of this.readings) { strokes(x.lines, 0xffd34d, 1); strokes(x.help, 0xe8eaeb, 0.55); const s = label(x.text); s.center.set(0.5, 0.5); s.position.copy(x.at); s.renderOrder = 7; this.tapes.add(s); }
  }
  private showTape() {
    const t = this.tape!; wipe(this.guide); const list = t.list.filter((p) => this.shown.has(p));
    if (list.length) this.dots(list.map((p) => p.at), 0xe8eaeb, this.px(list[0].at) * 3);
    for (const p of t.pts) this.dots([p], 0xffd34d, this.px(p) * 6);
    if (!t.near) return; this.dots([t.near.at], 0x4fcf83, this.px(t.near.at) * 7);
    const now = read(t.way, [...t.pts, t.near.at]); if (now) { this.strokes(now.lines.flat(), 0xffd34d); if (now.help.length) this.strokes(now.help.flat(), 0xe8eaeb, 0.55); } else if (t.pts.length) this.strokes([t.pts.at(-1)!, t.near.at], 0xffd34d);
  }
  private overTape(ray: Raycaster, hit: { id: string; at: Vector3 } | null, x: number, y: number, reach: number) {
    const t = this.tape!; t.over = hit?.id ?? null; if (!t.list.length) t.list = this.tapeList();
    const floor = () => ray.ray.intersectPlane(this.deep || this.view === "oben" ? new Plane(new Vector3(0, 1, 0), 0) : new Plane(new Vector3(...DIR[this.view as keyof typeof DIR].look), 0), new Vector3()), free = hit?.at ?? floor();
    t.near = this.nearest(t.list, ray, t.over, false, true, x, y, reach) ?? (free && free.length() < 100000 ? { item: "", at: free.round(), name: hit ? "Stelle auf der Oberfläche" : "Stelle auf dem Boden", rank: 4 } : undefined);
    const now = t.near && read(t.way, [...t.pts, t.near.at]); this.on.hint(now ? `${now.text}, ${now.more}` : t.near ? `${t.near.name}. ${this.askTape()}` : this.askTape());
    this.showTape(); this.draw();
  }
  private clickTape() {
    const t = this.tape!; if (!t.near) return; const same = t.pts.at(-1); if (same && same.distanceTo(t.near.at) < 0.5) return;
    t.pts.push(t.near.at.clone());
    if (t.pts.length >= need(t.way)) { const x = read(t.way, t.pts); t.pts = []; if (x) { this.readings.push(x); this.drawTapes(); this.on.hint(`${x.text}, ${x.more}`); } this.on.measured?.(); } else this.on.hint(this.askTape());
    this.showTape(); this.draw();
  }

  // ---------- Gurt, Pfad oder Mitte zeigen ----------
  private seek: Trace | null = null; private seekList: Point[] = [];
  /** Linie oder Kreis der ausgewählten Anordnung und seine Mitte */
  curve: Vector3[] = []; hub: Vector3 | null = null;
  /** Griffe und Maße der ausgewählten Anordnung oder des Pfads */
  handles: Marks = { grips: [], reads: [] };
  /** Maß mit Schild, beim Kreis der Durchmesser */
  private sizeMark(r: Size, to: Group) { if (!r.bare) to.add(this.stroke([r.from, r.to], TRACE.read)); const s = label(r.text); s.center.set(0.5, 0.5); s.position.copy(r.from).lerp(r.to, r.at ?? 0.5); s.renderOrder = 8; to.add(s); this.scaleSigns(); }
  private knob(g: Grip) { const s = new Sprite(KNOB()); s.position.copy(g.at); s.scale.setScalar(0.034); s.renderOrder = 9; s.raycast = () => {}; s.userData.own = s.userData.knob = true; this.planes.add(s); }
  private gripAt(x: number, y: number, reach: number): Grip | null { const W = this.host.clientWidth, H = this.host.clientHeight; let best: Grip | null = null, d = reach; for (const g of this.handles.grips) { const s = g.at.clone().project(this.cam); if (Math.abs(s.z) > 1) continue; const e = Math.hypot(((s.x + 1) / 2) * W - x, ((1 - s.y) / 2) * H - y); if (e < d) { d = e; best = g; } } return best; }
  get tracing() { return this.seek; }
  trace(t: Trace | null) { if (t) { this.abort(); this.measure(null); } this.seek = t; this.seekList = t && t.kind !== "rail" ? this.tapeList() : []; this.shown.clear(); this.style(); this.draw(); }
  private stroke(p: Vector3[], m: LineMaterial) { const l = new LineSegments2(new LineSegmentsGeometry().setPositions(p.slice(1).flatMap((x, k) => [...p[k].toArray(), ...x.toArray()])), m); l.raycast = () => {}; l.renderOrder = 6; return l; }
  private showTrace() {
    const t = this.seek!, add = (p: Vector3[], m: LineMaterial) => { const l = this.stroke(p, m); l.userData.line = true; this.guide.add(l); }; for (const l of this.guide.children) if (l.userData.line) (l as LineSegments2).geometry.dispose(); else if (l.userData.sign) (l as Sprite).material.map!.dispose(); wipe(this.guide);
    if (t.kind === "rail") { for (const l of t.lines) if (l !== t.over) add(l.pts.map((p) => new Vector3(...p)), TRACE.may); if (t.over) add(t.over.pts.map((p) => new Vector3(...p)), TRACE.now); return; }
    const list = this.seekList.filter((p) => this.shown.has(p)); if (list.length) this.dots(list.map((p) => p.at), 0xe8eaeb, this.px(list[0].at) * 3);
    const way = t.way(); if (way.length) add(way, TRACE.way); for (const p of t.pts) this.dots([p], 0xffd34d, this.px(p) * 6); if (t.at) this.dots([t.at], 0x4fcf83, this.px(t.at) * 7); for (const r of t.reads()) this.sizeMark(r, this.guide);
  }
  private overTrace(ray: Raycaster, hit: { id: string; at: Vector3 } | null, x: number, y: number, finger: boolean) {
    const t = this.seek!, W = this.host.clientWidth, H = this.host.clientHeight, see: Shown = (p) => { const s = p.clone().project(this.cam); return Math.abs(s.z) > 1 ? null : { x: ((s.x + 1) / 2) * W, y: ((1 - s.y) / 2) * H, z: s.z }; };
    t.up.set(...(this.view === "seite" ? [1, 0, 0] : this.view === "oben" || this.deep ? [0, 1, 0] : [0, 0, 1]) as Vec3);
    t.move(see, x, y, t.kind === "rail" ? (finger ? 36 : 22) : finger ? 28 : 16, () => {
      // Von vorn und von der Seite liegt alles in der Tiefe der Auswahl, von oben auf der Höhe, auf der sie steht
      const k = this.view === "seite" ? 0 : this.view === "oben" ? 1 : this.deep ? -1 : 2, flat = new Plane(new Vector3(...(k === 0 ? [1, 0, 0] : k === 2 ? [0, 0, 1] : [0, 1, 0]) as Vec3), k === 0 ? -t.base.x : k === 2 ? -t.base.z : 0);
      const point = this.nearest(this.seekList, ray, hit?.id ?? null, false, true, x, y, finger ? 28 : 16), free = (k < 0 || k === 1 ? hit?.at.clone() : null) ?? ray.ray.intersectPlane(flat, new Vector3()); if (!point && (!free || free.length() > 100000)) return null;
      const at = (point?.at ?? free!).clone(); if (!point) { if (this.grid) for (const j of [0, 1, 2]) { if (j === 1 && hit) continue; at.setComponent(j, Math.round(at.getComponent(j) / this.grid) * this.grid); } at.round(); }
      if (k === 0) at.x = t.base.x; else if (k === 2) at.z = t.base.z; else if (k === 1) at.y = t.base.y; return { at, name: point?.name ?? (hit && k < 2 && k !== 0 ? "Stelle auf der Oberfläche" : k === 0 || k === 2 ? "Freie Stelle" : "Stelle auf dem Boden") };
    });
    this.showTrace(); this.draw();
  }

  // ---------- Auswählen und Ziehen ----------
  private drag() {
    const el = this.renderer.domElement, ray = new Raycaster(), ptr = new Vector2();
    const lampAt = () => { const h = pick(); return !!h && !!this.plan.parts[this.plan.items.find((i) => i.id === h.id)!.part].beam; };
    /** `held`: laufender Griff auf ein Teil oder einen Pfeil, Bogen oder eine Fläche. `only`: mit X, Y oder Z auf eine Achse beschränkt */
    let held: { grip: Handle | null; motion?: { axis: Motion; radius: number }; plane?: { id: string; at: Vec3; by: Vec3 }; pull?: Grip; at: Vector3; pivot: Vector3; ray: Ray } | null = null, only: Axis | null = null, base: Item[] = [], poses: Map<string, Pose> | null = null, downAt = [0, 0], hitId: string | null = null, active = false, wasSelected = false, lastMove: PointerEvent | null = null, snapped = false, stuck = false, still = false, told = false;
    const aim = (e: PointerEvent | MouseEvent) => { const r = el.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, this.cam); };
    /** Durch die Dachplane und durchsichtige Gehäuse greift man hindurch, wenn dahinter etwas liegt */
    const pick = () => { let roof: { id: string; at: Vector3 } | null = null; for (const h of ray.intersectObjects([...this.objs.values()].filter((o) => o.visible && (!this.lit || this.lit.has(o.userData.id))), true)) for (let o: Object3D | null = h.object; o; o = o.parent) if (o.userData.id) { const x = { id: o.userData.id as string, at: h.point }; if (o.userData.part.layer !== "dach" && !o.userData.glass) return x; roof ??= x; break; } return roof; };
    /** Ein Finger trifft dünne Rohre selten genau: Im Umkreis zählt, was vorn liegt, sonst das Nächste etwas weiter außen */
    const touch = (e: PointerEvent | MouseEvent) => {
      aim(e); let best = pick(); if ((e as PointerEvent).pointerType !== "touch") return best;
      const r = el.getBoundingClientRect(), mid = ray.ray.clone(), far = (h: { at: Vector3 }) => h.at.clone().sub(mid.origin).dot(mid.direction);
      for (const d of [8, 16]) { for (let k = 0; k < 8; k++) { const x = e.clientX + d * Math.cos((k * Math.PI) / 4), y = e.clientY + d * Math.sin((k * Math.PI) / 4); ptr.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, this.cam); const h = pick(); if (h && (!best || far(h) < far(best) - 100)) best = h; } if (best) break; }
      aim(e); return best;
    };
    /** Kleine Teile liegen ganz zwischen den Griffen: Wer das Teil selbst trifft, zieht das Teil und nicht den Bogen davor */
    const gripAt = () => { const g = this.gizmo.pick(ray); if (!g || g.kind === "move") return g; const h = pick(); if (!h || !this.sel.has(h.id)) return g; const { min, max } = extent(this.objs.get(h.id)!.userData.part), size = Math.max(...max.map((x, k) => x - min[k])); return size / this.px(h.at) < 130 ? null : g; };
    const controls = (on: boolean) => { this.c3.enabled = on && this.deep; if (this.c2) this.c2.enabled = on; };

    // Live-Ansicht: Lampen anklicken, Zielpunkt ziehen. Teile verschieben geht hier nicht
    let ringFrom: Vector3 | null = null, ringAims = new Map<string, Vec3>(), ringNow: Map<string, Vec3> | null = null;
    const ringDrag = (e: PointerEvent) => {
      const r = el.getBoundingClientRect(); if (!this.ring) return;
      const q = this.ring.clone().project(this.persp), x = ((q.x + 1) / 2) * r.width + r.left, y = ((1 - q.y) / 2) * r.height + r.top;
      if (q.z > 1 || Math.hypot(e.clientX - x, e.clientY - y) > 22) return;
      ringFrom = this.ring.clone(); ringNow = null; controls(false); el.setPointerCapture(e.pointerId);
      ringAims = new Map(this.active().filter((i) => this.sel.has(i.id) && this.plan.parts[i.part].beam).map((i) => [i.id, (this.target(i) ?? ringFrom!).toArray() as Vec3]));
    };
    this.stopDrag = () => { if (held?.pull && active) this.on.grip?.(held.pull.id, held.pull.at, false, true); if (held?.plane && active) this.on.plane?.(held.plane.id, held.plane.at, held.plane.by, true); held = null; hitId = null; active = false; poses = null; only = null; still = true; this.dragging = false; controls(true); };
    el.addEventListener("pointerdown", (e) => {
      downAt = [e.clientX, e.clientY]; hitId = null; active = false; poses = null; held = null; only = null; stuck = false; still = false; lastMove = null;
      if (e.button !== 0 || e.ctrlKey) return;
      if (this.view === "live") { if (!this.safe) ringDrag(e); return; }
      aim(e); if (this.task || this.tape || this.seek) return;   // Klick zählt beim Loslassen, Ziehen dreht die Ansicht
      if (this.safe) return;
      { const r = el.getBoundingClientRect(), g = this.frozen ? null : this.gripAt(e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch" ? 26 : 13); if (g) { controls(false); el.setPointerCapture(e.pointerId); base = []; held = { grip: null, pull: g, at: g.at.clone(), pivot: g.at.clone(), ray: ray.ray.clone() }; this.dragging = true; return; } }
      const grab = this.rings.pick(ray);
      if (grab) { controls(false); el.setPointerCapture(e.pointerId); base = structuredClone(this.active()); stuck = !!base.find((i) => i.id === grab.axis.item)?.locked; held = { grip: null, motion: grab, at: grab.axis.at.clone(), pivot: grab.axis.at.clone(), ray: ray.ray.clone() }; this.dragging = true; return; }
      const edge = this.plane.on ? this.gizmo.pick(ray) : null, mirror = edge && guide(this.plan, this.plane.on);
      if (mirror) { controls(false); el.setPointerCapture(e.pointerId); base = []; held = { grip: edge, plane: { id: this.plane.on, at: [...mirror.at], by: [...mirror.by] }, at: this.gizmo.position.clone(), pivot: this.gizmo.position.clone(), ray: ray.ray.clone() }; this.dragging = true; return; }
      const grip = gripAt(), items = grip ? this.fixedTo(this.sel) : [];
      if (grip) { stuck = items.some((i) => i.locked); controls(false); el.setPointerCapture(e.pointerId); base = structuredClone(items); held = { grip, at: this.gizmo.position.clone(), pivot: this.gizmo.position.clone(), ray: ray.ray.clone() }; this.dragging = true; return; }
      const h = this.frozen ? null : pick();
      if (!h) return;
      hitId = h.id; wasSelected = this.sel.has(h.id); controls(false); el.setPointerCapture(e.pointerId);
      const group = whole([h.id], this.active(), this.scope);
      if (!wasSelected && !e.shiftKey) { this.sel = new Set(group); this.on.select(group); }
      base = structuredClone(this.fixedTo([...this.sel, ...group]));
      stuck = base.some((i) => i.locked); held = { grip: null, at: h.at.clone(), pivot: this.pivot(base), ray: ray.ray.clone() }; this.dragging = true;
    });
    /** Stelle, an der ein Sehstrahl die Achse durch `at` am nächsten trifft */
    const onAxis = (r: Ray, at: Vector3, dir: Vector3) => { const n = dir.clone().addScaledVector(r.direction, -dir.dot(r.direction)), l = n.lengthSq(); return l < 1e-3 ? null : r.origin.clone().sub(at).dot(n) / l; };
    /** Zug an einer Bewegungsachse: Kreis oder Doppelpfeil */
    const motion = (e: PointerEvent, { axis, radius }: { axis: Motion; radius: number }) => {
      let by: number | null = null; const edge = Math.abs(axis.dir.dot(ray.ray.direction)) < 0.2;
      if (axis.kind === "slide") { const a = onAxis(held!.ray, axis.at, axis.dir), b = onAxis(ray.ray, axis.at, axis.dir); if (a !== null && b !== null) by = b - a; }
      else if (edge) { const r = axis.zeroDir.clone().applyAxisAngle(axis.dir, (axis.value * Math.PI) / 180), t = axis.dir.clone().cross(r), at = axis.at.clone().addScaledVector(r, radius), a = onAxis(held!.ray, at, t), b = onAxis(ray.ray, at, t); if (a !== null && b !== null) by = ((b - a) / radius) * (180 / Math.PI); }   // Kreis genau von der Seite gesehen
      else { const plane = new Plane().setFromNormalAndCoplanarPoint(axis.dir, axis.at), a = held!.ray.intersectPlane(plane, new Vector3())?.sub(axis.at), b = ray.ray.intersectPlane(plane, new Vector3())?.sub(axis.at); if (a && b) by = (Math.atan2(a.clone().cross(b).dot(axis.dir), a.dot(b)) * 180) / Math.PI; }
      if (by === null) return;
      const grid = e.altKey ? 0 : axis.kind === "slide" ? this.grid : e.shiftKey ? 1 : axis.step ?? 5, shown = axis.value + axis.zero + by, value = (grid ? Math.round(shown / grid) * grid : Math.round(shown * 10) / 10) - axis.zero;
      poses = adjust(axis, value, base, this.plan.parts);
      for (const m of base) { const p = poses.get(m.id); this.pose(this.objs.get(m.id)!, { ...m, ...p }, this.plan.parts[m.part]); }
      const now = base.map((i) => ({ ...i, ...poses!.get(i.id) })), sel = [...this.sel][0], next = axesOf(sel, now, this.plan.parts).find((x) => x.key === axis.key), unit = axis.kind === "slide" ? " mm" : "°";
      wipe(this.guide); if (axis.kind !== "slide" && next) { const p = (deg: number) => axis.zeroDir.clone().applyAxisAngle(axis.dir, (deg * Math.PI) / 180).multiplyScalar(radius).add(axis.at); this.strokes([axis.at, p(axis.value), axis.at, p(next.value)], 0xd6a4ff); }
      const turned = [...poses.values()].some((p) => p.joints), heavy = this.weigh(this.active().map((i) => ({ ...i, ...poses!.get(i.id) })), true, turned);
      this.rings.visible = false; if (next) { this.rings.visible = true; this.rings.set([{ axis: next, reach: axis.kind === "slide" ? 0 : radius - this.px(axis.at) * 14 }]); this.rings.light(next); }
      this.gizmo.visible = false; this.trail(turned);
      const others = poses.size - 1; this.on.hint(`${heavy}${axis.name}: ${axis.control?.joints[0].label && axis.step ? `${axis.control.joints[0].label} ${Math.round(((next?.value ?? 0) - axis.min) / axis.step) + 1}` : `${Math.round((next?.value ?? 0) + axis.zero).toLocaleString("de").replace("-", "−")}${unit}`}${others > 0 ? `, ${others === 1 ? "ein Teil geht" : `${others} Teile gehen`} mit` : ""}. ${axis.kind === "slide" ? "Alt: ohne Raster" : axis.step ? "" : "Umschalt: 1°-Schritte, Alt: frei"}`); this.draw();
    };
    /** Zug an einer Spiegelebene: entlang ihrer Richtung oder um die Hochachse */
    const shiftPlane = (e: PointerEvent, p: { id: string; at: Vec3; by: Vec3 }) => {
      const what = guide(this.plan, p.id), axis = what?.axis || what?.path, n = axis ? this.gizmo.dir(held!.grip!.axis) : new Vector3(...p.by).normalize(); let at = new Vector3(...p.at), by = n.clone();
      if (held!.grip!.kind === "move") {
        const a = onAxis(held!.ray, held!.at, n), b = onAxis(ray.ray, held!.at, n); if (a === null || b === null) return; const from = at.dot(n), to = from + b - a, goal = this.grid && !e.altKey ? Math.round(to / this.grid) * this.grid : Math.round(to);
        at.addScaledVector(n, goal - from); this.on.plane?.(p.id, at.toArray() as Vec3, p.by, false); this.on.hint(`${what?.path ? "Pfad" : axis ? "Achse" : "Spiegelebene"} um ${signed(goal - from)} verschoben. Alt: ohne Raster`);
      } else {
        const up = new Vector3(0, 1, 0), plane = new Plane().setFromNormalAndCoplanarPoint(up, held!.pivot), a = held!.ray.intersectPlane(plane, new Vector3())?.sub(held!.pivot), b = ray.ray.intersectPlane(plane, new Vector3())?.sub(held!.pivot); if (!a || !b) return;
        let deg = (Math.atan2(a.clone().cross(b).y, a.dot(b)) * 180) / Math.PI; const step = e.altKey ? 0.1 : e.shiftKey ? 1 : 15; deg = Math.round(deg / step) * step + 0; by.applyAxisAngle(up, (deg * Math.PI) / 180); at = held!.pivot.clone();
        this.on.plane?.(p.id, at.toArray() as Vec3, by.toArray() as Vec3, false); this.on.hint(`Spiegelebene um ${deg.toLocaleString("de", { maximumFractionDigits: 1 }).replace("-", "−")}° gedreht. Umschalt: 1°-Schritte, Alt: frei`);
      }
    };
    /** Griff einer Anordnung oder eines Pfads: bleibt in seiner Ebene, von der Kante gesehen in der des Bildes */
    const draw = (e: PointerEvent, g: Grip, done: boolean) => {
      const look = new Vector3(); this.cam.getWorldDirection(look); const plane = new Plane().setFromNormalAndCoplanarPoint(Math.abs(g.flat.dot(ray.ray.direction)) > 0.08 ? g.flat : look, g.at), r = el.getBoundingClientRect(), list = g.free && !e.altKey ? this.tapeList() : [], near = list.length ? this.nearest(list, ray, null, false, true, e.clientX - r.left, e.clientY - r.top, 14) : undefined;
      let to = near?.at.clone() ?? ray.ray.intersectPlane(plane, new Vector3()); if (!to || to.length() > 1e6) return; if (!near && g.free && this.grid && !e.altKey) to = new Vector3(...to.toArray().map((x, k) => (Math.abs(x - g.at.getComponent(k)) < 0.5 ? x : Math.round(x / this.grid) * this.grid))); this.on.grip?.(g.id, to, e.altKey || !!near, done);
    };
    const move = (e: PointerEvent) => {
      if (!held || (!active && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4)) return;
      if (stuck) { this.on.hint(base.length > 1 ? "Gesperrte Teile in der Auswahl, sie bleibt stehen" : "Gesperrt. Entsperren mit Taste S oder Rechtsklick"); return; }
      active = true; aim(e); lastMove = e;
      if (held.motion) { motion(e, held.motion); return; }
      if (held.pull) { draw(e, held.pull, false); return; }
      if (held.plane) { shiftPlane(e, held.plane); return; }
      const free = e.altKey, view3 = this.view === "3d", grip: Handle | null = only !== null ? { kind: "move", axis: only } : held.grip;
      const own = !!held.grip && this.local && this.chosen().length === 1, dirOf = (k: Axis) => (own ? this.gizmo.dir(k) : new Vector3(...([0, 1, 2].map((j) => +(j === k)) as Vec3)));
      snapped = false; const ids = new Set(base.map((i) => i.id)), fixed = this.active().filter((i) => !ids.has(i.id) && this.seen(i));
      wipe(this.guide); let text = "", snap: ReturnType<typeof findSnap> = null; const d = new Vector3();
      if (grip?.kind === "turn") {
        const axis = dirOf(grip.axis), plane = new Plane().setFromNormalAndCoplanarPoint(axis, held.pivot), a = held.ray.intersectPlane(plane, new Vector3()), b = ray.ray.intersectPlane(plane, new Vector3()); if (!a || !b) return;
        a.sub(held.pivot); b.sub(held.pivot); let deg = (Math.atan2(a.clone().cross(b).dot(axis), a.dot(b)) * 180) / Math.PI; const by = free ? 0 : e.shiftKey ? 1 : 15; deg = (by ? Math.round(deg / by) * by : Math.round(deg * 10) / 10) + 0;
        poses = moved(base, Viewer.turn(axis, deg), held.pivot, held.pivot); this.track("turn", grip.axis, held.pivot, axis, (deg * Math.PI) / 180);
        text = `Drehen um die Achse ${WAY[grip.axis]}: ${deg.toLocaleString("de").replace("-", "−")}°. Umschalt: 1°-Schritte, Alt: frei`;
      } else {
        // Weg: entlang einer Achse, in einer Ebene oder in der Bildebene
        const flat: Axis = grip ? grip.axis : view3 || this.view === "oben" ? 1 : this.view === "seite" ? 0 : 2, dir = dirOf(flat);
        if (grip?.kind === "move") {
          const a = onAxis(held.ray, held.at, dir), b = onAxis(ray.ray, held.at, dir); if (a === null || b === null) { this.on.hint("Diese Achse zeigt genau auf dich, bitte die Ansicht drehen"); return; }
          d.copy(dir).multiplyScalar(b - a);
        } else { const plane = new Plane().setFromNormalAndCoplanarPoint(dir, held.at), a = held.ray.intersectPlane(plane, new Vector3()), b = ray.ray.intersectPlane(plane, new Vector3()); if (!a || !b) return; d.copy(b.sub(a)); if (d.length() > 80000) return; }
        const moving = base.map((i) => ({ ...i, pos: i.pos.map((x, k) => x + d.getComponent(k)) as Vec3 }));
        const reach = Math.max(Math.min(this.px(held.at.clone().add(d)) * 22, 700), this.grid * 0.6);
        // Ohne Griff zählt, was im Bild übereinander liegt. Mit Griff bleibt die Bewegung streng auf Achse oder Ebene
        if (this.snap && !free) snap = findSnap(moving, fixed, this.plan.parts, { reach, grid: this.grid, whole: !!assemblyOf(moving) || base.length === rigid([base[0].id], this.active()).length, ...(grip ? { only: { axis: dir.toArray() as Vec3, plane: grip.kind === "plane" } } : view3 ? { eye: this.persp.position.toArray() as Vec3 } : { view: DIR[this.view as keyof typeof DIR].look }) });
        if (!snap && this.grid && !free) {   // Raster nach dem ersten Teil, nur in Zugrichtung
          if (own && grip?.kind === "move") { const l = d.dot(dir), o = Math.round(l / this.grid) * this.grid - l; for (const m of moving) m.pos = m.pos.map((x, k) => x + dir.getComponent(k) * o) as Vec3; }
          else if (!own) { const o = moving[0].pos.map((x, k) => (Math.abs(d.getComponent(k)) > 0.01 ? Math.round(x / this.grid) * this.grid - x : 0)); for (const m of moving) m.pos = m.pos.map((x, k) => x + o[k]) as Vec3; }
        }
        const o = moving[0].pos.map((x, k) => (!own && Math.abs(d.getComponent(k)) > 0.01 ? Math.round(x) - x : 0));   // Alle Teile gleich weit, sonst verrutscht der Inhalt eines Gehäuses
        poses = snap?.poses ?? new Map(moving.map((m) => [m.id, { pos: m.pos.map((x, k) => Math.round((x + o[k]) * 100) / 100) as Vec3, rot: m.rot }]));
        const first = poses.get(base[0].id)!, went = first.pos.map((x, k) => x - base[0].pos[k]), now = held.pivot.clone().add(new Vector3(...went));
        this.track(grip?.kind ?? "plane", flat, snap ? new Vector3(...snap.at) : now, dir);
        const ways = went.map((x, k) => (Math.abs(x) >= 1 ? `${WAY[k]} ${signed(x)}` : "")).filter(Boolean).join(", ");
        const seat = snap && slotOf({ ...moving[0], ...poses.get(moving[0].id)! }, fixed, this.plan.parts);
        text = seat ? `Eingerastet ${seat.side}, HE ${number(seat, this.plan.parts[seat.case.part].bay!.he).toLocaleString("de")}` : snap ? `Eingerastet an ${this.plan.parts[this.plan.items.find((i) => i.id === snap!.to)!.part].name}, Höhe ${metres(snap.at[1])}` : `${grip?.kind === "move" ? `Nur ${WAY[flat]}` : FLAT[flat] + (flat === 1 ? ` auf Höhe ${metres(now.y)}` : "")}${ways ? `: ${ways}` : ""}. X, Y, Z: nur eine Achse, Alt: frei`;
        this.gizmo.position.copy(now);
      }
      for (const m of base) this.pose(this.objs.get(m.id)!, { ...m, ...poses.get(m.id)! }, this.plan.parts[m.part]);
      const swung = [...poses.values()].some((p) => p.joints); text = this.weigh(this.active().map((i) => ({ ...i, ...poses!.get(i.id) })), true, swung) + text; this.trail(swung);
      if (this.snap && grip?.kind !== "turn") { const sys = new Set(base.flatMap((m) => this.plan.parts[m.part].docks.map((k) => k.system))); this.dots(freeDocks(fixed, this.plan.parts).filter((f) => sys.has(f.dock.system) && this.plan.parts[base[0].part].origin !== "top").map((f) => f.at), 0xf2b13b); }
      if (snap) { this.dots([new Vector3(...snap.at)], 0x4fcf83, Math.min(80, this.px(new Vector3(...snap.at)) * 9)); const to = this.objs.get(snap.to); if (to) this.outline(to, "snap", this.guide); }
      snapped = !!snap; this.on.hint(text); this.draw();
    };
    el.addEventListener("pointermove", (e) => {
      if (ringFrom) { aim(e); const p = this.hit(ray, true); if (!p) return; const d = p.clampLength(0, 60000).sub(ringFrom); ringNow = new Map([...ringAims].map(([id, a]) => [id, a.map((x, k) => Math.round(x + d.getComponent(k))) as Vec3])); this.on.aim(ringNow, false); return; }
      if (held) { move(e); return; }
      if (e.buttons || this.view === "live") return;
      if (this.task) { aim(e); const r = el.getBoundingClientRect(); this.overTask(ray, pick()?.id ?? null, e.clientX - r.left, e.clientY - r.top); return; }
      if (this.tape) { aim(e); const r = el.getBoundingClientRect(); this.overTape(ray, pick(), e.clientX - r.left, e.clientY - r.top, 16); el.style.cursor = "crosshair"; return; }
      if (this.seek) { aim(e); const r = el.getBoundingClientRect(); this.overTrace(ray, pick(), e.clientX - r.left, e.clientY - r.top, false); el.style.cursor = "crosshair"; return; }
      if (this.gizmo.visible || this.rings.visible) { aim(e); const m = this.rings.pick(ray)?.axis ?? null, g = m ? null : gripAt(); el.style.cursor = g || m ? "grab" : ""; if (Number(this.gizmo.light(g)) | Number(this.rings.light(m))) this.draw(); if (m) { this.on.hint(m.name); told = true; } else if (told) { this.on.hint(""); told = false; } } else el.style.cursor = "";
    });
    /** X, Y und Z beschränken einen laufenden Zug auf eine Achse, noch einmal gibt ihn wieder frei */
    addEventListener("keydown", (e) => { const k = "xyz".indexOf(e.key.toLowerCase()); if (!held || !active || !lastMove || k < 0 || e.key.length !== 1 || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopImmediatePropagation(); only = only === k ? null : k as Axis; move(lastMove); }, true);
    const click = (e: PointerEvent) => e.type === "pointerup" && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4;
    const up = (e: PointerEvent) => {
      if (ringFrom) { ringFrom = null; controls(true); if (ringNow) this.on.aim(ringNow, true); return; }
      if (this.view === "live") {
        if (e.type !== "pointerup" || e.button !== 0 || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) >= 4) return;
        aim(e); const h = pick(), hp = h && this.plan.parts[this.plan.items.find((i) => i.id === h.id)!.part], lamp = hp && (hp.beam || hp.effect || hp.laser) ? h!.id : null;
        if (lamp) this.on.select(e.shiftKey ? (this.sel.has(lamp) ? [...this.sel].filter((x) => x !== lamp) : [...this.sel, lamp]) : [lamp]);
        return;
      }
      if (still) { still = false; return; }   // mit Escape abgebrochen
      if (click(e) && (e.button === 2 || (e.button === 0 && e.ctrlKey))) {
        if (this.task || this.tape || this.seek) return; aim(e); const h = pick(); this.under = h?.id ?? null;
        if (h && !this.sel.has(h.id)) this.on.select(whole([h.id], this.active(), this.scope)); else if (!h) this.on.select([]);
        this.on.menu(e.clientX, e.clientY); return;
      }
      if (this.task) { if (click(e) && e.button === 0) { aim(e); const r = el.getBoundingClientRect(); this.overTask(ray, pick()?.id ?? null, e.clientX - r.left, e.clientY - r.top); this.clickTask(); } return; }
      if (this.tape) { if (click(e) && e.button === 0) { aim(e); const r = el.getBoundingClientRect(); this.overTape(ray, pick(), e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch" ? 28 : 16); this.clickTape(); } return; }
      if (this.seek) { if (click(e) && e.button === 0) { aim(e); const r = el.getBoundingClientRect(); this.overTrace(ray, pick(), e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch"); this.seek.click(); } return; }
      if (!held) { if (this.safe && click(e) && e.button === 0) { const h = touch(e); this.on.select(h ? whole([h.id], this.active(), this.scope) : []); return; } if (click(e) && e.button === 0) { const r = el.getBoundingClientRect(), p = this.planeHit(e.clientX - r.left, e.clientY - r.top); if (p) this.on.pickPlane?.(p); else this.on.select([]); } return; }
      if (held.pull) { const g = held.pull; controls(true); this.dragging = false; held = null; if (active) this.on.grip?.(g.id, g.at, false, true); active = false; this.on.hint(""); return; }
      if (held.plane) { controls(true); this.on.hint(""); this.dragging = false; const p = held.plane, now = guide(this.plan, p.id); held = null; if (active && now) this.on.plane?.(p.id, now.at, now.by, true); active = false; return; }
      controls(true); this.on.hint(""); this.dragging = false; const done = active && poses && e.type === "pointerup" ? poses : null; held = null;
      if (done) this.on.move(done, snapped);
      else if (active) this.show(this.plan, this.sel);
      else if (e.shiftKey && hitId) { const s = new Set(this.sel); for (const id of whole([hitId], this.active(), this.scope)) if (wasSelected) s.delete(id); else s.add(id); this.on.select([...s]); }
      hitId = null; active = false; only = null;
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    // Doppeltipp: Nicht jeder Browser am Handy meldet ihn als Doppelklick
    let tap = { t: 0, x: 0, y: 0 }, twice = -1e4;
    el.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "touch" || !e.isPrimary || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) { tap.t = 0; return; }
      if (e.timeStamp - tap.t < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 24) { tap.t = 0; twice = e.timeStamp; double(e); } else tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    });
    el.addEventListener("dblclick", (e) => { if (e.timeStamp - twice > 600) double(e); });
    const double = (e: MouseEvent) => {
      if (this.tape) return; if (this.seek) { this.seek.finish(); return; } aim(e);
      if (this.view === "live") { const p = this.hit(ray, true), l = this.active().filter((i) => this.sel.has(i.id) && this.plan.parts[i.part].beam); if (p && l.length && !lampAt()) { this.on.aim(new Map(l.map((i) => [i.id, p.toArray().map(Math.round) as Vec3])), true); return; } const h = pick(); if (h && this.plan.parts[this.plan.items.find((i) => i.id === h.id)!.part].screen) this.on.open(h.id); return; }
      const h = touch(e), ground = h || this.task ? null : ray.intersectObjects(this.room.children, false).find((x) => x.object.userData.room); if (ground && !this.inside && !this.pale) { this.on.room(ground.object.userData.room); return; }
      if (!h && (this.focus || this.pale) && !this.task) { this.on.exit?.(); return; }
      if (h && !this.task && !this.on.open(h.id)) this.on.select(whole(connected(h.id, this.active(), this.plan.parts), this.active(), this.scope)); };
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  /** Drehachse der Taste R: senkrecht zum Bild, in 3D senkrecht zum Boden */
  axis(): Vector3 { return this.view === "3d" || this.view === "live" ? new Vector3(0, 1, 0) : new Vector3(...DIR[this.view].look).negate(); }
  static turn(axis: Vector3, deg: number) { return new Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180); }
}
