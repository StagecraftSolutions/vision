// Einlage einer Schublade wählen: Schaumstoff oder Inlay mit Handsendern, Taschensendern und Batterien.
import type { Drawer, Part } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import type { Inlays } from "./library.ts";

const KIND = { handheld: "Handsender", bodypack: "Taschensender" } as const, GEAR: Record<string, string> = { battery: "Batterien" };
const label = (x: { n: string; short?: string; mk?: string }) => (x.short ? `${x.mk ?? ""} ${x.short}`.trim() : x.n);
type Inlay = Inlays["inlays"][string]["inlay"];
const count = (i: Inlay, t: string) => i.gear?.filter((g) => g.t === t).length ?? 0;
/** Wie in der Rack-Manufaktur: Der Schaum darf etwas größer sein als der Kasten */
export const fits = (p: Part, i: Inlay) => (p.rack?.inner ?? 0) >= i.w - 5 && (p.rack?.deep ?? 0) >= i.d - 3 && (p.rack?.high ?? 0) >= i.h;
const pick = (id: string, title: string, value: string, options: [string, string][], set: (v: string) => void) => h("div", { className: "choice" }, h("label", {}, title, h("select", { id, onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...options.map(([v, t]) => h("option", { value: v, selected: v === value }, t)))));

/** `data`: null, solange die Library lädt oder fehlt. `full`: Es stehen Geräte in der Schublade */
export function drawerPanel(part: Part, d: Drawer | undefined, data: Inlays | null, full: boolean, set: (d: Drawer | undefined) => void): Child[] {
  const kit = part.model && "kit" in part.model ? part.model.kit : undefined, foam = kit?.dw === "ah" || (!kit?.dw && !!kit), list = Object.entries(data?.inlays ?? {}).filter(([, x]) => fits(part, x.inlay)), I = d?.inlay ? data?.inlays[d.inlay]?.inlay : undefined;
  const out: Child[] = [h("h2", {}, "Einlage")];
  if (full && !d?.inlay) out.push(h("p", { className: "muted" }, "Eine Einlage für Mikrofone passt nur in eine leere Schublade."));
  else if (list.length || d?.inlay) out.push(pick("drawer-inlay", "Einlage", d?.inlay ?? "", [["", "Ohne"], ...list.map(([k, x]): [string, string] => [k, label(x)]), ...(d?.inlay && !list.some(([k]) => k === d.inlay) ? [[d.inlay, data?.inlays[d.inlay]?.n ?? d.inlay] as [string, string]] : [])], (k) => {
    if (!k) { set(undefined); return; } const n = data!.inlays[k].inlay; set({ inlay: k, mics: Array.from({ length: count(n, "handheld") }, () => n.mic ?? ""), packs: Array.from({ length: count(n, "bodypack") }, () => n.pack ?? "") });
  }));
  else if (data) out.push(h("p", { className: "muted" }, "Die Einlagen für Mikrofone brauchen 2 HE und mindestens 373 mm Innentiefe."));
  else out.push(h("p", { className: "muted" }, "Die Einlagen der Library sind gerade nicht erreichbar."));
  if (foam && !d?.inlay) out.push(h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", id: "drawer-foam", checked: !!d?.foam, onchange: (e: Event) => set((e.target as HTMLInputElement).checked ? { foam: true } : undefined) }), "Schaumstoffeinlage")));
  if (!d?.inlay) { out.push(h("p", { className: "muted" }, "Geräte aus der Teileauswahl kommen in die Schublade, solange sie ausgewählt ist und der Platz reicht.")); return out; }
  if (!I || !data) return out;
  const put = (key: "mics" | "packs" | "caps", k: number, v: string) => { const l = Array.from({ length: Math.max(k + 1, d[key]?.length ?? 0) }, (_, n) => d[key]?.[n] ?? ""); l[k] = v; set({ ...d, [key]: l }); };
  for (const [t, key, all] of [["handheld", "mics", data.handhelds], ["bodypack", "packs", data.bodypacks]] as const) for (let k = 0; k < count(I, t); k++) {
    const v = d[key]?.[k] ?? "", hand = t === "handheld" ? data.handhelds[v]?.handheld : undefined;
    out.push(pick(`${key}-${k}`, `${KIND[t]} ${k + 1}`, v, [["", "Leer"], ...Object.entries(all).map(([id, x]): [string, string] => [id, label(x)])], (x) => put(key, k, x)));
    const caps = hand ? Object.entries(data.capsules).filter(([, c]) => c.capsule.family === hand.family) : [];
    if (hand && caps.length > 1) out.push(pick(`caps-${k}`, `Kapsel ${k + 1}`, caps.some(([id]) => id === d.caps?.[k]) ? d.caps![k] : hand.capsule, caps.map(([id, c]) => [id, label(c)]), (x) => put("caps", k, x)));
  }
  for (const [t, name] of Object.entries(GEAR)) if (count(I, t)) out.push(h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", id: `drawer-${t}`, checked: !d.off?.includes(t), onchange: (e: Event) => { const { off = [], ...rest } = d, l = (e.target as HTMLInputElement).checked ? off.filter((x) => x !== t) : [...off, t]; set({ ...rest, ...(l.length ? { off: l } : {}) }); } }), `${name} eingelegt`)));
  return out;
}
