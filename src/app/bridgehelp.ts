// Hilfe „Vermittler installieren“ für DMX-Eingang und MVR im Netzwerk: Programm für das eigene System laden (bridge/README.md)
import { h } from "./dom.ts";

const LATEST = "https://github.com/StagecraftSolutions/vision/releases/latest/download/Vision-Vermittler-", PAGE = "http://127.0.0.1:9410/";
const FILES: [system: "mac" | "win" | "linux", label: string, file: string][] = [["mac", "Mac mit Apple-Chip (M1 und neuer)", "mac-apple.zip"], ["mac", "Mac mit Intel-Prozessor", "mac-intel.zip"], ["win", "Windows", "windows.exe"], ["linux", "Linux, x64", "linux-x64.tar.gz"], ["linux", "Linux, ARM (auch Raspberry Pi mit 64 Bit)", "linux-arm64.tar.gz"]];
const FIRST = {
  mac: "Datei öffnen, das Programm in den Ordner „Programme“ ziehen und starten. Beim ersten Mal blockiert macOS es, weil es nicht bei Apple angemeldet ist: Systemeinstellungen, „Datenschutz & Sicherheit“, „Dennoch öffnen“. Danach den Zugriff auf das lokale Netzwerk erlauben.",
  win: "Datei starten. Warnt Windows beim ersten Mal, auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken. Fragt die Firewall, den Zugriff im privaten Netzwerk erlauben.",
  linux: "Archiv entpacken und vision-vermittler starten.",
};
export function bridgeHelp(open = false) {
  const ua = navigator.userAgent, here = /Android|iPhone|iPad/.test(ua) ? null : /Mac/.test(ua) ? "mac" : /Windows/.test(ua) ? "win" : /Linux/.test(ua) ? "linux" : null, link = ([, label, file]: (typeof FILES)[number]) => h("li", {}, h("a", { href: LATEST + file }, label));
  const mine = FILES.filter((f) => f[0] === here), rest = FILES.filter((f) => f[0] !== here);
  return h("details", { open, id: "bridge-help" }, h("summary", {}, "Vermittler installieren"), h("p", { className: "muted" }, here ? "Einmal laden und starten, mehr ist nicht nötig. Er läuft unsichtbar im Hintergrund." : "Den Vermittler gibt es für Mac, Windows und Linux."),
    mine.length > 0 && h("ul", {}, ...mine.map(link)), here && h("p", { className: "muted" }, FIRST[here]), here ? h("details", {}, h("summary", {}, "Andere Systeme"), h("ul", {}, ...rest.map(link))) : h("ul", {}, ...rest.map(link)),
    here && h("p", { className: "muted" }, "Läuft er schon? Auf ", h("a", { href: PAGE, target: "_blank", rel: "noreferrer" }, "seiner Seite"), " steht, was ankommt. Dort lassen sich weitere Adressen von Vision erlauben und der Start mit der Anmeldung einschalten."));
}
