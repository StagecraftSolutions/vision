// Einstieg: der Editor, oder mit ?livebild=<Kanal> nur das Live-Bild eines offenen Editors (src/app/mirror.ts)
if (new URLSearchParams(location.search).has("livebild")) await import("./mirror.ts"); else await import("./main.ts");
export {};
