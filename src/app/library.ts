// Verbindung zur Library: Artikel laden, für den Betrieb ohne Netz merken.
import type { Part } from "../core/plan.ts";
import { EXAMPLES, fromArticle, type Article } from "../core/parts.ts";
import { meta } from "./store.ts";

const DEFAULT = "https://library.stagecraft.solutions/api/v1/";
/** ?library=http://localhost:8752/api/v1/ schaltet auf eine andere Library um (gemerkt), ?library=default zurück */
function base(): string {
  const q = new URLSearchParams(location.search).get("library");
  try {
    if (q === "default") localStorage.removeItem("vision.library");
    else if (q && /^https?:$/.test(new URL(q).protocol)) localStorage.setItem("vision.library", q.replace(/\/*$/, "/"));
    return localStorage.getItem("vision.library") ?? DEFAULT;
  } catch { return DEFAULT; }
}
interface Data { commit: string; commitDate: string; articles: Article[] }

export class Library {
  readonly base = base();
  parts = new Map<string, Part>(EXAMPLES.map((p) => [p.id, p]));
  commit = ""; date = ""; checked = 0;
  state: "laden" | "aktuell" | "gemerkt" | "fehlt" = "laden";

  private use(d: Data) {
    this.parts = new Map(EXAMPLES.map((p) => [p.id, p]));
    for (const a of d.articles) { const p = fromArticle(a); if (p) this.parts.set(p.id, p); }
    this.commit = d.commit; this.date = d.commitDate;
  }
  async load() {
    this.checked = Date.now();
    const key = `library:${this.base}`;
    try {
      const r = await fetch(`${this.base}articles.json`, { cache: "no-cache" });
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as Data;
      if (!Array.isArray(d.articles)) throw new Error("unlesbar");
      this.use(d); this.state = "aktuell";
      await meta.set(key, d).catch(() => {});
    } catch {
      const d = await meta.get<Data>(key).catch(() => undefined);
      if (d) { this.use(d); this.state = "gemerkt"; } else this.state = "fehlt";
    }
  }
  modelUrl(file: string) { return `${this.base}media/${encodeURIComponent(file)}`; }
  get hasDecks() { return [...this.parts.values()].some((p) => p.origin === "top"); }
}
