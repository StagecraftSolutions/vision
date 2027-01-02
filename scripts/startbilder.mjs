// Zeichnet die Vorschaubilder der Startseite neu (public/start/*.webp), eins je Beispiel in src/core/starts.ts.
//   npm run dev    und daneben    node scripts/startbilder.mjs http://localhost:5173 [Beispiel …]
// Braucht Playwright mit Chromium. Es ist keine Abhängigkeit des Projekts: einmal `npm i --no-save playwright`.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { STARTS } from "../src/core/starts.ts";

const { chromium } = createRequire(import.meta.url)("playwright");
const [url = "http://localhost:5173", ...only] = process.argv.slice(2), W = 640, H = 400;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const { key } of STARTS.flatMap((s) => s.samples)) {
  if (only.length && !only.includes(key)) continue;
  // Line-Arrays zeigen ihre eigene Ansicht, räumliche Beispiele etwas näher
  const array = key.startsWith("line-array"), near = /^buehne_/.test(key) ? 1.15 : 1;
  const page = await browser.newPage({ viewport: array ? { width: 1440, height: 900 } : { width: W, height: H }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  await page.goto(`${url}/?start=${key}`);
  await page.waitForURL((u) => !u.searchParams.has("start")); if (!array) await page.addStyleTag({ content: "body{display:block!important;height:100%!important}header,aside,#array,#led,.stage>:not(canvas,#flat){display:none!important}.stage{position:fixed!important;inset:0}" });
  await page.waitForFunction(() => !document.body.classList.contains("home"), null, { timeout: 120_000 });
  await page.waitForLoadState("networkidle"); await page.waitForTimeout(3000);
  if (!array && !key.startsWith("rackblende")) {
    // Im schmaleren Fenster eingepasst bleibt danach etwas Luft am Rand
    await page.setViewportSize({ width: 450, height: H }); await page.waitForTimeout(300); if (key.startsWith("led-")) { await page.keyboard.press("Escape"); await page.keyboard.press("2"); } else if (!key.startsWith("rack-")) await page.keyboard.press("1"); if (key === "buehne_l") { await page.keyboard.press("2"); await page.keyboard.press("1"); } else await page.keyboard.press("f");   // Bühne L ohne das Publikum einpassen, F würde alles zeigen
    await page.setViewportSize({ width: W, height: H }); await page.waitForTimeout(500);
    // Die Festivalbühne wirkt erst im Licht: Bild aus der Live-Ansicht
    if (key === "festival" || key.startsWith("led-")) { await page.keyboard.press("l"); if (key === "festival") await page.keyboard.press("x"); await page.waitForTimeout(6000); }
  }
  const raw = (await page.screenshot(array ? { clip: { x: 372, y: 130, width: 896, height: 560 } } : { clip: { x: (W - W / near) / 2, y: (H - H / near) / 2, width: W / near, height: H / near } })).toString("base64");
  const webp = await page.evaluate(async ([b, w, h]) => { const i = new Image(); i.src = `data:image/png;base64,${b}`; await i.decode(); const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(i, 0, 0, w, h); return c.toDataURL("image/webp", 0.82).split(",")[1]; }, [raw, W, H]);
  writeFileSync(new URL(`../public/start/${key}.webp`, import.meta.url), Buffer.from(webp, "base64")); console.log(key); await page.close();
}
await browser.close();
