// Fenster „Stückliste“: Mengen, Artikelnummern, Bezugsquellen, eigene Preise, Bestelltexte und Anfrage. Beschreibung: docs/stueckliste.md
import { newId, type Item } from "../core/plan.ts";
import { byShop, euro, GROUPS, HAVE, OPEN, orderCsv, orderText, readPrice, requestText, setOwn, total, WORK, type Extra, type Goods, type Group, type Line, type Own, type Work } from "../core/order.ts";
import { h, type Child } from "./dom.ts";
import { save } from "./blende.ts";

export interface OrderCtx {
  name: string; facts: string[]; lines(): Line[]; buy(): Record<string, Own> | undefined;
  /** Ändert die eigenen Angaben, rückgängig wie jede Änderung */
  set(buy: Record<string, Own> | undefined): void;
  /** Gehäuse, zu dem Kleinmaterial gehört, und was die Library dafür kennt */
  box: (() => Item | undefined) | null; small: Goods[]; put(extra: Extra[]): void;
  /** Ohne Library fehlen Preise, Stecker und Kabel */
  note?: string; say(t: string): void; show(...kids: Child[]): void;
}
const num = (x: number) => x.toLocaleString("de", { maximumFractionDigits: 2 }), file = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Rack";
const priceText = (l: Line) => (l.price === null ? "" : l.price.toLocaleString("de", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export function orderPanel(ctx: OrderCtx): void {
  let list = ctx.lines(); const work = new Set<Work>(); let scope: "alles" | "offen" | "nichts" = "alles";
  const sum = h("div", { id: "order-sum" }), shops = h("div", { id: "order-shops" }), ask = h("textarea", { id: "request", rows: 12, readOnly: true, "aria-label": "Text der Anfrage" }), names = h("datalist", { id: "order-shop-names" }), cells = new Map<string, { sum: HTMLElement; from: HTMLElement; shop: HTMLInputElement; no: HTMLInputElement; price: HTMLInputElement; box: HTMLElement }>();
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); ctx.say("Kopiert"); } catch { ctx.say("Kopieren ging nicht, bitte den Text markieren"); } };
  const request = () => requestText(ctx.name, ctx.facts, scope === "nichts" ? [] : list.filter((l) => !l.have && (scope === "alles" || l.price === null)), [...work]);
  const paint = () => {
    const t = total(list); sum.replaceChildren(h("b", {}, t.sum ? euro(t.sum) : "Noch keine Preise"), h("span", { className: "muted" }, [t.sum && t.open ? `${t.open} ${t.open === 1 ? "Position" : "Positionen"} ohne Preis` : "", t.kg ? `Gewicht ${num(Math.round(t.kg * 10) / 10)} kg${t.noKg ? `, ohne ${t.noKg} Positionen ohne Gewichtsangabe` : ""}` : ""].filter(Boolean).join(". ")));
    for (const l of list) { const c = cells.get(l.key); if (!c) continue; c.sum.textContent = l.have ? HAVE : l.price === null ? "" : euro(l.price * l.n); c.from.textContent = l.have ? "" : l.from === "library" ? "Richtpreis" : l.from === "eigen" ? "eigene Angabe" : ""; c.box.classList.toggle("have", l.have); if (document.activeElement !== c.price) c.price.value = priceText(l); if (document.activeElement !== c.no) c.no.value = l.no; if (document.activeElement !== c.shop) c.shop.value = l.shop === OPEN ? "" : l.shop; }
    names.replaceChildren(...[...new Set(list.map((l) => l.shop))].filter((s) => s !== OPEN).map((s) => h("option", { value: s })));
    shops.replaceChildren(...byShop(list).map(([shop, l]) => { const t = total(l); return h("details", {}, h("summary", {}, h("b", {}, shop), h("span", { className: "muted" }, `${l.length} ${l.length === 1 ? "Position" : "Positionen"}${shop === HAVE ? ", nicht bestellen" : t.sum ? `, ${euro(t.sum)}${t.open ? `, ${t.open} ohne Preis` : ""}` : ""}`)), h("ul", {}, ...l.map((x) => h("li", {}, h("span", {}, x.name, x.no ? h("small", { className: "muted" }, x.no) : null), h("b", {}, `${num(x.n)}${x.unit === "Stk." ? "" : ` ${x.unit}`}`)))), shop === HAVE ? null : h("div", { className: "row" }, h("button", { onclick: () => void copy(orderText(ctx.name, shop, l)) }, "Bestelltext kopieren"))); }));
    ask.value = request();
  };
  const change = (key: string, o: Partial<Record<keyof Own, unknown>>) => { ctx.set(setOwn(ctx.buy(), key, o)); list = ctx.lines(); paint(); };
  const input = (l: Line, field: "no" | "shop" | "price", label: string, value: string, more: Record<string, unknown> = {}) => {
    const e: HTMLInputElement = h("input", { value, placeholder: label, "aria-label": `${label}, ${l.name}`, ...more, onchange: () => {
      const v = e.value.trim(), now = list.find((x) => x.key === l.key); if (!now) return;
      if (field === "price") { const p = readPrice(v); if (p === null) { ctx.say("Der Preis ist nicht lesbar, zum Beispiel 12,50"); e.value = priceText(now); return; } change(l.key, { price: p }); }
      else change(l.key, { [field]: v || undefined }); requestAnimationFrame(paint);
    } }); return e;
  };
  const row = (l: Line) => {
    const no = input(l, "no", "Artikelnummer", l.no), shop = input(l, "shop", "Bezugsquelle", l.shop === OPEN ? "" : l.shop), price = input(l, "price", "Preis", priceText(l), { inputMode: "decimal", className: "price" }), s = h("b", {}), from = h("small", { className: "muted" }); shop.setAttribute("list", "order-shop-names");
    const e = h("li", { "data-line": l.key }, h("span", { className: "n" }, `${num(l.n)} ${l.unit === "Stk." ? "×" : l.unit}`), h("div", { className: "what" }, h("span", {}, l.name, l.url && /^https?:/.test(l.url) ? h("a", { href: l.url, target: "_blank", rel: "noopener noreferrer" }, "Seite") : null), l.note ? h("small", { className: "muted" }, l.note) : null), no, shop, h("div", { className: "cost" }, price, from), h("div", { className: "sum" }, s),
      h("label", { title: "Ist schon da und muss nicht bestellt werden" }, h("input", { type: "checkbox", checked: l.have, onchange: (ev: Event) => change(l.key, { have: (ev.target as HTMLInputElement).checked || undefined }) }), "vorhanden"));
    cells.set(l.key, { sum: s, from, shop, no, price, box: e }); return e;
  };
  const small = (): Child[] => {
    const box = ctx.box?.(); if (!box) return []; const have = box.extra ?? [], put = (l: Extra[]) => { ctx.put(l); orderPanel(ctx); };
    const pick = h("select", { id: "extra-pick", "aria-label": "Kleinmaterial aus der Library" }, ...ctx.small.map((g) => h("option", { value: g.id }, g.name)), h("option", { value: "" }, "Eigene Position …")), name = h("input", { id: "extra-name", placeholder: "Bezeichnung", "aria-label": "Bezeichnung", hidden: ctx.small.length > 0 }), n = h("input", { type: "number", min: "1", max: "10000", step: "1", value: "1", id: "extra-n", "aria-label": "Menge" }); pick.onchange = () => { name.hidden = !!pick.value; if (!name.hidden) name.focus(); };
    const add = () => { const k = Math.min(10000, Math.max(1, Math.round(n.valueAsNumber || 1))), t = name.value.trim().slice(0, 200), old = pick.value && have.find((e) => e.id === pick.value); if (!pick.value && !t) { name.focus(); return; } put(old ? have.map((e) => (e === old ? { ...e, n: Math.min(10000, e.n + k) } : e)) : [...have, pick.value ? { id: pick.value, n: k } : { id: `frei_${newId()}`, n: k, name: t }]); };
    return [h("h2", {}, "Zusätzliches Material"), h("p", { className: "muted" }, "Schrauben, Käfigmuttern und Kabelbinder hängen vom Gehäuse und von deinem Lager ab. Vision zählt sie deshalb nicht selbst."),
      ...(have.length ? [h("ul", { id: "extras" }, ...have.map((e) => h("li", {}, h("span", {}, e.name ?? ctx.small.find((g) => g.id === e.id)?.name ?? e.id), h("input", { type: "number", min: "0", max: "10000", step: "1", value: String(e.n), "aria-label": "Menge", onchange: (ev: Event) => { const k = Math.min(10000, Math.round((ev.target as HTMLInputElement).valueAsNumber)); put(k > 0 ? have.map((x) => (x === e ? { ...x, n: k } : x)) : have.filter((x) => x !== e)); } }), h("button", { onclick: () => put(have.filter((x) => x !== e)) }, "Entfernen"))))] : []),
      h("div", { className: "row noprint", id: "extra-add" }, n, pick, name, h("button", { id: "extra-go", onclick: add }, "Hinzufügen"))];
  };
  const groups = (Object.keys(GROUPS) as Group[]).flatMap((g) => { const l = list.filter((x) => x.group === g); return l.length ? [h("h2", {}, GROUPS[g]), h("ul", { className: "goods" }, ...l.map(row))] : []; });
  const jobs = (Object.keys(WORK) as Work[]).map((w) => h("label", {}, h("input", { type: "checkbox", "data-work": w, onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) work.add(w); else work.delete(w); paint(); } }), WORK[w]));
  ctx.show(names, ctx.note ? h("p", { className: "note" }, ctx.note) : null, sum,
    h("p", { className: "muted" }, "Richtpreise kommen aus der Library und können veraltet sein, vor dem Bestellen prüfen. Eigene Angaben gelten nur in diesem Plan und stehen in seiner Datei."),
    h("div", { className: "row" }, h("button", { className: "main", onclick: () => print() }, "Drucken oder als PDF sichern"), h("button", { id: "order-csv", onclick: () => save(`${file(ctx.name)} Stückliste.csv`, orderCsv(list), "text/csv") }, "Für Excel (CSV)")),
    ...groups, ...small(), h("h2", {}, "Bezugsquellen"), shops,
    h("div", { className: "noprint", id: "inquiry" }, h("h2", {}, "Anfrage"), h("p", { className: "muted" }, "Text für eine Mail an Händler oder Werkstatt, ohne deine Preise. Vision verschickt nichts."),
      h("div", { className: "choice" }, h("label", {}, "Material", h("select", { id: "ask-scope", onchange: (e: Event) => { scope = (e.target as HTMLSelectElement).value as typeof scope; paint(); } }, ...[["alles", "Alles, was nicht vorhanden ist"], ["offen", "Nur Positionen ohne Preis"], ["nichts", "Kein Material, nur Arbeiten"]].map(([v, t]) => h("option", { value: v }, t))))),
      ...(ctx.box ? [h("div", { className: "stack" }, ...jobs)] : []), ask, h("div", { className: "row" }, h("button", { className: "main", id: "ask-copy", onclick: () => void copy(ask.value) }, "Anfrage kopieren"), h("button", { onclick: () => save(`${file(ctx.name)} Anfrage.txt`, ask.value, "text/plain") }, "Als Textdatei"))));
  paint();
}
