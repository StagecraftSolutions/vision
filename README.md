# Vision

> ### ▶ [Hier ist die aktuelle Live-Demo: vision.stagecraft.solutions](https://vision.stagecraft.solutions)
> Läuft direkt im Browser, ohne Installation und ohne Anmeldung.

Bühnenplaner und Visualisierung in einem. Vision läuft einzeln im Browser, wie die
[Rack-Manufaktur](https://github.com/StagecraftSolutions/Rackmanufactur), und wird als abschaltbares Modul fest in
StageCraft eingebaut, zusammen mit der [Library](https://github.com/StagecraftSolutions/Library).

Die Materialliste sagt, **was und wie viel**, der Plan sagt, **wo**. Beide bleiben synchron.

Vision wächst Schritt für Schritt, jeder Stand ist benutzbar. Was schon geht und was folgt, steht im
[Fahrplan](docs/fahrplan.md), die Aufgaben in den [Issues](https://github.com/StagecraftSolutions/vision/issues).

Der Plan ist eine Zeichnung mit Materialliste und **kein Standsicherheitsnachweis**.

## Bedienung

- **Teil hinzufügen** (Taste A) öffnet die Auswahl mit den Ordnern der Library, Suche, Vorschaubild und Menge. Mehrere Teile
  kommen auf einmal in den Plan. Ist ein passendes Teil ausgewählt, rastet das neue gleich daran ein.
- Unter **Schon im Plan** setzt ein Klick noch eins vom selben Teil dazu.
- In den Ansichten **Oben**, **Vorn** und **Seite** (Tasten 1 bis 4) rasten gezogene Teile an freien Verbindungspunkten ein.
  Alt setzt das aus.
- R dreht, D kopiert, Entf löscht, F zeigt alles, Pfeile schieben. Doppelklick wählt alles Verbundene.
- Links wechselst du die Ebene: **Raum**, **Design**, **Baugruppen**, **Komponenten**. Eine Auswahl wird mit „Als Baugruppe
  speichern“ zur Baugruppe. Doppelklick auf eine Baugruppe oder eigene Komponente öffnet ihren Editor.
- **Racks** entstehen unter „Baugruppen“, „Neues Rack“: Geräte rasten im HE-Raster ein, vorn und hinten, Kollisionen werden gemeldet.
  Projekte der Rack-Manufaktur lassen sich aus Datei oder Ordner laden, die Originale bleiben unverändert.
  Anschlüsse lassen sich mit Kabeln verbinden, Vision prüft, was passt, und schlägt Kabel und Länge vor ([docs/verkabelung.md](docs/verkabelung.md)). Die Stückliste nennt
  Artikelnummern, Bezugsquellen und Preise und liefert Bestell- und Anfragetexte ([docs/stueckliste.md](docs/stueckliste.md)).
- **MVR und GDTF:** Lampen kommen auch aus GDTF-Dateien ([docs/gdtf.md](docs/gdtf.md)). Unter „Dateien“ tauscht Vision ganze Designs als MVR
  mit Lichtpulten und anderen Programmen, als Datei oder direkt im Netz ([docs/mvr.md](docs/mvr.md)).
- **Speichern** (Strg+S, ⌘S) schreibt den Plan in seine Datei. Bis dahin steht oben „Nicht gespeicherte Änderungen“, sie liegen als
  Entwurf im Browser. **Pläne** wählt den lokalen Ordner (Chrome und Edge, über https oder localhost). Beispiele öffnen immer im
  aktuellen Stand. Regeln: [docs/speichern.md](docs/speichern.md).

## StageCraft-Plugin

Für das eigene StageCraft gibt es Vision zusätzlich als Plugin, siehe [plugin/README.md](plugin/README.md).

## Entwickeln

```bash
npm ci
npm run dev        # http://localhost:5173
npm test && npm run build && npm run look
```

`?library=http://localhost:8752/api/v1/` nimmt eine andere Library (wird gemerkt), `?library=default` stellt zurück.

## Betrieb

```bash
docker compose up -d --build      # danach http://<server>:8760
```

Der Port lässt sich mit `VISION_PORT` ändern. Den öffentlichen Zugriff (DynDNS, TLS) übernimmt der Reverse Proxy
des Servers. Server bauen die höchste Version (Tag `vX.Y.Z`, daraus entsteht ein GitHub-Release), solange es keine
gibt den Zweig `release`. Beides rückt nur nach ausdrücklicher Freigabe vor, ein Push auf `main` allein ändert nichts.
