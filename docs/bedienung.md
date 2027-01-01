# Bedienung im Plan

## Auswählen
- Ausgewähltes ist blau eingefärbt und kräftig umrandet, Gesperrtes orange. Escape hebt die Auswahl auf, auch aus einem Feld heraus.
- Umschalt wählt dazu, Doppelklick wählt alles Verbundene, Strg A alles. Ein Rechtsklick öffnet das Menü.
- **Gruppe** (G, auflösen mit Umschalt G): Teile werden zusammen ausgewählt, bewegt und kopiert. Gruppen können in Gruppen liegen:
  `item.group` nennt die innerste, `plan.groups` Namen und die Gruppe darüber. Sie gelten nur in diesem Plan.
  Wiederverwendet wird die Baugruppe ([bausteine.md](bausteine.md)).
- **Gruppe öffnen** (Doppelklick, im Bild oder im Baum): Ihre Teile sind einzeln greifbar, alles andere liegt blass dahinter.
  Escape oder ein Doppelklick daneben verlässt sie, bei verschachtelten eine Stufe.
- **Sperren** (S): `item.locked` schützt vor Verschieben, Drehen, Verstellen und Löschen. Ist ein Teil der Auswahl gesperrt,
  bleibt die ganze Auswahl stehen. Beim Löschen bleibt nur das Gesperrte.

## Baum
- Links unter „Aufbau“ steht, woraus der Plan besteht: Spiegelebenen, Gruppen, Baugruppen und lose Teile nach Ebene und Art
  (`src/core/tree.ts`). Klick wählt die ganze Zeile, Umschalt oder Strg wählt dazu, Doppelklick öffnet, F2 benennt um.
- Rechtsklick oder „…“ öffnet dasselbe Menü wie im Bild. Es zeigt nur, was gerade geht, zum Beispiel „Alle dieser Art auswählen“.
- Das Auge blendet aus, nur für diese Sitzung. Bei Spiegelebenen merkt sich das der Plan.
- Ein Klick auf ein Teil in einer geschlossenen Gruppe öffnet diese.

## Spiegelsymmetrisch
- Legt zur Auswahl ein Gegenstück an einer **Spiegelebene** an. Beide Seiten werden gemeinsam bearbeitet ([bausteine.md](bausteine.md)).
  Ist etwas davon ausgewählt, sind beide Seiten und die Ebene zu sehen.
- Ebenen liegen in `plan.planes`, mehrere Gruppen können dieselbe nutzen. Neue Spiegelungen nehmen die zuletzt genutzte Ebene,
  die nicht durch die Auswahl läuft, sonst entsteht eine. „+ Ebene“ legt eine ohne Spiegelung an.
- Anklicken lässt sich eine Ebene am Rand, am Schild oder im Baum. Pfeil verschiebt, Bogen dreht, rechts stehen Lage und Winkel.
  Alles daran Gespiegelte folgt. Werden alle Seiten zusammen verschoben, wandert die Ebene mit.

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

## Bühnenplaner

Podeste auswählen und rechts oder per Rechtsklick „Im Bühnenplaner öffnen“. Die Draufsicht füllt dann die ganze Zeichenfläche, vorn ist unten. Ein einzelnes Podest bringt alle mit, an denen es hängt. Die übrigen Teile des Plans bleiben blass sichtbar.

- **Setzen** (Taste N): Ein Klick setzt ein Podest, es rastet an den Nachbarn ein. Aufziehen belegt eine Fläche.
- **Auswählen:** Ziehen verschiebt, Umschalt wählt dazu, R dreht um 90°, Entf löscht.
- **Ganze Fläche:** Breite und Tiefe eingeben, Vision belegt sie mit dem gewählten Podest und am Rand mit kleineren aus demselben System. Geht das Maß nicht auf, gilt das nächste mögliche. Die bisherigen Podeste dieser Ansicht werden ersetzt.
- Podeste, die ineinander liegen, sind rot umrandet. Gelbe Punkte sind die Füße.

„Bühne“ auf der Startseite beginnt gleich hier. Neue Podeste kommen in dieselbe Gruppe. Schräg stehende lassen sich nur in 3D bearbeiten. „Fertig“ oder Escape führt zurück. Rechnung: `src/core/decks.ts`, Ansicht: `src/app/deckplan.ts`.

## Ersetzen
- „Ersetzen“ (E) tauscht die Auswahl gegen ein anderes Teil an derselben Stelle, wahlweise alle gleichen im Plan (`src/core/swap.ts`).

## Patch
- Der Reiter „Patch“ zeigt alle Lampen als Tabelle über die ganze Fläche ([patch.md](patch.md)).

Code: `src/app/gizmo.ts` (Griffe), `src/app/viewer.ts` (Ziehen), `src/core/build.ts` (Zusammenhalt), `src/core/points.ts` (Punkte), `src/core/measure.ts` (Messen).
