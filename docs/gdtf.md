# GDTF: Gerätedaten von Lampen

GDTF (DIN SPEC 15800) beschreibt ein Gerät in einer Datei: 3D-Modell, Gelenke, Licht, Farb- und Goboräder, DMX-Modi. Vision liest solche Dateien
von der Festplatte oder aus einer [MVR-Datei](mvr.md) und schreibt Lampen der Library als GDTF. Eine Verbindung zu GDTF-Share gibt es hier nicht.

![Lampen aus GDTF-Dateien mit eigenem Gobo in der Live-Ansicht](bilder/gdtf-live.png)

## Einlesen
„Komponenten“, „GDTF-Datei“. Das Gerät wird eine eigene Komponente und lässt sich wie eine Lampe der Library hängen, patchen und steuern.

![Gerät aus einer GDTF-Datei als eigene Komponente](bilder/gdtf-komponente.png)

| Aus der Datei | In Vision |
|---|---|
| Modelle als GLB und 3DS, sonst Grundformen | Modell mit beweglichem Bügel und Kopf |
| Achsen, auch mehrere Köpfe an einem Gerät | Pan und Tilt je Kopf mit ihren Grenzen. Ohne DMX bewegen sich alle Köpfe gleich |
| `Beam`: Lichtstrom, Winkel, Radius, Farbtemperatur, Art der Kante | Licht im Plan und in der Live-Ansicht |
| Räder mit Farben und Bildern | Farben und die Gobos des Herstellers, auch in der Live-Ansicht |
| DMX-Modi: 8 bis 32 Bit, mehrere Adressbereiche, Geometrieverweise, `ModeMaster`, Kanalsätze mit Radplätzen | Patch und [DMX-Eingang](dmx.md) |
| Gewicht | Gewicht in Stückliste und Lasten |

- Der Plan behält die Datei selbst (`plan.files`, `part.gdtf`), alles andere entsteht beim Öffnen daraus. Sie bleibt dadurch unverändert, auch beim Sichern als MVR.
- Hat ein Gerät je Modus eine andere Bauform, wechselt das Modell mit dem Modus.
- Nicht dargestellt: Makros, Animationsräder, Shaper, Spektren und Messkurven (`Emitters`, `Filters`, `DMXProfiles`), Anschlüsse, Protokolle, Modelle als SVG.
- Dateien ohne brauchbares Modell und ohne Licht werden abgelehnt.

## Sichern
Lampe auswählen, rechts „Als GDTF sichern“. Eingelesene Geräte kommen als ihre Originaldatei heraus. Für Lampen der Library entsteht eine neue Datei mit
eigenem Modell, Lichtdaten, Rädern samt den Gobos von Vision und allen DMX-Modi der Library. Ist zu einem Modus nur die Kanalzahl bekannt, steht er mit Kanälen ohne Bedeutung darin.
Die Datei ist ein Nachbau, kein Original des Herstellers. Prismen, Torblenden und Messwerte fehlen darin.

## Technik
- Lesen `src/core/gdtf.ts`, Zwischenspeicher `gdtfs.ts`, Schreiben `gdtfwrite.ts`, 3DS und GLB `mesh.ts`. Ausgabe in der App: `src/app/export.ts`.
- GDTF rechnet in Metern mit z nach oben und y vom Publikum weg. Positives Tilt neigt dort vom Publikum weg, in Vision zum Publikum hin; gedreht wird nur beim Lesen und Schreiben.
- Nullpunkt ist in GDTF die Grundplatte, in Vision die Mitte des Rohrs. Dazwischen liegt die Klemme (`dropOf`).
- Die Testdatei in `tests/gdtf-sample.ts` ist selbst geschrieben. **Keine GDTF-Dateien von Herstellern oder aus GDTF-Share ins Repo.**

Geprüft mit eigenen Dateien, einer freien Testdatei des Projekts BlenderDMX und dem Leser `pygdtf`, noch nicht mit einem echten Lichtpult.
