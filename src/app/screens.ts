// LED-Wände der Live-Ansicht: zeichnet das Bild über alle Module einer Wand und gibt ihr Licht an die Umgebung ab. Was eine Wand ist, steht in core/screen.ts.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, GLSL3, type IUniform, Mesh, Quaternion, Scene, ShaderMaterial, type Vector2, Vector3, Vector4 } from "three";
import { feeds, type Feed } from "./feeds.ts";
import { region, SHOWS, walls, type Show, type Wall } from "../core/screen.ts";
import type { Item, Part } from "../core/plan.ts";

/** So viele Felder aller Wände zusammen leuchten in den Raum */
export const PANELS = 16;
/** Leuchtdichte bei voller Helligkeit, angenommen und wie die Lampen für das Bild gestaucht */
const FULL = 0.6;
/** Eigener Inhalt etwas dunkler als die Muster, sonst bleichen seine Farben aus */
const OWN = 0.45;
const NUMBER = Object.keys(SHOWS) as Show[], STILL = new Set<Show>(["test", "weiss", "aus", "eigen"]);

/** Farbe des Verlaufs, x in m ab der Mitte. Dieselbe Rechnung wie `tone` im Shader, für das Licht in den Raum */
function tone(x: number, t: number, c: Color | null): [number, number, number] {
  const a = 0.5 + 0.5 * Math.sin(x * 0.42 + t * 0.35), b = 0.5 + 0.5 * Math.sin(x * 0.23 - t * 0.21 + 2);
  return c ? [c.r, c.g, c.b].map((v) => v * (0.35 + 0.65 * a)) as [number, number, number] : [0.06 + 0.9 * a * a, 0.02 + 0.32 * b * b * (1 - a), 0.28 + 0.6 * (1 - a * 0.7)];
}
/** Mittlere Helligkeit der Muster gegenüber ihrer Farbe */
const MEAN: Record<Show, number> = { verlauf: 0.62, strahlen: 0.42, wellen: 0.4, test: 0.45, weiss: 1, aus: 0, eigen: 1 };

const V = /* glsl */ `in vec2 at; out vec2 vM; out vec3 vP; void main() { vM = at; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const F = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vM; in vec3 vP; out vec4 o;
uniform sampler2D tDepth, tPic; uniform vec2 uRes, uSize, uPx; uniform vec4 uCrop; uniform mat4 uInv; uniform vec3 uCam, uOut, uTint; uniform float uTime, uPower; uniform int uShow; uniform bool uTinted;
vec3 tone(float x) { float a = .5 + .5 * sin(x * .42 + uTime * .35), b = .5 + .5 * sin(x * .23 - uTime * .21 + 2.); return uTinted ? uTint * (.35 + .65 * a) : vec3(.06 + .9 * a * a, .02 + .32 * b * b * (1. - a), .28 + .6 * (1. - a * .7)); }
/** Breite eines Pixels der Ansicht auf der Wand, in m */
vec2 gWide;
/** p in m ab der Mitte der Wand */
vec3 picture(vec2 p) {
  vec2 h = uSize * .5; float t = uTime;
  if (uShow == 0) { float w = sin(p.x * 1.1 + t * .5 + sin(p.y * 1.3 + t * .4) * 1.2) * .5 + .5, v = sin(p.y * 1.7 - t * .35 + sin(p.x * .8 - t * .3) * 1.5) * .5 + .5; return tone(p.x + (v - .5) * 3.) * (.25 + .75 * w * v + .35 * pow(w * v, 4.)); }
  if (uShow == 1) { float a = atan(p.y + h.y * .55, p.x), r = length(vec2(p.x, p.y + h.y * .55)), s = smoothstep(.1, .5, sin(a * 18. + t * .6)), ring = smoothstep(.06, .0, abs(fract(r * .45 - t * .25) - .5) - .06); return tone(p.x) * (.08 + .75 * s * exp(-r * .12) + .5 * ring) + vec3(1., .85, .7) * smoothstep(.75, .55, r) * .9; }
  if (uShow == 2) { vec3 c = tone(p.x) * .1; for (int i = 0; i < 5; i++) { float k = float(i), y = sin(p.x * (.7 + k * .17) + t * (.5 + k * .13) + k * 1.7) * h.y * (.28 + k * .09); c += tone(p.x + k * 2.) * .035 / (abs(p.y - y) + .035); } return c; }
  if (uShow == 3) {   // Farbbalken, darunter Graustufen, dazu Raster 1 m und Rand
    vec2 u = p / uSize + .5; float k = floor(u.x * 8.); vec3 c = u.y > .3 ? vec3(mod(floor(k * .5), 2.) < .5 ? 1. : 0., k < 4. ? 1. : 0., mod(k, 2.) < .5 ? 1. : 0.) * .75 : vec3(pow(floor(u.x * 11.) / 10., 2.2));
    vec2 g = abs(fract(p + h) - .5); float line = step(.49, max(g.x, g.y)), edge = step(min(h.x - abs(p.x), h.y - abs(p.y)), .02), ring = step(abs(length(p) - h.y * .8), .012); return mix(c, vec3(1.), max(max(line * .6, edge), ring)); }
  if (uShow == 6) {   // eigener Inhalt, je Bildpunkt der Wand der Mittelwert der Stelle
    vec2 u = p / uSize * uCrop.zw + uCrop.xy; if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) return vec3(0.);
    vec2 n = vec2(textureSize(tPic, 0)) * uCrop.zw, s = n * max(1. / uPx, gWide / uSize); return pow(textureLod(tPic, u, log2(max(1., max(s.x, s.y)))).rgb, vec3(2.2)); }
  return uShow == 4 ? (uTinted ? uTint : vec3(1.)) : vec3(0.);
}
void main() {
  gWide = .7 * fwidth(vM); vec2 uv = gl_FragCoord.xy / uRes; vec4 w = uInv * vec4(vec3(uv, texture(tDepth, uv).r) * 2. - 1., 1.); if (length(w.xyz / w.w - uCam) < length(vP - uCam) - 20.) discard;
  float c = dot(normalize(uCam - vP), uOut); if (c <= 0.) discard;
  // Bildpunkte: aus der Nähe einzeln, von weitem als Fläche gleicher Helligkeit
  vec2 q = (vM / uSize + .5) * uPx, f = fract(q) - .5; float fine = max(fwidth(q.x), fwidth(q.y)), dot_ = mix(smoothstep(.36, .26, length(f)) * 3.6, 1., smoothstep(.22, .6, fine));
  o = vec4(picture(((floor(q) + .5) / uPx - .5) * uSize) * uPower * dot_ * smoothstep(0., .35, c), 1.);
}`;

/** `area`: leuchtende Fläche in m² */
interface Shown { wall: Wall; mesh: Mesh; tint: Color | null; area: number; feed?: Feed }
export class Screens {
  readonly scene = new Scene();
  readonly u: Record<string, IUniform>;
  private list: Shown[] = []; private key = ""; private base: Record<string, IUniform>; private res: Vector2;
  constructor(base: Record<string, IUniform>, res: Vector2) {
    this.base = base; this.res = res; const many = () => ({ value: Array.from({ length: PANELS }, () => new Vector3()) });
    this.u = { uPanels: { value: 0 }, uPanelPos: many(), uPanelOut: many(), uPanelCol: many() };
  }
  /** Läuft auf einer Wand ein bewegtes Bild? */
  get moving() { return this.list.some((s) => s.wall.play.dim > 0 && (s.wall.play.media ? s.mesh.visible && !!feeds.get(s.wall.play.media)?.moving : !STILL.has(s.wall.play.show))); }
  /** Läuft ein Video? Dann dürfen sich Bilder kaum überlagern, sonst zieht es Schlieren */
  get film() { return this.list.some((s) => s.mesh.visible && s.wall.play.media && feeds.get(s.wall.play.media)?.moving); }
  show(items: Item[], parts: Record<string, Part>) {
    const all = walls(items, parts), key = JSON.stringify(all.map((w) => [w.items.map((i) => [i.pos, i.rot, i.part]), w.play, w.color])); if (key === this.key) return; this.key = key;
    for (const { mesh } of this.list) { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose(); mesh.removeFromParent(); }
    this.list = all.map((wall) => {
      const pos: number[] = [], at: number[] = [], p = new Vector3();
      for (const i of wall.items) {
        const s = parts[i.part].screen!, mid = new Vector3(...s.origin).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)), d = mid.clone().sub(wall.at), x = d.dot(wall.right), y = d.dot(wall.up);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const u = x + (a * s.size[0]) / 2, v = y + (b * s.size[1]) / 2; p.copy(wall.at).addScaledVector(wall.right, u).addScaledVector(wall.up, v).addScaledVector(wall.out, 1); pos.push(...p.toArray()); at.push(u / 1000, v / 1000); }
      }
      const g = new BufferGeometry(), tint = wall.color ? new Color(wall.color) : null; g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("at", new BufferAttribute(new Float32Array(at), 2));
      const mesh = new Mesh(g, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V, fragmentShader: F, side: DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending,
        uniforms: { tDepth: this.base.tDepth, uInv: this.base.uInv, uCam: this.base.uCam, uTime: this.base.uTime, uRes: { value: this.res }, uSize: { value: wall.size.map((x) => x / 1000) }, uPx: { value: wall.px }, uOut: { value: wall.out }, uTint: { value: tint ?? new Color(1, 1, 1) }, uTinted: { value: !!tint }, tPic: { value: null }, uCrop: { value: new Vector4(0.5, 0.5, 1, 1) }, uShow: { value: NUMBER.indexOf(wall.play.show) }, uPower: { value: this.power(wall) } } }));
      mesh.frustumCulled = false; mesh.visible = wall.play.show !== "aus" && wall.play.show !== "eigen" && wall.play.dim > 0; this.scene.add(mesh); return { wall, mesh, tint, area: wall.items.reduce((s, i) => s + (parts[i.part].screen!.size[0] * parts[i.part].screen!.size[1]) / 1e6, 0) };
    });
  }
  private power(w: Wall) { return FULL * (w.play.show === "eigen" ? OWN : 1) * (w.play.dim / 100) ** 1.4; }
  /** Licht der Wände für dieses Bild: jede Wand als einige leuchtende Felder. `still` hält eigene Videos an */
  step(time: number, still: boolean) {
    for (const s of this.list) {
      const { show, media, dim } = s.wall.play; if (show !== "eigen") continue;
      const f = media && feeds.get(media); f?.step(still); s.feed = f; s.mesh.visible = !!f && dim > 0; if (!f) continue;
      const u = (s.mesh.material as ShaderMaterial).uniforms; u.tPic.value = f.texture; const [x, y, w, h] = region(s.wall.play, s.wall.size, f.size); u.uCrop.value.set(x + w / 2, 1 - y - h / 2, w, h);
    }
    const on = this.list.filter((s) => s.mesh.visible); let n = 0;
    for (const { wall: w, tint, area: whole, feed } of on) {
      const [cx, cy, cw, ch] = feed ? region(w.play, w.size, feed.size) : [0, 0, 1, 1];
      const share = Math.max(1, Math.floor(PANELS / on.length)), cols = Math.min(share, Math.max(1, Math.round(w.size[0] / 1500))), rows = Math.min(Math.max(1, Math.floor(share / cols)), Math.max(1, Math.round(w.size[1] / 1500)));
      const area = whole / (cols * rows);
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows && n < PANELS; r++) {
        const x = ((c + 0.5) / cols - 0.5) * w.size[0], y = ((r + 0.5) / rows - 0.5) * w.size[1], col = feed ? feed.mean(cx + (c / cols) * cw, 1 - cy - ch + (r / rows) * ch, cx + ((c + 1) / cols) * cw, 1 - cy - ch + ((r + 1) / rows) * ch) : w.play.show === "weiss" || w.play.show === "test" ? (tint ? [tint.r, tint.g, tint.b] : [1, 1, 1]) : tone(x / 1000, time, tint);
        this.u.uPanelPos.value[n].copy(w.at).addScaledVector(w.right, x).addScaledVector(w.up, y).multiplyScalar(0.001); this.u.uPanelOut.value[n].copy(w.out);
        this.u.uPanelCol.value[n++].fromArray(col).multiplyScalar(this.power(w) * MEAN[w.play.show] * area);
      }
    }
    this.u.uPanels.value = n;
  }
}
