// Live-Ansicht: zeichnet den Aufbau so, wie ihn die Lampen beleuchten. Eigene Pipeline auf three.js, ohne weitere Pakete.
//   1. Geometrie einmal in Farbe, Normale und Tiefe (so kostet jede Lampe nur die Pixel, die sie trifft)
//   2. je Lampe: Licht auf den Flächen mit Schatten, Gobo und Prisma
//   3. je Lampe: Lichtkegel im Nebel, abgetastet entlang des Blickstrahls, ebenfalls mit Schatten
//   2b. Bild der LED-Wände (screens.ts), ihr Licht auf die Umgebung steckt in Schritt 1
//   2c. Laser (lasers.ts) mit eigenen Tiefenkarten
//   3b. Flammen, CO2 und Nebelstöße (effects.ts), eigenes Bild mit Durchlässigkeit
//   4. Bilder aufsummieren (glättet Kanten und Rauschen, solange nichts verändert wird), Überstrahlung, Belichtung
import {
  AdditiveBlending, BackSide, BufferGeometry, Color, ConeGeometry, Data3DTexture, DepthTexture, DoubleSide, FloatType, GLSL3, Group, HalfFloatType, InstancedMesh, LinearFilter, Matrix3, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial,
  NearestFilter, NoBlending, type Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, RedFormat, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer, type IUniform,
} from "three";
import { colour, cut, GOBOS, headsOf, LOOK, motifs, optics, lumens, passed, settings, type Look } from "../core/light.ts";
import type { Item, Part } from "../core/plan.ts";
import { Effects, FIRES } from "./effects.ts";
import { feeds } from "./feeds.ts";
import { GoboSheet } from "./gobos.ts";
import { Lasers } from "./lasers.ts";
import { PANELS, Screens } from "./screens.ts";
import { lit, type Lit } from "./shapes.ts";

/** Reichweite der Strahlen in mm */
const LEN = 45000, ATLAS = 4096;
/** So viele Lampen geben Streulicht ab */
const MAX = 64;
const V_FULL = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const NOISE = /* glsl */ `
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
/** Gemeinsam für Flächen und Nebel: Wo im Strahl liegt ein Punkt, wie hell ist es dort? */
const BEAM = /* glsl */ `
precision highp float; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray;
uniform sampler2D tDepth, tShadow; uniform sampler2DArray tGobo;
uniform mat4 uInv, uL; uniform vec3 uCam, uColor; uniform vec2 uRes; uniform float uFrame, uTime;
uniform float uTan, uCore, uSoft, uBlur, uNear, uShade, uHard, uReach; uniform vec2 uDoorUp; uniform vec4 uDoor, uDoorSoft; uniform vec4 uTile, uGobo, uPrism;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715))) + .61803399 * mod(uFrame, 128.)); }
vec3 world(vec2 uv, float d) { vec4 p = uInv * vec4(vec3(uv, d) * 2. - 1., 1.); return p.xyz / p.w; }
vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
/** Eine Abbildung der Blende. p = 1 am Rand der Öffnung */
float image(vec2 p, vec2 j) {
  float r = length(p), v = uHard > .5 ? 1. - smoothstep(1. - uSoft, 1. + uSoft, r) : exp(-1.9 * r * r) * (1. - smoothstep(1.2, 1.75, r));
  if (v < .001 || (uGobo.x < .5 && uGobo.y < .5)) return v;
  p += j * uBlur * .16; float lod = uBlur * 4.5;
  if (uGobo.x > .5) v *= textureLod(tGobo, vec3(spin(p, uGobo.z) * .5 + .5, uGobo.x), lod).r;
  if (uGobo.y > .5) v *= textureLod(tGobo, vec3(p * .5 + .5, uGobo.y), lod).r;
  return v;
}
/** Torblenden: vier Kanten (oben, unten, links, rechts) mit weichem Rand. uReach = 0: keine */
float doors(vec2 p) {
  if (uReach <= 0.) return 1.;
  float u = dot(p, uDoorUp), r = dot(p, vec2(uDoorUp.y, -uDoorUp.x)); vec4 v = 1. - smoothstep(uDoor - uDoorSoft, uDoor + uDoorSoft, vec4(u, -u, -r, r)); return v.x * v.y * v.z * v.w;
}
/** q = Punkt im Raum der Lampe, Blick nach -z */
float beam(vec3 q, vec2 j) {
  vec2 p = q.xy / -q.z / uCore;
  if (uPrism.x < .5) return image(p, j);
  float s = 0.;
  if (uPrism.x < 1.5) for (int i = 0; i < 3; i++) s += image(p - spin(vec2(.62, 0.), uPrism.y + float(i) * 2.0944), j);
  else for (int i = 0; i < 4; i++) s += image(p - spin(vec2((float(i) - 1.5) * .52, 0.), uPrism.y), j);
  return s * (uPrism.x < 1.5 ? .42 : .34);
}
float lit(vec3 q, float bias, vec2 j) {
  vec2 p = q.xy / -q.z / uTan; if (max(abs(p.x), abs(p.y)) > 1.) return 0.;
  vec2 uv = uTile.xy + clamp((p * .5 + .5) * uTile.z + j / ${ATLAS}., vec2(1.5 / ${ATLAS}.), vec2(uTile.z - 1.5 / ${ATLAS}.));
  float d = texture(tShadow, uv).r, f = ${LEN}., z = 2. * uShade * f / (f + uShade - (2. * d - 1.) * (f - uShade));
  return -q.z < z + bias ? 1. : 0.;
}`;
const F_SURF = BEAM + /* glsl */ `
uniform sampler2D tA, tN; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; float d = texture(tDepth, uv).r; if (d >= 1.) discard;
  vec3 P = world(uv, d); vec4 a = texture(tA, uv), nr = texture(tN, uv); vec3 N = normalize(nr.xyz);
  vec3 apex = vec3(inverse(uL)[3]), L = apex - P; float D = length(L); L /= D;
  vec3 q = (uL * vec4(P + N * (3. + D * .0012), 1.)).xyz; if (-q.z < uNear * .98) discard;
  float nl = dot(N, L); if (nl <= 0.) discard;
  float n = ign(gl_FragCoord.xy), g = ign(gl_FragCoord.yx + 31.7), ang = n * 6.2832; vec2 j = vec2(cos(ang), sin(ang)) * sqrt(g);
  float b = beam(q, j); if (-q.z > uReach) b *= doors(q.xy / -q.z / uCore);   // die Flügel selbst bekommen Licht
  if (b < .0008) discard;
  b *= lit(q, 6. + D * .002, j * 1.6);
  vec3 V = normalize(uCam - P), H = normalize(L + V); float r = clamp(nr.w, .12, 1.), a2 = r * r * r * r, nh = max(dot(N, H), 0.), nv = max(dot(N, V), .02), den = nh * nh * (a2 - 1.) + 1.;
  vec3 f0 = mix(vec3(.04), a.rgb, a.a), F = f0 + (1. - f0) * pow(1. - max(dot(H, V), 0.), 5.);
  float k = r * r * .5, G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  vec3 spec = F * min(a2 / (3.1416 * den * den) * G, 6.);
  float m = max(D, 500.) * .001; o = vec4(uColor * (a.rgb * (1. - a.a) * .3183 + spec) * nl * b / (m * m), 1.);
}`;
const F_FOG = BEAM + /* glsl */ `
uniform sampler3D tNoise; uniform float uHaze, uDrift, uScale; uniform int uSteps; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; float dep = texture(tDepth, uv).r;
  vec3 E = world(uv, dep), rd = E - uCam; float tm = length(rd); rd /= tm;
  vec3 c = (uL * vec4(uCam, 1.)).xyz, v = mat3(uL) * rd;
  // Schnitt mit dem Kegel x² + y² = k² z², Strahl nach -z
  float k = uTan * uTan, A = v.x * v.x + v.y * v.y - k * v.z * v.z, B = c.x * v.x + c.y * v.y - k * c.z * v.z, C = c.x * c.x + c.y * c.y - k * c.z * c.z, S = B * B - A * C, t0 = 0., t1 = tm;
  if (S <= 0.) { if (A > 0.) discard; }
  else { float q = sqrt(S), x = (-B - q) / A, y = (-B + q) / A; if (A > 0.) { t0 = max(t0, x); t1 = min(t1, y); } else if (v.z < 0.) t0 = max(t0, max(x, y)); else t1 = min(t1, min(x, y)); }
  if (abs(v.z) > 1e-6) { float x = (-uNear - c.z) / v.z, y = (-${LEN}. - c.z) / v.z; t0 = max(t0, min(x, y)); t1 = min(t1, max(x, y)); } else if (c.z > -uNear) discard;
  if (t1 <= t0) discard;
  // Gleiche Winkelschritte von der Lampe aus: Das hebt den Abfall mit dem Quadrat des Abstands auf
  float tc = -dot(c, v), D = max(length(c + v * tc), 1.), a0 = atan((t0 - tc) / D), a1 = atan((t1 - tc) / D), s = 0.;
  float n = ign(gl_FragCoord.xy), ang = fract(ign(gl_FragCoord.yx + 17.3) + .1549 * mod(uFrame, 128.)) * 6.2832; vec2 j = vec2(cos(ang), sin(ang)) * .8;
  for (int i = 0; i < uSteps; i++) {
    float t = tc + D * tan(mix(a0, a1, (float(i) + n) / float(uSteps))); vec3 q = c + v * t; if (-q.z < uNear) continue;
    float b = beam(q, j) * doors(q.xy / -q.z / uCore); if (b < .0008) continue;
    vec3 P = (uCam + rd * t) * .001; float w = texture(tNoise, P * .11 + vec3(uDrift, uDrift * .3, -uDrift * .6)).r * .65 + texture(tNoise, P * .37 + vec3(-uDrift * 1.7, uDrift, 0.)).r * .35;
    float m = length(q) * .001, cs = dot(normalize(q), v);   // Streuung vor allem nach vorn: Strahlen zur Kamera wirken heller
    float ph = .82 / 12.566 + .18 / 12.566 * .64 / pow(1.36 + 1.2 * cs, 1.5);
    s += b * ph * smoothstep(.12, .85, w) * 1.5 * lit(q, 12., j) * exp(-uHaze * (m + t * .001) * .6);
  }
  o = vec4(uColor * s / float(uSteps) * (a1 - a0) / (D * .001) * uHaze * 14., 1.);
}`;
const V_CONE = /* glsl */ `uniform mat4 uM; uniform float uTan; void main() { gl_Position = projectionMatrix * viewMatrix * uM * vec4(position.xy * uTan * 1.03, position.z, 1.); }`;
const V_G = /* glsl */ `out vec3 vP, vN; out vec2 vT; uniform mat3 uTex; void main() { vT = (uTex * vec3(uv, 1.)).xy; mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 p = m * vec4(position, 1.); vP = p.xyz; vN = mat3(m) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`;
const F_G = /* glsl */ `precision highp float; in vec3 vP, vN; in vec2 vT; uniform vec3 uAlbedo; uniform vec4 uKind; uniform sampler2D tMap; uniform vec3 uAlpha; uniform float uFrame; layout(location = 0) out vec4 a; layout(location = 1) out vec4 n; ${NOISE}
void main() {
  vec4 t = uAlpha.x > .5 ? texture(tMap, vT) : vec4(1.); float al = t.a * uAlpha.z;
  if (uAlpha.y > 0. && al < uAlpha.y) discard;   // Gitter
  if (uAlpha.y < 0. && al < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + .61803399 * mod(uFrame, 128.))) discard;   // durchsichtig: ein Teil der Punkte je Bild
  vec3 N = dot(vN, vN) < 1e-9 ? cross(dFdx(vP), dFdy(vP)) : vN; N = normalize(N); if (dot(N, cameraPosition - vP) < 0.) N = -N;
  vec3 p = vP * .001; float big = n3(p * 1.7), fine = n3(p * 23.), grain = n3(p * 140.), r = uKind.y, k = uKind.z;   // k: 0 glatt, 1 Podestbelag, 2 Boden
  float dirt = mix(1., .72 + .56 * mix(big, fine, .4), k > .5 ? 1. : .45);
  if (k > 1.5) { dirt *= .75 + .5 * grain; r += (big - .5) * .3; N = normalize(N + (vec3(fine, 0., grain) - vec3(.5, 0., .5)) * .1); }
  else if (k > .5) { r += (big - .5) * .22 + (fine - .5) * .12; N = normalize(N + (vec3(grain, 0., n3(p.zxy * 140.)) - vec3(.5, 0., .5)) * .06); }
  a = vec4(uAlbedo * t.rgb * dirt, uKind.x); n = vec4(N, clamp(r, .15, 1.));
}`;
const F_BASE = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tA, tN, tDepth; uniform mat4 uInv; uniform vec3 uCam, uBounce; uniform float uAmbient, uHaze; uniform int uCount; uniform vec4 uHit[${MAX}]; uniform vec3 uMid[${MAX}], uFlux[${MAX}]; uniform int uFires; uniform vec4 uFirePos[${FIRES}]; uniform vec3 uFireCol[${FIRES}]; uniform int uPanels; uniform vec3 uPanelPos[${PANELS}], uPanelOut[${PANELS}], uPanelCol[${PANELS}];
void main() {
  float d = texture(tDepth, vUv).r; vec4 p = uInv * vec4(vec3(vUv, d) * 2. - 1., 1.); vec3 P = p.xyz / p.w, v = P - uCam; float t = length(v) * .001; v = normalize(v);
  vec3 day = vec3(.8, .9, 1.) * uAmbient, sky = (vec3(.0004, .0005, .001) + day * .35) * mix(1., .35, clamp(v.y * 2., 0., 1.)), c = sky;
  if (d < 1.) { vec4 a = texture(tA, vUv), n = texture(tN, vUv); float up = n.y * .5 + .5, key = max(dot(n.xyz, normalize(vec3(.35, .8, .6))), 0.);
    // Streulicht je Lampe: vom Auftreffpunkt zurückgeworfen (nur in den Halbraum darüber) und vom Nebel um die Strahlmitte
    vec3 soft = vec3(0.), M = P * .001;
    for (int i = 0; i < uCount; i++) { vec3 h = uHit[i].xyz - M, g = uMid[i] - M; float r2 = dot(h, h), q2 = dot(g, g); h /= sqrt(r2); g /= sqrt(q2);
      soft += uFlux[i] * (uHit[i].w * max(-h.y, 0.) * max(dot(n.xyz, h), 0.) / max(r2, .6) + uHaze * 3. * (.5 + .5 * dot(n.xyz, g)) / max(q2, 2.)); }
    c = a.rgb * (day * (mix(.35, .8, up) + key * .8) + soft * (1. - a.a * .5));
    float r4 = pow(clamp(n.w, .2, 1.), 4.); vec3 f0 = mix(vec3(.04), a.rgb, a.a);
    for (int i = 0; i < uFires; i++) { vec3 l = uFirePos[i].xyz - M; float r2 = dot(l, l); l /= sqrt(r2); float nl = clamp(dot(n.xyz, l) * .9 + .1, 0., 1.), nh = max(dot(n.xyz, normalize(l - v)), 0.), k = nh * nh * (r4 - 1.) + 1.;
      c += uFireCol[i] * nl / (r2 + .3) * (a.rgb * (1. - a.a) * .3183 + f0 * min(r4 / (12.57 * k * k), 4.)); }
    // LED-Wände: Jedes Feld leuchtet wie eine kleine Fläche nach vorn, ohne Schatten
    for (int i = 0; i < uPanels; i++) { vec3 l = uPanelPos[i] - M; float r2 = dot(l, l); l /= sqrt(r2); float nl = max(dot(n.xyz, l), 0.), from = max(-dot(uPanelOut[i], l), 0.), nh = max(dot(n.xyz, normalize(l - v)), 0.), k = nh * nh * (r4 - 1.) + 1.;
      c += uPanelCol[i] * nl * from / (r2 + .6) * (a.rgb * (1. - a.a) * .3183 + f0 * min(r4 / (12.57 * k * k), 4.)); } }
  float f = 1. - exp(-uHaze * min(t, 22.) * .8); c = mix(c, uBounce * .07 + sky, f);
  // Dunst um die Flammen: Licht eines Punkts, aufsummiert entlang des Blicks
  for (int i = 0; i < uFires; i++) { vec3 w = uCam * .001 - uFirePos[i].xyz; float b = dot(w, v), D = sqrt(max(dot(w, w) - b * b, .09)); c += uFireCol[i] * uHaze * .14 * (atan((t + b) / D) - atan(b / D)) / D; }
  for (int i = 0; i < uPanels; i++) { vec3 w = uCam * .001 - uPanelPos[i]; float b = dot(w, v), D = sqrt(max(dot(w, w) - b * b, .8)); c += uPanelCol[i] * uHaze * .06 * (atan((t + b) / D) - atan(b / D)) / D; }
  o = vec4(c, 1.);
}`;
const F_LENS = /* glsl */ `precision highp float; precision highp sampler2D; in vec3 vP; uniform sampler2D tDepth; uniform vec2 uRes; uniform mat4 uInv; uniform vec3 uCam, uColor, uDir; uniform float uTan; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; vec4 p = uInv * vec4(vec3(uv, texture(tDepth, uv).r) * 2. - 1., 1.); if (length(p.xyz / p.w - uCam) < length(vP - uCam) - 25.) discard;
  float c = dot(normalize(uCam - vP), uDir), s = sqrt(max(1. - c * c, 0.)) / max(c, 1e-3) / uTan;   // s = 1 am Rand des Strahls
  o = vec4(uColor * (c <= 0. ? 0. : .5 + 5. * exp(-s * .55) + 90. * exp(-s * s * 1.4)), 1.);
}`;
const V_LENS = /* glsl */ `out vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
/** Fügt den halb so groß gerechneten Nebel ein, ohne dass er über Kanten läuft, und mischt mit den vorigen Bildern */
const F_SUM = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tLight, tFog, tDepth, tOld; uniform vec2 uFogRes, uNF; uniform float uAlpha;
float z(vec2 u) { float d = texture(tDepth, u).r; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (2. * d - 1.) * (uNF.y - uNF.x)); }
void main() {
  vec2 g = vUv * uFogRes - .5, b = floor(g), f = g - b; float z0 = z(vUv), w = 0.; vec3 s = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1), u = (b + k + .5) / uFogRes; float x = mix(1. - f.x, f.x, k.x) * mix(1. - f.y, f.y, k.y) * (1. / (1. + abs(z(u) - z0) / z0 * 60.)) + 1e-5; s += texture(tFog, u).rgb * x; w += x; }
  vec3 c = texture(tLight, vUv).rgb + s / w; c = min(c, vec3(400.)); c /= 1. + max(c.r, max(c.g, c.b));
  o = vec4(mix(texture(tOld, vUv).rgb, c, uAlpha), 1.);
}`;
/** Legt Flammen und Dampf über das aufsummierte Bild, das dabei scharf bleibt */
const F_OVER = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tIn, tFx, tDepth; uniform vec2 uFogRes, uNF;
float z(vec2 u) { float d = texture(tDepth, u).r; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (2. * d - 1.) * (uNF.y - uNF.x)); }
void main() {
  vec2 g = vUv * uFogRes - .5, b = floor(g), f = g - b; float z0 = z(vUv), w = 0.; vec4 s = vec4(0.);
  for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1), u = (b + k + .5) / uFogRes; float x = mix(1. - f.x, f.x, k.x) * mix(1. - f.y, f.y, k.y) * (1. / (1. + abs(z(u) - z0) / z0 * 60.)) + 1e-5; s += texture(tFx, u) * x; w += x; }
  s /= w; vec3 c = texture(tIn, vUv).rgb; c /= max(1. - max(c.r, max(c.g, c.b)), .0024); c = c * s.a + s.rgb; c /= 1. + max(c.r, max(c.g, c.b)); o = vec4(c, 1.);
}`;
const F_MIX = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tIn, tOld; uniform float uAlpha; void main() { o = mix(texture(tOld, vUv), texture(tIn, vUv), uAlpha); }`;
const F_DOWN = /* glsl */ `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uFirst;
vec3 g(vec2 d) { vec3 c = texture(tIn, vUv + d * uPx).rgb; return uFirst > .5 ? c / max(1. - max(c.r, max(c.g, c.b)), .003) : c; }
void main() { o = vec4(g(vec2(0.)) * .2 + (g(vec2(1., 1.)) + g(vec2(-1., 1.)) + g(vec2(1., -1.)) + g(vec2(-1., -1.))) * .125 + (g(vec2(2., 0.)) + g(vec2(-2., 0.)) + g(vec2(0., 2.)) + g(vec2(0., -2.))) * .075, 1.); }`;
const F_UP = /* glsl */ `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx;
void main() { vec3 s = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(tIn, vUv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.; o = vec4(s * .85, 1.); }`;
const F_OUT = /* glsl */ `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn, tBloom; uniform float uExp, uFrame;
vec3 aces(vec3 c) { c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main() {
  vec3 c = texture(tIn, vUv).rgb; c /= max(1. - max(c.r, max(c.g, c.b)), .0024); c = c * .9 + texture(tBloom, vUv).rgb * .035;
  vec2 q = vUv - .5; c = aces(c * uExp * (1. - dot(q, q) * .5)); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(c + (fract(sin(dot(gl_FragCoord.xy + uFrame, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170., 1.);
}`;

/** Nahtlos wiederholbares Rauschen aus drei Größen */
function fogNoise(n = 48): Data3DTexture {
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sum = new Float32Array(n ** 3);
  for (const [cells, gain] of [[4, 0.55], [8, 0.3], [16, 0.15]]) {
    const g = Float32Array.from({ length: cells ** 3 }, rnd), at = (x: number, y: number, z: number) => g[(z % cells) * cells * cells + (y % cells) * cells + (x % cells)], s = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t;
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = (x / n) * cells, Y = (y / n) * cells, Z = (z / n) * cells, a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z), u = s(X - a), v = s(Y - b), w = s(Z - c), row = (q: number, r: number) => mix(at(a, q, r), at(a + 1, q, r), u);
      sum[i] += gain * mix(mix(row(b, c), row(b + 1, c), v), mix(row(b, c + 1), row(b + 1, c + 1), v), w);
    }
  }
  const lo = sum.reduce((a, b) => Math.min(a, b)), hi = sum.reduce((a, b) => Math.max(a, b));
  const t = new Data3DTexture(Uint8Array.from(sum, (x) => ((x - lo) / (hi - lo)) * 255), n, n, n);
  t.format = RedFormat; t.minFilter = t.magFilter = LinearFilter; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

type U = Record<string, IUniform>;
interface Lamp { key: string; dirty: boolean; cam: PerspectiveCamera; u: U; surf: Mesh; fog: Mesh; lens: Mesh; base: Vector3; strobe: number; gobo: [number, number]; prism: [number, number]; dir: Vector3; hit: Vector4; mid: Vector3; share: number }
const target = (type: typeof HalfFloatType = HalfFloatType, filter: typeof LinearFilter | typeof NearestFilter = LinearFilter, count = 1) => new WebGLRenderTarget(1, 1, { type, format: RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: false, count });

export class Live {
  look: Look = LOOK;
  /** Bild pro Pixel der Fläche; passt sich der Grafikkarte an */
  private scale = 0.7; private slow = 0; private quick = 0; private last = 0; private n = 0; private frame = 0; private time = 0; private light = "";
  private size = new Vector2(1, 1); private out = new Vector2(1, 1);
  private gScene = new Scene(); private solid = new Group(); private roof = new Group(); /** Publikum wirft keine Schatten, das spart bei Tausenden Personen viel Zeit */ private crowd = new Group(); private roofY = Infinity; private roofLow = Infinity;
  private surf = new Scene(); private fog = new Scene(); private lensScene = new Scene(); private lamps = new Map<string, Lamp>(); private sum = "";
  private g = target(HalfFloatType, NearestFilter, 2); private rLight = target(); private rFog = target(); private acc = [target(), target()]; private rFx = target(); private fx = [target(), target()]; private rOver = target(); private wild = 0;
  private bloom = Array.from({ length: 6 }, () => target()); private up = Array.from({ length: 5 }, () => target());
  private atlas = new WebGLRenderTarget(ATLAS, ATLAS, { format: RedFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter });
  private mats = new Map<string, ShaderMaterial>(); private inst = new Map<string, InstancedMesh>();
  private depthOnly = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  private quad: Mesh; private qScene = new Scene(); private qCam = new PerspectiveCamera(); private cone: BufferGeometry;
  private u: U; private base: ShaderMaterial; private add: ShaderMaterial; private down: ShaderMaterial; private upM: ShaderMaterial; private final: ShaderMaterial; private over: ShaderMaterial; private blend: ShaderMaterial;
  readonly effects: Effects; readonly screens: Screens; readonly lasers: Lasers;
  private r: WebGLRenderer; private gobos: GoboSheet; private image: (file: string, name: string) => Uint8Array | null; private again = () => {};

  static usable(r: WebGLRenderer) { return !!r.getContext().getExtension("EXT_color_buffer_float") && r.capabilities.maxTextureSize >= ATLAS; }
  /** `image`: Motiv aus der GDTF-Datei einer Lampe, `again`: Ein Motiv ist da, bitte neu zeigen */
  constructor(r: WebGLRenderer, image: (file: string, name: string) => Uint8Array | null = () => null, again = () => {}) {
    this.r = r; this.image = image; this.again = again;
    this.g.depthBuffer = true; this.g.depthTexture = new DepthTexture(1, 1, FloatType);
    this.atlas.depthTexture = new DepthTexture(ATLAS, ATLAS, FloatType); this.atlas.scissorTest = true;
    this.gobos = new GoboSheet(Math.min(512, (r.getContext() as WebGL2RenderingContext).getParameter(0x88ff) as number), (t) => { this.u.tGobo.value = t; this.again(); });   // MAX_ARRAY_TEXTURE_LAYERS
    this.u = { tDepth: { value: this.g.depthTexture }, tA: { value: this.g.textures[0] }, tN: { value: this.g.textures[1] }, tShadow: { value: this.atlas.depthTexture }, tGobo: { value: this.gobos.texture }, tNoise: { value: fogNoise() }, uInv: { value: new Matrix4() }, uCam: { value: new Vector3() }, uFrame: { value: 0 }, uTime: { value: 0 }, uDrift: { value: 0 }, uHaze: { value: 0 }, uAmbient: { value: 0 }, uBounce: { value: new Vector3() }, uCount: { value: 0 }, uHit: { value: Array.from({ length: MAX }, () => new Vector4()) }, uMid: { value: Array.from({ length: MAX }, () => new Vector3()) }, uFlux: { value: Array.from({ length: MAX }, () => new Vector3()) }, uSteps: { value: 10 } };
    this.effects = new Effects(this.u); Object.assign(this.u, this.effects.u); this.screens = new Screens(this.u, this.size); Object.assign(this.u, this.screens.u); this.lasers = new Lasers(this.u, this.size);
    feeds.on(() => this.again());
    const full = (fragmentShader: string, uniforms: U) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V_FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending }), v = (value: unknown) => ({ value });
    this.base = full(F_BASE, this.u);
    this.add = full(F_SUM, { tLight: v(this.rLight.texture), tFog: v(this.rFog.texture), tDepth: this.u.tDepth, tOld: v(null), uFogRes: v(new Vector2()), uNF: v(new Vector2()), uAlpha: v(1) });
    this.down = full(F_DOWN, { tIn: v(null), uPx: v(new Vector2()), uFirst: v(0) });
    this.upM = full(F_UP, { tIn: v(null), uPx: v(new Vector2()) }); this.upM.blending = AdditiveBlending; this.upM.transparent = true;
    this.final = full(F_OUT, { tIn: v(null), tBloom: v(this.up[0].texture), uExp: v(1), uFrame: this.u.uFrame });
    this.over = full(F_OVER, { tIn: v(null), tFx: v(null), tDepth: this.u.tDepth, uFogRes: v(this.fogSize), uNF: v(new Vector2()) }); this.blend = full(F_MIX, { tIn: v(this.rFx.texture), tOld: v(null), uAlpha: v(1) });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.base); this.quad.frustumCulled = false; this.qScene.add(this.quad);
    this.cone = new ConeGeometry(1 / Math.cos(Math.PI / 32), 1, 32, 1, false).translate(0, -0.5, 0).rotateX(Math.PI / 2).scale(LEN, LEN, LEN);   // Spitze im Ursprung, Öffnung nach -z
    const floor = new Mesh(new PlaneGeometry(160000, 160000).rotateX(-Math.PI / 2), this.material(new Color(0x2b2c2e).convertSRGBToLinear(), 0, 0.72, 2)); floor.position.y = -2;
    this.gScene.matrixWorldAutoUpdate = true; this.gScene.add(this.solid, this.crowd, this.roof, floor);
  }
  private material(c: Color, metal: number, rough: number, kind: number, from?: MeshStandardMaterial) {
    const map = from?.map ?? null, see = from?.transparent ? -1 : from?.alphaTest ?? 0, k = [c.getHexString(), metal, rough, kind, map?.uuid, see, from?.opacity].join(); let m = this.mats.get(k);
    if (!m) {
      const uniforms = { uAlbedo: { value: c.clone() }, uKind: { value: new Vector4(metal, rough, kind, 0) }, tMap: { value: map }, uTex: { value: map ? map.matrix : new Matrix3() }, uAlpha: { value: new Vector3(map ? 1 : 0, see, from?.opacity ?? 1) }, uFrame: this.u.uFrame };
      map?.updateMatrix(); m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V_G, fragmentShader: F_G, side: DoubleSide, uniforms, blending: NoBlending }); this.mats.set(k, m);
    }
    return m;
  }
  /** Oberfläche aus dem Library-Material: Farbe, Bild und Durchsicht. Einfache Materialien (Rauheit 0,7) bekommen ihre Eigenschaften nach dem Namen */
  private surface(m: MeshStandardMaterial): ShaderMaterial {
    if (m.name === "glas") return this.material(new Color(0.02, 0.02, 0.025), 0, 0.2, 0);
    const n = m.name.toLowerCase(), c = m.color ?? new Color(0.5, 0.5, 0.5), rough = m.roughness ?? 0.7;
    if (/^(film|brown|belag)/.test(n)) return this.material(c.clone().addScalar(0.02), 0, 0.62, 1);   // benutzter Belag ist heller als neuer
    if (/^(birch|beech)/.test(n)) return this.material(c.clone().multiplyScalar(0.45), 0, 0.85, 1);   // Holz am Boden ist gebraucht und nicht frisch gehobelt
    if (/^(alu|steel|stahl|zinc)/.test(n)) return this.material(c, 0.85, 0.42, 0);
    if (/^(silber|chrom|messing)/.test(n)) return this.material(c, 0.85, rough, 0, m);
    return this.material(c, 0, n === "plane" ? 0.8 : rough !== 0.7 ? rough : 0.58, 0, m);
  }

  /** Übernimmt Aufbau und Lampen. Gleiche Netze werden zusammen gezeichnet. */
  show(objs: Iterable<Group>, items: Map<string, Lit<Item>>, halls: Object3D[] = []) {
    const lists = new Map<string, { geo: BufferGeometry; mat: ShaderMaterial; roof: boolean; crowd?: boolean; m: Matrix4[] }>(), seen = new Set<string>(), found: { key: string; item: Item; part: Part; lens: Mesh }[] = [], jets: { item: Item; part: Part; o: Group }[] = [], beams: { item: Item; part: Part; o: Group }[] = [], leds: Item[] = [], ledParts: Record<string, Part> = {};
    this.roofY = -Infinity; this.roofLow = Infinity; let hash = 0; this.decks = [];
    for (const o of objs) {
      if (!o.visible) continue;
      const part = o.userData.part as Part, roof = part.layer === "dach", crowd = part.layer === "menschen" && part.size[0] > 2000; o.updateMatrixWorld(true);
      if (roof) { this.roofY = Math.max(this.roofY, o.position.y); this.roofLow = Math.min(this.roofLow, o.position.y); }
      if (part.origin === "top") this.decks.push({ y: o.position.y, w: part.size[0] / 2 + 2, d: part.size[2] / 2 + 2, inv: o.matrixWorld.clone().invert(), to: new Vector3() });
      if (part.screen) { const i = items.get(o.userData.id)!; leds.push(i); ledParts[i.part] = part; }
      if (part.laser) beams.push({ item: items.get(o.userData.id)!, part, o });
      if (part.effect) jets.push({ item: items.get(o.userData.id)!, part, o });
      const bare = o.userData.bare ? o.getObjectByName("klammer") : null;   // hängt an einer eigenen Klemme
      o.traverse((x: Object3D) => {
        const m = x as Mesh; if (!m.isMesh || (bare && (m === bare || m.parent === bare)) || m.name === "beam" || Array.isArray(m.material)) return;
        const lens = m.name === "lens", mat = lens ? this.surface(GLASS) : roof ? this.surface(TARP) : this.surface(m.material as MeshStandardMaterial), k = m.geometry.uuid + mat.uuid + roof;
        let l = lists.get(k); if (!l) lists.set(k, (l = { geo: m.geometry, mat, roof, crowd, m: [] })); l.m.push(m.matrixWorld);
        const e = m.matrixWorld.elements; hash = (hash * 31 + e[12] * 3 + e[13] * 5 + e[14] * 7 + e[0] * 1100 + e[5] * 1300 + e[9] * 1700) % 1e9;
        if (lens && part.beam) { const k = (m.userData.k as number | undefined) ?? 0; found.push({ key: k ? `${o.userData.id}|${k}` : o.userData.id, item: lit(items.get(o.userData.id)!, k), part: headsOf(part)[k] ?? part, lens: m }); }
      });
    }
    for (const o of halls) { o.updateMatrixWorld(true); o.traverse((x) => {
      const m = x as Mesh; if (!m.isMesh || Array.isArray(m.material)) return; const mat = this.surface(m.material as MeshStandardMaterial), k = m.geometry.uuid + mat.uuid + false; let l = lists.get(k); if (!l) lists.set(k, (l = { geo: m.geometry, mat, roof: false, m: [] })); l.m.push(m.matrixWorld); hash = (hash * 31 + m.matrixWorld.elements[12] + 7) % 1e9; }); }
    for (const [k, i] of this.inst) if (lists.get(k)?.m.length !== i.count) { i.removeFromParent(); i.dispose(); this.inst.delete(k); }
    for (const [k, l] of lists) {
      let i = this.inst.get(k); if (!i) { i = new InstancedMesh(l.geo, l.mat, l.m.length); i.frustumCulled = false; this.inst.set(k, i); (l.roof ? this.roof : l.crowd ? this.crowd : this.solid).add(i); }
      l.m.forEach((m, n) => i.setMatrixAt(n, m)); i.instanceMatrix.needsUpdate = true;
    }
    const moved = `${hash}|${lists.size}`; if (moved !== this.sum) { this.sum = moved; for (const l of this.lamps.values()) l.dirty = true; this.lasers.touch(); }
    this.effects.show(jets, this.fogSize); this.screens.show(leds, ledParts); this.lasers.show(beams);
    for (const f of found) { seen.add(f.key); this.lamp(f); }
    let gone = false; for (const [id, l] of this.lamps) if (!seen.has(id)) { for (const m of [l.surf, l.fog, l.lens]) { m.removeFromParent(); (m.material as ShaderMaterial).dispose(); } this.lamps.delete(id); gone = true; }
    // Schattenkarten: gleich große Felder in einer Textur
    const side = Math.max(1, Math.ceil(Math.sqrt(this.lamps.size))), px = Math.floor(ATLAS / side); let i = 0;
    for (const l of this.lamps.values()) { const t = l.u.uTile.value as Vector4, x = (i % side) * px, y = Math.floor(i / side) * px; i++; if (t.x !== x / ATLAS || t.y !== y / ATLAS || t.z !== px / ATLAS || gone) { t.set(x / ATLAS, y / ATLAS, px / ATLAS, px); l.dirty = true; } }
    this.reset();
  }
  /** Ebene in der Gobotextur für den Platz im Rad */
  private mask(part: Part, o: ReturnType<typeof optics>, k: 0 | 1, slot: number): number {
    if (!slot) return 0; const file = o!.images && part.gdtf?.file, name = file && motifs(o!, k)[slot - 1]?.[1]; if (!file) return k ? GOBOS.length + slot : slot; return name ? this.gobos.layer(`${file}/${name}`, () => this.image(file, name)) : 0;
  }
  private lamp({ key: id, item, part, lens }: { key: string; item: Item; part: Part; lens: Mesh }) {
    let l = this.lamps.get(id); const s = settings(item, part), op = optics(part)!, d2r = Math.PI / 180;
    if (!l) {
      const own: U = { uL: { value: new Matrix4() }, uM: { value: new Matrix4() }, uColor: { value: new Vector3() }, uTan: { value: 1 }, uCore: { value: 1 }, uSoft: { value: 0 }, uBlur: { value: 0 }, uNear: { value: 1 }, uShade: { value: 1 }, uReach: { value: 0 }, uDoorUp: { value: new Vector2() }, uDoor: { value: new Vector4() }, uDoorSoft: { value: new Vector4() }, uHard: { value: 1 }, uTile: { value: new Vector4() }, uGobo: { value: new Vector4() }, uPrism: { value: new Vector4() }, uDir: { value: new Vector3() } };
      const cone = (fragmentShader: string, res: Vector2) => { const m = new Mesh(this.cone, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V_CONE, fragmentShader, uniforms: { ...this.u, ...own, uRes: { value: res } }, side: BackSide, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending })); m.frustumCulled = false; return m; };
      const glow = new Mesh(lens.geometry, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V_LENS, fragmentShader: F_LENS, uniforms: { ...this.u, ...own, uColor: { value: new Vector3() }, uRes: { value: this.size } }, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending, side: DoubleSide })); glow.matrixAutoUpdate = false; glow.frustumCulled = false;
      l = { key: "", dirty: true, cam: new PerspectiveCamera(), u: own, surf: cone(F_SURF, this.size), fog: cone(F_FOG, this.fogSize), lens: glow, base: new Vector3(), strobe: 0, gobo: [0, 0], prism: [0, 0], dir: new Vector3(), hit: new Vector4(), mid: new Vector3(), share: 1 };
      this.surf.add(l.surf); this.fog.add(l.fog); this.lensScene.add(glow); this.lamps.set(id, l);
    }
    const soft = op.edge === "weich", { r, out } = lens.userData as { r: number; out: number }, core = Math.tan((s.zoom / 2) * d2r) * (0.3 + 0.7 * (s.iris / 100)) * (1 + s.frost / 130);
    const edge = soft ? 1.75 : 1 + 0.02 + (1 - s.focus / 100) * 0.35 + (s.frost / 100) * 0.6, tan = Math.min(core * (edge + (s.prism ? 0.8 : 0)), 3.7), near = r / core + 12, door = cut(item, part), shade = door ? door.reach + 6 : near;   // Schatten erst hinter den Torblenden: Ihre weiche Kante wird gerechnet
    // Der Strahl kommt gedanklich aus einem Punkt hinter der Linse, so passt seine Breite an der Linse
    const head = lens.parent!, q = head.getWorldQuaternion(new Quaternion()), dir = new Vector3(0, -1, 0).applyQuaternion(q), apex = head.localToWorld(new Vector3(0, -out, 0)).addScaledVector(dir, -r / core);
    l.cam.position.copy(apex); l.cam.quaternion.copy(q).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)); l.cam.fov = (2 * Math.atan(tan)) / d2r; l.cam.near = shade; l.cam.far = LEN; l.cam.updateProjectionMatrix(); l.cam.updateMatrixWorld(true);
    l.u.uM.value.copy(l.cam.matrixWorld); l.u.uL.value.copy(l.cam.matrixWorldInverse); l.dir.copy(dir); l.u.uDir.value.copy(dir); l.lens.matrix.copy(lens.matrixWorld); l.lens.matrixWorld.copy(lens.matrixWorld); l.lens.geometry = lens.geometry;
    if (door) { l.u.uDoor.value.fromArray(door.at.map((x) => x / core)); l.u.uDoorSoft.value.fromArray(door.soft.map((x) => x / core)); l.u.uDoorUp.value.set(-Math.sin(door.turn), -Math.cos(door.turn)); }
    l.u.uReach.value = door?.reach ?? 0; l.u.uShade.value = shade;
    // Wohin die Mitte des Lichts zeigt, das die Torblenden durchlassen
    const rest = door ? passed(door) : { share: 1, x: 0, y: 0 }; l.share = rest.share; dir.add(new Vector3(-rest.x, 0, rest.y).applyQuaternion(q)).normalize();
    // Auftreffpunkt in m: Podest oder Boden. w = wie viel die Fläche zurückwirft
    let far = dir.y < -0.02 ? -apex.y / dir.y : LEN, back = far < LEN ? 0.05 : 0;
    for (const d of this.decks) { const t = (d.y - apex.y) / dir.y, x = d.to.copy(apex).addScaledVector(dir, t).applyMatrix4(d.inv); if (t > 0 && t < far && Math.abs(x.x) <= d.w && Math.abs(x.z) <= d.d) { far = t; back = 0.06; } }
    far = Math.min(far, 20000); l.hit.set(apex.x + dir.x * far, apex.y + dir.y * far, apex.z + dir.z * far, 0).multiplyScalar(0.001).setW(back); l.mid.copy(apex).addScaledVector(dir, far / 2).multiplyScalar(0.001);
    const key = [...apex.toArray(), ...q.toArray(), tan, shade].map((x) => x.toFixed(3)).join(); if (key !== l.key) { l.key = key; l.dirty = true; }
    // Lichtstärke = Lichtstrom je Raumwinkel. Leicht gestaucht, sonst überstrahlen enge Spots jeden Wash
    const omega = 2 * Math.PI * (1 - Math.cos(Math.atan(Math.tan((s.zoom / 2) * d2r) * (soft ? 0.8 : 1)))), power = 1.1 * (lumens(op, s.zoom) / omega / 1000) ** 0.72 * (s.dim / 100) ** 1.6 / (1 + s.frost / 90);
    l.base.set(...colour(item, part)).multiplyScalar(power); l.strobe = s.strobe;
    l.u.uTan.value = tan; l.u.uCore.value = core; l.u.uNear.value = near; l.u.uHard.value = soft ? 0 : 1; l.u.uBlur.value = Math.min(1, (1 - s.focus / 100) + s.frost / 100); l.u.uSoft.value = Math.min(0.95, 0.02 + (1 - s.focus / 100) * 0.35 + (s.frost / 100) * 0.6);
    l.u.uGobo.value.set(this.mask(part, op, 0, s.gobo), this.mask(part, op, 1, s.gobo2), 0, 0); l.u.uPrism.value.set(s.prism, 0, 0, 0); l.gobo = [s.goboTurn * d2r, s.goboSpin * d2r]; l.prism = [s.prismTurn * d2r, s.prismSpin * d2r];
  }
  private at = new Vector3(); private q = new Vector3();
  /** Licht aller Lampen an einem Punkt in m, ohne Schatten. Für Dampf und Nebelstöße */
  private gather = (at: Vector3, into: Vector3, dir: Vector3) => {
    for (const l of this.lamps.values()) {
      if (!l.surf.visible) continue; const u = l.u, q = this.q.copy(at).multiplyScalar(1000).applyMatrix4(u.uL.value), z = -q.z; if (z < (u.uNear.value as number)) continue;
      const r = Math.hypot(q.x, q.y) / z / (u.uCore.value as number); if (r > 1.75) continue;
      const b = u.uHard.value ? Math.min(1, Math.max(0, (1.12 - r) / 0.24)) * (u.uGobo.value.x || u.uGobo.value.y ? 0.45 : 1) : Math.exp(-1.9 * r * r), m = Math.max(0.5, z / 1000), k = (b * l.share) / (m * m), c = u.uColor.value as Vector3;
      if (k < 1e-5) continue; into.addScaledVector(c, k); dir.addScaledVector(l.dir, -k * (c.x + c.y + c.z));
    }
  };
  private decks: { y: number; w: number; d: number; inv: Matrix4; to: Vector3 }[] = [];
  private fogSize = new Vector2(1, 1);
  reset() { this.n = 0; }
  /** Dreht sich, blitzt oder zieht etwas? */
  private get moving() { return this.look.motion && (this.look.haze > 0 || this.spinning || this.screens.moving || this.lasers.moving); }
  private get spinning() { return [...this.lamps.values()].some((l) => l.base.lengthSq() > 0 && (l.strobe || (l.gobo[1] && l.u.uGobo.value.x) || (l.prism[1] && l.u.uPrism.value.x))); }
  /** Muss weiter gezeichnet werden? */
  get busy() { return this.effects.busy || this.moving || this.n < 64 || this.lasers.waiting || [...this.lamps.values()].some((l) => l.dirty); }

  private resize(w: number, h: number, scale: number, fine: boolean) {
    const a = Math.max(1, Math.round(w * scale)), b = Math.max(1, Math.round(h * scale));
    if (a === this.size.x && b === this.size.y && w === this.out.x && h === this.out.y && fine === (this.fogSize.x === a)) return;
    this.out.set(w, h); this.size.set(a, b); this.fogSize.set(fine ? a : Math.ceil(a / 2), fine ? b : Math.ceil(b / 2)); this.g.setSize(a, b); this.rLight.setSize(a, b); this.rOver.setSize(a, b); for (const t of [this.rFog, this.rFx, ...this.fx]) t.setSize(this.fogSize.x, this.fogSize.y); for (const t of this.acc) t.setSize(a, b);
    this.bloom.forEach((t, i) => t.setSize(Math.max(1, a >> (i + 1)), Math.max(1, b >> (i + 1)))); this.up.forEach((t, i) => t.setSize(Math.max(1, a >> (i + 1)), Math.max(1, b >> (i + 1)))); this.reset();
  }
  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null, clear = false) { this.quad.material = m; this.r.setRenderTarget(to); if (clear) this.r.clear(); this.r.render(this.qScene, this.qCam); }

  /** Zeichnet ein Bild. `now` in ms, `fixed` hält die Auflösung fest (Bild speichern) */
  render(cam: PerspectiveCamera, now: number, fixed = 0) {
    const r = this.r, full = r.getDrawingBufferSize(new Vector2()), dt = Math.min(now - this.last, 1000); this.last = now;
    if (!fixed && this.frame > 3 && dt > 0) this.tune(dt);
    this.resize(full.x, full.y, fixed || this.scale, !!fixed);
    const auto = r.autoClear, color = r.getClearColor(new Color()), alpha = r.getClearAlpha(); r.setClearColor(0x000000, 0);
    this.frame++; if (this.look.motion && !fixed) this.time += Math.min(dt, 100) / 1000;
    const light = [cam.matrixWorldInverse.elements, cam.fov, this.look.haze, this.look.ambient].join(); if (light !== this.light) { this.light = light; this.reset(); }

    // Uhr der Effekte: läuft auch ohne „Bewegung“, denn sie werden von Hand ausgelöst. Beim Bild speichern steht sie
    const fx = this.effects, was = fx.active;
    // Schatten: geänderte Lampen sofort, höchstens acht je Bild, damit das Ziehen an einem Regler flüssig bleibt
    const steps = this.u.uSteps.value; if (fixed) this.u.uSteps.value = 12;
    let budget = fixed ? Infinity : 8; this.roof.visible = true; this.crowd.visible = false;
    for (const l of this.lamps.values()) if (l.dirty && budget-- > 0) {
      const t = l.u.uTile.value as Vector4; this.atlas.viewport.set(t.x * ATLAS, t.y * ATLAS, t.w, t.w); this.atlas.scissor.copy(this.atlas.viewport);
      this.gScene.overrideMaterial = this.depthOnly; r.autoClear = true; r.setRenderTarget(this.atlas); r.render(this.gScene, l.cam); this.gScene.overrideMaterial = null; l.dirty = false; this.n = Math.min(this.n, 2);
    }
    if (this.lasers.shadows((to, eye) => { this.gScene.overrideMaterial = this.depthOnly; r.autoClear = true; r.setRenderTarget(to); r.render(this.gScene, eye); this.gScene.overrideMaterial = null; }, fixed ? Infinity : 4)) this.n = Math.min(this.n, 2);
    this.crowd.visible = true;
    // Werte dieses Bilds
    const bounce = this.u.uBounce.value as Vector3; bounce.set(0, 0, 0); let count = 0;
    for (const l of this.lamps.values()) {
      const on = !l.strobe || !this.look.motion || (this.time * l.strobe) % 1 < 0.35, c = l.u.uColor.value as Vector3; c.copy(l.base).multiplyScalar(on ? 1 : 0);
      l.surf.visible = l.fog.visible = l.lens.visible = c.lengthSq() > 1e-10; l.fog.visible &&= this.look.haze > 0;
      (l.lens.material as ShaderMaterial).uniforms.uColor.value.copy(c).multiplyScalar(1 / Math.max(c.length() ** 0.45, 1e-3)).multiplyScalar(0.14);
      l.u.uGobo.value.z = l.gobo[0] + l.gobo[1] * this.time; l.u.uPrism.value.y = l.prism[0] + l.prism[1] * this.time;
      if (count < MAX && l.surf.visible) { this.u.uHit.value[count].copy(l.hit); this.u.uMid.value[count].copy(l.mid); this.u.uFlux.value[count++].copy(c).multiplyScalar((l.u.uCore.value as number) ** 2 * l.share); }
      bounce.addScaledVector(c, (l.u.uTan.value as number) ** 2 * (l.dir.y < 0.2 ? 0.008 : 0.0025) * l.share);
    }
    this.u.uCount.value = count;
    let glow = ""; for (const l of this.lamps.values()) if (l.surf.visible) glow += `${l.key}|${(l.u.uColor.value as Vector3).toArray().map((x) => x.toFixed(2))}|${l.u.uGobo.value.x ? 1 : 0};`;
    fx.step(fixed ? 0 : Math.min(dt, 100) / 1000, this.at.setFromMatrixPosition(cam.matrixWorld), glow, this.gather, !!fixed);
    if (was && !fx.active) this.n = Math.min(this.n, 6);
    const haze = Math.min(100, this.look.haze + fx.haze) / 100; this.u.uHaze.value = haze ** 1.5 * 0.075; this.u.uAmbient.value = (this.look.ambient / 100) ** 1.7 * 0.3; this.u.uDrift.value = this.time * 0.012; this.u.uTime.value = this.time; this.u.uFrame.value = this.frame % 4096; this.screens.step(this.time, !!fixed || !this.look.motion); this.lasers.step(this.time, haze, (2 * Math.tan((cam.fov * Math.PI) / 360)) / this.size.y);

    // Kamera um Bruchteile eines Pixels versetzt, das glättet beim Aufsummieren die Kanten
    cam.updateMatrixWorld(); const p = cam.projectionMatrix.elements, k8 = p[8], k9 = p[9], h = (i: number, b: number) => { let f = 1, x = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; x += f * (i % b); } return x - 0.5; }, j = (this.frame % 64) + 1;
    p[8] += (h(j, 2) * 2) / this.size.x; p[9] += (h(j, 3) * 2) / this.size.y; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    this.u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); this.u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    this.roof.visible = cam.position.y < this.roofLow || this.roofLow === Infinity;   // von oben sieht man durch die Plane hinein

    r.autoClear = true; r.setRenderTarget(this.g); r.render(this.gScene, cam);
    r.autoClear = false; this.pass(this.base, this.rLight); r.render(this.surf, cam); r.render(this.screens.scene, cam); r.render(this.lasers.scene, cam); r.render(this.lensScene, cam);
    r.setRenderTarget(this.rFog); r.clear(); if (haze) r.render(this.fog, cam);
    if (fx.active) {
      r.setRenderTarget(this.rFx); r.setClearColor(0x000000, 1); r.clear(); r.render(fx.scene, cam); r.setClearColor(0x000000, 0);
      const [t, before] = this.wild % 2 ? this.fx : [this.fx[1], this.fx[0]], b = this.blend.uniforms; b.tOld.value = before.texture; b.uAlpha.value = !this.wild || (fixed && !this.n) ? 1 : fixed ? 1 / (this.n + 1) : 0.55; this.pass(this.blend, t);
      this.wild++; this.over.uniforms.tFx.value = t.texture;
    } else this.wild = 0;
    p[8] = k8; p[9] = k9; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    this.n++; const [now_, old] = [this.acc[this.frame % 2], this.acc[(this.frame + 1) % 2]], a = this.add.uniforms;
    a.tOld.value = old.texture; a.uFogRes.value.copy(this.fogSize); a.uNF.value.set(cam.near, cam.far); a.uAlpha.value = Math.max(1 / this.n, this.look.motion && !fixed ? (this.lasers.moving || this.screens.film ? Math.min(0.9, 1 - 0.65 ** (dt / 16)) : this.spinning ? 0.22 : this.screens.moving ? 0.12 : this.moving ? 0.06 : 0) : 0, fixed ? 0 : fx.burning ? 0.4 : fx.busy ? 0.08 : 0); this.pass(this.add, now_);
    let shown = now_.texture; if (this.wild) { const o = this.over.uniforms; o.tIn.value = shown; o.uNF.value.set(cam.near, cam.far); this.pass(this.over, this.rOver); shown = this.rOver.texture; }
    let src = shown, w = this.size;
    this.bloom.forEach((t, i) => { const d = this.down.uniforms; d.tIn.value = src; d.uPx.value.set(1 / w.x, 1 / w.y); d.uFirst.value = i ? 0 : 1; this.pass(this.down, t); src = t.texture; w = new Vector2(t.width, t.height); });
    for (let i = this.up.length - 1; i >= 0; i--) { const d = this.upM.uniforms, from = i === this.up.length - 1 ? this.bloom[i + 1] : this.up[i + 1], t = this.up[i]; for (const [x, c] of [[this.bloom[i], true], [from, false]] as const) { d.tIn.value = x.texture; d.uPx.value.set(1 / x.width, 1 / x.height); this.pass(this.upM, t, c); } }
    this.final.uniforms.tIn.value = shown; this.final.uniforms.uExp.value = 2 ** (this.look.exposure + 3); this.pass(this.final, null);
    this.u.uSteps.value = steps; r.autoClear = auto; r.setClearColor(color, alpha);
  }
  /** Auflösung an die Grafikkarte anpassen: lieber etwas gröber als ruckelnd */
  private tune(dt: number) {
    if (dt > 45) { this.slow++; this.quick = 0; } else if (dt < 22) { this.quick++; this.slow = Math.max(0, this.slow - 1); }
    if (this.slow > 8 && this.scale > 0.35) { this.scale = Math.max(0.35, this.scale - 0.15); this.slow = this.quick = 0; this.u.uSteps.value = 8; }
    else if (this.quick > 150 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.15); this.quick = -600; this.u.uSteps.value = 12; }
  }
}
const GLASS = { name: "glas" } as MeshStandardMaterial, TARP = { name: "plane", color: new Color(0.035, 0.037, 0.042) } as MeshStandardMaterial;

