// Flammen, CO2 und Nebelstöße der Live-Ansicht. Gerechnet wird kein Strömungsfeld: Der Strahl folgt der Bewegung aus core/effects.ts,
// Wirbel und Ränder kommen aus Rauschen, das mit dem Gas mitläuft. Jeder Ort weiß so, wann sein Gas ausgetreten ist, und der Stoß löst sich nach dem Loslassen vom Gerät.
import {
  AddEquation, BackSide, BoxGeometry, CustomBlending, Data3DTexture, DataTexture, DataUtils, GLSL3, HalfFloatType, LinearFilter, Matrix4, Mesh, OneFactor, Quaternion, RGBAFormat, Scene, ShaderMaterial, SrcAlphaFactor, UnsignedByteType, Vector3, Vector4, ZeroFactor,
  type Group, type IUniform, type Object3D, type Vector2,
} from "three";
import { Bursts, EFFECTS, flowOf, shot, travel, type EffectKind, type Flow } from "../core/effects.ts";
import type { Item, Part } from "../core/plan.ts";

/** So viele Flammen leuchten gleichzeitig in den Raum */
export const FIRES = 12;
/** Verlauf des Austritts und Raster des Lichts, das auf Dampf fällt */
const PAST = 256, GX = 8, GY = 20;
const NUMBER: Record<EffectKind, number> = { flamme: 0, co2: 1, nebel: 2 };
const FIRE = new Vector3(1, 0.36, 0.085);

const V_BOX = /* glsl */ `uniform mat4 uM; void main() { gl_Position = projectionMatrix * viewMatrix * uM * vec4(position, 1.); }`;
const F_JET = /* glsl */ `precision highp float; precision highp sampler2D; precision highp sampler3D;
uniform sampler2D tDepth, tPast; uniform sampler3D tNoise, tLit; uniform mat4 uInv, uL; uniform vec3 uCam, uUp, uKey, uMean, uBounce; uniform vec4 uFlow; uniform vec3 uBox;
uniform vec2 uRes; uniform float uFrame, uNow, uLife, uSeed, uAmbient; uniform int uKind, uSteps, uFires; uniform vec4 uFirePos[${FIRES}]; uniform vec3 uFireCol[${FIRES}]; uniform mat4 uBack; out vec4 o;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715))) + .61803399 * mod(uFrame, 128.)); }
float noise(vec3 p) { return texture(tNoise, p).r; }
/** Zeit seit dem Austritt, Umkehrung des Wegs */
float age(float h) {
  float a = h < uFlow.x * .95 ? -uFlow.y * log(1. - h / uFlow.x) : max(3. * uFlow.y, (h - uFlow.x) / uFlow.z);
  for (int i = 0; i < 3; i++) { float e = exp(-a / uFlow.y); a = max(0., a - (uFlow.x * (1. - e) + uFlow.z * a - h) / (uFlow.x / uFlow.y * e + uFlow.z)); }
  return a;
}
/** Dichte an einer Stelle, q in m mit y entlang des Strahls. x: Dichte, y: Hitze */
vec2 gas(vec3 q, bool fine) {
  float h = q.y; if (h <= .0) return vec2(0.);
  // Weit neben dem Strahl ist sicher nichts: Das spart den größten Teil der Arbeit
  if (uKind == 0 && length(q.xz) > .1 + h * .75) return vec2(0.);
  float a = age(h), f = h / uFlow.x; if (a > uLife) return vec2(0.);
  vec3 s = vec3(uSeed, uSeed * 1.7, uSeed * .6);
  if (uKind == 0) {
    vec3 P = vec3(q.x, h - uNow * 5.2, q.z) * .42 + s; float big = noise(P), wob = noise(P.zxy * .8 + .37);
    vec2 past = texture(tPast, vec2(a * (1. + (big - .5) * .5) / uLife, .5)).rg; if (past.r < .01) return vec2(0.);
    vec2 p = q.xz + (vec2(big, wob) - .5) * h * .3; float r = (.035 + .115 * h * (1. - .32 * smoothstep(.55, 1.15, f))) * (1. + past.g * .5);
    float n = noise(vec3(p.x, h - uNow * 6.4, p.y) * 1.15 + s.yzx); if (fine) n = n * .66 + noise(vec3(p.x, h - uNow * 7.4, p.y) * 3.1 + s.zxy) * .34;
    float burn = 1. - smoothstep(.45, 1., a / uLife), d = 1. - length(p) / r + (n - .52) * mix(1.1, 3.4, smoothstep(0., .5, f)) - (1. - burn) * 1.5;
    float v = smoothstep(0., .5, d) * past.r; return vec2(v, clamp(d * .75 + .25 - .4 * smoothstep(.3, 1.2, f), 0., 1.));
  }
  float wide = uKind == 1 ? .035 + .105 * h + .24 * a : .04 + .15 * h + .13 * a, sc = uKind == 1 ? .34 : .3, run = uKind == 1 ? mix(6., .5, smoothstep(.2, 1.3, a)) : .8;
  vec3 c = q - uUp * uFlow.w * a * a * .5; if (length(c.xz) > wide * 3.4 + h * .16) return vec2(0.); vec3 P = vec3(c.x, uKind == 1 ? h - uNow * 3.4 : h - uNow * .7, c.z); float big = noise(P * sc + s), wob = noise(P.zxy * sc * .9 + s.yzx + .4);
  vec2 past = texture(tPast, vec2(a * (1. + (big - .5) * .45) / uLife, .5)).rg; if (past.r < .01) return vec2(0.);
  vec2 p = c.xz + (vec2(big, wob) - .5) * h * .22; float r = wide * (1. + past.g * .45);
  float n = noise(vec3(p.x, P.y * 1.08, p.y) * .95 + s.zxy); if (fine) n = n * .62 + noise(vec3(p.x, P.y * 1.2, p.y) * 2.7 + s) * .38;
  float d = 1. - length(p) / r + (n - .5) * mix(1., 2.7, smoothstep(0., .45, f)), out_ = 1. - smoothstep(.3, 1., a / uLife);
  float v = smoothstep(0., 1.05, d - (1. - out_) * .9) * past.r * out_ * out_;
  return vec2(v * (uKind == 1 ? min(8., 1.6 / (r + .05)) : min(6., .8 / (r * r + .06))), 0.);
}
/** Farbe heißer Rußteilchen: dunkelrot, orange, gelbweiß */
vec3 glow(float t) { return mix(mix(vec3(.55, .055, .004), vec3(1., .3, .035), smoothstep(.05, .4, t)), vec3(1., .66, .24), smoothstep(.4, .95, t)) * (.12 + 2.6 * t * t); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; vec4 E = uInv * vec4(vec3(uv, texture(tDepth, uv).r) * 2. - 1., 1.); vec3 rd = E.xyz / E.w - uCam; float tm = length(rd); rd /= tm;
  vec3 c = (uL * vec4(uCam, 1.)).xyz, v = mat3(uL) * rd * 1000.; tm *= .001;   // ab hier in m
  vec3 lo = vec3(-uBox.x, 0., -uBox.x), hi = vec3(uBox.x, uBox.y, uBox.x), i1 = (lo - c) / v, i2 = (hi - c) / v, mn = min(i1, i2), mx = max(i1, i2);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.)), t1 = min(min(mx.x, mx.y), min(mx.z, tm)); if (t1 <= t0) discard;
  float dt = (t1 - t0) / float(uSteps), t = t0 + dt * ign(gl_FragCoord.xy + uSeed * 91.), T = 1.; vec3 sum = vec3(0.);
  for (int i = 0; i < uSteps; i++, t += dt) {
    vec3 q = c + v * t; vec2 g = gas(q, true); if (g.x < .004) continue;
    if (uKind == 0) { float e = exp(-g.x * dt * 7.); sum += T * (1. - e) * glow(g.y) * uFlow.w; T *= mix(1., e, .8); }
    else {
      float e = exp(-g.x * dt * (uKind == 1 ? 2.6 : 1.15)), thick = gas(q + uKey * .22, false).x, shade = .2 + .8 * exp(-thick * .7);
      vec3 L = texture(tLit, vec3(q.x / uBox.x * .5 + .5, q.y / uBox.y, q.z / uBox.x * .5 + .5)).rgb * shade + (uMean * .3 + uBounce * .7) * shade * shade * shade + vec3(.8, .9, 1.) * uAmbient * (1. + 2.2 * shade), W = (uBack * vec4(q, 1.)).xyz * .001;
      for (int k = 0; k < uFires; k++) { vec3 z = uFirePos[k].xyz - W; L += uFireCol[k] / (dot(z, z) + .35) * (.45 + .55 * shade); }
      sum += T * (1. - e) * L * .27; T *= e;
    }
    if (T < .015) break;
  }
  o = vec4(sum, T);
}`;

interface Device { kind: EffectKind; flow: Flow; time: number; bursts: Bursts; mesh: Mesh; u: Record<string, IUniform>; past: DataTexture; lit: Data3DTexture | null; at: Vector3; axis: Vector3; box: [number, number]; seen: string; gone?: true }
/** Licht der Lampen an einer Stelle (m), als Beitrag auf `into`. `dir` sammelt die Richtung */
export type Gather = (at: Vector3, into: Vector3, dir: Vector3) => void;

export class Effects {
  readonly scene = new Scene();
  /** Licht der Flammen: Lage in m und Farbe, gemeinsam für Flächen, Dampf und Dunst */
  readonly u = { uFires: { value: 0 }, uFirePos: { value: Array.from({ length: FIRES }, () => new Vector4()) }, uFireCol: { value: Array.from({ length: FIRES }, () => new Vector3()) } };
  /** Dunst, den Nebelmaschinen in den Raum gebracht haben, in Prozentpunkten */
  haze = 0;
  private now = 0; private list = new Map<string, Device>(); private box = new BoxGeometry(2, 1, 2).translate(0, 0.5, 0); private shared: Record<string, IUniform>;
  constructor(shared: Record<string, IUniform>) { this.shared = shared; }

  /** Übernimmt Geräte aus dem Plan. `o` ist das gesetzte Objekt */
  show(found: { item: Item; part: Part; o: Group }[], res: Vector2) {
    const seen = new Set<string>();
    for (const { item, part, o } of found) {
      const e = part.effect!, s = shot(item, part), flow = flowOf(item, part); seen.add(item.id); let d = this.list.get(item.id);
      if (d && d.kind !== e.kind) { this.drop(item.id); d = undefined; }
      if (!d) {
        const past = new DataTexture(new Uint8Array(PAST * 4), PAST, 1, RGBAFormat, UnsignedByteType); past.minFilter = past.magFilter = LinearFilter;
        const lit = e.kind === "flamme" ? null : new Data3DTexture(new Uint16Array(GX * GX * GY * 4), GX, GY, GX); if (lit) { lit.format = RGBAFormat; lit.type = HalfFloatType; lit.minFilter = lit.magFilter = LinearFilter; }
        const u: Record<string, IUniform> = { uM: { value: new Matrix4() }, uL: { value: new Matrix4() }, uBack: { value: new Matrix4() }, uUp: { value: new Vector3() }, uKey: { value: new Vector3(0, 1, 0) }, uMean: { value: new Vector3() }, uFlow: { value: new Vector4() }, uBox: { value: new Vector3() }, uNow: { value: 0 }, uLife: { value: 1 }, uSeed: { value: ((this.list.size * 0.618) % 1) + 0.13 }, uKind: { value: NUMBER[e.kind] }, uSteps: { value: 40 }, tPast: { value: past }, tLit: { value: lit }, uRes: { value: res } };
        const mesh = new Mesh(this.box, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V_BOX, fragmentShader: F_JET, uniforms: { ...this.shared, ...this.u, ...u }, side: BackSide, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: SrcAlphaFactor }));
        mesh.frustumCulled = false; mesh.visible = false; this.scene.add(mesh);
        d = { kind: e.kind, flow, time: s.time, bursts: new Bursts(), mesh, u, past, lit, at: new Vector3(), axis: new Vector3(), box: [1, 1], seen: "" }; this.list.set(item.id, d);
      }
      d.flow = flow; d.time = s.time; d.seen = "";
      const body = o as Object3D; body.updateMatrixWorld(true); d.at.set(...e.origin).applyMatrix4(body.matrixWorld); d.axis.set(...e.axis).transformDirection(body.matrixWorld);
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.axis), far = travel(flow, flow.life), up = new Vector3(0, 1, 0).applyQuaternion(q.clone().invert()); up.y = 0;
      const bend = up.length() * Math.abs(flow.rise) * flow.life ** 2 * 0.5; d.box = d.kind === "flamme" ? [0.35 + flow.reach * 0.17, far] : d.kind === "co2" ? [0.95 + flow.reach * 0.17, far] : [1.6 + flow.reach * 0.2 + Math.min(bend, 2), far];
      const back = new Matrix4().compose(d.at, q, new Vector3(1000, 1000, 1000)); d.u.uBack.value.copy(back); d.u.uL.value.copy(back).invert(); d.u.uM.value.copy(back).scale(new Vector3(d.box[0], d.box[1], d.box[0])); d.u.uBox.value.set(d.box[0], d.box[1], 0);
      d.u.uFlow.value.set(flow.reach, flow.tau, flow.drift, flow.rise); d.u.uUp.value.copy(up); d.u.uLife.value = flow.life;
    }
    for (const id of [...this.list.keys()]) if (!seen.has(id)) this.drop(id);
  }
  private drop(id: string) { const d = this.list.get(id)!; d.mesh.removeFromParent(); (d.mesh.material as ShaderMaterial).dispose(); d.past.dispose(); d.lit?.dispose(); this.list.delete(id); }

  press(ids: Iterable<string>, by: string) { for (const id of ids) this.list.get(id)?.bursts.press(by, this.now); }
  release(by: string) { for (const d of this.list.values()) d.bursts.release(by, this.now, d.time); }
  running(id: string) { return !!this.list.get(id)?.bursts.running(this.now); }
  /** Ist etwas in der Luft? */
  get active() { return [...this.list.values()].some((d) => d.mesh.visible || d.bursts.list.length > 0); }
  get busy() { return this.active || this.haze > 0.05; }
  get burning() { return this.u.uFires.value > 0; }
  /** Beendet alles sofort */
  clear() { this.haze = 0; for (const d of this.list.values()) { d.bursts = new Bursts(); d.mesh.visible = false; } this.u.uFires.value = 0; }

  /** Stellt alles auf den Zeitpunkt dieses Bilds. `light` ändert sich, wenn die Lampen anders leuchten */
  step(dt: number, cam: Vector3, light: string, gather: Gather, fine: boolean) {
    this.now += dt; let fires = 0; this.haze *= Math.exp(-dt / 45);
    for (const d of this.list.values()) {
      const f = d.flow; d.mesh.visible = d.bursts.alive(this.now, f.life); if (!d.mesh.visible) continue;
      const px = d.past.image.data as Uint8Array; for (let i = 0; i < PAST; i++) { const s = d.bursts.at(this.now, ((i + 0.5) / PAST) * f.life, d.kind === "nebel" ? 0.15 : 0.04); px[i * 4] = s.flow * 255; px[i * 4 + 1] = s.front * 255; } d.past.needsUpdate = true;
      const mid = d.at.clone().addScaledVector(d.axis, d.box[1] * 400); d.mesh.renderOrder = -mid.distanceTo(cam);
      d.u.uNow.value = this.now % 600; d.u.uSteps.value = fine ? 64 : d.kind === "flamme" ? 36 : 40;
      if (d.kind === "flamme") {
        // Leuchtkraft und Schwerpunkt der brennenden Säule, an zwei Stellen: Das macht das Licht weicher als aus einem Punkt
        d.u.uFlow.value.w = 1.6;
        for (const half of [0, 1]) {
          let sum = 0, h = 0; const n = 12; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * f.life * 0.8, y = travel(f, a), low = y < f.reach * 0.62; if (low === !!half) continue; const w = d.bursts.at(this.now, a).flow * (1 - (i / n) ** 2); sum += w; h += w * y; }
          if (!sum || fires >= FIRES) continue; const flick = 0.86 + 0.2 * Math.sin(this.now * 31 + fires * 2.1) * Math.sin(this.now * 17.3 + fires), power = (f.reach / 4.5) ** 1.6 * (half ? 1.5 : 2.6) * Math.min(1, sum / (half ? 4 : 2.2)) * flick * 0.85;
          const p = d.at.clone().addScaledVector(d.axis, (h / sum) * 1000).multiplyScalar(0.001); this.u.uFirePos.value[fires].set(p.x, p.y, p.z, 1); this.u.uFireCol.value[fires++].copy(FIRE).multiplyScalar(power);
        }
      } else {
        if (d.kind === "nebel" && d.bursts.running(this.now)) this.haze = Math.min(30, this.haze + dt * 1.6);
        if (d.seen !== light) { d.seen = light; this.illuminate(d, gather); }
      }
    }
    this.u.uFires.value = fires;
  }
  private illuminate(d: Device, gather: Gather) {
    const px = d.lit!.image.data as unknown as Uint16Array, at = new Vector3(), sum = new Vector3(), dir = new Vector3(), key = new Vector3(), mean = new Vector3(); let i = 0;
    for (let z = 0; z < GX; z++) for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++, i += 4) {
      at.set((((x + 0.5) / GX) * 2 - 1) * d.box[0], ((y + 0.5) / GY) * d.box[1], (((z + 0.5) / GX) * 2 - 1) * d.box[0]).applyMatrix4(d.u.uBack.value).multiplyScalar(0.001);
      sum.set(0, 0, 0); dir.set(0, 0, 0); gather(at, sum, dir); key.add(dir); mean.add(sum); [sum.x, sum.y, sum.z].forEach((v, k) => { px[i + k] = DataUtils.toHalfFloat(Math.min(v, 1000)); });
    }
    d.lit!.needsUpdate = true; d.u.uMean.value.copy(mean.divideScalar(GX * GX * GY));
    if (key.lengthSq() < 1e-9) key.set(0, 1, 0); d.u.uKey.value.copy(key.transformDirection(d.u.uL.value));
  }
}
export { EFFECTS };
