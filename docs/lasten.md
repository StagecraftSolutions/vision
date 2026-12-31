# Lasten

Vision summiert auf, was an jedem Teil hängt oder auf ihm steht, und vergleicht es mit der Traglast aus der Library.
**Das ersetzt keinen Standsicherheitsnachweis.** Gerechnet ist nur die ruhende Last: kein Anfahren, kein Wind, kein Kippen.

## Was angezeigt wird
- Bei der Auswahl: Last, Traglast, Auslastung und was offen ist. Ohne Auswahl steht rechts die Übersicht „Lasten“. Überlast ist immer zu sehen.
- **Überlastet:** mehr als die Herstellerangabe, auch wenn noch Gewichte fehlen.
- **Nicht beurteilbar:** Es fehlt ein Gewicht oder die Traglast, oder die Verteilung ist nicht gerechnet. Das gilt nie als in Ordnung.
- **Unter der Herstellerangabe:** alle Angaben sind da und werden eingehalten. Mehr sagt das nicht.

- **Im Plan:** Eine Last, die nicht gehalten wird, ist rot, auch schon beim Ziehen. Das tragende Teil ist rot umrandet, seine Pfeile sind rot.
  Orange heißt: nicht nachgewiesen überlastet, aber der Hersteller belegt diese Stellung nicht. Nur fehlende Gewichte färben nichts ein.
- **Am Regler:** Ein Streifen zeigt, ab welcher Höhe oder Ausladung es zu viel wird (`stretches` in `load.ts`), wo die Traglast davon abhängt.

## Rechenweg (`src/core/load.ts`)
- Traversen mit ihren Aussteifungen sind ein Körper, ebenso Podeste mit Geländer.
- Haken: Das obere Teil trägt. Klammer am Rohr: Das Rohr trägt, außer bei Gabelliften und bei Schlingen, die selbst am Haken hängen.
- Steckverbindungen (Stativrohr, Zapfen, Gewinde, Flugpunkte am Array): Es trägt die Seite, die selbst am Boden steht oder schon gehalten wird.
- **Zwei Haltepunkte:** Aufteilung nach dem Schwerpunkt. Liegt er außerhalb, wird darauf hingewiesen.
- **Drei und mehr:** gleichmäßig angesetzt und als offen gemeldet, die echte Verteilung hängt von der Steifigkeit ab (#53).
- Die Ausladung zählt bis zum Schwerpunkt der Last, auch wenn sie auf zwei Liften liegt. Beide Lifte schieben sie gemeinsam.
- Der Schwerpunkt jedes Teils liegt vereinfacht in seiner Mitte.
- Traversen selbst werden nicht geprüft, ihre Traglast hängt von der Spannweite ab (#54).

## Daten
`weightKg`, `loadKg` (`specs.loadKg`), `loadNote` (`specs.loadNote`, `specs.loadBasis`) und die Traglast der gewählten Anschlagart (`hitches.loadKg`).
Genauer ist `loads`, die Traglast je Anschluss (Library `docs/traglasten.md`). Sie geht vor `loadKg`:
- Mehrere Aufhängungen (`held`): Hängt das Teil selbst an so vielen Punkten, ersetzt dieser Eintrag den ohne `held`. Beispiel Flugrahmen an zwei Motoren.
- Nach Höhe oder Ausladung (`curve`): Zwischen zwei belegten Werten rechnet Vision nicht, sondern meldet es als offen. Weiter draußen als der
  letzte Wert gilt als Überlast.
- Nach Stellung (`by: "joint"`), zum Beispiel je Loch am Flugrahmen: `points` sind `[bis, kg]` am Gelenk `joint`, gemessen wie am Regler. Zwischen den
  Werten gibt es keine Lücke, es gilt der erste, dessen Ende nicht überschritten ist.
- Falsche Richtung (stehend statt hängend), unterschrittene Mindestlast und kleinere Werte über Personen stehen als offen dabei.

Weitere Felder: #55. Danach kommen Fangseile (#56), Podeste, Bodenlast und Kippen (#57).
