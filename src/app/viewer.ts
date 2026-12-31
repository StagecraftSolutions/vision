// Zeichenfläche: 3D und drei orthografische Ansichten, Auswählen und Ziehen.
import { AmbientLight, Box3, Box3Helper, BoxGeometry, Color, DirectionalLight, EdgesGeometry, Group, GridHelper, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MOUSE, type Object3D, OrthographicCamera, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster, Scene, SphereGeometry, Sprite, SpriteMaterial, CanvasTexture, Vector2, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { activeItems, extent, type Item, type Layer, type Part, type Plan, type Vec3 } from "../core/plan.ts";
import { only, whole } from "../core/build.ts";
import { feet } from "../core/feet.ts";
import { hitchBox, hitchOf, jointMatrix } from "../core/joints.ts";
import { connected, findSnap, freeDocks, type Pose } from "../core/snap.ts";
import { frontTexture } from "./front.ts";
import { parseGlb } from "./own.ts";
import { Live } from "./live.ts";
import { LOOK } from "../core/light.ts";
import { aimLamp, blacken, device, FINISH, legs, shape } from "./shapes.ts";

export type View = "live" | "3d" | "oben" | "vorn" | "seite";
const DIR: Record<Exclude<View, "3d" | "live">, { look: Vec3; up: Vec3 }> = {
  oben: { look: [0, -1, 0], up: [0, 0, -1] }, vorn: { look: [0, 0, -1], up: [0, 1, 0] }, seite: { look: [-1, 0, 0], up: [0, 1, 0] },
};
const FAR = 60000;
const corners = (p: Part) => { const { min, max } = extent(p); return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new Vector3(...([0, 1, 2].map((j) => (k >> j & 1 ? max : min)[j]) as Vec3))); };

export interface ViewerEvents {
  select(ids: string[]): void;
  /** nach dem Loslassen */
  move(poses: Map<string, Pose>): void;
  hint(text: string): void;
  /** Zielpunkte aus der Live-Ansicht, `done` nach dem Loslassen */
  aim(points: Map<string, Vec3>, done: boolean): void;
  /** Doppelklick. true: ist schon behandelt, sonst wählt er alles Verbundene */
  open(id: string): boolean;
}

/** Woher Modelle und Frontansichten kommen */
export interface Source { modelUrl(file: string): string; viewUrl(id: string): string; /** Eigene 3D-Datei */ ownData(key: string): ArrayBuffer | null }

export class Viewer {
  view: View = "3d";
  snap = true;
  grid = 100;
  beams = true;
  hidden = new Set<Layer>();
  private plan!: Plan;
  private sel = new Set<string>();
  private scene = new Scene();
  private renderer: WebGLRenderer;
  private persp = new PerspectiveCamera(45, 1, 50, 200000);
  private ortho = new OrthographicCamera(-1, 1, 1, -1, 10, FAR * 2);
  private c3: OrbitControls;
  private c2: OrbitControls | null = null;
  private room = new Group(); private objs = new Map<string, Group>(); private marks = new Group();
  private ambient = new AmbientLight(0xffffff, 1); private hemi = new HemisphereLight(0xffffff, 0x3a4152, 1); private sun = new DirectionalLight(0xffffff, 1.6);
  private live: Live | null = null; private overlay = new Scene(); private kept: { pos: Vector3; target: Vector3 } | null = null;
  private models = new Map<string, Promise<Object3D | null>>();
  private queued = false;
  private host: HTMLElement; private src: Source; private on: ViewerEvents;

  constructor(host: HTMLElement, src: Source, on: ViewerEvents) {
    this.host = host; this.src = src; this.on = on;
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.append(this.renderer.domElement);
    this.sun.position.set(4000, 9000, 6000);
    this.scene.add(this.room, this.marks, this.ambient, this.hemi, this.sun);
    this.drag();   // vor den Kamerasteuerungen anmelden: Ein Griff auf ein Teil bewegt das Teil, nicht die Kamera
    this.c3 = this.controls(this.persp);
    new ResizeObserver(() => this.resize()).observe(host);
    this.light(80);
  }
  private controls(cam: PerspectiveCamera | OrthographicCamera) {
    const c = new OrbitControls(cam, this.renderer.domElement);
    c.addEventListener("change", () => this.draw()); c.zoomToCursor = true;
    if (cam === this.ortho) { c.enableRotate = false; c.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN }; c.touches.ONE = 1; } else c.maxPolarAngle = Math.PI / 2 + 0.1;
    return c;
  }
  /** 3D-Ansicht und Live-Ansicht teilen sich die Kamera */
  private get deep() { return this.view === "3d" || this.view === "live"; }
  private get cam() { return this.deep ? this.persp : this.ortho; }
  draw() { if (this.queued) return; this.queued = true; requestAnimationFrame((t) => { this.queued = false; if (this.view === "live") { if (!this.saving) this.drawLive(t); } else this.renderer.render(this.scene, this.cam); }); }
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
    const from = this.view, live = v === "live";
    if (live && !this.live) this.live = new Live(this.renderer);
    // Jede der beiden räumlichen Ansichten behält ihre Kamera
    if (live !== (from === "live")) { const now = { pos: this.persp.position.clone(), target: this.c3.target.clone() }; if (this.kept) { this.persp.position.copy(this.kept.pos); this.c3.target.copy(this.kept.target); fit = false; } this.kept = now; }
    this.view = v; this.c3.enabled = this.deep; this.c3.maxPolarAngle = live ? Math.PI * 0.8 : Math.PI / 2 + 0.1; this.c2?.dispose(); this.c2 = null; if (this.deep) this.c3.update();
    if (live) this.live!.show(this.objs.values(), new Map(this.plan.items.map((i) => [i.id, i]))); else this.scene.add(this.marks);
    if (v !== "3d" && v !== "live") { this.ortho.up.set(...DIR[v].up); this.c2 = this.controls(this.ortho); }
    if (fit) this.fit(); this.style(); this.draw();
  }
  /** Zeigt Aufbau und Raum passend im Bild */
  fit() {
    const b = new Box3(), one = new Box3();
    for (const [id, o] of this.objs) if (o.visible) { const p = this.plan.parts[this.plan.items.find((i) => i.id === id)!.part]; b.union(one.setFromPoints(corners(p)).applyMatrix4(o.matrixWorld)); }
    const r = this.plan.room;
    if (b.isEmpty()) b.set(new Vector3(-r.width / 2, 0, -r.depth / 2), new Vector3(r.width / 2, r.height / 2, r.depth / 2));
    b.min.y = Math.min(b.min.y, 0);
    const c = b.getCenter(new Vector3()), s = b.getSize(new Vector3()), asp = this.persp.aspect;
    if (this.view === "live") return this.seat(b);
    if (this.view === "3d") {
      const d = Math.max(s.y, Math.max(s.x, s.z) / asp, this.plan.level === "komponente" ? 200 : 1500) / 2 / Math.tan((this.persp.fov * Math.PI) / 360);
      this.persp.position.copy(c).add(new Vector3(0.45, 0.42, 0.95).normalize().multiplyScalar(d * 1.1 + s.z / 2)); this.c3.target.copy(c); this.c3.update();
    } else {
      const look = new Vector3(...DIR[this.view].look), [w, h] = this.view === "oben" ? [s.x, s.z] : this.view === "vorn" ? [s.x, s.y] : [s.z, s.y];
      const half = Math.max(h, w / asp, this.plan.level === "komponente" ? 100 : 1000) * 0.6;
      this.ortho.top = half; this.ortho.bottom = -half; this.ortho.zoom = 1; this.ortho.position.copy(c).addScaledVector(look, -FAR); this.c2!.target.copy(c); this.resize(); this.c2!.update();
    }
    this.draw();
  }
  /** Platz im Publikum: Augenhöhe, mittig vor der Bühne */
  private seat(b: Box3) {
    const c = b.getCenter(new Vector3()), s = b.getSize(new Vector3()), half = Math.tan((this.persp.fov * Math.PI) / 360), d = Math.max(s.y * 0.62 / half, (s.x * 0.52) / half / this.persp.aspect, 2500);
    this.persp.position.set(c.x, 2700, b.max.z + d * 0.86); this.c3.target.set(c.x, b.min.y + s.y * 0.5, c.z); this.c3.update(); this.draw();
  }
  private keepAbove() { if (this.persp.position.y < 300) this.persp.position.y = 300; }
  static live(v: Viewer) { return Live.usable(v.renderer); }
  /** Neue Lichtwerte zeigen, ohne die Oberfläche neu zu bauen (während an einem Regler gezogen wird) */
  relight() {
    for (const i of this.plan.items) { const p = this.plan.parts[i.part], o = this.objs.get(i.id); if (p.beam && o) this.pose(o, i, p); }
    if (this.view === "live") this.live!.show(this.objs.values(), new Map(this.plan.items.map((i) => [i.id, i])));
    this.style(); this.draw();
  }
  /** Neue Stellungen zeigen, während an einem Regler gezogen wird */
  repose() { for (const i of this.plan.items) { const o = this.objs.get(i.id); if (o) this.pose(o, i, this.plan.parts[i.part]); } this.style(); this.draw(); }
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
  /** Neuer Plan: beide Kameras neu ausrichten */
  start() { this.kept = null; this.fit(); }
  center(): Vec3 { const t = (this.deep ? this.c3 : this.c2!).target; return [t.x, t.y, t.z]; }

  // ---------- Inhalt ----------
  show(plan: Plan, sel: Iterable<string>) {
    const old = this.plan; this.plan = plan; this.sel = new Set(sel);
    if (JSON.stringify(old?.room) !== JSON.stringify(plan.room)) this.buildRoom();
    const keep = new Set(plan.items.map((i) => i.id));
    for (const [id, o] of this.objs) if (!keep.has(id)) { this.scene.remove(o); this.objs.delete(id); }
    const on = new Set(activeItems(plan).map((i) => i.id)), texts = new Map(Object.values(plan.parts).map((p) => [p.id, JSON.stringify(p)]));
    for (const i of plan.items) {
      const part = plan.parts[i.part], text = texts.get(i.part)! + (i.finish ?? ""); let o = this.objs.get(i.id);
      if (o && o.userData.key !== text) { this.scene.remove(o); this.objs.delete(i.id); o = undefined; }
      if (!o) { o = this.build(part, i.finish); o.userData = { id: i.id, part, key: text }; this.objs.set(i.id, o); this.scene.add(o); }
      this.pose(o, i, part); o.visible = on.has(i.id) && !this.hidden.has(part.layer);
    }
    this.feet(); this.refresh();
  }
  private refresh() { if (this.view === "live") this.live!.show(this.objs.values(), new Map(this.plan.items.map((i) => [i.id, i]))); this.style(); this.draw(); }
  private active() { return activeItems(this.plan); }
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
  /** Stellt bewegliche Teile und die Anschlagart im Modell ein. Nicht gewählte Anschlagarten werden ausgehängt */
  private stance(o: Group) {
    const part = o.userData.part as Part | undefined, i = o.userData.stance as Pick<Item, "joints" | "hitch"> | undefined; if (!part || !i) return;
    for (const j of part.motion ?? []) { const n = o.getObjectByName(j.id); if (n) { jointMatrix(j, i.joints?.[j.id] ?? 0).decompose(n.position, n.quaternion, n.scale); n.position.divideScalar(1000); } }
    if (!part.hitches) return;
    let all = o.userData.hitches as [Object3D, Object3D][] | undefined;
    if (!all) { all = []; o.traverse((n) => { if (n.userData.hitch) all!.push([n, n.parent!]); }); if (!all.length) return; o.userData.hitches = all; }
    const on = hitchOf(part, i)!.id; for (const [n, up] of all) if (n.userData.hitch === on) up.add(n); else n.removeFromParent();
  }
  private pose(o: Group, i: Pose & Pick<Item, "aim" | "color" | "light" | "joints" | "hitch">, part: Part) {
    o.userData.stance = { joints: i.joints, hitch: i.hitch }; this.stance(o);
    o.position.set(...i.pos); o.quaternion.set(...i.rot); o.updateMatrixWorld(true);
    aimLamp(o, part, i, this.beams);
  }
  private build(part: Part, finish?: string): Group {
    const o = new Group(), body = shape(part); o.add(body); const only = part.layer === "buehne" ? FINISH.buehne : FINISH.traversen; if (finish) blacken(body, only);
    const m = part.model && "own" in part.model ? { file: part.model.own, own: true } : part.model;
    if (m && "file" in m) void this.model(m.file, "own" in m).then((x) => { if (x) { body.clear(); body.add(x.clone()); if (finish) blacken(body, only); if (part.layer === "buehne") blacken(body, /^black$/); if (part.layer === "ton") { blacken(body, /^black$/, 0x2a2e35); blacken(body, /^hole$/, 0x0f1114); } if (part.hitches) blacken(body, /^black$/); this.stance(o); this.refresh(); } });   // bis dahin und ohne Netz: Kasten nach Maß
    if (m && "view" in m) void frontTexture(this.src.viewUrl(m.view), part).then((t) => { if (t) { body.clear(); body.add(device(part, t)); this.refresh(); } });
    return o;
  }
  /** Fertiges Teil für ein Vorschaubild */
  async object(part: Part): Promise<Group> { const o = this.build(part); o.userData = { part, stance: {} }; if (part.model && "file" in part.model) await this.model(part.model.file); if (part.model && "own" in part.model) await this.model(part.model.own, true); this.stance(o); aimLamp(o, part, { rot: [0, 0, 0, 1] }, false); return o; }
  private model(file: string, own = false) {
    let p = this.models.get(file);
    if (!p) { p = (own ? Promise.resolve().then(() => { const d = this.src.ownData(file); if (!d) throw new Error("fehlt"); return parseGlb(d); }) : new GLTFLoader().loadAsync(this.src.modelUrl(file)).then((g) => { g.scene.scale.setScalar(1000); return g.scene as Object3D; })).catch(() => { this.models.delete(file); return null; }); this.models.set(file, p); }
    return p;
  }
  private buildRoom() {
    const { width: w, depth: d, height: h } = this.plan.room; this.room.clear();
    const floor = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, -3, 0), new MeshBasicMaterial({ color: 0x1a202c, transparent: true, opacity: 0.55 }));
    const size = Math.ceil(Math.max(w, d) / 1000) * 1000, grid = new GridHelper(size, size / 1000, 0x4b5a78, 0x343f56); grid.position.y = -2;
    const box = new LineSegments(new EdgesGeometry(new BoxGeometry(w, h, d).translate(0, h / 2, 0)), new LineBasicMaterial({ color: 0x5f6f90 }));
    this.room.add(floor, grid, box);
  }
  private style() {
    this.marks.clear();
    if (!this.plan) return;
    if (this.view === "live") { this.aims(); return; }
    for (const id of this.sel) { const o = this.objs.get(id); if (o?.visible) this.outline(o); }
    const items = this.active().filter((i) => this.sel.has(i.id));
    if (items.length && items.length < 30) this.dots(freeDocks(this.active(), this.plan.parts).filter((d) => this.sel.has(d.item) && this.plan.parts[items[0].part].origin !== "top").map((d) => d.at), 0x4b94f0);
  }
  /** Live-Ansicht: ausgewählte Lampen bekommen einen Punkt, ihr Zielpunkt einen Ring zum Ziehen */
  private aims() {
    this.ring = null; const l = this.active().filter((i) => this.sel.has(i.id) && this.plan.parts[i.part].beam), at: Vector3[] = [];
    for (const i of l) { const o = this.objs.get(i.id), t = this.target(i); if (o?.visible) this.outline(o); if (t) at.push(t); }
    if (!at.length) return;
    this.ring = at.reduce((s, x) => s.add(x), new Vector3()).divideScalar(at.length);
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; g.strokeStyle = "white"; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke(); g.fillStyle = "white"; g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill();
    const s = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), color: 0x4b94f0, depthTest: false, sizeAttenuation: false })); s.position.copy(this.ring); s.scale.setScalar(0.045); this.marks.add(s);
  }
  private ring: Vector3 | null = null; private saving = false;
  private outline(o: Group) {
    const p = o.userData.part as Part, hitch = hitchOf(p, o.userData.stance ?? {}), e = hitch ? hitchBox(hitch) : extent(p), s = e.max.map((x, k) => x - e.min[k] + 8) as Vec3, m = e.max.map((x, k) => (x + e.min[k]) / 2) as Vec3;
    const arms = p.model && "shape" in p.model && p.model.arms;
    if (arms) { const b = new Box3(new Vector3(-145, -145, -145), new Vector3(145, 145, 145)); for (const a of arms) b.expandByPoint(new Vector3(...a).multiplyScalar(355)); const x = new Box3Helper(b, 0x4b94f0), g = new Group(); g.position.copy(o.position); g.quaternion.copy(o.quaternion); g.add(x); this.marks.add(g); return; }
    const l = new LineSegments(new EdgesGeometry(new BoxGeometry(...s).translate(...m)), new LineBasicMaterial({ color: 0x4b94f0, depthTest: false }));
    l.position.copy(o.position); l.quaternion.copy(o.quaternion); this.marks.add(l);
  }
  private dots(at: Vector3[], color: number, size = 45) {
    const g = new SphereGeometry(size, 12, 8), m = new MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
    for (const p of at) { const s = new Mesh(g, m); s.position.copy(p); s.renderOrder = 2; this.marks.add(s); }
  }

  // ---------- Auswählen und Ziehen ----------
  private drag() {
    const el = this.renderer.domElement, ray = new Raycaster(), ptr = new Vector2();
    const lampAt = () => { const h = pick(); return !!h && !!this.plan.parts[this.plan.items.find((i) => i.id === h.id)!.part].beam; };
    let start: Vector3 | null = null, plane = new Plane(), base: Item[] = [], poses: Map<string, Pose> | null = null, downAt = [0, 0], hitId: string | null = null, active = false, wasSelected = false;
    const aim = (e: PointerEvent | MouseEvent) => { const r = el.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, this.cam); };
    /** Durch die Dachplane greift man hindurch, wenn dahinter etwas liegt */
    const pick = () => { let roof: { id: string; at: Vector3 } | null = null; for (const h of ray.intersectObjects([...this.objs.values()].filter((o) => o.visible), true)) for (let o: Object3D | null = h.object; o; o = o.parent) if (o.userData.id) { const x = { id: o.userData.id as string, at: h.point }; if (o.userData.part.layer !== "dach") return x; roof ??= x; break; } return roof; };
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
    el.addEventListener("pointerdown", (e) => {
      downAt = [e.clientX, e.clientY]; hitId = null; active = false; poses = null; start = null;
      if (e.button !== 0) return;
      if (this.view === "live") { ringDrag(e); return; }
      aim(e); const h = pick();
      if (!h) return;
      hitId = h.id; wasSelected = this.sel.has(h.id); controls(false); el.setPointerCapture(e.pointerId);
      if (!wasSelected && !e.shiftKey) { this.sel = new Set([h.id]); this.on.select([h.id]); }
      const held = new Set(whole([...this.sel, h.id], this.active())); base = this.plan.items.filter((i) => held.has(i.id)).map((i) => structuredClone(i));
      plane.setFromNormalAndCoplanarPoint(this.view === "3d" ? new Vector3(0, 1, 0) : new Vector3(...DIR[this.view as keyof typeof DIR].look), h.at); start = h.at.clone();
    });
    el.addEventListener("pointermove", (e) => {
      if (ringFrom) { aim(e); const p = this.hit(ray, true); if (!p) return; const d = p.clampLength(0, 60000).sub(ringFrom); ringNow = new Map([...ringAims].map(([id, a]) => [id, a.map((x, k) => Math.round(x + d.getComponent(k))) as Vec3])); this.on.aim(ringNow, false); return; }
      if (!start || (!active && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4)) return;
      active = true; aim(e);
      const p = ray.ray.intersectPlane(plane, new Vector3());
      if (!p) return;
      const d = p.sub(start), moving = base.map((i) => ({ ...i, pos: i.pos.map((x, k) => x + d.getComponent(k)) as Vec3 })), ids = new Set(base.map((i) => i.id)), fixed = this.active().filter((i) => !ids.has(i.id) && !this.hidden.has(this.plan.parts[i.part].layer));
      const px = this.view === "3d" ? (2 * Math.tan((this.persp.fov * Math.PI) / 360) * this.persp.position.distanceTo(p.add(start))) / el.clientHeight : (this.ortho.top - this.ortho.bottom) / this.ortho.zoom / el.clientHeight;
      const snap = this.snap && !e.altKey ? findSnap(moving, fixed, this.plan.parts, { reach: Math.max(Math.min(px * 22, 700), this.grid * 0.6), grid: this.grid, whole: !!only(moving), view: this.view === "3d" ? undefined : DIR[this.view as keyof typeof DIR].look }) : null;
      if (!snap && this.grid && !e.altKey) {   // Raster nach dem ersten Teil, nur in Zugrichtung
        const o = moving[0].pos.map((x, k) => (Math.abs(d.getComponent(k)) > 0.01 ? Math.round(x / this.grid) * this.grid - x : 0));
        for (const m of moving) m.pos = m.pos.map((x, k) => x + o[k]) as Vec3;
      }
      poses = snap?.poses ?? new Map(moving.map((m) => [m.id, { pos: m.pos.map((x) => Math.round(x)) as Vec3, rot: m.rot }]));
      for (const m of moving) this.pose(this.objs.get(m.id)!, { ...m, ...poses.get(m.id)! }, this.plan.parts[m.part]);
      this.marks.clear(); for (const m of moving) this.outline(this.objs.get(m.id)!);
      if (this.snap) { const sys = new Set(moving.flatMap((m) => this.plan.parts[m.part].docks.map((k) => k.system))); this.dots(freeDocks(fixed, this.plan.parts).filter((f) => sys.has(f.dock.system) && this.plan.parts[moving[0].part].origin !== "top").map((f) => f.at), 0xf2b13b); }
      if (snap) this.dots([new Vector3(...snap.at)], 0x4fcf83, 80);
      this.on.hint(snap ? `Eingerastet an ${this.plan.parts[this.plan.items.find((i) => i.id === snap.to)!.part].name}` : "Alt halten: ohne Einrasten und Raster");
      this.draw();
    });
    const up = (e: PointerEvent) => {
      if (ringFrom) { ringFrom = null; controls(true); if (ringNow) this.on.aim(ringNow, true); return; }
      if (this.view === "live") {
        if (e.type !== "pointerup" || e.button !== 0 || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) >= 4) return;
        aim(e); const h = pick(), lamp = h && this.plan.parts[this.plan.items.find((i) => i.id === h.id)!.part].beam ? h.id : null;
        if (lamp) this.on.select(e.shiftKey ? (this.sel.has(lamp) ? [...this.sel].filter((x) => x !== lamp) : [...this.sel, lamp]) : [lamp]);
        return;
      }
      if (!start && !hitId) { if (e.type === "pointerup" && e.button === 0 && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4) this.on.select([]); return; }
      controls(true); this.on.hint("");
      if (active && poses && e.type === "pointerup") this.on.move(poses);
      else if (active) this.show(this.plan, this.sel);
      else if (e.shiftKey && hitId) { const s = new Set(this.sel); if (wasSelected) s.delete(hitId); else s.add(hitId); this.on.select([...s]); }
      start = null; hitId = null; active = false;
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("dblclick", (e) => {
      aim(e);
      if (this.view === "live") { const p = this.hit(ray, true), l = this.active().filter((i) => this.sel.has(i.id) && this.plan.parts[i.part].beam); if (p && l.length && !lampAt()) this.on.aim(new Map(l.map((i) => [i.id, p.toArray().map(Math.round) as Vec3])), true); return; }
      const h = pick(); if (h && !this.on.open(h.id)) this.on.select([...connected(h.id, this.active(), this.plan.parts)]); });
  }
  /** Drehachse der Taste R: senkrecht zum Bild, in 3D senkrecht zum Boden */
  axis(): Vector3 { return this.view === "3d" || this.view === "live" ? new Vector3(0, 1, 0) : new Vector3(...DIR[this.view].look).negate(); }
  static turn(axis: Vector3, deg: number) { return new Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180); }
}
