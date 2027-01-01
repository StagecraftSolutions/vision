// Intro beim Laden der Seite und, kürzer, bei jedem weiteren Plan: Umrisse aller Teile stehen sofort an ihrem Platz, die Teile fliegen
// aus dem Nebel dorthin, sobald ihr Modell da ist. Verändert wird nur für den Augenblick des Zeichnens, die echte Lage bleibt unberührt.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, EdgesGeometry, Euler, FogExp2, type Group, LineBasicMaterial, LineSegments, Mesh, type Object3D, type PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector3, type WebGLRenderer } from "three";
import { Intro as Timeline, type Pace } from "../core/intro.ts";
import { extent, type Part, type Vec3 } from "../core/plan.ts";
import { NOISE } from "./live.ts";

const MIST = 0x8792a6, CUBE = new EdgesGeometry(new BoxGeometry(1, 1, 1)).getAttribute("position");
const F_MIST = /* glsl */ `precision highp float; uniform vec3 uColor; uniform float uAmount, uTime, uAspect; varying vec2 vUv; ${NOISE}
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.) * 2.4; float t = uTime * .22, w = n3(vec3(p * .9 + vec2(t, 0.), t)) * .4;
  float n = n3(vec3(p * 1.3 + w + vec2(t * .8, -t * .3), t * .8)) * .55 + n3(vec3(p * 2.9 - w + vec2(-t, t * .4), t * 1.3 + 7.)) * .3 + n3(vec3(p * 6.5 + w, t * 1.9 + 3.)) * .15;
  float a = smoothstep(1. - uAmount * 1.15, 1.45 - uAmount * .9, n + .12 * (1. - vUv.y)) * min(1., uAmount * 1.6);
  gl_FragColor = vec4(mix(uColor * .55, uColor, n), a * .9);
  #include <colorspace_fragment>
}`;

export class Intro {
  private time: Timeline | null = null; private last = 0; private clock = 0;
  private fog = new FogExp2(MIST, 0); private frame: LineSegments | null = null; private ids: string[] = []; private reach = 20000;
  private over = new Scene(); private mist: ShaderMaterial; private off = new AbortController();
  private scene: Scene; private pace: Pace;

  constructor(scene: Scene, pace: Pace) {
    this.scene = scene; this.pace = pace; scene.fog = this.fog;   // bleibt danach mit Dichte 0, sonst müssten am Ende alle Materialien neu übersetzt werden
    this.mist = new ShaderMaterial({ uniforms: { uColor: { value: new Color(MIST) }, uAmount: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1 } }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: F_MIST, transparent: true, depthTest: false, depthWrite: false });
    const m = new Mesh(new PlaneGeometry(2, 2), this.mist); m.frustumCulled = false; this.over.add(m);
    for (const e of ["pointerdown", "wheel", "keydown"]) addEventListener(e, () => this.time?.hurry(), { capture: true, passive: true, signal: this.off.signal });
  }
  /** Der Plan ist gelesen: Umrisse aufstellen, Teile auf den Weg schicken */
  begin(objs: Map<string, Group>, cam: PerspectiveCamera, target: Vector3) {
    const seen = [...objs].filter(([, o]) => o.visible), pos = new Float32Array(seen.length * CUBE.count * 3), v = new Vector3(), eye = cam.position.clone().sub(target); this.reach = eye.length(); eye.setY(0).normalize();
    this.ids = seen.map(([id]) => id);
    seen.forEach(([, o], n) => { const { min, max } = extent(o.userData.part as Part); for (let k = 0; k < CUBE.count; k++) v.fromBufferAttribute(CUBE, k).set(...([v.x, v.y, v.z].map((x, j) => (x < 0 ? min : max)[j]) as Vec3)).applyMatrix4(o.matrixWorld).toArray(pos, (n * CUBE.count + k) * 3); });
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(pos, 3)).setAttribute("color", new BufferAttribute(new Float32Array(seen.length * CUBE.count * 4).fill(1), 4));
    this.frame = new LineSegments(g, new LineBasicMaterial({ color: 0x7cc4ff, vertexColors: true, transparent: true, depthWrite: false, fog: false })); this.frame.frustumCulled = false; this.frame.raycast = () => {}; this.scene.add(this.frame);
    this.time = new Timeline(seen.map(([id, o]) => ({ id, layer: (o.userData.part as Part).layer, at: o.position.toArray() })), [eye.x, 0, eye.z], this.pace);
  }
  /** Zeichnet ein Bild. false: Intro ist vorbei */
  render(gl: WebGLRenderer, cam: PerspectiveCamera, objs: Map<string, Group>, waits: (o: Object3D) => boolean, hide: Object3D[], now: number): boolean {
    const dt = this.last ? Math.max(0, now - this.last) / 1000 : 0; this.last = now; this.clock += Math.min(dt, 0.07);
    const time = this.time; time?.tick(dt, (id) => { const o = objs.get(id); return !!o && waits(o); }); if (time ? time.done : this.clock > 3) return false;   // ohne Plan, etwa hinter der Startseite, nicht endlos zeichnen
    const mist = time?.fog ?? this.pace.fog, back: (() => void)[] = [], q = new Quaternion(), e = new Euler();
    this.fog.color.copy(this.scene.background as Color).lerp(new Color(MIST), 0.25 * mist); this.fog.density = (mist * 1.5) / this.reach;
    for (const x of hide) if (x.visible) { x.visible = false; back.push(() => { x.visible = true; }); }
    if (time) for (const id of this.ids) {
      const o = objs.get(id); if (!o?.visible) continue;
      const to = time.offset(id); if (!to) { o.visible = false; back.push(() => { o.visible = true; }); continue; }
      if (to.scale === 1 && time.share(id) === 1) continue;
      const pos = o.position.clone(), rot = o.quaternion.clone(), beam = o.getObjectByName("beam"), lit = beam?.visible;   // das Licht geht erst am Platz an
      o.position.add(new Vector3(...to.shift)); o.quaternion.premultiply(q.setFromEuler(e.set(...to.turn))); o.scale.setScalar(to.scale); if (beam) beam.visible = false;
      back.push(() => { o.position.copy(pos); o.quaternion.copy(rot); o.scale.setScalar(1); if (beam) beam.visible = lit!; o.updateMatrixWorld(true); });
    }
    if (this.frame) { const c = this.frame.geometry.getAttribute("color") as BufferAttribute; this.ids.forEach((id, n) => { const a = objs.get(id)?.visible === undefined ? 0 : Math.min(1, (this.clock * 2.6) / this.pace.flight) * 0.5 * (1 - time!.share(id)); for (let k = 0; k < CUBE.count; k++) c.setW(n * CUBE.count + k, a); }); c.needsUpdate = true; }
    cam.zoom = 1 - 0.1 * mist * mist; cam.updateProjectionMatrix();
    try {
      gl.render(this.scene, cam);
      const u = this.mist.uniforms; u.uAmount.value = mist; u.uTime.value = this.clock; u.uAspect.value = cam.aspect; gl.autoClear = false; gl.render(this.over, cam);
    } finally { gl.autoClear = true; cam.zoom = 1; cam.updateProjectionMatrix(); for (const f of back) f(); }
    return true;
  }
  /** Räumt auf. Danach zeichnet der Viewer wieder allein */
  end() { this.off.abort(); this.fog.density = 0; if (this.frame) { this.frame.removeFromParent(); this.frame.geometry.dispose(); (this.frame.material as LineBasicMaterial).dispose(); this.frame = null; } this.mist.dispose(); }
}
