# Bedienung im Plan

## Leiste unter der Zeichenfläche
- Je Ansicht stehen dort nur die Werkzeuge, die man gerade braucht, alles Einstellbare liegt in Feldern darüber. Blau hinterlegt heißt eingeschaltet.
  Im Plan: **Einrasten** an oder aus, daneben das **Raster** (mit Achsen und Verbinden), **Messen**, **Anzeige**, **Alles zeigen** und am Rechner **Fliegen** ([fliegen.md](fliegen.md)).
- Auf dem Handy und neben dem Live-Bild bleiben nur die Symbole. Bewegt ein Finger das Bild oder ein Teil, verschwindet die Leiste, bis er loslässt.
- Ein Klick daneben oder Escape schließt ein offenes Feld. Bausteine dafür: `src/app/bar.ts`. Neue Einstellungen gehören in ein Feld, nicht in die Leiste.
- Die Kopfzeile hat auf dem Handy zwei Zeilen: Name mit Speicherstand, Rückgängig und Speichern, darunter die Ansichten und die Live-Ansicht (Lampe).
  Wiederholen, Pläne und Fahrplan liegen hinter „⋮“. Seltenes gehört dorthin (`#more-list` in `index.html`).

## Sperre am Handy
- Am Handy öffnet jeder Plan gesperrt, auch nach dem Neuladen. Drehen, Zoomen, Auswählen, Öffnen und Messen gehen, ein Finger auf einem Teil dreht nur die Ansicht.
  „Entsperren“ in der Leiste erlaubt das Bearbeiten, das offene Schloss sperrt wieder. Neue, leere Pläne beginnen entsperrt, am Rechner gibt es die Sperre nicht.
- Technisch: `guarded` in `src/app/main.ts`. Jede Änderung läuft durch `edit`, `drag` oder `step`, dort wird sie abgewiesen. Neue Wege, den Plan zu ändern, müssen das auch tun.
  Ein loses Rack öffnet gesperrt nur zum Ansehen (`peek`), der Plan bleibt dabei unverändert. Erst „Entsperren“ macht daraus eine Baugruppe.
  Fenster (`dialog`) sind ausgenommen, dort ist jeder Griff gewollt.

## Auswählen
- Ausgewähltes ist blau eingefärbt und kräftig umrandet, Gesperrtes orange. Escape hebt die Auswahl auf, auch aus einem Feld heraus.
- Ein Klick wählt ein Objekt. **Doppelklick oder Doppeltipp öffnet, wozu es gehört, in eigener Ansicht:** Line-Array im Array-Editor, Podest, Geländer und
  Treppe als Bühne von oben, Traversen mit allem, was daran hängt, für sich in 3D, ein Rack von vorn, Gruppen und Baugruppen wie unten.
  Was zu einem Traversenkonstrukt gehört, rechnet `trussOf` (`src/core/build.ts`). Zurück führen Escape, „Zurück zum Plan“ oder ein Doppelklick daneben.
  Gehört ein Teil zu nichts davon, wählt der Doppelklick alles Verbundene.
- Umschalt wählt dazu, Strg A alles. Ein Rechtsklick öffnet das Menü.
- **Gruppe** (G, auflösen mit Umschalt G): Teile werden zusammen ausgewählt, bewegt und kopiert. Gruppen können in Gruppen liegen:
  `item.group` nennt die innerste, `plan.groups` Namen und die Gruppe darüber. Sie gelten nur in diesem Plan.
  Wiederverwendet wird die Baugruppe ([bausteine.md](bausteine.md)).
- **Gruppe öffnen** (Doppelklick, im Bild oder im Baum): Ihre Teile sind einzeln greifbar, alles andere liegt blass dahinter.
  Escape oder ein Doppelklick daneben verlässt sie, bei verschachtelten eine Stufe.
- **Sperren** (S): `item.locked` schützt vor Verschieben, Drehen, Verstellen und Löschen. Ist ein Teil der Auswahl gesperrt,
  bleibt die ganze Auswahl stehen. Beim Löschen bleibt nur das Gesperrte.

## Baum
- Links unter „Aufbau“ steht, woraus der Plan besteht: Ebenen, Achsen und Pfade, Anordnungen, dann Gruppen, Baugruppen und lose
  Teile nach Art (`src/core/tree.ts`). Klick wählt die ganze Zeile, Umschalt oder Strg wählt dazu, Doppelklick öffnet, F2 benennt um.
- Hat der Plan Räume, steht darüber je Raum ein Ordner, was außerhalb steht unter „Ohne Raum“. Wo etwas steht, ergibt sich aus der Lage.
  Klick wählt alles im Raum, Doppelklick öffnet ihn, das Auge blendet seinen Inhalt aus.
- „Anordnungen“ nennt jede Spiegelung, Reihe, Linie und jeden Kreis. Klick wählt alle Exemplare, das Auge blendet sie aus.
- Rechtsklick oder „…“ öffnet dasselbe Menü wie im Bild. Es zeigt nur, was gerade geht, zum Beispiel „Alle dieser Art auswählen“.
- Das Auge blendet aus, nur für diese Sitzung. Bei Ebenen, Achsen und Pfaden merkt sich das der Plan.
- Ein Klick auf ein Teil in einer geschlossenen Gruppe öffnet diese.

## Anordnen
- „Anordnen“ steht rechts an der Auswahl, im Menü der rechten Maustaste, in der Bühne und am Handy in der Leiste. Alle Arten gehen in 3D und
  in allen 2D-Ansichten (`src/app/arrange.ts`), die Exemplare werden gemeinsam bearbeitet ([bausteine.md](bausteine.md)).
- **An einer Ebene spiegeln** legt das Gegenstück an, siehe unten. **Symmetrisch machen** erscheint, wenn die Auswahl aus zwei gleichen
  Seiten besteht, etwa zwei Boxen oder zwei gleichen Gruppen: Die zweite Seite rückt spiegelbildlich zur zuerst gewählten.
- **In einer Reihe**: fester Abstand in jede Richtung.
- **Entlang Gurt oder Rohr**: Im Bild den Gurt antippen. Fluchtende Gurte verbundener Traversen zählen als einer. Klemmen setzen sich auf das
  Rohr. Rechts lässt sich zwischen vorderem und hinterem, oberem und unterem Gurt wechseln. Bewegt sich die Traverse, geht alles daran mit.
- **Entlang eines Pfads**: Punkt für Punkt zeichnen, gerade, mit angesetzten Bögen oder als Kurve, offen oder geschlossen. Enter oder „Fertig“ beendet, der erste Punkt
  schließt, Escape nimmt einen Punkt weg. Von oben bleibt die Höhe der Auswahl, von vorn und der Seite ihre Tiefe.
- **Auf einem Kreis**, **Kreisausschnitt** oder **Oval**: Erst die Mitte antippen, dann den Radius aufziehen, der Durchmesser steht dabei (am Handy erscheint
  der Kreis gleich nach der Mitte und wird am Punkt gezogen). Beginnt mit fünf. „Form“ wechselt dazwischen, auch zum Ovalausschnitt. Auf dem Oval
  sind die Abstände entlang der Linie gleich, Breite, Tiefe, Drehung und Beginn stehen rechts (`Track.oval`). Anzahl, Winkel, Radius, Lage (waagerecht oder stehend) und Mitte
  sind einstellbar, die Mitte auch im Bild oder eine Achse.
- Gibt es schon Ebenen, Achsen oder Pfade, fragt „Anordnen“ beim Spiegeln, Symmetrischmachen, Kreis und Pfad zuerst, welche gelten soll, oder legt neu an.
- Linien verteilen gleichmäßig zwischen zwei Rändern oder mit festem Abstand. Steht dabei etwas über das Ende hinaus, steht das rechts.

## Spiegelsymmetrisch
- „An einer Ebene spiegeln“ legt zur Auswahl ein Gegenstück an einer **Spiegelebene** an. Beide Seiten werden gemeinsam bearbeitet ([bausteine.md](bausteine.md)).
  Ist etwas davon ausgewählt, sind beide Seiten und die Ebene zu sehen.
- Ebenen liegen in `plan.planes`, mehrere Gruppen können dieselbe nutzen. Liegt die gewählte Ebene mitten in der
  Auswahl, wird nicht gespiegelt. „+ Ebene, Achse, Pfad“ legt eine ohne Spiegelung an, zwischen links und rechts oder vorn und hinten.
  „Symmetrie aus der Auswahl“ im selben Menü spiegelt gleich.
- Anklicken lässt sich eine Ebene am Rand, am Schild oder im Baum. Pfeil verschiebt, Bogen dreht, rechts stehen Lage und Winkel.
  In den 2D-Ansichten einer Bühne ist sie eine gestrichelte Linie zum Ziehen.
  Alles daran Gespiegelte folgt. Werden alle Seiten zusammen verschoben, wandert die Ebene mit.

## Achsen
- Eine Achse ist eine Ebene mit `axis: true` in `plan.planes`, `by` ist ihre Richtung. Kreise können darum liegen (`twin.plane`), auch mehrere.
- Stehend, von links nach rechts oder von vorn nach hinten. Neue gehen durch die Mitte der Auswahl, sonst durch den Nullpunkt.
- Pfeile verschieben sie, rechts stehen Name, Richtung und Lage. In den 2D-Ansichten einer Bühne ist sie eine Linie oder, von oben auf
  sie gesehen, ein Fadenkreuz. Kreise und Ovale gehen im Ganzen mit. Wird ein ganzer Kreis verschoben, wandert die Achse mit. Ohne Achse behalten sie ihre Mitte.

## Pfade
- Ein Pfad ist ein eigenes Element in `plan.paths` mit Namen und Punkten in mm, gerade oder rund, offen oder geschlossen. Er hängt an keinem
  Teil, daher kann auch ein Kabelweg später einen nutzen. Verlauf und Länge rechnen `outline` und `lengthOf` in `src/core/arrange.ts`.
- „Pfad zeichnen“ im Menü „+ Ebene, Achse, Pfad“ oder „Anordnen“, „Entlang eines Pfads“ legt einen an. Rechts stehen Länge und Punkte.
- Jedes Stück ist gerade oder ein Bogen, der ohne Knick am letzten ansetzt. „Kurve“ gilt für den ganzen Pfad. Länge und Radius stehen beim Zeichnen dabei.
  Im Plan hält `mids` je Strecke einen Punkt auf dem Bogen, null ist gerade.
- „Kreis zeichnen“ legt einen Kreis von der Mitte aus an (zwei Punkte, zwei halbe Bögen, `ringOf` erkennt ihn).
- „Gurt oder Rohr als Pfad“ macht jeden Gurt einer Traverse und jedes Rohr zum Pfad. Er geht mit dem Teil mit (`rail`) und bleibt stehen, wenn
  es gelöscht wird. Solange er am Teil hängt, lässt er sich nicht einzeln ziehen.
- Mehrere Anordnungen können an einem Pfad stehen (`track.path`). Ändert oder verschiebt man ihn, folgen alle. Wird eine ganz verschoben, geht
  der Pfad mit allem daran mit. Ohne Pfad behalten sie ihren Verlauf.

## Griffe und Maße im Bild (`src/core/grips.ts`)
- Zur ausgewählten Anordnung und zum ausgewählten Pfad stehen weiße Punkte und Maße im Bild, in 3D, in jeder 2D-Ansicht und beim Bearbeiten der Bühne.
- Kreis: Mitte und Radius, mit Durchmesser. Kreisausschnitt: dazu der Winkel. Oval: Mitte, Breite und Tiefe. Reihe: Länge und damit Abstand.
  Pfad: jeder Punkt und jeder Bogen, mit Länge und Radius je Stück.
- Alle Exemplare folgen beim Ziehen. Gerastet wird auf 5 cm und 5°, Alt schaltet das ab. Gesperrte Pläne und Teile bleiben stehen.

## Bewegen
- Griffe an der Auswahl: Pfeil = eine Achse, Fläche = eine Ebene, Bogen = drehen (15°, mit Umschalt 1°). Rot links/rechts,
  grün Höhe, blau vorn/hinten. „Achsen: Teil“ richtet sie bei einem einzelnen Teil nach ihm aus.
- Zieht man das Teil selbst, bewegt es sich in 3D waagerecht, sonst in der Bildebene. Netz, Lot zum Boden und die Zeile oben
  zeigen Ebene, Höhe und Weg. X, Y oder Z beim Ziehen beschränken auf eine Achse, Escape bricht ab.
- **Einrasten in 3D:** Es zählt, was im Bild übereinander liegt. Liegen mehrere Ziele hintereinander, gewinnt das nächste zur
  gezogenen Lage. Mit Griff oder Achstaste rastet nur, was auf der Achse oder in der Ebene liegt. Das Ziel wird grün umrandet.
- **Von Punkt zu Punkt** (P): erst einen Punkt am ausgewählten Teil anklicken, dann den Zielpunkt. Verbindungspunkte sind orange,
  Ecken, Mitten und Rohrenden hell; auf Rohren geht jede Stelle im Raster. Es wird nur verschoben, nicht gedreht.
- Pfeiltasten schieben 10 mm (Umschalt 100), Bild auf/ab die Höhe, R dreht passend zur Ansicht.

## Messen
- „Messen“ (M) misst von Punkt zu Punkt: **Frei** (kürzester Abstand, dazu Neigung), **Lotrecht** (nur die Höhe), **Waagerecht**
  (nur im Grundriss) und **Winkel** (erster Schenkel, Scheitel, zweiter Schenkel). Punkte rasten an Verbindungspunkten, Ecken, Mitten
  und Rohren ein, sonst zählt die Stelle auf der Oberfläche oder dem Boden.
- Die Maße bleiben beim Wechsel der Ansicht stehen, bis „Fertig“ oder Escape. Sie werden nicht im Plan gespeichert.

## Bühne

Eine Bühne hat eigene Ansichten in 2D, sie füllen die ganze Zeichenfläche. „3D“ zeigt dieselbe Bühne räumlich zum Überprüfen, die Auswahl bleibt beim Wechsel erhalten. Eine Bühne von der Startseite oder aus den Baugruppen öffnet von oben.

- **Oben, Setzen** (Taste N): Ein Klick setzt ein Podest, es rastet an den Nachbarn ein. Aufziehen belegt eine Fläche. Vorn ist unten.
- **Oben, Auswählen:** Ziehen verschiebt, Umschalt wählt dazu, R dreht um 90°, Entf löscht. Gelbe Punkte sind die Füße. Podeste, die ineinander liegen, sind rot umrandet.
- **Vorn, Seite, Hinten:** Boden, Füße und jede Höhe mit Maß. Ziehen nach oben oder unten ändert die Höhe der Auswahl in 10-cm-Schritten, seitlich rastet es ein. Setzen geht nur von oben.
- **Höhe:** gilt für die Auswahl, ohne Auswahl für die ganze Bühne samt Geländer, beim Setzen für die nächsten Podeste. So entstehen Stufen.
- **Ganze Fläche:** Breite und Tiefe eingeben, Vision belegt sie mit dem gewählten Podest und am Rand mit kleineren aus demselben System. Geht das Maß nicht auf, gilt das nächste mögliche. Die bisherigen Podeste werden ersetzt.

Im Design führen „Als Bühne bearbeiten“ rechts oder ein Rechtsklick dorthin, mit den ausgewählten Podesten. Ein einzelnes bringt alle mit, an denen es hängt. Alles andere bleibt dann blass sichtbar, „Fertig“ führt zurück. In einer Baugruppe lassen sich auch Geländer und Treppen verschieben. Schräg stehende Podeste gehen nur in 3D. Rechnung: `src/core/decks.ts`, Ansicht: `src/app/deckplan.ts`.

## Ersetzen
- „Ersetzen“ (E) tauscht die Auswahl gegen ein anderes Teil an derselben Stelle, wahlweise alle gleichen im Plan (`src/core/swap.ts`).

## Pläne
- Der Reiter „Pläne“ füllt die ganze Fläche. „Dokumente“ macht Bühnenbaupläne, Ansichten, Patchpläne und Line-Array-Blätter als PDF ([plaene.md](plaene.md)), „Patch“ zeigt ein Gerät pro Zeile ([patch.md](patch.md)).
- Gespeicherte Pläne und Beispiele stehen in der Kopfzeile unter „Dateien“.

Code: `src/app/gizmo.ts` (Griffe), `src/app/viewer.ts` (Ziehen), `src/core/build.ts` (Zusammenhalt), `src/core/points.ts` (Punkte), `src/core/measure.ts` (Messen).
