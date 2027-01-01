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
| 4 | Steckerfeld: Stecker aus der Library statt nur Ausschnitte, Texte, Ziehen mit Hilfslinien, Bohrschablone als PDF und DXF. Feste Ansicht von vorn und hinten, Beispielracks | da |
| 5 | Verkabelung im Rack: Anschlüsse verbinden mit Prüfung, Kabel und Länge vorschlagen, Kabelliste ([verkabelung.md](verkabelung.md)) | da |
| 6 | Übersicht: Stückliste mit Preisen und Bezugsquellen, Bauanleitung, Beschriftungsstreifen, Anfrage ([stueckliste.md](stueckliste.md)) | da, Anfrage als Text statt direkt an die Bestellseite |
| 7 | Lücken schließen: Deckel, Rollenbrett, Inhalt der Schubladen, SYSBOXX | da |
| 8 | Abgleich: jede Funktion der Rack-Manufaktur ist da oder bewusst weggelassen, alte Projekte sehen gleich aus | Funktionen verglichen, siehe [Abgleich](#abgleich). Echte Projekte noch nicht gegengeprüft |
| 9 | Weiterleitung und Abschaltung | nur nach Freigabe |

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
- **Deckel und Türen:** „Deckel vorn“ und „Deckel hinten“ am ProCase Rackmodul, bei Racks mit Quick-Slide-Türen „Tür geschlossen“. Beim
  Bearbeiten bleibt das Rack offen, zu sehen sind sie im Design. Gespeichert in `Item.lids`.
- **Rollenbrett:** „Auf Rollenbrett“ gibt es für das ProCase Rackmodul 560 mm. Das Rack steht dann höher, Schiene und Einbauten bleiben. In den Daten
  ist es dasselbe Gehäuse mit `+rb` an der Kennung (`withDolly` in `src/core/rack.ts`).
- **Wanne kürzen:** rechts bei der ausgewählten Rackwanne. Die Bauanleitung nennt den Schnitt, die Stückliste die neue Tiefe. In den Daten ist
  es dasselbe Teil mit `+t` und der Tiefe an der Kennung.
- **Lücken schließen** schiebt alles auf einer Seite nach oben. Bei Schienen ohne Lochraster gibt es zusätzlich das Feld „mm ab oben“.
- **Bilder:** Die Bauanleitung speichert das Rack von vorn und hinten als PNG.
- **Schubladen:** Geräte ohne Rackbreite kommen in die Schublade, wenn sie ausgewählt ist, und fahren mit ihr aus. Rechts wählt man
  Schaumstoff oder eine Einlage mit Handsendern, Kapseln, Taschensendern und Batterien. Eine Einlage und Geräte zugleich gehen nicht.
  Gespeichert in `Item.drawer`, Innenmaße in `src/core/parts.ts`.

## SYSBOXX

Gehäuse über „Rackteile“ einsetzen. Je 2 HE gibt es eine Reihe mit 12 Breiteneinheiten (BE).

- **Bleche** rechts einsetzen, verschieben, entfernen. Freie Plätze füllen Leerbleche, im Bild gestrichelt und in der Stückliste enthalten.
- **Stecker** in der Ansicht „2D“ wie bei fertigen Steckerfeldern. In einen Ausschnitt passen nur die Stecker, die die Library dafür nennt.
- **Module** mit fest eingebauten Buchsen zeigt Vision mit ähnlichen Steckern der Library. Verkabeln lassen sie sich noch nicht, das konnte auch
  die Rack-Manufaktur nicht.
- **Format:** `Item.face.rows`, jedes Blech mit seinen Löchern, damit der Plan ohne Library vollständig bleibt. Rechnung in `src/core/sysboxx.ts`.
- Lochlagen sind laut Library nach Katalogzeichnungen geschätzt. Vor dem Bohren oder Bestellen mit dem Blech vergleichen.

## Ansichten und Beispiele

- **Vorn und Hinten** sind waagerecht gesperrt, denn jedes Rack ist 19 Zoll breit. Mausrad, Ziehen und Wischen fahren nur senkrecht durch die
  HE. Ein hohes Rack beginnt oben, „Alles zeigen“ zeigt es ganz. Beim Verkabeln bleibt die Ansicht frei, damit auch kleine Buchsen zu treffen sind.
- **Plus an der HE:** Der Zeiger hebt die HE hervor, auf dem Handy ein Tipp. Auf einer freien HE öffnet das Plus die Teileauswahl, das gewählte
  Teil sitzt dann mit der Oberkante an dieser HE, weitere darunter. Reicht der Platz nach unten nicht, rückt es hoch. In der Ansicht „Hinten“
  baut das Plus hinten ein und setzt dafür, wenn nötig, die hintere Schiene. Code: `src/app/berth.ts`, `placeAt` in `src/core/rack.ts`.
- Ein Rack öffnet sich in der Ansicht „Vorn“. „Hinten“ zeigt die Rückseite, bei Geräten mit der hinteren Zeichnung aus der
  Library. „3D“ bleibt jederzeit möglich.
- „Baugruppen“, „Beispielracks“ enthält fertig bestückte Racks zum Ändern, zum Beispiel ein Side-Rack mit Stagebox. Sie verwenden
  nur Geräte aus der Library und liegen in `public/vorlagen/racks.json` im Format der Rack-Manufaktur.

## Rack im Design bearbeiten

Im Design lässt sich ein Rack nur als Ganzes stellen und drehen. „Rack bearbeiten“ oder ein Doppelklick öffnet es von vorn, mit Teilen
links und Belegung rechts. „Fertig“ übernimmt die Änderung an allen Exemplaren dieses Designs und führt zurück zu derselben Ansicht,
Auswahl und Kameraposition. Rückgängig nimmt die Übernahme zurück. Ein Rack, das noch lose im Design steht, wird dabei zur Baugruppe.
Wer ein Rack aus der Liste „Baugruppen“ öffnet, ändert nur die Vorlage. Dann gilt weiter der Knopf „Aktualisieren“.

## Bauanleitung

„Bauanleitung“ rechts im Rack fasst zusammen, was in welcher Reihenfolge zu tun ist: Blenden bohren und bestücken, Rückseiten anschließen,
Gehäuse vorbereiten, Wannen und Schubladen bestücken, von unten nach oben einbauen, verkabeln, beschriften, prüfen. Dazu Bilder von vorn und hinten, das Material
und offene Meldungen. Drucken oder als PDF sichern geht über den Druckdialog. Die Schritte entstehen jedes Mal neu aus dem Rack
(`src/core/guide.ts`). Das Material steht nach Bezugsquelle geordnet.

## Rackblenden und Steckerfelder in 2D

Eigene Rackblenden öffnen sich in der Ansicht „2D“. Im Rack führt „In 2D zeigen“ dorthin, „Zurück zum Rack“ wieder zurück.

- **Stecker** kommen links aus der Library, mit ihrem Lochbild und ihrer Zeichnung. Dazu freie Löcher und Texte in vier Schriften.
- **Ziehen** rastet an Nachbarn, Blendenmitte, Spiegelbild und gleichen Abständen ein. Mehrere Elemente lassen sich mit Umschalt oder
  einem Rahmen wählen und gemeinsam verschieben und beschriften, `#` zählt dabei hoch.
- **Fertige Steckerfelder** haben feste Löcher, dort wählt man je Loch Stecker und Beschriftung.
- **Beschriftungsstreifen:** Felder und Zeilen mit Teilung, auf Wunsch passend zum Steckerfeld darunter, samt dessen Beschriftungen.
- **Bohrschablone:** PDF im Maßstab 1:1 und DXF mit den Ebenen `CUT`, `PANEL` und `ENGRAVE`. Texte sind Umrisse. Vor dem Bohren
  das Kontrollmaß im Ausdruck nachmessen.
- **Meldungen:** Elemente übereinander, zu nah am Rand oder unter einem Stecker, Stecker zu groß für die Bauhöhe.
- **In 3D** sind die Stecker plastische Modelle, siehe [3D-Formen](#3d-formen).

## 3D-Formen

Anschlüsse, Schalter, Griffe und Sicherungen stehen plastisch auf Geräten und Blenden, wie in der Rack-Manufaktur. Die Formen
kommen aus der Library (`rackmanufaktur/wiring.json`, Feld `models3d`), gebaut vom gemeinsamen Zeichencode `public/assets/rack3d.js`.

- **Geräte:** nur solche, deren Ansicht in der Library als maßstäblich geprüft ist (`real`). Die übrigen bleiben ein Kasten mit Bild.
- **Stecker ohne Modell** in der Library zeigen weiter ihre Zeichnung, ebenso alles, solange die Formen ohne Netz fehlen.
- **Einbindung:** `src/app/forms.ts`. Gleiche Werkstoffe werden je Gerät zu einem Netz zusammengefasst.

## Abgleich

Stand 31.12.2026, verglichen mit der Funktionsliste in der README der Rack-Manufaktur. Alles, was hier nicht steht, ist in Vision da.

| Rack-Manufaktur | Vision |
|---|---|
| Anfrage direkt an die Bestellseite senden | nur als Text, siehe [stueckliste.md](stueckliste.md). Braucht eine Entscheidung zur Bestellseite |
| Einbausätze: Frontplatten, Kabel und Blindplatten für MA, Antennen nach vorn für Shure | Der Einbausatz ist da, die Zusatzteile zählt die Stückliste noch nicht |
| Kabelwege von Hand legen | Der Weg entsteht automatisch |
| Ziehen in 1-mm-Schritten bei Schienen ohne Lochraster | nur über das Zahlenfeld, Ziehen rastet auf halbe HE |
| Vorbelegung hinterer Steckerfelder mit TRUE1 Ein und Aus | Felder beginnen leer |
| „Vorhanden“ je Gerät | je Artikel |
| Bedienung auf Englisch | nur Deutsch |
| Prüf-Editor für Geräteansichten | bewusst nicht in Vision, er ändert Daten der Library |

## Projekte der Rack-Manufaktur laden

Links „Baugruppen“, „Aus der Rack-Manufaktur“: Projektordner oder Dateien wählen, auch das Paket „Alle Projekte“. Vision liest
nur und schreibt nichts in den Ordner. „Dateien“, „Datei öffnen“ erkennt Rack-Projekte ebenfalls.

- **Ergebnis:** Jedes Projekt wird eine Baugruppe der Art „Rack“ mit Gehäuse, hinterer Schiene, Einbauten vorn und hinten und
  Geräten auf Wannen samt Abstand, Drehung und Stapel. Alle Fassungen des Dateiformats (1 bis 6) sind lesbar.
- **Zuordnung:** Die Library nennt zu jedem Artikel den Schlüssel der Rack-Manufaktur (`rackmanufaktur.key`). Was sie nicht
  kennt, steht als Kasten mit Namen und Maßen im Rack. Ein eigenes Steckerfeld wird eine eigene Rackblende.
- **Stecker und Texte** kommen mit: auf fertigen Steckerfeldern, eigenen Blenden und Beschriftungsstreifen. Kennt die Library einen
  Stecker nicht, bleibt sein Ausschnitt. Racks aus einer früheren Übernahme ohne Stecker lassen sich noch einmal übernehmen, solange
  sie niemand geändert hat.
- **Kabel** kommen mit, siehe [verkabelung.md](verkabelung.md).
- **Eigene Preise und Kleinmaterial** kommen mit, siehe [stueckliste.md](stueckliste.md).
- **Deckel, Inhalt der Schubladen und SYSBOXX** kommen mit. Früher übernommene Racks damit lassen sich noch einmal übernehmen, solange
  sie niemand geändert hat.
- **Was fehlt,** nennt ein Hinweis am Rack mit Anzahl. Alle Angaben der Datei bleiben in `Plan.imported.data` erhalten.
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
- Stecker stehen an eigenen Blenden im Ausschnitt (`Cutout.con`), Texte in `Make.texts`. Bei Teilen aus der Library stehen Stecker und
  Beschriftungsstreifen am eingebauten Exemplar (`Item.face`). Regeln: `src/core/panel.ts`, Ausgabe: `src/core/drill.ts`.
- Eigene 3D-Dateien (GLB, Maße in Metern, bis 8 MB) liegen als base64 in `Plan.files`. Dateien mit Verweisen nach außen lehnt
  Vision ab.
- Im gewählten Ordner liegen Komponenten und Baugruppen in `Komponenten/` und `Baugruppen/`, Designs wie bisher direkt darin.
