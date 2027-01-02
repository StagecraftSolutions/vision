#!/usr/bin/env node
// Baut aus dem Vermittler ein Programm ohne weitere Voraussetzungen, für das System und den Prozessor, auf dem dieses Skript läuft.
//   node bridge/build.mjs [Version]      Ergebnis in dist-vermittler/, geprüft mit probe.mjs
// Node steckt im Programm (Single Executable Application), deshalb ist es so groß wie Node selbst.
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), OUT = join(ROOT, "dist-vermittler"), TMP = join(OUT, "tmp"), version = (process.argv[2] ?? "").replace(/^v/, "") || "0.0.0", { platform, arch } = process;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Keine Version: ${version}`);
const sh = (cmd, ...args) => execFileSync(cmd, args, { stdio: "inherit", cwd: ROOT }), mac = platform === "darwin", win = platform === "win32";
rmSync(OUT, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });

// 1. Alles in eine Datei. import.meta.url ist fest, sonst hielte sich bridge.mjs für direkt gestartet
const look = readFileSync(join(ROOT, "src/style.css"), "utf8").match(/\/\* LOOK:START[\s\S]*?LOOK:END \*\//)[0];
await build({ root: ROOT, configFile: false, publicDir: false, logLevel: "warn", define: { "import.meta.url": '"file:///vermittler"' }, ssr: { noExternal: true }, build: { ssr: "bridge/main.mjs", outDir: TMP, emptyOutDir: false, target: "node22", rolldownOptions: { output: { format: "cjs", entryFileNames: "app.cjs", codeSplitting: false } } } });
writeFileSync(join(TMP, "app.cjs"), `globalThis.__VERMITTLER__ = ${JSON.stringify({ version, look })};\n${readFileSync(join(TMP, "app.cjs"), "utf8")}`);

// 2. In eine Kopie von Node legen
writeFileSync(join(TMP, "sea.json"), JSON.stringify({ main: join(TMP, "app.cjs"), output: join(TMP, "app.blob"), disableExperimentalSEAWarning: true })); sh(process.execPath, "--experimental-sea-config", join(TMP, "sea.json"));
const exe = join(TMP, win ? "Vision-Vermittler.exe" : "vision-vermittler"); copyFileSync(process.execPath, exe); chmodSync(exe, 0o755); if (mac) sh("codesign", "--remove-signature", exe);
const { inject } = await import("postject"); await inject(exe, "NODE_SEA_BLOB", readFileSync(join(TMP, "app.blob")), { sentinelFuse: "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2", ...(mac && { machoSegmentName: "NODE_SEA" }) });

// 3. Verpacken
const name = `Vision-Vermittler-${mac ? (arch === "arm64" ? "mac-apple" : "mac-intel") : win ? "windows" : `linux-${arch}`}`;
if (win) {
  // Ohne schwarzes Fenster: Im Kopf der Datei steht, ob Windows eine Konsole öffnet (3) oder nicht (2)
  const b = readFileSync(exe), at = b.readUInt32LE(0x3c) + 24 + 68; if (b.toString("latin1", at - 92, at - 88) !== "PE\0\0" || b.readUInt16LE(at) !== 3) throw new Error("Unerwarteter Aufbau der EXE"); b.writeUInt16LE(2, at); writeFileSync(join(OUT, `${name}.exe`), b);
} else if (mac) {
  const app = join(TMP, "Vision-Vermittler.app"), inner = join(app, "Contents", "MacOS"); mkdirSync(inner, { recursive: true }); cpSync(exe, join(inner, "vision-vermittler"));
  const entry = { CFBundleIdentifier: "solutions.stagecraft.vision-vermittler", CFBundleName: "Vision-Vermittler", CFBundleExecutable: "vision-vermittler", CFBundlePackageType: "APPL", CFBundleShortVersionString: version, CFBundleVersion: version, NSLocalNetworkUsageDescription: "Der Vermittler empfängt Art-Net und sACN und tauscht MVR-Dateien mit Programmen in deinem Netzwerk." };
  writeFileSync(join(app, "Contents", "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>${Object.entries(entry).map(([k, v]) => `<key>${k}</key><string>${v}</string>`).join("")}<key>LSUIElement</key><true/><key>NSBonjourServices</key><array><string>_mvrxchange._tcp</string></array></dict></plist>\n`);
  sh("codesign", "--force", "--sign", "-", app); sh("codesign", "--verify", "--strict", app); sh("ditto", "-c", "-k", "--keepParent", app, join(OUT, `${name}.zip`));
} else sh("tar", "-C", TMP, "-czf", join(OUT, `${name}.tar.gz`), "vision-vermittler");
console.log(`Fertig: ${name}, Version ${version}`);
