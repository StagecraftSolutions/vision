# Pläne und Dokumente

Der Reiter „Pläne“ macht aus dem Design fertige Blätter und sichert sie als PDF.

## Vorlagen
Projektmappe, Bühnenbauplan, Patchplan, Patch nach Adresse, Line-Array-Blatt, Ansichten, Projektbeschreibung, Materialliste und ein leeres Dokument (`src/core/doctemplates.ts`). Jede lässt sich sofort ansehen und als PDF sichern. „Anpassen“ legt eine Kopie in den Plan (`plan.docs`), „Als Vorlage merken“ behält sie in diesem Browser für andere Pläne.

## Bausteine
- Text, Überschrift, Tabelle, Angaben, Logo, Hinweise, Unterschrift, Abstand und Seitenumbruch.
- Ansicht: von oben, vorn, Seite, hinten oder Perspektive. Auf Wunsch ohne Dach und Hängendes oder nur das Dach, mit Maßen, Namen der Trassen und Nummern oder Adressen der Lampen. Maßstab ist immer ein üblicher, er steht darunter und gilt beim Druck in Originalgröße.
- Bühnenbauplan: Podeste, Füße, Geländer, Verkleidung und Treppe im Grundriss mit Maßen.
- Patchliste nach Trasse, Lampentyp, Nummer oder Adresse, Trassen, Materialliste ohne Preise.
- Line-Array: Seitenansicht mit Pins und Winkeln, Winkeltabelle, beschallte Fläche auch auf schrägem Boden, Aufbau Schritt für Schritt.
- Frei auf der Seite: Text, Linie, Rahmen und Bild.

## Variablen
`{Projekt}`, `{Kunde}`, `{Ort}`, `{Zeitraum}`, `{Bühnenmaß}`, `{Anzahl Lampen}` und weitere gelten in Texten, Tabellen, Angaben und Fußzeile. Werte kommen aus dem Plan und aus „Projektangaben“ (`plan.about`), dort lassen sich auch eigene anlegen. Der Knopf „Variable“ zeigt alle mit ihrem jetzigen Wert. `**Text**` ist fett.

## Bedienung
Wie im Vorlageneditor von StageCraft: Baustein anklicken und daneben einstellen, auf der Seite ziehen. Der linke und rechte Rand eines Bausteins setzt daneben, oben und unten darüber und darunter. Am Handy liegt die Einstellung unten, verschoben wird dort mit den Pfeilen in der Liste. Die Handysperre gilt auch hier.

## Ins Projekt legen
In StageCraft legt „Ins Projekt“ das offene Dokument als PDF zu den Dateien des Projekts, auf Wunsch für die Crew freigegeben. Mehr dazu in [stagecraft.md](stagecraft.md#dokumente-für-die-crew).

## Technik
- Der Aufbau der Bausteine (Breite, Reihen, freie Elemente, Variablen in geschweiften Klammern) folgt StageCraft. Der Code ist eigener: StageCraft nutzt React und einen Druckdienst auf dem Server, Vision läuft ohne beides im Browser.
- `src/core/docs.ts` setzt die Seiten in Millimetern, `src/core/paper.ts` schreibt das PDF, `src/app/paperdraw.ts` zeigt dieselben Seiten als Vorschau. Die Ansichten rendert `Viewer.paper`.
- Nicht enthalten: Barcodes und QR-Codes, eigene Schriften. Zeichen außerhalb von Westeuropa erscheinen als Fragezeichen.
- Die Pläne sind Planungsunterlagen und ersetzen keinen Standsicherheitsnachweis.
