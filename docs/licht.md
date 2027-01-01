# Licht und Live-Ansicht

„Live-Ansicht“ oben rechts (Taste L) zeigt die Bühne so, wie die Lampen sie beleuchten: mit Nebel, Schatten, Gobos und Überstrahlung.
Lampen wählt man links in der Liste oder im Bild. Den Ring ziehen oder auf eine Stelle doppelklicken richtet sie aus.

## Im Plan

| Feld | Bedeutung |
|---|---|
| `item.light` | nur abweichende Werte: `dim`, `strobe`, `pan`, `tilt`, `zoom`, `focus`, `iris`, `frost`, `kelvin`, `wheel`, `gobo`, `goboTurn`, `goboSpin`, `gobo2`, `prism`, `prismTurn`, `prismSpin`, `doorUp`, `doorDown`, `doorLeft`, `doorRight`, `doorTurn` |
| `item.aim` | Zielpunkt. Ist er gesetzt, gilt er statt `pan` und `tilt` |
| `look` | `haze`, `ambient` (0 bis 100), `exposure` (Blenden), `motion` |
| `part.optics` | was ein Modell kann. Ohne Angabe gilt die Tabelle in `src/core/light.ts`; für Library-Lampen aus dem Artikel gelesen |

Tilt 0 zeigt vom Haken weg, Pan 0 mit Tilt über 0 nach vorn. `gobo`, `gobo2` und `wheel` sind Plätze im Rad, 0 = offen.

## Torblenden

- Öffnung je Flügel: 0° ist zu, 90° steht parallel zum Strahl, ohne Angabe 135° (offen). `doorTurn` dreht den Rahmen. Links und rechts gelten in Lichtrichtung.
- Das Licht kommt gerechnet aus einem Punkt hinter der Linse, der mit dem Zoom wandert. Jeder Flügel schneidet dort ab, wo seine Spitze oder sein Scharnier im Weg steht. Kleiner Zoom: Die Flügel wirken später.
- Dieselbe Rechnung (`cut` in `src/core/light.ts`) gilt für Lichtkegel im Plan, Live-Ansicht und den angezeigten Abstrahlwinkel. Die weiche Kante ist angenähert.
- Lampen aus der Library bringen `beam` und Gelenke mit (Library `docs/scheinwerfer.md`). Ein Test prüft, dass die Flügel im Modell dort stehen, wo gerechnet wird.
- Glühlicht wird beim Dimmen wärmer. Mit bekannter Farbtemperatur erscheint es so, wie eine auf 4.500 K eingestellte Kamera es sieht.

## Herkunft der Werte

- ARRI 650 Plus: Maße, Gewicht, Linse, Zoom und Lichtstrom von ARRI (Library `docs/scheinwerfer.md`), Länge der Torblenden angenommen.
- Alle anderen Lampen aus der Library: Felder `beam`, `optics` und `motion` des Artikels, Quellen stehen dort (Library `docs/licht.md`). Farbräder zeigen die Farben des Geräts.
- ARRI L7-C und die Lampen „Modell offen“: vereinfachte Formen mit teils angenommenen Werten, siehe `light.ts`.
- Gobos (`src/app/gobos.ts`) sind eigene Muster, keine Herstellermotive. Ihre Anzahl je Rad folgt dem Gerät.
- Geräte aus [GDTF-Dateien](gdtf.md) bringen Modell, Lichtdaten, Farben und Gobos selbst mit.

## Grenzen

- Das Bild ist kein Ersatz für eine Lichtberechnung: Lichtstärken sind gestaucht, damit enge Spots einen Wash nicht völlig überstrahlen.
- Streulicht ist angenähert: Je Lampe wirft der Auftreffpunkt (Podest oder Boden) Licht nach oben zurück, dazu streut der Nebel um die Strahlmitte. Andere Teile werfen dabei keine Schatten.
- Von den Library-Materialien zählen Farbe, Bild, Rauheit, Metall und Durchsicht. Oberflächenreliefs (Normal-Maps) fehlen.
- Einzeln steuerbare Pixel (ZENIT W600 SMD, PIX Strobe, MAC Aura) leuchten gemeinsam.
- Lampen ohne Farbmischung zeigen ihr eigenes Weiß, gesehen von einer auf 4.500 K eingestellten Kamera. Über 7.500 K zählt dabei als 7.500 K. Farbmischende Lampen gelten bei Weiß als neutral.

## Technik

`src/app/live.ts`, ohne weitere Pakete. Ablauf steht am Dateianfang. Die Auflösung passt sich der Grafikkarte an; steht das Bild still,
wird es über 64 Durchgänge schärfer. Nötig ist WebGL 2 mit `EXT_color_buffer_float`.

## Live-Bild neben dem Plan
- „Live-Bild“ in der Leiste unten teilt die Fläche: links der Plan, rechts die beleuchtete Bühne. „Eigenes Fenster“ legt das Bild auf einen zweiten Bildschirm.
- Es folgt jeder Änderung und der Auswahl. Lampen im Live-Bild anklicken oder ihren Zielpunkt ziehen wirkt auf den Plan. Jede Seite hat ihre eigene Kamera.
- Auf dem Handy gibt es das nicht, dort ersetzt die Live-Ansicht den Plan vollflächig.
- Code: `src/app/link.ts` (Editor), `src/app/mirror.ts` (Bild, `?livebild=`). Beide reden im selben Browser über einen `BroadcastChannel`, nichts geht ins Netz.
