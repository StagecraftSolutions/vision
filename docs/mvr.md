# MVR: Austausch mit Lichtpulten und Planungsprogrammen

Unter „Dateien“, nur für Designs. MVR (DIN SPEC 15801) überträgt Lampen samt [Gerätedaten (GDTF)](gdtf.md), Nummern, Adressen und 3D-Modelle.

## Sichern
- Lampen und Effektgeräte als `Fixture` mit Lage, Zielpunkt oder Kopfstellung, Farbe, Nummer, Modus und allen Adressbereichen aus dem [Patch](patch.md).
  Alles andere als `Truss` oder `SceneObject` mit vereinfachtem 3D-Modell (GLB, Farben ohne Bilder), Gruppen als `GroupObject`.
- Zu jeder Lampe liegt ihre GDTF-Datei bei: die eingelesene im Original, für Lampen der Library eine eigene.
- Was Vision aus einer fremden Datei nicht selbst braucht (Ebenen, Klassen, Zusatzfelder, `UserData`, `AUXData`, Gobo- und Projektionsdateien), steht beim Sichern wieder drin.
- Der Bezugspunkt einer Lampe ist in Vision die Mitte des Rohrs, in MVR die Grundplatte. Die Klemme dazwischen ist eingerechnet.

## Einlesen
- **Lampen:** Liegt eine brauchbare GDTF-Datei bei, ist sie vorausgewählt, sonst schlägt Vision je Typ die Lampe der Library vor, deren Name passt.
  Aus Vision stammende Lampen der Library werden wiedererkannt.
- **Objekte** wie Traversen, Bühne und Halle kommen als 3D-Modell (3DS und GLB, auch über `Symbol`): einzeln, je Ebene zusammengefasst oder gar nicht.
  Ab 300 verschiedenen Modellen ist „je Ebene“ vorausgewählt. Sie haben kein Gewicht, keine Traglast und keine Verbindungspunkte.
- Was aus diesem Plan stammt, wird an seiner UUID erkannt und nur aktualisiert: Lage, Ziel, Nummer, Modus, Adressen. So kommt der Patch vom Pult zurück.
  Fehlt eine Angabe in der Datei, wird sie auch im Plan entfernt. Gesperrte Lampen bleiben unverändert. Gelöscht wird nichts.
- Adressen gehen in beiden Schreibweisen (`514` und `2.2`).

## MVR im Netzwerk (MVR-xchange)

![Gruppe im Netz mit angebotenen Ständen](bilder/mvr-netzwerk.png)

- „MVR im Netzwerk“ tauscht Stände direkt mit Programmen, die MVR-xchange können. Alle in einer Gruppe sehen, wer was anbietet. Geholt und eingelesen wird erst auf Knopfdruck, gesendet nur mit „Plan anbieten“.
- Nötig ist der [Vision-Vermittler](../bridge/README.md), ein Programm für macOS, Windows und Linux, derselbe wie für den [DMX-Eingang](dmx.md). Er findet Gruppen im lokalen Netz (mDNS und TCP) oder verbindet sich mit einem Dienst über `ws://` oder `wss://`.
- Die letzten fünf eigenen Stände bleiben abrufbar, solange der Vermittler läuft. Schlägt eine Station einen Wechsel der Gruppe vor, fragt Vision erst.
- Vision ist selbst kein Dienst für den WebSocket-Modus.

## Technik
Lesen und Schreiben `src/core/mvr.ts`, Objekte `scene.ts`, Fenster `src/app/mvrpanel.ts` und `xchange.ts`, Paket `export.ts`, Netz `bridge/xchange.mjs`.

Geprüft: Vision nach Vision, freie Testdateien anderer Programme, der Leser `pymvr`, der Austausch zwischen zwei Stationen auf einem Rechner. Noch nicht mit einem echten Pult.
