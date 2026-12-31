# Verkabelung im Rack

Stand 31.12.2026. Verbindet die Anschlüsse von Geräten und Steckerfeldern innerhalb eines Racks. Die Kabelplanung für die ganze
Veranstaltung ist etwas anderes und steht in #51.

## Bedienung

Im geöffneten Rack rechts „Verkabeln“. Das Bild zeigt das Rack von hinten, jeder Anschluss ist ein Punkt.

- **Verbinden:** Zwei Anschlüsse nacheinander antippen oder vom einen zum anderen ziehen. Links stehen alle Anschlüsse nach Gerät, das
  geht auch ohne Maus. Ist einer gewählt, werden passende grün oder gelb, und links bleiben nur sie stehen.
- **Ansicht wechseln** geht mitten im Verbinden, zum Beispiel von einer Gerätefront nach hinten. Gestrichelte Punkte sitzen
  hinter einem Einbauteil der anderen Seite.
- **Kabel ändern:** Ein Kabel in der Liste oder im Bild antippen. Dann lassen sich Art, Länge und Beschriftung ändern, Entf löscht es.
- **Kabelliste (CSV):** Nummer, beide Enden, Kabel, Länge, Beschriftung und Prüfung.
- **Escape** hebt die Auswahl auf, noch einmal beendet das Verkabeln.

Kabel gehören danach zum Rack: Sie sind in 3D und im Design zu sehen, zählen im Material mit und stehen in der Bauanleitung im
Abschnitt „Verkabeln“.

## Regeln

- **Prüfung:** Steckgesicht samt Stecker oder Buchse, aus der Library. „Passt“ heißt, dass es ein fertiges Kabel gibt. „Prüfen“ heißt, dass
  eine Angabe fehlt, zwei Eingänge oder zwei Ausgänge verbunden sind oder die Signalarten verschieden sind. Strom und Signal
  lassen sich nie verbinden, auch nicht über eine Lötstelle.
- **Lötanschlüsse** an Blenden brauchen ein selbst konfektioniertes Kabel. Was daran darf, bestimmt die Vorderseite des Steckers.
- **Länge:** Abstand der Anschlüsse in Breite, Höhe und Tiefe, dazu 40 cm für Führung und Reserve. Vorgeschlagen wird die nächste
  lieferbare Länge, bei Leitung vom Ring der nächste halbe Meter. Die Rack-Manufaktur zählt die Breite nicht mit, dort kommen
  manchmal kürzere Kabel heraus. Es ist eine Schätzung, kein Aufmaß.
- **Weg in der Zeichnung:** aus dem Anschluss zur näheren Seitenwand, daran entlang und zum Ziel. Er dient der Übersicht.
- **Lage der Punkte:** aus der maßstäblichen Zeichnung des Geräts. Fehlt sie, verteilen sich die Punkte gleichmäßig über die Seite.
- **Nummern** bleiben, wenn andere Kabel gelöscht werden, damit Beschriftungen am Rack weiter stimmen.
- **Belegung** in der Bauanleitung ist die übliche und vor dem Anschließen mit den Unterlagen der Geräte abzugleichen.

## Projekte der Rack-Manufaktur

Kabel kommen mit Nummer, Art, Länge und Beschriftung mit. Früher übernommene Racks mit Kabeln lassen sich noch einmal übernehmen,
solange sie niemand geändert hat. Nicht übernommen werden von Hand gelegte Wege und Kabel an Modulen der SYSBOXX. Ein Hinweis am
Rack nennt die Zahl der Kabel, die fehlen.

## Format

Ein Kabel steht an einem seiner beiden Teile, wie eine feste Verbindung: `Item.wires: { id, nr, own, to, at, cable?, name?, len, label? }`.
`own` ist der eigene Anschluss, `to` das andere Teil, `at` der Anschluss dort. Ohne `cable` wird es selbst konfektioniert, `name` nennt dann die
Leitung. Anschlüsse heißen wie in der Rack-Manufaktur `r:0:3` (Seite, Gruppe, Nummer) an Geräten und `p:4` (Loch) an fertigen
Steckerfeldern, an eigenen Blenden `c:` und die Kennung des Ausschnitts.

Die Daten kommen aus der Library: `io` am Artikel, `views/….json`, `rackmanufaktur/connectors.json` und `rackmanufaktur/wiring.json`.
Regeln: `src/core/wiring.ts`, Oberfläche: `src/app/cabling.ts`.
