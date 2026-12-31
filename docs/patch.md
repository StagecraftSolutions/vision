# Patch

Nummer, Universum, Adresse und Modus je Lampe. Rechenweg in `src/core/patch.ts`, Ansicht in `src/app/patchview.ts`.

- Gespeichert als `item.patch` am Teil. Beim Kopieren und Vervielfältigen bleibt der Modus, Nummer und Adresse vergibt jedes Exemplar selbst.
- Die Kanalzahl kommt aus den DMX-Modi der Library. Fehlt sie, steht das da, und die Lampe wird nicht automatisch gepatcht.
- Doppelte Nummern, überlappende Adressen und Lampen über Kanal 512 hinaus sind rot.
- „Automatisch patchen“ füllt nur, was noch keine Adresse hat. Die Liste lässt sich als CSV ausgeben.
- Die Tabelle ersetzt die 3D-Ansicht vollflächig, auch auf dem Handy.
