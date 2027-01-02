# Line-Array

Ein Line-Array ist eine Systemgruppe mit eigener Ansicht: Flugrahmen und die Elemente darunter. Man öffnet sie aus dem Raum, stellt sie ein und kehrt an dieselbe Stelle zurück.

- Öffnen: Doppelklick auf Rahmen oder Element, Rechtsklick oder rechts „Line-Array bearbeiten“.
- „Übernehmen und zurück“ oder Escape schließt. Jede Änderung liegt sofort im Plan, Rückgängig und gespiegelte Exemplare gehen mit. „Verwerfen“ stellt Loch und Winkel vom Öffnen wieder her.
- Aufbau im Code: `src/core/array.ts` (Mechanik und Anleitung), `src/core/sound.ts` (Schall), `src/app/arrayview.ts` (Ansicht), `src/app/soundcone.ts` (Kegel im Raum).

## Mechanik

- Loch 1 ist vorn, wie im Handbuch. Der silberne Lastbügel sitzt im gewählten Loch und pendelt um seinen Bolzen: Drehpunkt ist das Loch, der Haken bleibt am Ort.
- Je Übergang ein Winkel in den Rasten des Teils (DRK-208: 0 bis 4°, VIO L208 und d&b KSL: 0 bis 10°; zwischen Z5721 und erstem KSL immer 0°). Daneben steht die Neigung gegenüber der Waagerechten, negativ zeigt nach unten.
- Hängt der Rahmen an keinem Haken, lässt sich seine Neigung direkt eingeben. An zwei Kettenzügen auch: Der vordere Punkt bleibt stehen, der hintere Zug
  fährt nach und seine Aufhängung rutscht auf dem Rohr mit (`tiltTwo` in `array.ts`). Geht das nicht, steht da warum.
- Traglast nach Loch aus der Library (`loads.curve.by: "joint"`). An zwei Motoren zeigt die Ansicht die Lasten in Loch 1 und im letzten Loch, dort gilt der Eintrag mit `held` 2 (DRK-208: 260 kg).
- Geprüft am Rechenbeispiel im Handbuch VIO L208 Rev. 1.1, S. 46 (8 Elemente, Loch 23): Rahmen 14,0° statt 14,6°, Lasten auf 2 kg genau.

Nicht gerechnet: Richtung des Lastadapters (FRONT/REAR), Wind, dynamische Lasten, Kabel. Der Schwerpunkt liegt angenommen in der Gehäusemitte.

## Abstrahlung

Quelle sind nur Datenblattwerte, Feld `sound` am Artikel der Library. GLL-Dateien werden nicht gelesen.

- Jedes Element ist eine gleichphasige Linie. Alle Linien werden mit Phase addiert, dazu Luftdämpfung nach ISO 9613-1 (20 °C, 50 %).
- Dämpfung nach hinten ist angenommen: 0 dB bei 100 Hz bis 25 dB ab 1 kHz.
- Farben: 3 dB je Stufe, hell ist laut. 0 dB ist der lauteste Platz im Publikum, je Band für sich.
- „Schnitt durch den Raum“ zeigt ein Band über Entfernung und Höhe, „Frequenz über Entfernung“ alle Terzen auf Ohrhöhe.
- Publikum (von, bis, Ohrhöhe) steht als `listen` im Plan. Ohne Angabe: ab 1 m vor der Bühne bis zum Ende des Raums, mindestens bis 30 m.
- „Richtwert Spitzenpegel“ rechnet mit dem Höchstwert laut Datenblatt, gemittelt von 1 bis 4 kHz.
- „Abstrahlwinkel“ in der Leiste zeigt die Öffnungswinkel im 3D-Raum, bei Auswahl nur die der gewählten Lautsprecher.

Nicht enthalten: Reflexionen, Abschattung, Subwoofer, Entzerrung und Presets, echte Richtdaten. Für den Aufbau gilt das Programm des Herstellers, `specs.planner` am Flugrahmen: dBTechnologies Composer oder d&b ArrayCalc.

## Boden im Publikum
- `plan.listen.floor` ist eine Liste aus Entfernung und Höhe in Metern, gemessen ab dem Array. Dazwischen steigt der Boden gleichmäßig (`src/core/floor.ts`). Ohne Angabe ist er eben.
- Die Ohrhöhe folgt dem Boden. Achsentreffer, Karten, Pegel und Aufbauanleitung rechnen mit der Schräge.
- „Aus 3D-Modell lesen“ schneidet das Raummodell (GLB oder OBJ, auch ein Scan) in der Achse des Arrays, folgt von dort der Bodenfläche und vereinfacht sie auf wenige Punkte. Decken, Wände und Tische darüber zählen nicht. Löcher und Stufen bitte mit dem Raum vergleichen. Geprüft nur mit einem nachgebauten Modell, nicht mit einem echten Scan.
- Gerechnet wird nur der Schnitt in der Mitte, eine seitliche Neigung fehlt.

## Aufbauanleitung

Sie entsteht aus der Einstellung: Teile, Loch, Winkel, Schalterstellungen, Zeichnung und Ablauf in Blöcken zu vier Elementen. Druck oder PDF über den Browser. Sie ist eine Planungshilfe und kein Nachweis der Standsicherheit.

## Weitere Systeme

Die Ansicht hängt nicht am Produkt. Nötig sind in der Library: Flugrahmen mit gerasterter Schiene (`motion` mit `step` und `label`) und einem `hang` daran, Elemente mit Verbindung `rig-…` und gerastertem Winkel, dazu `sound`. Ohne `sound` fehlt nur die Abstrahlung.

Vorhanden sind dBTechnologies VIO L208 mit DRK-208 und d&b KSL8/KSL12 mit Z5721. Beim KSL sind alle Winkel nur bis 10 Tops frei, darüber muss ArrayCalc prüfen. Vision prüft diese Grenze nicht, es vergleicht nur das Gewicht mit 1440 kg.

## Zug oder Kompression

Gibt es in der Library zum System einen Kompressionsrahmen (`specs.pressKg`, bisher d&b Z5724 für KSL), lässt sich unter „Aufbau“ zwischen Zug und Kompression umschalten.

- Kompression setzt den Rahmen unter das unterste Element und zeichnet die Kette von der Lochschiene zu seinem Schäkel, in 3D, in der Seitenansicht und im Dokument. „Element dazu“ und „Unterstes weg“ nehmen ihn mit.
- Das Set zählt mit 41 kg zu Gewicht und Neigung, gerechnet in der Mitte des Rahmens. Kette und Hebelzug hängen in Wirklichkeit weiter hinten.
- Die Winkel bleiben dieselben. Die Aufbauanleitung wechselt: gerade zusammenbauen, spannen, sichern, beim Abbau zuerst entspannen.
- Nicht gerechnet: nötige Kompressionskraft, Lage des Kettenglieds und welche Elemente vorher auf Zug gesteckt werden müssen. Das sagt ArrayCalc. Die Grenze von 1000 kg steht nur als Hinweis da.
