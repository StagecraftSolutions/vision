// Bereich „Vision“ am Artikel: sagt, ob es einen Aufbau gibt, und öffnet den Editor an derselben Stelle.
const state = document.getElementById("state");
const open = document.getElementById("open");
const article = new URLSearchParams(location.search).get("id") ?? "";
const tell = (m) => window.parent.postMessage(m, "*");

window.addEventListener("message", async (ev) => {
  if (ev.source !== window.parent || ev.data?.type !== "stagecraft:init") return;
  if (ev.data.theme) document.documentElement.dataset.theme = ev.data.theme;
  try {
    const res = await fetch("api/set", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session: ev.data.session, article }) });
    const s = await res.json();
    if (s.code === "not_container") state.textContent = "Einen Aufbau gibt es nur für Sets, Cases und Racks.";
    else if (!res.ok) state.textContent = s.error;
    else {
      const n = s.set.data?.items?.length ?? 0;
      const day = s.set.updatedAt && new Date(s.set.updatedAt).toLocaleDateString("de-DE");
      state.textContent = s.set.rev ? `Aufbau mit ${n === 1 ? "einem Teil" : `${n} Teilen`}, gespeichert am ${day}${s.set.updatedBy ? ` von ${s.set.updatedBy}` : ""}.` : "Noch kein Aufbau in Vision.";
      open.textContent = s.set.rev || !s.write ? "In Vision öffnen" : "Aufbau anlegen";
      open.hidden = !s.set.rev && !s.write;
    }
  } catch {
    state.textContent = "Der Vision-Dienst ist nicht erreichbar.";
  }
});
open.addEventListener("click", () => location.assign(`/ui/project?set=${encodeURIComponent(article)}`));

tell({ type: "stagecraft:resize", height: 120 });
tell({ type: "stagecraft:ready" });
