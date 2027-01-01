# MVR: Austausch mit Lichtpulten und Planungsprogrammen

Unter „Pläne“, nur für Designs. Rechenweg in `src/core/mvr.ts`, Fenster in `src/app/mvrpanel.ts`, 3D-Modelle in `Viewer.glbs`.

## Sichern
- Lampen und Effektgeräte als `Fixture` mit Lage, Zielpunkt, Farbe, Nummer, Modus und Adresse aus dem [Patch](patch.md). Alles andere als `Truss` oder
  `SceneObject` mit vereinfachtem 3D-Modell (GLB, Farben ohne Bilder).
- **GDTF-Dateien liegen nicht bei**, ihre Nutzung ist noch nicht geklärt (#24). In der Datei steht nur der Name nach dem Muster `Hersteller@Modell.gdtf`,
  das andere Programm ordnet den Typ selbst zu.
- Der Bezugspunkt einer Lampe ist in Vision die Mitte des Rohrs, an dem sie hängt. In GDTF liegt er meist an der Unterseite des Geräts,
  die Höhe kann deshalb um einige Zentimeter abweichen.

## Einlesen
- Übernommen werden nur Lampen, in den offenen Plan. Vision schlägt je Typ die Lampe der Library vor, deren Name passt; geprüft wird im Fenster.
- Lampen, die aus diesem Plan stammen, werden an ihrer UUID erkannt und nur aktualisiert: Lage, Ziel, Nummer, Universum, Adresse. So kommt der Patch vom Pult zurück.
  Fehlt eine Angabe in der Datei, wird sie auch im Plan entfernt. Gesperrte Lampen bleiben unverändert. Gelöscht wird nichts.
- Adressen gehen in beiden Schreibweisen (`514` und `2.2`). Bei mehreren Adressen je Lampe zählt die erste.

Geprüft ist der Weg von Vision nach Vision und mit nachgebauten Dateien, noch nicht mit einem echten Pult.
