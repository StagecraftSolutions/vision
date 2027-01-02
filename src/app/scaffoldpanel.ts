// Einstellungen eines Gerüsts in der rechten Spalte. Jede Änderung baut es an derselben Stelle neu auf. Rechnung: src/core/scaffold.ts
import type { Part } from "../core/plan.ts";
import { ballastBays, BAYS, build, deckAt, FOOT, LIMIT, PRESETS, STEP, tidyScaffold, type Scaffold, type Standing } from "../core/scaffold.ts";
import { h, type Child } from "./dom.ts";

const m = (mm: number, digits = 2) => `${(mm / 1000).toLocaleString("de", { minimumFractionDigits: digits, maximumFractionDigits: digits })} m`;
const same = (l: number[]) => l.every((x) => x === l[0]);
interface Host { parts: Record<string, Part>; locked: boolean; /** `view`: danach alles ins Bild holen */ set(s: Scaffold, view?: boolean): void }

export function scaffoldPanel(now: Standing, host: Host): Child[] {
  const s = now.scaffold, off = host.locked;
  const go = (to: Partial<Scaffold>) => { const next = tidyScaffold({ ...s, ...to }); if (next) host.set(next); };
  const pick = (id: string, label: string, list: [number | string, string][], value: number | string, set: (v: string) => void, title = "", disabled = false) => h("label", { title }, label, h("select", { id: `sc-${id}`, "data-key": `sc-${id}`, disabled: off || disabled, onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...list.map(([v, t]) => h("option", { value: String(v), selected: v === value }, t))));
  const tick = (id: string, text: string, on: boolean, set: (v: boolean) => void, title = "", disabled = false) => h("label", { title }, h("input", { type: "checkbox", id: `sc-${id}`, checked: on, disabled: off || disabled, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), text);
  const bays = (key: "x" | "z", name: string, each: string, most: number): Child => h("div", { className: "pair" },
    pick(`${key}n`, name, Array.from({ length: most }, (_, i): [number, string] => [i + 1, String(i + 1)]), s[key].length, (v) => go({ [key]: Array.from({ length: +v }, (_, i) => s[key][i] ?? s[key].at(-1)!) })),
    pick(key, each, [...(same(s[key]) ? [] : [["", "gemischt"] as [string, string]]), ...BAYS.map((b): [number, string] => [b, m(b)])], same(s[key]) ? s[key][0] : "", (v) => { if (v) go({ [key]: s[key].map(() => +v) }); }));
  const decks: [number, string][] = [[0, "ohne Belag"], ...Array.from({ length: LIMIT.top - 3 }, (_, i): [number, string] => [i + 2, m(deckAt(i + 2))])], low = Math.max(2, s.deck + (s.guard && s.deck ? 2 : 0), s.base ? 5 : 2, s.arm ? 6 : 2);
  const tops = Array.from({ length: LIMIT.top - low + 1 }, (_, i): [number, string] => [low + i, m(FOOT + (low + i) * STEP)]), fits = ballastBays(s).length, weight = build(s).reduce((t, p) => t + (host.parts[p.part]?.weightKg ?? 0), 0), heavy = s.ballast * fits * 1250;
  const form = h("div", { className: "choice", id: "scaffold" },
    h("div", { className: "row", role: "group", "aria-label": "Vorlage" }, ...PRESETS.map((p) => h("button", { type: "button", title: p.text, disabled: off, "data-preset": p.key, onclick: () => host.set(p.make(), true) }, p.name))),
    bays("x", "Felder breit", "Länge je Feld", LIMIT.bays), bays("z", "Felder tief", "Tiefe je Feld", LIMIT.rows),
    h("div", { className: "pair" }, pick("deck", "Oberster Belag", decks, s.deck, (v) => go({ deck: +v, top: Math.max(2, +v + (s.top - s.deck)) }), "Oberkante über dem Boden"), pick("top", "Gerüst bis", tops, s.top, (v) => go({ top: +v }), "Höhe der obersten Rosette")),
    h("div", { className: "pair" }, pick("base", "Breiter Fuß", [[0, "ohne"], [1040, `rundum ${m(1040)}`], [1570, `rundum ${m(1570)}`], [2070, `rundum ${m(2070)}`]], s.base, (v) => go({ base: +v }), "Zusätzliche Felder unten, 2 m hoch"),
      pick("ballast", "Ballast je Feld", Array.from({ length: LIMIT.ballast + 1 }, (_, i): [number, string] => [i, i ? `${(i * 1250).toLocaleString("de")} kg` : "ohne"]), s.ballast, (v) => go({ ballast: +v }), fits ? "Ballastkörper aus Beton zu je 1.250 kg" : "Passt nur in Felder mit 2,07 m Länge und mindestens 2,07 m Tiefe", !fits)),
    tick("every", "Belag alle 2 m darunter", s.every > 0, (on) => go({ every: on ? 4 : 0 })), tick("guard", "Geländer und Bordbretter", s.guard, (on) => go({ guard: on })), tick("ladder", "Durchstiege und Leitern", s.ladder, (on) => go({ ladder: on }), "Leitern gibt es zwischen Lagen im Abstand von 2 m"),
    tick("arm", `Ausleger vorn oben, ${m(1040)}`, s.arm > 0, (on) => go({ arm: on ? 1040 : 0 }), "Für Lautsprecher oder Licht, braucht Felder ab 2,07 m", !s.x.every((x) => x >= 2070)));
  return [h("h2", {}, "Gerüst einstellen"), now.touched && h("p", { className: "note" }, "An diesem Gerüst wurde von Hand etwas geändert. Jede Einstellung hier baut es neu auf und verwirft das."), form,
    h("p", { className: "muted", id: "sc-sum" }, `${now.items.length} Teile, ${Math.round(weight).toLocaleString("de")} kg${heavy ? `, davon ${heavy.toLocaleString("de")} kg Ballast` : ""}. Planungshilfe, kein Standsicherheitsnachweis: Aussteifung, Verankerung, Ballast und Wind muss eine Fachperson festlegen.`)];
}
