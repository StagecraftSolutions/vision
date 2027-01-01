// Eigene 3D-Dateien: einlesen, prüfen, vermessen. Sie liegen als base64 im Dokument (`Plan.files`).
import { Box3, DoubleSide, Group, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { checkGlb, type Make } from "../core/make.ts";
import { guessUnit, type Shell } from "../core/house.ts";
import type { Vec3 } from "../core/plan.ts";

/** Größer wird die Plandatei unhandlich */
const MAX = 8;
export async function parseGlb(b: ArrayBuffer): Promise<Object3D> { checkGlb(b); const g = await new GLTFLoader().parseAsync(b, ""); g.scene.scale.setScalar(1000); return g.scene; }
export const fromBase64 = (s: string): ArrayBuffer => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function toBase64(b: ArrayBuffer): string { const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }

/** Prüft, vermisst und verpackt eine GLB-Datei */
async function gauge(raw: ArrayBuffer, max = MAX): Promise<{ box: { min: Vec3; max: Vec3 }; file: string; data: string }> {
  if (raw.byteLength > max * 1e6) throw new Error(`Die Datei hat ${(raw.byteLength / 1e6).toLocaleString("de", { maximumFractionDigits: 1 })} MB, möglich sind ${max} MB.`);
  checkGlb(raw);
  let o: Object3D; try { o = await parseGlb(raw); } catch { throw new Error("Das 3D-Modell lässt sich nicht lesen. Komprimierte Modelle (Draco, KTX2) gehen noch nicht."); }
  o.updateMatrixWorld(true); const b = new Box3().setFromObject(o); if (b.isEmpty()) throw new Error("Die 3D-Datei enthält keine Flächen.");
  const arr = (v: { toArray(): number[] }) => v.toArray().map((x) => Math.round(x * 10) / 10) as Vec3;
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", raw)), file = [...sum.slice(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
  return { box: { min: arr(b.min), max: arr(b.max) }, file, data: toBase64(raw) };
}
export async function readModel(f: File): Promise<{ make: Extract<Make, { kind: "datei" }>; data: string }> {
  const { box, file, data } = await gauge(await f.arrayBuffer());
  return { make: { kind: "datei", name: f.name, file, box, size: box.max.map((x, k) => Math.round((x - box.min[k]) * 10) / 10) as Vec3 }, data };
}
/** 3D-Modell eines Raums, das in StageCraft liegt. Im Plan steht nur sein Schlüssel */
export async function farShell(raw: ArrayBuffer, name: string, file: string): Promise<Shell> { const { box } = await gauge(raw, 20); return { name, file, unit: guessUnit(box), box }; }
/** 3D-Modell eines Raums aus GLB oder OBJ. OBJ wird zu GLB, Farben und Texturen daraus entfallen */
export async function readShell(f: File): Promise<{ shell: Shell; data: string }> {
  let raw: ArrayBuffer;
  if (/\.obj$/i.test(f.name)) {
    if (f.size > 8 * MAX * 1e6) throw new Error(`Die OBJ-Datei ist zu groß, möglich sind ${8 * MAX} MB.`);
    const [{ OBJLoader }, { GLTFExporter }] = await Promise.all([import("three/addons/loaders/OBJLoader.js"), import("three/addons/exporters/GLTFExporter.js")]), o = new OBJLoader().parse(await f.text()), grey = new MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.9, side: DoubleSide }), extra: Object3D[] = [];
    o.traverse((x) => { if (x instanceof Mesh) x.material = grey; else if (x !== o && !(x instanceof Group)) extra.push(x); }); for (const x of extra) x.removeFromParent();   // Linien und Punkte
    const b = new Box3().setFromObject(o); if (b.isEmpty()) throw new Error("Die 3D-Datei enthält keine Flächen.");
    raw = await new GLTFExporter().parseAsync(o, { binary: true }) as ArrayBuffer;
  } else raw = await f.arrayBuffer();
  const { box, file, data } = await gauge(raw); if (box.max.some((x, k) => x - box.min[k] < 1e-3)) throw new Error("Das 3D-Modell ist flach, für einen Raum braucht es Breite, Tiefe und Höhe.");
  return { shell: { name: f.name, file, unit: guessUnit(box), box }, data };
}
