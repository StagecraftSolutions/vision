# Lasten

Vision summiert auf, was an jedem Teil hängt oder auf ihm steht, und vergleicht es mit der Traglast aus der Library.
**Das ersetzt keinen Standsicherheitsnachweis.** Gerechnet ist nur die ruhende Last: kein Anfahren, kein Wind, kein Kippen.

## Was angezeigt wird
- Bei der Auswahl: Last, Traglast, Auslastung und was offen ist. Ohne Auswahl steht rechts die Übersicht „Lasten“. Überlast ist immer zu sehen.
- **Überlastet:** mehr als die Herstellerangabe, auch wenn noch Gewichte fehlen.
- **Nicht beurteilbar:** Es fehlt ein Gewicht oder die Traglast, oder die Verteilung ist nicht gerechnet. Das gilt nie als in Ordnung.
- **Unter der Herstellerangabe:** alle Angaben sind da und werden eingehalten. Mehr sagt das nicht.

## Rechenweg (`src/core/load.ts`)
- Traversen mit ihren Aussteifungen sind ein Körper, ebenso Podeste mit Geländer.
- Haken: Das obere Teil trägt. Klammer am Rohr: Das Rohr trägt, außer bei Gabelliften und bei Schlingen, die selbst am Haken hängen.
- Steckverbindungen (Stativrohr, Zapfen, Gewinde, Flugpunkte am Array): Es trägt die Seite, die selbst am Boden steht oder schon gehalten wird.
- **Zwei Haltepunkte:** Aufteilung nach dem Schwerpunkt. Liegt er außerhalb, wird darauf hingewiesen.
- **Drei und mehr:** gleichmäßig angesetzt und als offen gemeldet, die echte Verteilung hängt von der Steifigkeit ab (#53).
- Der Schwerpunkt jedes Teils liegt vereinfacht in seiner Mitte.
- Traversen selbst werden nicht geprüft, ihre Traglast hängt von der Spannweite ab (#54).

## Daten
`weightKg`, `loadKg` (`specs.loadKg`), `loadNote` (`specs.loadNote`, `specs.loadBasis`) und die Traglast der gewählten Anschlagart (`hitches.loadKg`).
Genauer ist `loads`, die Traglast je Anschluss (Library `docs/traglasten.md`). Sie geht vor `loadKg`:
- Nach Höhe oder Ausladung (`curve`): Zwischen zwei belegten Werten rechnet Vision nicht, sondern meldet es als offen. Weiter draußen als der
  letzte Wert gilt als Überlast.
- Falsche Richtung (stehend statt hängend), unterschrittene Mindestlast und kleinere Werte über Personen stehen als offen dabei.

Weitere Felder: #55. Danach kommen Fangseile (#56), Podeste, Bodenlast und Kippen (#57).
