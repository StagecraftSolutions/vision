# Patch

Nummer, Universum, Adresse und Modus je Lampe. Rechenweg in `src/core/patch.ts`, Gruppen und Filter in `src/core/patchgroups.ts`, Ansicht in `src/app/patchview.ts`. Zu finden unter „Pläne“, „Patch“.

- Gespeichert als `item.patch` am Teil. Beim Kopieren und Vervielfältigen bleibt der Modus, Nummer und Adresse vergibt jedes Exemplar selbst.
- Die Kanalzahl kommt aus den DMX-Modi der Library oder der [GDTF-Datei](gdtf.md). Fehlt sie, steht das da, und die Lampe wird nicht automatisch gepatcht.
- Lampen mit mehreren Adressbereichen (`patch.more`, in GDTF „DMX-Break“) haben darunter je Bereich Universum und Adresse. Umgekehrtes Pan oder Tilt aus MVR gilt auch beim DMX-Eingang.
- Doppelte Nummern, überlappende Adressen und Lampen über Kanal 512 hinaus sind rot.
- „Automatisch patchen“ füllt nur, was noch keine Adresse hat. Die Liste lässt sich als CSV ausgeben.
- Die Liste ersetzt die 3D-Ansicht vollflächig. Je Zeile steht ein Gerät mit Nummer, Name, Modus, Lage und Adresse, am Handy in zwei kurzen Textzeilen.
- Die Zeilen sind nur zum Lesen. Der Stift öffnet die Werte eines Geräts, „Mehrere wählen“ zeigt Kästchen und ändert die Auswahl gemeinsam. Nummern und Adressen zählen dabei fortlaufend in der gezeigten Reihenfolge weiter, mit Sprung ins nächste Universum.
- Gruppiert wird nach Trasse, Lampentyp, Nummer oder DMX-Adresse, gefiltert nach Text, Trasse, Typ, Universum und unvollständigen Geräten.
- „Als PDF“ öffnet die Vorlage „Patchplan“ ([plaene.md](plaene.md)).

## Trassen
`src/core/runs.ts` fasst verbundene Traversen und Ecken in einer Richtung zu einer Trasse zusammen und benennt sie nach ihrer Lage: Front-, Mittel- und Back-Traverse, Seite links und rechts, Turm. Lampen gehören zu der Trasse, an der sie über ihre Klemmen hängen. Was auf dem Boden steht, liegt unter „Boden und Bühne“, der Rest unter „Ohne Trasse“. Trassen entstehen bei jeder Änderung neu, gespeichert werden nur eigene Namen (`plan.runs`).
