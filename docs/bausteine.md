# Bausteine: Komponente, Baugruppe, Design, Raum

Stand 31.12.2026. Vision soll Schritt für Schritt zu einem CAD für Veranstaltungstechnik wachsen. Grundlage bleibt
Vision selbst (TypeScript, three.js).

## Vier Ebenen

| Ebene | Was sie ist | Beispiele | Stand heute |
|---|---|---|---|
| Komponente | ein einzelnes Teil, aus der Library oder selbst angelegt | Lampe, Traversenstück, Podest, Rackblende | Library-Teile, eingebaute Formen und selbst angelegte: Rackblende, Rackgehäuse, Kasten, GLB-Datei |
| Baugruppe | mehrere Komponenten, als Ganzes benannt, gesetzt und wiederverwendet | Rack, Traversensystem, Podestkombination | aus der Auswahl speichern, einsetzen, im eigenen Editor ändern, per Knopf aktualisieren |
| Design | Anordnung von Komponenten und Baugruppen in einem Raum | Bühne mit Dach, Licht und Ton | das ist der heutige Plan (`Plan`) |
| Venue mit Räumen | Gesamtfläche, darin die Räume. Wird später von außen geladen und bringt eigene Gegebenheiten mit | Saal, Foyer, Hof; 3D-Modell aus der Venue-Spec mit Traversen und Flugpunkten | Räume nach Maß oder aus einer 3D-Datei, Flugpunkte mit Traglast, `source` ist vorbereitet |

Links in der App wechselt man zwischen den Ebenen. Format und Umzug der Rack-Manufaktur: [rack-manufaktur.md](rack-manufaktur.md).

## Komponenten selbst anlegen
- Einfache Teile nach Maß erzeugt Vision selbst, zum Beispiel eine Rackblende mit Höheneinheiten, Steckern und Texten.
- Kompliziertere Teile werden in einem CAD konstruiert (SolidCraft, Fusion) und als 3D-Datei importiert.
- Eigene Komponenten liegen zuerst nur lokal und im Plan, später in StageCraft oder der Library.
- Vorschlag zu den Formaten: zuerst glTF, STEP später.

## Baugruppen
- Vorschlag: Eine Baugruppe hat eigene Verbindungspunkte (die freien ihrer Teile) und rastet wie ein einzelnes Teil ein.
- In der Materialliste zählen weiter ihre Komponenten.
- Ändert sich die Vorlage, bleiben gesetzte Baugruppen, wie sie sind, und werden per Knopf aktualisiert.
- Eine **Gruppe** ist etwas anderes: Sie hält Teile nur im Plan zusammen und wird nicht wiederverwendet.
- Gesperrtes lässt sich weder verschieben noch drehen oder löschen.

## Venue und Räume
- `Plan.room` ist die Gesamtfläche, `Plan.rooms` sind die Räume darin (`src/core/rooms.ts`): Name, Maße, Lage, Höhe des Bodens.
- Was in welchem Raum steht, ergibt sich aus der Lage und wird nicht gespeichert. Es zählt die Mitte, Baugruppen, Gruppen und Racks
  bleiben zusammen. Alles andere steht „Ohne Raum“ auf der Gesamtfläche.
- Links unter „Venue“ oder per Doppelklick auf den Boden öffnet sich ein Raum. Bild, Material und Lasten zeigen dann nur ihn, Neues
  landet darin. „Schließen“ führt zurück zur ganzen Venue.
- Wer die Lage eines Raums ändert, nimmt den Inhalt mit. Beim Entfernen bleibt der Inhalt stehen. Die Gesamtfläche wächst mit.
- Pläne ohne Räume verhalten sich wie bisher.

## Locations
![Projekt mit dem Saal aus der Location „Stadthalle“, das Foyer lässt sich links noch einsetzen](bilder/locations.png)

Eine Location ist ein eigener Plan neben den Projekten (`Plan.venue`, Ordner `Locations`). Viele Projekte verschiedener Kunden nutzen dieselbe.
- **Anlegen:** „Location anlegen“ auf der Startseite, oder im Projekt unter „Venue“ „Als Location speichern“. Das nimmt alle Räume, die noch zu keiner Location gehören.
- **Nutzen:** „Projekt hier planen“ in der Location beginnt ein Design mit allen Räumen. Im Projekt steht sie unter „Venue“, einzelne Räume oder alle in ihrer Lage zueinander.
- **Mit kommt**, was zur Venue gehört: Räume, Maße, 3D-Modelle, Flugpunkte und Traversen der Venue. Geplantes und was außerhalb aller Räume steht, bleibt zurück.
  Ohne angelegte Räume ist die Gesamtfläche der Raum.
- **Neuer Stand:** Das Projekt hat eine eigene Kopie. Ändert sich die Location, bietet die Liste „neuer Stand“ an, Geplantes und die Lage im Plan bleiben.
- **Zurück:** „In „…“ speichern“ am offenen Raum schreibt Maße, 3D-Modell, Flugpunkte und Traversen in die Location. Liegt dort inzwischen ein anderer Stand, wird nichts gespeichert.
- Im Plan steht der Verweis in `Room.source.ref` als `lokal:<Location>/<Raum>`, die Fassung `rev` ist eine Prüfsumme des Inhalts (`src/core/location.ts`).
- In StageCraft liegen die Daten bei der Location dort, der Ordner spielt keine Rolle ([stagecraft.md](stagecraft.md)).

## Was die Venue mitbringt
![Halle aus einer OBJ-Datei, eine Traverse hängt an zwei Flugpunkten der Venue](bilder/venue-halle.png)

- **3D-Modell:** „Raum aus 3D-Modell“ unter „Venue“ liest GLB oder OBJ (Y nach oben, bis 8 MB als GLB, ohne Draco und KTX2). Der Raum
  bekommt die Maße des Modells. Stimmt die Größe nicht, hilft „Einheit der Datei“. Aus OBJ kommt nur die Form, keine Farbe.
- Im Plan scheint das Modell durch, „Wände undurchsichtig“ zeigt es fest. Die Live-Ansicht zeigt es noch nicht, und Teile rasten nicht daran ein.
- Das Modell liegt in der Plandatei (`Room.shell`, `Plan.files`) und verlässt das Gerät nicht.
- **Flugpunkte:** „Flugpunkt setzen“ hängt einen an die Decke. Kettenzug, Schlinge und Schäkel rasten daran ein. Die Traglast trägt man ein,
  ohne Angabe bleibt sie offen und gilt nie als in Ordnung. Der Wert ersetzt keinen Nachweis der Venue.
- **Traversen der Venue:** setzen wie sonst, dann „Gehört zur Venue“ ankreuzen.
- All das trägt das Zeichen `house` am Objekt (`src/core/house.ts`): Es rastet und rechnet mit, fehlt aber in Material, Gewicht und Stückliste.
- Im Projekt von StageCraft kommen Maße, Modell und Flugpunkte auch aus der Location und lassen sich dort speichern: [stagecraft.md](stagecraft.md).

## Geprüfte CAD-Projekte (31.12.2026)
- [CADCraft](https://github.com/storytold/cadcraft) (ArtCraft): 2D-Zeichnen in der Art von AutoCAD, 3D fast noch
  nicht vorhanden. Passt nicht.
- [SolidCraft](https://github.com/tangency-labs/solidcraft) (Tangency Labs, nicht ArtCraft): parametrische Teile wie
  in Fusion, eigener Geometriekern in Rust, läuft auch im Browser, MIT oder Apache-2.0. Seit Oktober 2026, ändert sich
  sehr schnell. **Nicht als Basis**, weil Einrasten, Library, Materialliste, Licht und Venue-Räume dort neu gebaut
  werden müssten.
- Möglich für später: SolidCraft als Editor für einzelne Teile einbetten (`?embed=editor`,
  [Browser-API](https://github.com/tangency-labs/solidcraft/blob/main/docs/browser-api.md)). Laut deren Doku, nicht
  getestet.

## In StageCraft (31.12.2026)

So hängt Vision zusammen, wenn es in StageCraft eingebaut ist:

| In Vision | In StageCraft |
|---|---|
| Raum (3D-Plan) | eigenes Vision-Projekt, liegt in der Location, oder wird als Datei geladen |
| Komponente, auch selbst angelegte | Artikel im Equipment; ist der Artikel mit der Library verknüpft, kommt das Modell direkt von dort |
| Baugruppe | Set im Bestand mit seinen Mengen |
| Design | Vision-Projekt, liegt im Projekt und wird aus ihm gestartet |

1. Aus einem Projekt heraus ein Vision-Projekt starten: Kunde ist vorausgewählt, das Material des Projekts ist geladen.
2. Der Editor öffnet im Vollbild, Änderungen werden gespeichert.
3. Weicht das Material danach vom Equipment im Projekt ab, gibt es im Projekt den Knopf „Bestand aktualisieren“. Er
   fragt, ob der Preis gleich bleiben oder angepasst werden soll. Ohne diesen Schritt ändert sich nichts am Preis (#31).

## Ablageordner im Einzelbetrieb

Der gewählte Ordner bildet dieselbe Ordnung ab wie StageCraft. Aufbau: [speichern.md](speichern.md). Pläne von früher direkt im Ordner werden
weiter gefunden.

```
<gewählter Ordner>/
  Projekte/      Designs
  Komponenten/   Sonderequipment, selbst angelegt
  Baugruppen/    Racks, Traversenkonstrukte, Bühnen (in StageCraft: Sets)
  Locations/     Räume mit Flugpunkten, für alle Projekte und Kunden (in StageCraft: Räume an der Location)
```

## Set am Artikel bearbeiten (StageCraft)

Am Set im Equipment lässt sich Vision direkt öffnen, die Artikel des Sets sind vorausgewählt. Beim Speichern wird das
Set aktualisiert, mit Rückfrage oder automatisch (einstellbar, #13). Zur Wahl steht: Preis neu berechnen, oder Preis
halten und nur das Material anpassen.

Gebaut ist das mit Rückfrage, Bedienung: [stagecraft.md](stagecraft.md).

Alles davon geht auch ganz ohne StageCraft mit einem lokalen Ordner. Weil die Rack-Manufaktur in Vision aufgeht,
müssen sich auch deren vorhandene Rack-Projektordner unverändert laden lassen (#21, #46).

## Zwei Zugänge (31.12.2026)

- **Über die allgemeine Vision-Seite:** ohne Anmeldung, mit lokalem Ordner.
- **Aus dem eigenen StageCraft:** Vision als Plugin betrachten, unter einer eigenen Adresse
  (`vision.<eigene-domain>`), mit Anmeldung am eigenen StageCraft wie bei anderen Plugins.

Das ersetzt den früheren Vorschlag „kein StageCraft-Plugin“. Der Nachteil bleibt: Ein Plugin ist ein eigener Dienst,
den man einrichten und aktuell halten muss. Der Editor steht als Reiter am Projekt und als
Bereich am Artikel, „Vollbild“ öffnet ihn groß.

## Sets als wiederverwendbare Bausteine (31.12.2026)

1. Eine in Vision gebaute Baugruppe, zum Beispiel eine Bühne, liegt in StageCraft als Set.
2. Öffnet man das Set, erscheint es in Vision. Nach Änderungen fragt Vision auch nach der Bestandsänderung im Set.
3. Der neue Stand wird in StageCraft gespeichert. Vorschlag: wählbar, ob er das Set ersetzt oder als neues Set
   angelegt wird.
4. In einem neuen Design lädt man das Set (die Bühne) und baut von dort weiter.

## Führend ist StageCraft (31.12.2026)

- Aus StageCraft geöffnet (Plugin, eigene Adresse `vision.<eigene-domain>`): Vision liest und speichert direkt in
  StageCraft. Sets, Mengen und Preise gibt es nur dort.
- Ohne StageCraft (allgemeine Vision-Seite): Vision arbeitet mit dem lokalen Ordner.
- Dazwischen gibt es bewussten Import und Export, keinen laufenden Sync. StageCraft greift nicht auf den Ordner zu.

## Anordnen (`src/core/arrange.ts`, `src/core/twin.ts`)
- Spiegelsymmetrisch, Reihe, Linie (Gurt, Rohr, Pfad) und Kreis, Bedienung in [bedienung.md](bedienung.md). `arrange.ts` rechnet die Plätze, `grips.ts` die Griffe und Maße im Bild, `twin.ts` hält die Exemplare gleich.
- Alle Exemplare werden gemeinsam bearbeitet: verschieben, verstellen, ansetzen, löschen, Farbe. Welches man anfasst, ist egal.
- **Einzeln bearbeiten** löst ein Exemplar heraus, **Anordnung lösen** alle. Die Teile bleiben stehen. Ein Exemplar ganz löschen entfernt nur dieses.
- Bewegt man alle zusammen, wandern Spiegelebene, Achse, Pfad, Linie, Kreis und Oval mit. Ein Teil gehört höchstens zu einer Anordnung.
- Echte Teile lassen sich nicht umstülpen. Vision dreht sie so, dass ihre Anschlüsse spiegelbildlich liegen, ein Knebel kann auf der anderen Seite sitzen.
- Im Plan: `Plan.twins` (Ebene, Abstand, `track` für Linien oder `arc` für Kreise) und `Item.twin` (Verbund, Nummer, Vorbild). `edit()` in `main.ts` ruft nach jeder Änderung `settle` auf.
