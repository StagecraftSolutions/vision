// Einrichtung: Geheimnis und API-Token an den eigenen Dienst schicken; er prüft den Token bei StageCraft.
const form = document.getElementById("form");
const state = document.getElementById("state");
document.getElementById("manifest").textContent = `${location.origin}/stagecraft-plugin.json`;

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  state.hidden = true;
  let error = "Der Dienst ist nicht erreichbar.";
  try {
    const res = await fetch("/einrichten", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    error = res.ok ? null : ((await res.json()).error ?? `Fehler ${res.status}`);
  } catch {}
  button.disabled = false;
  if (!error) form.reset();
  state.hidden = false;
  state.className = `note ${error ? "bad" : "ok"}`;
  state.textContent = error ?? "Verbunden. In StageCraft die Seite neu laden, dann steht „Vision“ im Menü.";
});
