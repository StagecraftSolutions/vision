// Baut public/vorlagen/*.json und src/core/bounds.ts aus einem Library-Checkout.
//   node scripts/vorlagen.mjs <Library-Ordner>    (dort muss public/api/v1 gebaut sein)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const lib = process.argv[2];
if (!lib) { console.error("Aufruf: node scripts/vorlagen.mjs <Library-Ordner>"); process.exit(1); }
const read = (f) => JSON.parse(readFileSync(join(lib, f), "utf8"));
const { articles, commitDate } = read("public/api/v1/articles.json");
/** Stand der Library, aus der die Vorlage entsteht. Ist die Library später neuer, übernimmt ein unverändertes Beispiel deren Teile */
const dated = (plan) => JSON.stringify({ ...plan, updated: new Date(commitDate).toISOString() }) + "\n";

/** Ausdehnung eines GLB in mm: Ecken aller Netze mit den Lagen ihrer Knoten */
function bounds(file) {
  const b = readFileSync(join(lib, "public/api/v1/media", file)), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const rot = ([x, y, z, w], v) => { const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
  const walk = (i, up) => {
    const n = g.nodes[i];
    if (n.matrix) throw new Error(`${file}: Knoten mit Matrix`);
    const at = (v) => up(rot(n.rotation ?? [0, 0, 0, 1], v.map((x, k) => x * (n.scale?.[k] ?? 1))).map((x, k) => x + (n.translation?.[k] ?? 0)));
    for (const p of n.mesh === undefined ? [] : g.meshes[n.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION];
      for (let k = 0; k < 8; k++) at([0, 1, 2].map((j) => (k >> j & 1 ? a.max : a.min)[j])).forEach((x, j) => { min[j] = Math.min(min[j], x); max[j] = Math.max(max[j], x); });
    }
    for (const c of n.children ?? []) walk(c, at);
  };
  for (const i of g.scenes[g.scene ?? 0].nodes) walk(i, (v) => v);
  return [...min, ...max].map((x) => Math.round(x * 1000) + 0);
}

const rows = articles.filter((a) => a.media?.model?.file?.endsWith(".glb") && /^(buehne|rigging|audio\/lautsprecher|audio\/mikrofone|licht\/scheinwerfer|backline|gelaende|umgebung)/.test(a.category) && a.kind !== "stage_leg" && (a.kind !== "stage_connector" || a.specs?.function === "Geländer")
  && (/^(backline|gelaende|umgebung)/.test(a.category) || a.clamps || a.hang || (a.dock && a.kind !== "truss") || !["w", "h", "d"].every((k) => a.dimensions?.[k]))).map((a) => `  ${a.id}: [${bounds(a.media.model.file).join(", ")}],`);
writeFileSync("src/core/bounds.ts", `// Erzeugt von scripts/vorlagen.mjs, nicht von Hand ändern.
/** Ausdehnung der Library-Modelle ohne vollständige Maße: x, y, z klein, dann groß, in mm um den Ursprung */
export const BOUNDS: Record<string, [number, number, number, number, number, number]> = {
${rows.join("\n")}
};
`);

const { stage } = await import("../src/core/stage.ts");
for (const size of ["m", "l"]) writeFileSync(`public/vorlagen/buehne_${size}.json`, dated(stage(size, read(`data/templates/buehne_${size}.json`), articles)));
const { delayExample, fohExample, withDelay } = await import("../src/core/delay.ts");
const { festivalRoof } = await import("../src/core/festival.ts");
writeFileSync("public/vorlagen/festival.json", dated(withDelay(stage("f", festivalRoof(read("data/templates/buehne_l.json")), articles), articles)));
const { small } = await import("../src/core/small.ts");
for (const which of ["distanzstange", "gabellift", "effekte"]) writeFileSync(`public/vorlagen/beispiel_${which}.json`, dated(small(which, articles)));
writeFileSync("public/vorlagen/beispiel_delay.json", dated(delayExample(articles)));
writeFileSync("public/vorlagen/geruest_foh.json", dated(fohExample(articles)));
console.log(`${rows.length} Ausdehnungen, 8 Vorlagen`);
