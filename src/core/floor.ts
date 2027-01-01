// Boden im Publikum: eben, geneigt oder als Höhenverlauf aus dem 3D-Modell des Raums. Maße in m, Entfernung ab dem Array. Beschreibung: docs/line-array.md
/** Publikum: Anfang, Ende und Ohrhöhe über dem Boden. `floor`: Punkte [Entfernung, Höhe], dazwischen gerade, davor und dahinter eben */
export interface Listen { from: number; to: number; ear: number; floor?: [number, number][] }
const MOST = 200, num = (x: unknown) => Number.isFinite(x);
export const validListen = (l: Listen): boolean => !!l && [l.from, l.to, l.ear].every((x) => num(x) && x >= 0) && l.to > l.from && (l.floor === undefined || (Array.isArray(l.floor) && l.floor.length <= MOST && l.floor.every((p, i) => Array.isArray(p) && p.length === 2 && p.every(num) && Math.abs(p[1]) <= 100 && (!i || p[0] > l.floor![i - 1][0]))));
/** Höhe des Bodens in einer Entfernung */
export function floorAt(l: Listen, u: number): number {
  const f = l.floor; if (!f?.length) return 0; if (u <= f[0][0]) return f[0][1];
  for (let i = 1; i < f.length; i++) if (u <= f[i][0]) { const [a, b] = [f[i - 1], f[i]]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); }
  return f.at(-1)![1];
}
/** Ohrhöhe im Raum */
export const earAt = (l: Listen, u: number) => floorAt(l, u) + l.ear;
/** Entfernung, in der ein Strahl das Publikum trifft. null: er geht darüber hinweg */
export function strike(l: Listen, u: number, y: number, dir: number, far = Math.max(l.to, 100) + 100): number | null {
  const t = Math.tan(dir), over = (x: number) => y + (x - u) * t - earAt(l, x); if (over(u) <= 0) return null;
  // Zwischen zwei Knicken ist der Boden gerade, dort lässt sich der Schnitt ausrechnen
  const at = [u, ...(l.floor ?? []).map((p) => p[0]).filter((x) => x > u && x < far), far];
  for (let i = 1; i < at.length; i++) { const a = over(at[i - 1] + 1e-9), b = over(at[i]); if (b <= 0) return at[i - 1] + (at[i] - at[i - 1]) * a / (a - b); }
  return null;
}
/** Steigung der Abschnitte im Publikum in Grad, ebene weggelassen */
export function slopes(l: Listen): { from: number; to: number; deg: number; rise: number }[] {
  return (l.floor ?? []).slice(1).map((b, i) => { const a = l.floor![i]; return { from: a[0], to: b[0], deg: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, rise: b[1] - a[1] }; }).filter((s) => Math.abs(s.deg) > 0.3 && s.to > l.from && s.from < l.to);
}
/** Lässt Punkte weg, die weniger als `tol` m ausmachen (Douglas-Peucker) */
export function thin(p: [number, number][], tol: number): [number, number][] {
  if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)!]; let far = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs(p[i][1] - (a[1] + (b[1] - a[1]) * (p[i][0] - a[0]) / (b[0] - a[0]))); if (d > far) { far = d; k = i; } }
  return far <= tol ? [a, b] : [...thin(p.slice(0, k + 1), tol).slice(0, -1), ...thin(p.slice(k), tol)];
}
/**
 * Bodenverlauf aus senkrechten Schnitten durch ein 3D-Modell. `cols`: je Entfernung alle Höhen, an denen eine Fläche liegt.
 * Der Boden ist die Fläche, die an die vorige anschließt. Decken, Tische und Lücken im Scan fallen dadurch weg. null: nichts gefunden
 */
export function profile(cols: { u: number; ys: number[] }[], start = 0, tol = 0.05): [number, number][] | null {
  let at = start, last = NaN; const raw: [number, number][] = [];
  for (const { u, ys } of cols) {
    const reach = 0.35 + (Number.isNaN(last) ? 1.5 : Math.min(3, (u - last) * 0.7)), y = ys.filter((y) => Math.abs(y - at) <= reach).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    if (y !== undefined) { raw.push([u, y]); at = y; last = u; }
  }
  if (raw.length < 2) return null;
  // Mittelwert der Mitte aus fünf Werten: einzelne Ausreißer verschwinden, Kanten bleiben
  const calm = raw.map(([u], i): [number, number] => { const l = raw.slice(Math.max(0, i - 2), i + 3).map((p) => p[1]).sort((a, b) => a - b); return [u, l[l.length >> 1]]; });
  const r2 = (x: number) => Math.round(x * 100) / 100 + 0, out = thin(calm, tol).map(([u, y]): [number, number] => [r2(u), r2(y)]).filter((p, i, l) => !i || p[0] > l[i - 1][0]);
  return out.slice(0, MOST);
}
/** Schneidet Dreiecke (Ecken in mm, im Raum) mit der senkrechten Ebene durch `from` in Richtung `ahead` und sammelt je Entfernung die Höhen der Flächen in m */
export function slicer(from: { x: number; z: number }, ahead: { x: number; z: number }, us: number[]) {
  const cols = us.map((u) => ({ u, ys: [] as number[] })), step = us.length > 1 ? us[1] - us[0] : 1, zero = us[0] ?? 0;
  const at = (p: ArrayLike<number>, i: number) => { const x = (p[i] - from.x) / 1000, z = (p[i + 2] - from.z) / 1000; return [x * ahead.x + z * ahead.z, x * ahead.z - z * ahead.x, p[i + 1] / 1000] as const; };
  return { cols, add(p: ArrayLike<number>) {
    for (let i = 0; i + 8 < p.length; i += 9) {
      const t = [at(p, i), at(p, i + 3), at(p, i + 6)], hit: [number, number][] = [];
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if ((a[1] < 0) === (b[1] < 0)) continue; const f = a[1] / (a[1] - b[1]); hit.push([a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]); }
      if (hit.length < 2) continue; const [a, b] = hit[0][0] <= hit[1][0] ? hit : [hit[1], hit[0]]; if (b[0] - a[0] < 1e-6) continue;
      for (let k = Math.max(0, Math.ceil((a[0] - zero) / step - 1e-9)); k < us.length && us[k] <= b[0]; k++) cols[k].ys.push(a[1] + (b[1] - a[1]) * (us[k] - a[0]) / (b[0] - a[0]));
    }
  } };
}
