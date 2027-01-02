# Band, Publikum und Gelände

![Bühne L mit Band, Absperrung und Publikum](bilder/band-publikum.webp)

Menschen, Instrumente, Verstärker, Mikrofone, Absperrungen, Kabelbrücken, Zelte und Bäume kommen als normale Teile aus der Library:
„Teil hinzufügen“, dann „Backline“, „Gelände“ oder „Menschen & Bäume“. Alle Formen sind eigene, schematische Modelle mit angenommenen Maßen.

![Auswahl mit Menschen und Bäumen](bilder/menschen-auswahl.webp)

## Ebenen

| Ebene | Inhalt | Materialliste und Last |
|---|---|---|
| Backline | Instrumente, Verstärker, Boxen | zählt mit |
| Gelände | Absperrungen, Kabelbrücken, Zelte | zählt mit |
| Menschen | Personen, Gruppen, Publikum | nur fürs Bild |
| Bäume | Laub- und Nadelbäume | nur fürs Bild |

- Mikrofone und Mikrofonstative stehen in der Ebene „Ton“.
- Menschen und Bäume (`SCENERY` in `src/core/plan.ts`) stehen rechts unter dem Material mit Haken zum Ausblenden. Sie zählen nicht als Teil und nicht als Last:
  Das Gewicht von Personen auf Podesten muss gesondert geplant werden.
- Beim Öffnen und beim Wechsel der Ansicht passt Vision den Aufbau ohne Publikum, Gelände und Bäume ins Bild (`AROUND`). „Alles zeigen“ (F) nimmt sie dazu.
- Der Platz im Publikum in der Live-Ansicht liegt hinter großen Gruppen, damit keine Köpfe direkt vor der Kamera stehen.

## Was ineinandergreift

Mikrofon auf Stativ (3/8″), Topteil auf Box, Gitarre in Ständer, Absperrungen und Kabelbrücken in Reihe. Punkte und Maße stehen in der Library unter
`docs/backline-gelaende.md`.

## In den Vorlagen

![Festivalbühne mit Publikum, Zelten und Bäumen](bilder/festival-umgebung.webp)

`src/core/scenery.ts` baut beides, umschaltbar unter `choices`:

- **Band und Backline** (`band`): Schlagzeug mit drei Mikrofonen, Gitarre, Bass, Gesang, Verstärker, Mikrofone auf Stativen.
- **Publikum und Gelände** (`publikum`): Absperrung und Publikum. Bei der Festivalbühne dazu ein Quicktent 4 × 4 m für das FOH, eins mit 3 × 3 m neben der Bühne,
  Kabelbrücken und sieben Bäume.

Bühne M bleibt ohne, aus ihr entstehen die kleinen Beispiele der Startseite. Nicht geprüft sind Fluchtwege, Personenzahl, Druck auf die Absperrung sowie Ballast und
Wind der Zelte. Der Hinweis steht in den Plänen.

## Offen

Fahrzeuge (#60), Generator und Baustrom (#61), einzelne Personen mit wählbarer Haltung und Kleidung, Gewichte der Backline.
