// Seite „Vision“ in StageCraft: läuft eingebettet, die Sitzung kommt per postMessage (StageCraft: docs/13-plugins.md).
const state = document.getElementById("state");
const detail = document.getElementById("detail");

function show(kind, text, more = "") {
  state.className = `note ${kind}`;
  state.textContent = text;
  detail.textContent = more;
}

window.addEventListener("message", async (ev) => {
  if (ev.source !== window.parent || ev.data?.type !== "stagecraft:init") return;
  if (ev.data.theme) document.documentElement.dataset.theme = ev.data.theme;
  try {
    const res = await fetch("api/status", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session: ev.data.session }) });
    const s = await res.json();
    if (!res.ok) return show("bad", s.error);
    if (!s.connected) return show("bad", "Nicht verbunden", s.reason);
    show("ok", `Verbunden mit StageCraft (${s.organization})`, `Vision-Plugin ${s.version}, geprüft um ${new Date(s.checkedAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`);
  } catch {
    show("bad", "Der Vision-Dienst ist nicht erreichbar.");
  }
});

if (window.parent === window) show("bad", "Bitte aus StageCraft öffnen.");
else window.parent.postMessage({ type: "stagecraft:ready" }, "*");
