// Reiter „Pläne“: Patch und Dokumente. Füllt die Zeichenfläche statt der 3D-Ansicht. Beschreibung: docs/plaene.md
import { h } from "./dom.ts";
import { press } from "./bar.ts";
import { DocView, type DocCtx } from "./docview.ts";
import { PatchView, type PatchCtx } from "./patchview.ts";

export class PlansView {
  private box = h("section", { id: "plan-sheets", "aria-label": "Pläne", hidden: true }); private body = h("div", { id: "patch" }); private tabs: HTMLElement; readonly patch: PatchView; readonly docs: DocView; private go: () => void; page: "patch" | "docs" = "docs";
  constructor(host: HTMLElement, c: Omit<PatchCtx, "print" | "save"> & Omit<DocCtx, "save" | "redraw">, go: () => void, save: DocCtx["save"]) {
    this.go = go; this.patch = new PatchView(this.body, { ...c, save, print: () => { this.page = "docs"; this.docs.start("vorlage-patch"); go(); } }); this.docs = new DocView(this.body, { ...c, save, redraw: go });
    this.tabs = h("nav", { className: "plan-tabs", "aria-label": "Pläne" }, ...([["docs", "Dokumente"], ["patch", "Patch"]] as const).map(([k, t]) => h("button", { id: `plans-${k}`, onclick: () => { if (this.page === k) this.docs.leave(); this.page = k; this.body.scrollTop = 0; this.go(); } }, t))); this.box.append(this.tabs, this.body); host.append(this.box);
  }
  show(on: boolean) { this.box.hidden = !on; if (!on) { this.body.replaceChildren(); return; } [...this.tabs.children].forEach((b) => press(b as HTMLElement, b.id === `plans-${this.page}`)); this.body.className = this.page; if (this.page === "patch") this.patch.show(); else this.docs.show(); }
  bar(): HTMLElement[] { return this.page === "patch" ? this.patch.bar() : this.docs.bar(); }
}
