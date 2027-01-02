# Startseite

Stellt Vision neuen Nutzern vor, öffnet jeden Konfigurator einzeln und erklärt die Ablage. Inhalt und Beispiele stehen in
`src/core/starts.ts`, die Seite in `src/app/landing.ts`, die Anbindung in `src/app/main.ts` (Abschnitt „Startseite“).

## Wer sie sieht
- Wer Vision zum ersten Mal öffnet, bis etwas ausgewählt ist.
- Wer zuletzt einen einzelnen Konfigurator mit „Fertig, zur Startseite“ verlassen oder dort nur ein Beispiel ohne Änderung angesehen hat.
- Alle anderen landen wie bisher in dem Plan, der zuletzt offen war. Zur Startseite führt ein Klick auf „Vision“ oben links.

## Neues anlegen
„Neues Design anlegen“ und unter „Dateien“ der Knopf „Neuer Plan“ fragen zuerst, was es werden soll: ein großes Design, eine Location oder nur
ein Teil (`chooseNew` in `main.ts`). „Location anlegen“, „Rack bauen“ und die Knöpfe der einzelnen Bereiche öffnen direkt.

## Einzeln öffnen
Ein Rack, eine Bühne, ein Traversenkonstrukt oder eine Rackblende geht ohne Design darunter auf (`solo`). „Fertig“ führt zur
Startseite, das Ergebnis liegt unter „Baugruppen“ oder „Komponenten“ und lässt sich in jedes Design einsetzen. Auch nach dem
Neuladen geht es dort weiter. Ein Line-Array und eine LED-Wand brauchen ihre Aufhängung, deshalb öffnen sie sich in einem kleinen Design.

Jeder Eintrag hat eine Adresse, zum Beispiel für Verweise von außen:

| Adresse | öffnet |
|---|---|
| `?start=rack` | neues Rack |
| `?start=line-array`, `led-wand`, `buehne`, `traversen`, `geruest`, `rackblende`, `venue`, `design` | den jeweiligen Konfigurator |
| `?start=rack-side`, `buehne-mit-gelaender` … | das Beispiel mit diesem `key` |

`?ebene=` und `art=` gelten weiter und zeigen den Editor.

## Beispiele
- Sie entstehen beim Öffnen aus den Vorlagen in `public/vorlagen/` oder im Code. Erst die erste Änderung macht daraus etwas Eigenes.
- Neues Beispiel: in `STARTS` eintragen, in `sample` bauen, Bild zeichnen mit `node scripts/startbilder.mjs <Adresse> <key>`.
  Ändert sich das Aussehen der Teile, die Bilder neu zeichnen.

## Vorschau und Geplantes
`next` in `STARTS` kennzeichnet, was noch nicht fertig ist: die Schallberechnung als Vorschau (GLL geplant, #45).
GLL ist mit dem Hersteller des Formats noch nicht geklärt, deshalb steht dort „geplant“ und nichts von einer Partnerschaft. GDTF und MVR liest und schreibt Vision, GDTF-Share ist nicht angebunden.

## Ordner und alte Rack-Projekte
„Ordner verbinden“ ist dieselbe Ablage wie unter „Dateien“ ([speichern.md](speichern.md)). Mit dem Haken „Projekte der Rack-Manufaktur
übernehmen“ sucht Vision in diesem Ordner (drei Ebenen tief) nach alten Projekten, zeigt sie zur Auswahl und schreibt sie im neuen Format
nach `Baugruppen`. Die alten Dateien bleiben unverändert. Findet sich nichts, fragt das Fenster nach einem anderen Ordner.
