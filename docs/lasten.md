# Lasten

Vision summiert auf, was an jedem Teil hängt oder auf ihm steht, und vergleicht es mit der Traglast aus der Library.
**Das ersetzt keinen Standsicherheitsnachweis.** Gerechnet ist die ruhende Last ohne Wind und seitliche Kräfte. Für Kettenzüge lässt sich ein Zuschlag eintragen.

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
- Gerüste ([geruest.md](geruest.md)) sind ebenfalls ein Körper. Geprüft werden nur einzelne Riegel und Träger, das Ganze bleibt immer offen.
- Haken: Das obere Teil trägt. Klammer am Rohr: Das Rohr trägt, außer bei Gabelliften und bei Schlingen, die selbst am Haken hängen.
- Steckverbindungen (Stativrohr, Zapfen, Gewinde, Flugpunkte am Array): Es trägt die Seite, die selbst am Boden steht oder schon gehalten wird.
- **Zwei Haltepunkte:** Aufteilung nach dem Schwerpunkt. Liegt er außerhalb, wird darauf hingewiesen.
- **Drei und mehr:** gleichmäßig angesetzt und als offen gemeldet, die echte Verteilung hängt von der Steifigkeit ab (#53).
- Die Ausladung zählt bis zum Schwerpunkt der Last, auch wenn sie auf zwei Liften liegt. Beide Lifte schieben sie gemeinsam.
- Der Schwerpunkt jedes Teils liegt vereinfacht in seiner Mitte.
- **Schräge Stränge:** Hängt ein Strang mit beiden Enden an Haken, zählt die Kraft in seiner Richtung (Last geteilt durch den Kosinus der Neigung).
  Treffen sich zwei an einem Punkt (Bridle), wird so aufgeteilt, dass sich die waagerechten Kräfte aufheben.
- **Zuschlag Kettenzüge:** `plan.lift` (1 bis 3) vervielfacht alles, was sich mit einem Kettenzug bewegt. Ohne Eintrag gilt die ruhende Last. Vision schlägt
  keinen Wert vor, er kommt vom Hersteller oder aus der Vorschrift, nach der gearbeitet wird.

## Traversen (`src/core/truss.ts`)
- Die Tabellen kommen aus der Library (`mount-systems.json`), nach Spannweite. Geprüft wird nur ein gerades, waagerechtes Feld auf genau zwei Auflagern.
- Verglichen wird mit der zulässigen Einzellast in der Mitte: Liegt die Summe aller Lasten darunter, passt es, egal wo sie hängen. Mehr als die Tabelle
  hergibt ist Überlast. Dazwischen bleibt es offen, ebenso Spannweiten außerhalb der Tabelle. Zwischen zwei Zeilen gilt für „passt“ die größere Spannweite.
- Nicht geprüft und immer offen: Ausleger, Durchlaufträger, Steher, Traversen an Schellen und die Einleitung an einzelnen Gurten.

## Am Boden (`src/core/ground.ts`)
- **Bodenlast:** Gewicht jeder stehenden Konstruktion mit allem, was sie trägt.
- **Podeste:** Last je Podest gegen die Flächenlast (`specs.loadKnM2`). Kleine Aufstandsflächen bleiben als Punktlast offen. Die Fußkraft ist nur
  rechnerisch, ohne Publikum und Personen, auch wenn sie im Plan stehen.
- **Kippen:** Liegt der Schwerpunkt außerhalb der Standfläche, ist das rot. Am Rand bleibt es offen, weil es von der Stellung der Beine abhängt.

## Daten
`weightKg`, `loadKg` (`specs.loadKg`), `loadNote` (`specs.loadNote`, `specs.loadBasis`) und die Traglast der gewählten Anschlagart (`hitches.loadKg`).
Genauer ist `loads`, die Traglast je Anschluss (Library `docs/traglasten.md`). Sie geht vor `loadKg`:
- Mehrere Aufhängungen (`held`): Hängt das Teil selbst an so vielen Punkten, ersetzt dieser Eintrag den ohne `held`. Beispiel Flugrahmen an zwei Motoren.
- Nach Höhe oder Ausladung (`curve`): Zwischen zwei belegten Werten rechnet Vision nicht, sondern meldet es als offen. Weiter draußen als der
  letzte Wert gilt als Überlast.
- Nach Stellung (`by: "joint"`), zum Beispiel je Loch am Flugrahmen: `points` sind `[bis, kg]` am Gelenk `joint`, gemessen wie am Regler. Zwischen den
  Werten gibt es keine Lücke, es gilt der erste, dessen Ende nicht überschritten ist.
- Falsche Richtung (stehend statt hängend), unterschrittene Mindestlast und kleinere Werte über Personen stehen als offen dabei.

Weitere Felder: #55.

## Fangseile (`src/core/safety.ts`)
- `item.safety` am hängenden Gerät: Länge in mm und zulässiges Gerätegewicht (`kg`), beides von Hand. In der Library gibt es dafür noch keine Artikel.
- Der Anschlag folgt aus der Lage: von der Oberkante des Geräts zur nächsten Stelle auf dem Rohr der Traverse, die es trägt.
- Gezählt wird jedes Gerät, das an einer Traverse hängt. Was an einem Gerät hängt (Array unter dem Flugrahmen), zählt zu ihm, auch mit seinem Gewicht.
- Gezeigt werden der Fallweg, bis das Seil spannt, und ob Länge und Gewicht passen. Ohne Angabe zum Seil bleibt es offen. Der Stoß beim Auffangen ist nicht gerechnet.
- „Fehlende ergänzen“ wählt die kürzeste Länge aus 60, 100, 150, 200 und 300 cm, die mit 10 cm Luft reicht.
- In der Lastrechnung tragen Fangseile nichts. In Materialliste und Stückliste stehen sie je Länge.
