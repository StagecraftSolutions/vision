# Licht und Live-Ansicht

„Live-Ansicht“ oben rechts (Taste L) zeigt die Bühne so, wie die Lampen sie beleuchten: mit Nebel, Schatten, Gobos und Überstrahlung.
Lampen wählt man links in der Liste oder im Bild. Den Ring ziehen oder auf eine Stelle doppelklicken richtet sie aus.

## Im Plan

| Feld | Bedeutung |
|---|---|
| `item.light` | nur abweichende Werte: `dim`, `strobe`, `pan`, `tilt`, `zoom`, `focus`, `iris`, `frost`, `kelvin`, `wheel`, `gobo`, `goboTurn`, `goboSpin`, `gobo2`, `prism`, `prismTurn`, `prismSpin` |
| `item.aim` | Zielpunkt. Ist er gesetzt, gilt er statt `pan` und `tilt` |
| `look` | `haze`, `ambient` (0 bis 100), `exposure` (Blenden), `motion` |
| `part.optics` | was ein Modell kann. Ohne Angabe gilt die Tabelle in `src/core/light.ts`; GDTF füllt das Feld später |

Tilt 0 zeigt vom Haken weg, Pan 0 mit Tilt über 0 nach vorn. `gobo`, `gobo2` und `wheel` sind Plätze im Rad, 0 = offen.

## Herkunft der Werte

- Azor S2 und ARRI L7-C: Lichtstrom, Zoom, Räder und Farbtemperatur von den Herstellerseiten, soweit dort genannt. Was angenommen ist, steht als Kommentar in `light.ts`.
- MAC Aura und die Lampen ohne Modell: angenommen.
- Gobos (`src/app/gobos.ts`) sind eigene Muster, keine Herstellermotive. Farbräder sind übliche Farben.

## Grenzen

- Das Bild ist kein Ersatz für eine Lichtberechnung: Lichtstärken sind gestaucht, damit enge Spots einen Wash nicht völlig überstrahlen.
- Streulicht ist angenähert: Je Lampe wirft der Auftreffpunkt (Podest oder Boden) Licht nach oben zurück, dazu streut der Nebel um die Strahlmitte. Andere Teile werfen dabei keine Schatten.
- Von den Library-Materialien zählen Farbe, Bild, Rauheit, Metall und Durchsicht. Oberflächenreliefs (Normal-Maps) fehlen.
- Ein Blinder strahlt als eine Lampe, nicht als vier.

## Technik

`src/app/live.ts`, ohne weitere Pakete. Ablauf steht am Dateianfang. Die Auflösung passt sich der Grafikkarte an; steht das Bild still,
wird es über 64 Durchgänge schärfer. Nötig ist WebGL 2 mit `EXT_color_buffer_float`.
