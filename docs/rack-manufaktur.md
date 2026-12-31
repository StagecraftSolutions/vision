# Rack-Manufaktur in Vision

Stand 31.12.2026. Vision übernimmt Schritt für Schritt den Funktionsumfang der
[Rack-Manufaktur](https://github.com/StagecraftSolutions/Rackmanufactur). Bis alles da ist, bleibt sie unverändert in
Betrieb. Danach zeigt ihre Adresse auf Vision (`?ebene=komponente&art=rack`), und sie wird abgeschaltet. Beides erst nach
ausdrücklicher Freigabe.

## Was wohin gehört

| Rack-Manufaktur | Vision |
|---|---|
| Rackteile, Geräte, Stecker, Gewichte aus der Library | dieselben Library-Daten, sie bleiben dort und werden nicht kopiert |
| Eigenes Steckerfeld (`cpanel`) | Komponente „Rackblende“ |
| Rack mit Gehäuse und Einbauten | Baugruppe der Art „Rack“ |
| Projektordner | bleibt lesbar, wird zu Baugruppen (#21, #46) |

## Schritte

| | Schritt | Stand |
|---|---|---|
| 1 | Ebenen Raum, Design, Baugruppe, Komponente, jede mit eigenem Editor. Baugruppen speichern, einsetzen, per Knopf aktualisieren (#34). Rackblende mit Ausschnitten, Kasten, GLB-Datei (#35) | da |
| 2 | Rack bauen: Gehäuse aus der Library, Einbau im HE-Raster vorn und hinten, Kollisionen in der Tiefe, Blenden, Böden, Schubladen | da |
| 3 | Rack-Projekte aus Datei und Ordner laden (#21, #46), ohne die Originale zu ändern | da |
| 4 | Steckerfeld: Stecker aus der Library statt nur Ausschnitte, Texte, Ziehen mit Hilfslinien, Bohrschablone als PDF und DXF | als Nächstes |
| 5 | Verkabelung im Rack | |
| 6 | Übersicht: Stückliste mit Preisen und Bezugsquellen, Bauanleitung, Beschriftungsstreifen, Anfrage | |
| 7 | Abgleich: jede Funktion der Rack-Manufaktur ist da oder bewusst weggelassen, alte Projekte sehen gleich aus. Dann Weiterleitung und Abschaltung | nur nach Freigabe |

Die Kabelplanung für die ganze Veranstaltung ist davon getrennt (#51).

## Rack bauen

Links „Baugruppen“, „Neues Rack“: Gehäuse, Höhe und hintere Schiene wählen. Danach Teile hinzufügen, sie setzen sich von
oben auf den nächsten freien Platz.

- **Einbauen:** Ziehen rastet auf halbe HE. Wer von hinten auf das Rack schaut, baut hinten ein. Rechts stehen HE und Seite,
  Pfeil hoch und runter schiebt weiter, R wechselt zwischen vorn und hinten. HE 1 ist oben.
- **Wannen:** Geräte ohne Rackbreite stellen sich auf eine Rackwanne, nebeneinander und vorn bündig.
- **Gehäuse:** Form, Höhe und hintere Schiene lassen sich später ändern, der Inhalt behält seinen Platz von oben. Eigene
  Gehäuse gehen unter „Komponenten“, „Rackgehäuse nach Maß“.
- **Meldungen:** doppelt belegte HE, Zusammenstoß von vorn und hinten mit fehlenden mm, Teile tiefer als das Gehäuse,
  über die Höhe hinaus, neben dem Lochraster, Schiene außerhalb ihres Bereichs. Ein Klick wählt die Teile aus.
- **Annahmen:** Steckerfelder ohne Tiefe in der Library zählen 80 mm. Bei Gehäusen ohne Zeichenmaße (Thon, eigene) sitzt die
  Öffnung mittig, vor der Schiene liegt die Hälfte der übrigen Tiefe. Gehäusegewichte fehlen in der Library, die Summe
  nennt die Zahl der Teile ohne Gewicht.
- **Noch offen gegenüber der Rack-Manufaktur:** Deckel, Rollenbrett, Geräte in Schubladen, freie Texte auf Beschriftungsblenden.

## Projekte der Rack-Manufaktur laden

Links „Baugruppen“, „Aus der Rack-Manufaktur“: Projektordner oder Dateien wählen, auch das Paket „Alle Projekte“. Vision liest
nur und schreibt nichts in den Ordner. „Pläne“, „Datei öffnen“ erkennt Rack-Projekte ebenfalls.

- **Ergebnis:** Jedes Projekt wird eine Baugruppe der Art „Rack“ mit Gehäuse, hinterer Schiene, Einbauten vorn und hinten und
  Geräten auf Wannen samt Abstand, Drehung und Stapel. Alle Fassungen des Dateiformats (1 bis 6) sind lesbar.
- **Zuordnung:** Die Library nennt zu jedem Artikel den Schlüssel der Rack-Manufaktur (`rackmanufaktur.key`). Was sie nicht
  kennt, steht als Kasten mit Namen und Maßen im Rack. Ein eigenes Steckerfeld wird eine eigene Rackblende mit Ausschnitten.
- **Noch nicht zu sehen:** Stecker, Beschriftungen, Kabel, Inhalt von Schubladen, Deckel und eigene Preise. Ein Hinweis am Rack nennt
  die Anzahl. Die Angaben bleiben in `Plan.imported.data` erhalten, damit die nächsten Schritte sie verwenden können.
- **Erneut laden:** Unveränderte Projekte sind als „schon übernommen“ markiert. Eine neuere Datei ersetzt das Rack in Vision, solange
  es dort niemand geändert hat. Sonst kommt sie als weiteres Rack dazu.
- **Ohne Projektordner** liegen die Projekte nur im Browser der Rack-Manufaktur. Dafür dort unter „Alle Projekte“ alles sichern.
- Umrechnung: `src/core/rackfile.ts`, Fenster: `src/app/rackimport.ts`.

## Format

- Rackgehäuse tragen `Part.bay` (HE, nutzbare Tiefe, hintere Schiene). Jede Bauhöhe ist ein eigenes Teil (`artikel@HE`) mit
  eigener Artikelnummer. `Item.rail` hält den Abstand der hinteren Schiene.
- Platz und Seite im Rack werden aus der Lage gerechnet und nicht gespeichert (`src/core/rack.ts`).

- Design, Baugruppe und Komponente nutzen dasselbe Format (`Plan`, `src/core/plan.ts`). `level` nennt die Ebene, ohne Angabe
  ist es ein Design. Eine Komponente ist ein Dokument mit genau einem Teil, ihre Angaben stehen in `Part.make`.
- Eine gesetzte Baugruppe bleibt im Design eine flache Liste. Jedes Objekt trägt `asm: { id, of, src }`: Exemplar, Vorlage und
  Teil der Vorlage. Den verwendeten Stand hält `Plan.assemblies` fest, deshalb öffnet ein Design auch ohne die Datei der Baugruppe.
- Beim Aktualisieren gilt die Vorlage. Was am Exemplar im Design anders eingestellt ist (Licht, Farbe, Oberfläche), bleibt.
- Baugruppen in Baugruppen gibt es noch nicht, beim Speichern gehen innere darin auf.
- Ausschnitte messen wie das eigene Steckerfeld der Rack-Manufaktur: mm ab der linken oberen Ecke der Front bis zur Mitte.
- Eigene 3D-Dateien (GLB, Maße in Metern, bis 8 MB) liegen als base64 in `Plan.files`. Dateien mit Verweisen nach außen lehnt
  Vision ab.
- Im gewählten Ordner liegen Komponenten und Baugruppen in `Komponenten/` und `Baugruppen/`, Designs wie bisher direkt darin.
