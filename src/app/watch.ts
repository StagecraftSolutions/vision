// Nur ansehen: Plan auf der Venue-Seite von StageCraft, ohne Anmeldung, ohne Speichern. Läuft auf der Seite `/ui/view` des Plugins. Beschreibung: docs/stagecraft.md
import { isRemote } from "../core/location.ts";
import { readPlan, type Plan } from "../core/plan.ts";

export const watching = window.parent !== window && /\/ui\/view$/.test(location.pathname);
/** Was StageCraft schickt. Preise, Angaben zum Kunden und interne Hinweise lässt es schon weg, hier fallen sie sicherheitshalber noch einmal weg */
function bare(data: unknown, title: string): Plan {
  const { buy, stock, about, docs, notes, mvr, imported, counts, venue, ...p } = readPlan(JSON.stringify(data)); return { ...p, id: "ansicht", name: title || p.name };
}
export class Watch {
  private models = new Map<string, Promise<ArrayBuffer | null>>(); private waiting = new Map<string, (d: ArrayBuffer | null) => void>();
  constructor(show: (plan: Plan) => void, fail: (e: unknown) => void) {
    addEventListener("message", (e) => {
      if (e.source !== window.parent) return; const m = e.data;
      if (m?.type === "stagecraft:view") { if (m.theme) document.documentElement.dataset.theme = String(m.theme); try { show(bare(m.data, String(m.title ?? ""))); } catch (x) { fail(x); } }
      else if (m?.type === "stagecraft:model") { const done = this.waiting.get(String(m.id)); this.waiting.delete(String(m.id)); done?.(m.data instanceof ArrayBuffer ? m.data : null); }
    });
  }
  /** Erst melden, wenn die Oberfläche steht, sonst käme der Plan zu früh */
  ready() { this.post({ type: "stagecraft:ready" }); }
  private post(m: unknown) { window.parent.postMessage(m, "*"); }   // enthält nie Inhalte, nur die Bitte darum
  /** 3D-Modell eines Raums. Antwortet StageCraft nicht, bleibt der Raum bei seinen Maßen */
  model(file: string): Promise<ArrayBuffer | null> | null {
    if (!isRemote(file)) return null; const id = file.slice(3), had = this.models.get(file); if (had) return had;
    const p = new Promise<ArrayBuffer | null>((ok) => { this.waiting.set(id, ok); setTimeout(() => { if (this.waiting.delete(id)) ok(null); }, 30_000); this.post({ type: "stagecraft:model", id }); }); this.models.set(file, p); return p;
  }
}
