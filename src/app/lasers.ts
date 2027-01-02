// Laser der Live-Ansicht: einzelne Strahlen, leuchtende Blätter im Nebel und Auftreffpunkte. Das Muster kommt aus core/laser.ts.
// Jeder Laser sieht die Bühne einmal von seinem Austritt aus (Tiefenkarte). Daraus liest jeder Strahl, wo er endet.
import { AdditiveBlending, BufferAttribute, Color, DepthTexture, DoubleSide, DynamicDrawUsage, FloatType, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, Matrix4, Mesh, NearestFilter, PerspectiveCamera, Quaternion, RedFormat, Scene, ShaderMaterial, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget, type Group, type Vector2 } from "three";
import { direction, GREEN, laser, outlet, RAYS, rays, SHEETS, tone, type Laser } from "../core/laser.ts";
import type { Item, Part } from "../core/plan.ts";

/** Felder der Tiefenkarte: So viele Laser enden an Hindernissen, weitere leuchten durch */
const SIDE = 4, TILE = 512, MOST = SIDE * SIDE, FAR = 45000, NEAR = 20, CUTS = 24;
/** Helligkeit von Strahl, Blatt und Auftreffpunkt, angenommen und wie die Lampen für das Bild gestaucht */
const LINE = 1500, SHEET = 32, SPOT = 5;

const COMMON = /* glsl */ `precision highp float; precision highp sampler2D; precision highp sampler3D;
uniform sampler2D tMap; uniform mat4 uTo; uniform vec4 uTile; uniform vec3 uFrom, uCam; uniform float uTan, uPixel;
in vec3 iA, iB, iCa, iCb;
/** Weg bis zum Hindernis. Der Strahl weicht von der Mitte um höchstens uTan ab */
float reach(vec3 d) { vec3 q = mat3(uTo) * d; if (uTile.z <= 0. || q.z > -.05) return ${FAR}.; vec2 p = q.xy / -q.z / uTan; if (max(abs(p.x), abs(p.y)) > 1.) return ${FAR}.;
  float z = textureLod(tMap, uTile.xy + clamp(p * .5 + .5, .002, .998) * uTile.z, 0.).r; if (z >= 1.) return ${FAR}.; return 2. * ${NEAR}. * ${FAR}. / (${FAR + NEAR}. - (2. * z - 1.) * ${FAR - NEAR}.) / -q.z; }`;
const SEEN = /* glsl */ `uniform sampler2D tDepth; uniform sampler3D tNoise; uniform vec2 uRes; uniform mat4 uInv; uniform vec3 uCam, uFrom; uniform float uHaze, uDrift; out vec4 o;
float scene() { vec2 uv = gl_FragCoord.xy / uRes; vec4 w = uInv * vec4(vec3(uv, texture(tDepth, uv).r) * 2. - 1., 1.); return length(w.xyz / w.w - uCam); }
float fog(vec3 P) { P *= .001; return smoothstep(.1, .85, texture(tNoise, P * .13 + vec3(uDrift, uDrift * .3, -uDrift * .6)).r * .6 + texture(tNoise, P * .47 + vec3(-uDrift * 1.7, uDrift, 0.)).r * .4); }
/** Streuung vor allem nach vorn: Strahlen zur Kamera wirken heller */
float phase(vec3 d, vec3 v) { return .8 + .2 * .64 / pow(1.36 + 1.2 * dot(d, v), 1.5); }`;
const HEAD = "precision highp float; precision highp sampler2D; precision highp sampler3D;";
const V_LINE = COMMON + /* glsl */ ` in vec3 position; out vec3 vP, vC, vD; out float vS, vW;
void main() { float L = reach(iA), s = position.x; s = s * s; vec3 P = uFrom + iA * L * s, e = P - uCam; float far = length(e), w = max(4. + L * s * .0006, far * uPixel * .9); vec3 side = cross(iA, e / far); side /= max(length(side), 1e-4);
  vP = P + side * position.y * w * 2.; vS = position.y * 2.; vW = w; vC = iCa; vD = iA; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const F_LINE = HEAD + SEEN + /* glsl */ ` in vec3 vP, vC, vD; in float vS, vW;
void main() { float t = length(vP - uCam); if (scene() < t - 20.) discard; vec3 v = (vP - uCam) / t; float a = sqrt(max(1. - pow(dot(v, vD), 2.), .0025)), r = length(vP - uFrom) * .001;
  o = vec4(vC * ${LINE}. * uHaze * exp(-vS * vS * 1.4) * (.3 + .9 * fog(vP)) * phase(vD, v) / (vW * a) * exp(-uHaze * (r + t * .001) * .6), 1.); }`;
const V_SHEET = COMMON + /* glsl */ ` in vec3 position; out vec3 vP, vC, vN;
void main() { vec3 d = position.y < .5 ? iA : iB; float L = reach(d); vP = uFrom + d * L * position.x; vC = mix(iCa, iCb, position.y); vN = cross(iA, iB); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const F_SHEET = HEAD + SEEN + /* glsl */ ` in vec3 vP, vC, vN; uniform float uSpread;
void main() { float t = length(vP - uCam); if (scene() < t - 20.) discard; vec3 v = (vP - uCam) / t, d = vP - uFrom; float r = length(d); d /= r; r *= .001; float n = length(vN); if (n < 1e-7) discard;
  float w = fog(vP), a = max(abs(dot(v, vN / n)), .07);
  o = vec4(vC * ${SHEET}. * uHaze * (.08 + 1.1 * w * w) * phase(d, v) / ((r + .4) * uSpread * a) * exp(-uHaze * (r + t * .001) * .6), 1.); }`;
/** Auftreffpunkt oder leuchtende Linie auf der Fläche. uSpot.x: verbunden */
const V_SPOT = COMMON + /* glsl */ ` in vec3 position; uniform vec2 uSpot; out vec3 vP, vC; out vec2 vS;
void main() { float la = reach(iA), lb = reach(iB); vec3 A = uFrom + iA * la, B = uSpot.x > .5 ? uFrom + iB * lb : A, e = A - uCam; float far = length(e), w = max(14., far * uPixel * 1.4); e /= far;
  vec3 ab = B - A, x = length(ab) > 1. ? normalize(ab) : normalize(cross(e, vec3(0., 1., .01))), y = normalize(cross(x, e)); bool no = la > ${FAR - 500}. || length(ab) > 900.;
  vP = mix(A, B, position.x) + (uSpot.x > .5 ? vec3(0.) : x * (position.x * 2. - 1.) * w * 2.) + y * position.y * w * 2.; vS = vec2(uSpot.x > .5 ? 0. : position.x * 4. - 2., position.y * 2.); vC = iCa; gl_Position = no ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const F_SPOT = HEAD + SEEN + /* glsl */ ` in vec3 vP, vC; in vec2 vS; uniform float uGain; void main() { if (scene() < length(vP - uCam) - 90.) discard; o = vec4(vC * uGain * exp(-dot(vS, vS) * 1.6), 1.); }`;

interface Device { item: Item; part: Part; set: Required<Laser>; own: Vector3; cam: PerspectiveCamera; u: Record<string, IUniform>; turn: Quaternion; attrs: InstancedBufferAttribute[]; lines: Mesh; sheet: Mesh; spots: Mesh; geos: InstancedBufferGeometry[]; dirty: boolean; key: string }
export class Lasers {
  readonly scene = new Scene();
  /** Zu Beginn aus, Taste oder Knopf schaltet alle ein. Steht nicht im Plan */
  off = true;
  private list = new Map<string, Device>(); private base: Record<string, IUniform>; private res: Vector2;
  private map: WebGLRenderTarget | null = null;
  constructor(base: Record<string, IUniform>, res: Vector2) { this.base = base; this.res = res; }
  get shining() { return !this.off && [...this.list.values()].some((d) => d.set.dim > 0); }
  get moving() { return !this.off && [...this.list.values()].some((d) => d.set.dim > 0 && d.set.speed > 0); }
  get waiting() { return [...this.list.values()].some((d) => d.dirty); }
  /** Der Aufbau hat sich geändert, alle Hindernisse neu bestimmen */
  touch() { for (const d of this.list.values()) d.dirty = true; }
  show(found: { item: Item; part: Part; o: Group }[]) {
    const seen = new Set(found.map((f) => f.item.id)); for (const [id, d] of this.list) if (!seen.has(id)) { this.drop(d); this.list.delete(id); }
    if (found.length && !this.map) { this.map = new WebGLRenderTarget(SIDE * TILE, SIDE * TILE, { format: RedFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter }); this.map.depthTexture = new DepthTexture(SIDE * TILE, SIDE * TILE, FloatType); this.map.scissorTest = true; }
    let n = 0;
    for (const { item, part, o } of found) {
      let d = this.list.get(item.id); if (!d) this.list.set(item.id, (d = this.make(item, part)));
      d.item = item; d.part = part; d.set = laser(item, part); const c = new Color(item.color ?? GREEN); d.own.set(c.r, c.g, c.b); o.updateMatrixWorld(true); o.matrixWorld.decompose(new Vector3(), d.turn, new Vector3());
      const at = o.localToWorld(new Vector3(...outlet(part.laser!, d.set.tilt))), half = Math.min(70, Math.hypot(d.set.wide, d.set.high) / 2 + 2);
      d.cam.position.copy(at); d.cam.quaternion.copy(d.turn).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (-d.set.tilt * Math.PI) / 180)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)); d.cam.fov = half * 2; d.cam.updateProjectionMatrix(); d.cam.updateMatrixWorld(true);
      d.u.uFrom.value.copy(at); d.u.uTo.value.copy(d.cam.matrixWorldInverse); d.u.uTan.value = Math.tan((half * Math.PI) / 180); d.u.tMap.value = this.map!.depthTexture;
      const tile = n < MOST ? new Vector4((n % SIDE) / SIDE, Math.floor(n / SIDE) / SIDE, 1 / SIDE, 0) : new Vector4(); n++; const key = [...at.toArray(), ...d.cam.quaternion.toArray(), half, ...tile.toArray()].map((x) => x.toFixed(4)).join();
      if (key !== d.key) { d.key = key; d.u.uTile.value.copy(tile); d.dirty = tile.z > 0; }
    }
  }
  private make(item: Item, part: Part): Device {
    const u: Record<string, IUniform> = { tMap: { value: null }, uTo: { value: new Matrix4() }, uTile: { value: new Vector4() }, uFrom: { value: new Vector3() }, uTan: { value: 1 }, uPixel: { value: 0.001 }, uSpread: { value: 1 }, uSpot: { value: [0, 0] }, uGain: { value: 1 }, uRes: { value: this.res } };
    const attrs = [0, 1, 2, 3].map(() => { const a = new InstancedBufferAttribute(new Float32Array(RAYS * 3), 3); a.setUsage(DynamicDrawUsage); return a; });
    const geo = (pos: number[], index: number[]) => { const g = new InstancedBufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index); ["iA", "iB", "iCa", "iCb"].forEach((n, k) => g.setAttribute(n, attrs[k])); return g; };
    const long: number[] = [], li: number[] = []; for (let i = 0; i <= CUTS; i++) { long.push(i / CUTS, -1, 0, i / CUTS, 1, 0); if (i) li.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const geos = [geo(long, li), geo([0, 0, 0, 1, 0, 0, 1, 1, 0], [0, 1, 2]), geo([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3])];
    const mesh = (g: InstancedBufferGeometry, vertexShader: string, fragmentShader: string) => { const m = new Mesh(g, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: vertexShader.replace("in vec3 position;", ""), fragmentShader, uniforms: { ...this.base, ...u }, side: DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending })); m.frustumCulled = false; this.scene.add(m); return m; };
    return { item, part, set: laser(item, part), own: new Vector3(), cam: new PerspectiveCamera(60, 1, NEAR, FAR), u, turn: new Quaternion(), attrs, geos, lines: mesh(geos[0], V_LINE, F_LINE), sheet: mesh(geos[1], V_SHEET, F_SHEET), spots: mesh(geos[2], V_SPOT, F_SPOT), dirty: true, key: "" };
  }
  private drop(d: Device) { for (const m of [d.lines, d.sheet, d.spots]) { m.removeFromParent(); (m.material as ShaderMaterial).dispose(); } for (const g of d.geos) g.dispose(); }
  /** Tiefenkarten, deren Hindernisse oder Lage sich geändert haben. `draw` zeichnet den Aufbau in das Ziel */
  shadows(draw: (to: WebGLRenderTarget, cam: PerspectiveCamera) => void, most: number): boolean {
    let did = false; for (const d of this.list.values()) if (d.dirty && most-- > 0) { const t = d.u.uTile.value as Vector4; this.map!.viewport.set(t.x * SIDE * TILE, t.y * SIDE * TILE, TILE, TILE); this.map!.scissor.copy(this.map!.viewport); if (t.z) draw(this.map!, d.cam); d.dirty = false; did = true; } return did;
  }
  /** Muster dieses Bilds. `pixel`: Größe eines Bildpunkts in 1 mm Abstand */
  step(time: number, haze: number, pixel: number) {
    const v = new Vector3(), own: [number, number, number] = [0, 0, 0];
    for (const d of this.list.values()) {
      const s = d.set, on = !this.off && s.dim > 0, sheet = SHEETS.has(s.show); d.lines.visible = on && !sheet && haze > 0; d.sheet.visible = on && sheet && haze > 0; d.spots.visible = on; if (!on) continue;
      const list = rays(s, time), n = sheet ? list.length - 1 : list.length, power = (s.dim / 100) ** 1.5; own[0] = d.own.x; own[1] = d.own.y; own[2] = d.own.z;
      const dirs = list.map((r) => v.set(...direction(r, s.tilt)).applyQuaternion(d.turn).toArray()), cols = list.map((r) => tone(s, own, r.u, time).map((c) => c * power * (sheet ? 1 : Math.sqrt(r.k * list.length) * Math.min(1, 3 / Math.sqrt(list.length)))));
      for (let i = 0; i < n; i++) { const j = Math.min(i + 1, list.length - 1); [dirs[i], dirs[j], cols[i], cols[j]].forEach((x, k) => (d.attrs[k].array as Float32Array).set(x, i * 3)); }
      for (const a of d.attrs) a.needsUpdate = true; for (const g of d.geos) g.instanceCount = n;
      let arc = 0; for (let i = 0; i < n && sheet; i++) arc += Math.hypot(dirs[i][0] - dirs[i + 1][0], dirs[i][1] - dirs[i + 1][1], dirs[i][2] - dirs[i + 1][2]);
      d.u.uPixel.value = pixel; d.u.uSpread.value = Math.max(0.15, arc); d.u.uSpot.value = [sheet ? 1 : 0, 0]; d.u.uGain.value = SPOT * (sheet ? 0.25 : 1);
    }
  }
}
