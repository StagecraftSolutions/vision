# Band, Publikum und Gelände

![Bühne L mit Band, Absperrung und Publikum](bilder/band-publikum.webp)

Menschen, Instrumente, Verstärker, Mikrofone, Absperrungen, Kabelbrücken, Zelte, Seecontainer und Bäume kommen als normale Teile aus der Library:
„Teil hinzufügen“, dann „Backline“, „Gelände“ oder „Menschen & Bäume“. Alle Formen sind eigene, schematische Modelle mit angenommenen Maßen.

![Auswahl mit Menschen und Bäumen](bilder/menschen-auswahl.webp)

## Ebenen

| Ebene | Inhalt | Materialliste und Last |
|---|---|---|
| Backline | Instrumente, Verstärker, Boxen | zählt mit |
| Gelände | Absperrungen, Kabelbrücken, Zelte, Seecontainer | zählt mit |
| Menschen | Personen, Gruppen, Publikum | nur fürs Bild |
| Bäume | Laub- und Nadelbäume | nur fürs Bild |

- Mikrofone und Mikrofonstative stehen in der Ebene „Ton“.
- Menschen und Bäume (`SCENERY` in `src/core/plan.ts`) stehen rechts unter dem Material mit Haken zum Ausblenden. Sie zählen nicht als Teil und nicht als Last:
  Das Gewicht von Personen auf Podesten muss gesondert geplant werden.
- Beim Öffnen und beim Wechsel der Ansicht passt Vision den Aufbau ohne Publikum, Gelände und Bäume ins Bild (`AROUND`). „Alles zeigen“ (F) nimmt sie dazu.
- Steht in der Live-Ansicht Publikum am Platz der Kamera, schaut sie aus 3,8 m Höhe über die Köpfe, wie von einem FOH-Podest.

## Was ineinandergreift

Mikrofon auf Stativ (3/8″), Topteil auf Box, Gitarre in Ständer, Absperrungen und Kabelbrücken in Reihe. Punkte und Maße stehen in der Library unter
`docs/backline-gelaende.md`.

## In den Vorlagen

![Festivalbühne mit Publikum, Zelten und Bäumen](bilder/festival-umgebung.webp)

`src/core/scenery.ts` baut beides, umschaltbar unter `choices`:

- **Band und Backline** (`band`): Schlagzeug mit drei Mikrofonen, Gitarre, Bass, Gesang, Verstärker, Mikrofone auf Stativen.
- **Publikum und Gelände** (`publikum`): Absperrung, Publikum und Seecontainer.
  - Bühne L: 1.500 Personen auf rund 28 × 20 m, ein Seecontainer neben der Bühne.
  - Festivalbühne: 5.000 Personen auf rund 55 × 35 m. Frei bleiben die Delay-Tower und das FOH mit Quicktent 4 × 4 m. Dazu ein Quicktent 3 × 3 m,
    drei Seecontainer, Kabelbrücken und sieben Bäume.

Die Zahlen sind ein Wunsch fürs Bild, rund drei Personen je m², und keine genehmigte Besucherzahl.

Bühne M bleibt ohne, aus ihr entstehen die kleinen Beispiele der Startseite. Nicht geprüft sind Fluchtwege, Personenzahl, Druck auf die Absperrung sowie Ballast und
Wind der Zelte. Der Hinweis steht in den Plänen.

## Viele Personen, trotzdem flüssig

- Vorn in der Mitte stehen genauer gezeichnete Blöcke (`publikum_50`), dahinter `publikum_100` mit rund 100 Dreiecken je Person und einem einzigen Material.
  Die Festivalbühne hat damit rund 620.000 Dreiecke im Publikum, die Bühne L rund 250.000.
- Publikum wirft in der Live-Ansicht keine Schatten (`crowd` in `src/app/live.ts`), sonst müsste jede Lampe alle Personen mitzeichnen.
- Auf echten Handys ist das noch nicht gemessen. Wird es zu langsam, rechts „Publikum und Gelände“ auf „Keine“ stellen.

## Offen

Fahrzeuge (#60), Generator und Baustrom (#61), einzelne Personen mit wählbarer Haltung und Kleidung, Gewichte der Backline.
