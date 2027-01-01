// Rack von vorn oder hinten: HE unter dem Zeiger hervorheben, auf einer freien HE ein Plus zum Einbauen. Beschreibung: docs/rack-manufaktur.md
import { Quaternion, Vector3 } from "three";
import type { Item, Plan, Vec3 } from "../core/plan.ts";
import { berthAt, cases, FRONT, HE, number, railOf, type Berth, type Side } from "../core/rack.ts";
import { h } from "./dom.ts";
import { icon } from "./picker.ts";
import type { Viewer } from "./viewer.ts";

export interface BerthCtx { plan(): Plan; items(): Item[]; viewer: Viewer; /** Rack-Editor offen und nichts anderes im Weg */ on(): boolean; add(c: Item, at: Berth): void }
const turned = (c: Item, x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(new Quaternion(...c.rot));
/** Beschriftung „HE 5“ oder „HE 5 bis 7“, gezählt von oben */
export const rowName = (at: Pick<Berth, "u" | "he">, total: number) => { const n = (x: number) => x.toLocaleString("de"), a = number(at, total); return at.he > 1 ? `HE ${n(a)} bis ${n(a + at.he - 1)}` : `HE ${n(a)}`; };

export class Berths {
  private at: { c: string; u: number; he: number; side: Side } | null = null; private ctx: BerthCtx; private host: HTMLElement;
  private tag = h("span", {}); private plus = h("button", { type: "button", id: "berth-add", onclick: () => this.go() }, icon("plus", 18, 2.4)); private box = h("div", { id: "berth", hidden: true }, this.tag, this.plus);

  constructor(host: HTMLElement, ctx: BerthCtx) {
    this.host = host; this.ctx = ctx; host.append(this.box); ctx.viewer.after.push(() => this.draw());
    const look = (e: PointerEvent) => { if (this.plus.contains(e.target as Node)) return; this.at = e.target instanceof HTMLCanvasElement && !(e.buttons && e.type === "pointermove") ? this.find(e) : null; this.draw(); };
    host.addEventListener("pointermove", look); host.addEventListener("pointerup", look); host.addEventListener("wheel", () => { this.at = null; this.draw(); }, { passive: true });
    host.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { this.at = null; this.draw(); } });
  }
  /** Gehäuse und HE unter dem Zeiger */
  private find(e: PointerEvent) {
    const { ctx } = this, v = ctx.viewer; if (!ctx.on() || (v.view !== "vorn" && v.view !== "hinten")) return null;
    const r = this.host.getBoundingClientRect(), p = v.flatPoint(e.clientX - r.left, e.clientY - r.top), { parts } = ctx.plan(), items = ctx.items();
    for (const c of cases(items, parts)) {
      const at = p.clone().sub(new Vector3(...c.pos)).applyQuaternion(new Quaternion(...c.rot).invert()), out = turned(c, 0, 0, 1).z * (v.view === "vorn" ? 1 : -1); if (Math.abs(out) < 0.99 || Math.abs(at.x) > FRONT / 2 + 30) continue;
      const side: Side = out > 0 ? "vorn" : "hinten", b = berthAt(c, items, parts, side, at.y); if (b) return { c: c.id, u: b.u, he: b.he, side };
    }
    return null;
  }
  private now(): { c: Item; b: Berth } | null { const a = this.at, c = a && this.ctx.on() && this.ctx.items().find((i) => i.id === a.c); if (!a || !c) return null; const b = berthAt(c, this.ctx.items(), this.ctx.plan().parts, a.side, (a.u + a.he / 2) * HE); return b && { c, b }; }
  private draw() {
    const n = this.now(), v = this.ctx.viewer; this.box.hidden = !n || v.busy || (v.view !== "vorn" && v.view !== "hinten"); if (!n || this.box.hidden) return;
    const { c, b } = n, bay = this.ctx.plan().parts[c.part].bay!, p = (x: number, y: number) => v.screen(turned(c, x, y, 0).add(new Vector3(...c.pos)).toArray() as Vec3)!, s = p(-FRONT / 2, b.u * HE), t = p(FRONT / 2, (b.u + b.he) * HE), tall = Math.abs(s.y - t.y);
    Object.assign(this.box.style, { left: `${Math.min(s.x, t.x)}px`, top: `${t.y}px`, width: `${Math.abs(t.x - s.x)}px`, height: `${tall}px` });
    const name = rowName(b, bay.he), rail = b.side === "vorn" || railOf(c, bay) !== null, can = !b.taken && (rail || bay.rear !== "keine");
    this.tag.textContent = b.taken ? `${name}, ${b.taken.part.name}` : can ? name : `${name}, hinten keine Schiene`; this.box.classList.toggle("taken", !!b.taken); this.plus.hidden = !can; this.plus.style.setProperty("--tall", `${Math.max(22, Math.min(36, tall - 4))}px`);
    const label = `Gerät an ${name} ${b.side} einbauen`; this.plus.title = label; this.plus.setAttribute("aria-label", label);
  }
  private go() { const n = this.now(); if (n && !n.b.taken) { this.at = null; this.draw(); this.ctx.add(n.c, n.b); } }
}
