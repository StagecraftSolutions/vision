# Fahrplan

Vision wächst nicht Bereich für Bereich, sondern überall gleichzeitig: erst dünn, dann immer genauer. So ist das große
Ganze von Anfang an zu sehen, und jeder Stand ist benutzbar. In der App zeigt das Fenster „Fahrplan“ (`src/app/roadmap.ts`) dasselbe in Kurzform.

**Schwerpunkt zuerst:** Bühnenplatten, Traversen, Lampen positionieren.

| Bereich | Schon da | Als Nächstes | Später |
|---|---|---|---|
| Bühne | setzen, einrasten, Höhe, Füße nach 4-2-2-1, Geländer einrasten, Vorlagen M und L | Bolzen und Verbinder der Geländer, Treppen, Diagonalen berechnen (#6, #7) | Abgleich mit StageCraft (#8 bis #14, #31) |
| Traversen | Beispielsystem, Systeme aus der Library, einrasten, schwarze Ausführung, Eckaussteifungen zwischen zwei Rohren, Steelflex mit Anschlagarten (#20) | Motoren und Ketten | Kugelgelenke und Schwanenhälse (`motion`) |
| Licht | vereinfachte Lampen hängen, ausrichten, einfärben, alle Eigenschaften einstellen ([licht.md](licht.md)) | | GDTF, Patch, MVR (#24 bis #26) |
| Ton | Lautsprecher aus der Library mit Flugrahmen, Bügel und Stativ, Varianten umschalten | Winkel im Line-Array einstellen | |
| Raum | Länge × Breite × Höhe | Maße im Plan | Raum der Location in 3D (#22), Ausgabe als PDF |
| Bausteine ([bausteine.md](bausteine.md)) | Baugruppen speichern, einsetzen und aktualisieren, eigene Rackblenden, Kästen und GLB-Dateien (#34, #35) | Rack aus Gehäuse und Einbauten ([rack-manufaktur.md](rack-manufaktur.md)) | Rack-Manufaktur ablösen, Teile-Editor einbetten |
| Racks und Geräte | Library-Geräte als Modell, Rackgeräte als Gehäuse mit Frontansicht (#19) | | geplante Racks als fertige Objekte (#21) |
| Live | Live-Ansicht mit Nebel, Schatten, Gobos, Bild speichern | mehrere Szenen je Plan | Art-Net, Live-Bild neben dem Plan (#27 bis #30) |
| Ablage | Browser, lokaler Ordner, Datei (#3) | | StageCraft |
| Library | laden, Teileauswahl mit Ordnern, Suche und Mengen, Änderungen übernehmen | | |

## Vorbereitet für StageCraft

- **Raum der Location:** `room.source` im Plan nimmt den Verweis auf die Venue und ihr 3D-Modell auf. Länge, Breite und Höhe
  bleiben als Rückfall. Laden kommt mit #22.
- **Geplante Racks:** Ein Rack ist ein Teil mit Maßen und 3D-Modell, Ebene „Racks“. Die Rack-Manufaktur muss dafür das fertige
  Rack als glTF ausgeben. Kommt mit #21.

Beides braucht noch die Schnittstelle in StageCraft.

## Weitere Punkte (31.12.2026)

| Thema | Issues |
|---|---|
| Bedienung: Auswahl deutlich hervorheben, Escape, Sperren, Verschieben und Drehen in allen Achsen | #37, #39, #40 |
| Gruppieren, von Punkt zu Punkt verschieben | #38, #41 |
| Baugruppen und eigene Komponenten ([bausteine.md](bausteine.md)) | #34, #35 |
| Line-Array: Dreipunktaufnahme, Winkel, Flugmechanik mit zwei Motoren | #42, #43 |
| Lautsprecherdaten (GLL) in der Library, später akustische Prediction | #45, #44 |
| Später prüfen: SolidCraft als Teile-Editor | #36 |
| Demo: Box auf einem Stativ neben der Bühne; Stative, Lifte und Motoren ausfahren; Zapfenaufnahmen | #48, #49 |
