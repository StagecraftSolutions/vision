# Fahrplan

Vision wächst nicht Bereich für Bereich, sondern überall gleichzeitig: erst dünn, dann immer genauer. So ist das große
Ganze von Anfang an zu sehen, und jeder Stand ist benutzbar. In der App zeigt das Fenster „Fahrplan“ (`src/app/roadmap.ts`) dasselbe in Kurzform.

**Schwerpunkt zuerst:** Bühnenplatten, Traversen, Lampen positionieren.

| Bereich | Schon da | Als Nächstes | Später |
|---|---|---|---|
| Bühne | setzen, einrasten, Höhe, Füße nach 4-2-2-1, Geländer einrasten, Bolzen, Verbinder und Diagonalen in der Materialliste (#6, #7), Vorlagen M und L | Abgleich mit StageCraft, braucht dort v0.4.0 ([stagecraft.md](stagecraft.md)) | |
| Traversen | Beispielsystem, Systeme aus der Library, einrasten, schwarze Ausführung, Eckaussteifungen zwischen zwei Rohren, Steelflex mit Anschlagarten (#20) | Motoren und Ketten | Kugelgelenke und Schwanenhälse (`motion`) |
| Licht | vereinfachte Lampen hängen, ausrichten, einfärben, alle Eigenschaften einstellen ([licht.md](licht.md)), Patch ([patch.md](patch.md)), Geräte aus GDTF-Dateien, GDTF sichern ([gdtf.md](gdtf.md)), MVR einlesen, sichern und im Netz tauschen ([mvr.md](mvr.md)) | | Geräte aus GDTF-Share über StageCraft (#24) |
| Ton | Lautsprecher aus der Library mit Flugrahmen, Bügel und Stativ, Varianten umschalten, Winkel im Line-Array, schräge Böden im Publikum, auch aus einem Scan ([line-array.md](line-array.md)) | | seitliche Neigung |
| Venue und Räume | Gesamtfläche mit Räumen, jeder einzeln zu öffnen, Raum aus GLB oder OBJ, Flugpunkte und Traversen der Venue ([bausteine.md](bausteine.md)), Locations für alle Projekte im eigenen Ordner, Räume der Location aus StageCraft ([stagecraft.md](stagecraft.md)) | Maße im Plan | |
| Pläne ([plaene.md](plaene.md)) | Bühnenbauplan, Ansichten, Patchplan, Line-Array-Blatt und Projektmappe als PDF, Editor mit eigenen Vorlagen und Variablen | | Barcodes, Dokumente aus StageCraft übernehmen |
| Bausteine ([bausteine.md](bausteine.md)) | Baugruppen speichern, einsetzen und aktualisieren, eigene Rackblenden in 2D mit Steckern, Texten und Bohrschablone, Kästen und GLB-Dateien (#34, #35), Racks aus Gehäuse und Einbauten von vorn und hinten, Beispielracks, Bauanleitung, Deckel, Rollenbrett, Schubladen mit Inhalt und SYSBOXX, Verkabelung im Rack ([verkabelung.md](verkabelung.md)), Stückliste und Anfrage ([stueckliste.md](stueckliste.md)), Rack-Projekte der Rack-Manufaktur laden ([rack-manufaktur.md](rack-manufaktur.md)) | Abgleich mit der Rack-Manufaktur, Ordnerstruktur (#46) | Rack-Manufaktur ablösen, Teile-Editor einbetten |
| Racks und Geräte | Library-Geräte als Modell, Rackgeräte als Gehäuse mit Frontansicht (#19) | | |
| Live | Live-Ansicht mit Nebel, Schatten, Gobos, Bild speichern, Flammen, CO₂ und Nebelkanonen per Taste oder Knopf ([effekte.md](effekte.md)), Live-Bild neben dem Plan, Flug mit der FPV-Fernbedienung ([fliegen.md](fliegen.md)), Lampen nach Art-Net und sACN ([dmx.md](dmx.md)), Vermittler als Programm für macOS, Windows und Linux ([bridge](../bridge/README.md)) | mehrere Szenen je Plan, Laser (#62, Entwurf in [laser.md](laser.md)) | einzelne Pixel nach DMX |
| Ablage | Entwurf im Browser, Speichern in Ordner oder Datei, Beispiele immer aktuell (#3, [speichern.md](speichern.md)) | Plan am Unterprojekt in StageCraft ([stagecraft.md](stagecraft.md)) | |
| Library | laden, Teileauswahl mit Ordnern, Suche und Mengen, Änderungen übernehmen | | |

## Vorbereitet für StageCraft

- **Raum der Location:** `room.source` im Plan nimmt den Verweis auf die Venue und ihr 3D-Modell auf. Länge, Breite und Höhe
  bleiben als Rückfall. Aus einer Datei geht es schon (`room.shell`), aus der Location auch.
- **Geplante Racks:** Projekte der Rack-Manufaktur kommen als Baugruppe in den Plan (#21). In StageCraft fehlt dafür noch der Abruf aus dem Projekt.

## Weitere Punkte (31.12.2026)

| Thema | Issues |
|---|---|
| Erledigt: Auswahl, Escape, Gruppen, Sperren, alle Achsen, von Punkt zu Punkt ([bedienung.md](bedienung.md)) | #37 bis #41 |
| Baugruppen und eigene Komponenten ([bausteine.md](bausteine.md)) | #34, #35 |
| Erledigt: Anordnen (spiegeln, Symmetrie, Reihe, Gurt, Pfad, Kreis, Oval, mit Griffen und Maßen im Bild), Exemplare gemeinsam oder einzeln bearbeiten ([bausteine.md](bausteine.md)) | |
| Erledigt: Messen, Gruppen und Baum nach Räumen, Ebenen, Achsen und Pfade, Bühne mit eigenen Ansichten in 2D ([bedienung.md](bedienung.md)) | |
| Erledigt: fest verbinden, Drehkreis, Ausfahren, L208 mit Winkel und Flugpunkt ([verbindungen.md](verbindungen.md)) | #42, #48, #49, #50 |
| Traglasten: Gewichte aufsummieren, Überlast im Plan und am Regler zeigen, fehlende Angaben melden ([lasten.md](lasten.md)), erster Stand da | #52 |
| Kraftverteilung: zwei Punkte, schräge Stränge und das Array an zwei Motoren gerechnet, später drei und mehr Punkte | #53, #43 |
| Erledigt: einfache Traversenfelder nach Tabelle, Podeste, Bodenlast und Kippen | #54, #57 |
| Weitere Lastdaten in der Library | #55 |
| Erledigt: Fangseile planen, zählen und mit dem Gerätegewicht vergleichen | #56 |
| Laser: Strahlen, Fächer und Flächen im Nebel sind da ([laser.md](laser.md)), offen sind Publikumsbereich, echte Geräte und DMX | #62 |
| Erledigt: LED-Wand aus Modulen, Bild und Licht in der Live-Ansicht, eigenes Video, Kamera, Fenster und NDI, eigene Ansicht zum Bauen nach Breite und Höhe, Bildausschnitt je Wand, Festivalbühne ([led-wand.md](led-wand.md)) | |
| Perspektive: LED-Wand an Traverse auf zwei Gabelliften als Beispiel | #58 |
| Erledigt: Line-Array in eigener Ansicht, Abstrahlung im Schnitt aus Datenblattwerten, Aufbauanleitung ([line-array.md](line-array.md)) | #42, #43, #44 |
| Lautsprecherdaten (GLL) warten auf den Hersteller des Formats, danach genauere Prediction mit Subs | #45, #44 |
| Später prüfen: SolidCraft als Teile-Editor | #36 |
| Personen, Publikum und Instrumente sind da ([umgebung.md](umgebung.md)), offen sind wählbare Haltung und Kleidung | #59 |
| Bäume sind da ([umgebung.md](umgebung.md)), offen sind Fahrzeuge, Bier- und Weihnachtsmarktwagen | #60 |
| Perspektive: Generator, Erdungsspieß, Baustromverteiler (zur Kabelplanung #51), Kabelbrücken sind da | #61 |
