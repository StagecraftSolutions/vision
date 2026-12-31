// Vorschaubilder für die Teileauswahl: ein kleiner Renderer zeichnet die Teile nacheinander, jedes nur einmal.
import { AmbientLight, Box3, DirectionalLight, type Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import type { Part } from "../core/plan.ts";

const W = 208, H = 112;   // doppelte Anzeigegröße
let gl: { r: WebGLRenderer; scene: Scene; cam: PerspectiveCamera } | null = null;
const done = new Map<string, Promise<string | null>>();
let line: Promise<unknown> = Promise.resolve();

function setup() {
  const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H, false);
  const scene = new Scene(), key = new DirectionalLight(0xffffff, 2), fill = new DirectionalLight(0xffffff, 0.7); key.position.set(3, 5, 6); fill.position.set(-5, 1, 2);
  scene.add(new AmbientLight(0xffffff, 1), key, fill);
  return { r, scene, cam: new PerspectiveCamera(24, W / H, 1, 100000) };
}
function draw(o: Object3D): string {
  gl ??= setup();
  const { r, scene, cam } = gl; scene.add(o); o.updateMatrixWorld(true);
  const b = new Box3().setFromObject(o), c = b.getCenter(new Vector3()), dir = new Vector3(0.55, 0.38, 1).normalize();
  // So weit weg, dass alle acht Ecken gerade ins Bild passen
  cam.position.copy(c).add(dir); cam.lookAt(c); cam.updateMatrixWorld();
  const t = Math.tan((cam.fov * Math.PI) / 360) * 0.94; let far = 1;
  for (let k = 0; k < 8; k++) { const p = new Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).sub(c).applyQuaternion(cam.quaternion.clone().invert()); far = Math.max(far, Math.abs(p.y) / t + p.z, Math.abs(p.x) / t / cam.aspect + p.z); }
  cam.position.copy(c).addScaledVector(dir, far); cam.near = far / 50; cam.far = far * 4; cam.updateProjectionMatrix();
  r.render(scene, cam); scene.remove(o); r.renderLists.dispose();
  return r.domElement.toDataURL();
}
/** `key` ändert sich mit dem Stand des Teils */
export function thumb(key: string, part: Part, object: (p: Part) => Promise<Object3D>): Promise<string | null> {
  let t = done.get(key);
  if (!t) { t = line.then(async () => draw(await object(part))).catch(() => { done.delete(key); return null; }); line = t; done.set(key, t); }
  return t;
}
