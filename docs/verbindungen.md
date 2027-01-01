# Fest verbinden und Bewegungsachsen

Grundregel: Eine feste Verbindung hält zwei Punkte zusammen. Die eingebauten Bewegungsachsen der Teile bleiben dabei immer beweglich.

## Fest oder lose
- Rastet ein Teil ein, fragt Vision, ob es fest verbunden werden soll (Eingabetaste ja, Escape nein). Unten lässt sich „Verbinden“ auf
  fragen, immer oder nie stellen. Bei Podesten und Geländeröffnungen fragt Vision nicht.
- **Lose** heißt nur angelegt. **Fest** heißt: Verschieben und Drehen nehmen die andere Seite mit. Rechts unter „Sitzt an“ wird beides umgeschaltet.
- Gespeichert als `item.links: [{ own, to, at }]`: eigener Punkt, anderes Objekt, dessen Punkt. Der Eintrag steht nur auf einer Seite.
  Löschen räumt ihn auf, Kopien und Baugruppen behalten ihn untereinander.

## Achsen verstellen
- Ein ausgewähltes Teil zeigt seine Achsen in Violett: Kreis mit Anfasspunkt zum Drehen (Striche alle 15°, bei begrenzten Achsen Linien zu
  den Endlagen), Doppelpfeil zum Ausfahren. Rechts unter „Bewegen“ stehen dieselben Achsen als Regler.
- Beim Drehen am Kreis gelten Schritte wie beim Drehbogen: Umschalt 1°, Alt frei. Hat eine Achse feste Rasten (`step`), gelten diese.
- Angezeigt werden die Achsen des Teils, die des Teils, an dem es sitzt, und bei festen Verbindungen die von höchstens zwei Teilen weiter.
  An der Box auf dem Stativ gehen deshalb Neigung, Schwenken und Höhe.
- **Was sich bewegt:** alles, was an der bewegten Seite sitzt, auch wenn es nur lose anliegt. Steht diese Seite am Boden oder ist sie gesperrt,
  bewegt sich die andere. Sind beide fest, verstellt sich nur das Teil selbst.
- Runde Verbindungen (`turns` ab 24, zum Beispiel Stativrohr, Zapfen, Gewinde, Schäkel) sind immer eine Drehachse.
- Auszüge mit gleichem `drive` sind ein Regler. Mehrere Lifte oder Motoren an derselben Last fahren gemeinsam.

- Stativ, Zapfen und Gewinde stecken nur ineinander (`m` in `f`). Ein Adapter ist ein eigenes Teil mit zwei Punkten.
- Gabellift: Eine Traverse landet mittig auf den Gabeln, dazwischen liegt ein Flugpunkt für Hängendes. „Auflage auf der Gabel“ schiebt beides nach vorn und hinten.
- Schlinge (Steelflex): Zur Anschlagart wählt man unter „Sitzt an“ den Gurt: oben oder unten, vorn oder hinten, über zwei Gurte oben oder unten (`src/core/sling.ts`).
  Was daran hängt, geht mit. Die Traglast wechselt mit der Anschlagart.
- Kettenglieder: Schäkel, Lastbügel und O-Ring greifen nur quer ineinander (`Dock.along`). Beim Ansetzen dreht Vision das neue Glied passend. Liegen zwei gleich,
  steht am Teil ein Hinweis mit „Um 90° drehen“. Das Array hängt an Steelflex, Schäkel und dem Lastbügel, der zum Flugrahmen DRK-208 gehört.

## Lampen an ihrer Klemme

Jede Lampe hängt über eine Klemme am Rohr. Daraus ergeben sich drei Drehungen, jede mit Regler und Ring:

| Drehung | Was sich bewegt |
|---|---|
| Um das Rohr | Klemme, Adapter und Lampe gemeinsam |
| Um die Schraube oder den Zapfen | nur die Lampe, die Klemme bleibt stehen |
| Im Bügel | nur das Gehäuse. Moving Heads haben stattdessen Kopf drehen und neigen |

- Unter **Klemme** lässt sich die eingebaute Klemme gegen ein Teil aus der Library tauschen, zum Beispiel einen Super Clamp 035. Passt die Lampe
  nicht direkt, setzt Vision den passenden Zapfen dazwischen. Platz am Rohr und Lichtrichtung bleiben, das neue Teil zählt in der Stückliste.
- Moving Heads mit zwei Anschlüssen bekommen zwei Klemmen. Sie drehen sich dann nicht um eine Schraube.
- Hat die Lampe einen Zielpunkt, bleibt ein Moving Head darauf gerichtet. Eine Lampe ohne Motor löst sich davon, sobald man sie dreht.
- Auch andere Teile mit einer Klemme lassen sich um ihr Rohr drehen, solange sie nur an diesem Rohr hängen.
- In Baugruppen und Vervielfältigungen lässt sich die Klemme nicht wechseln.

![Lampe am Super Clamp mit den drei Drehachsen](bilder/klemmen.png)
![Ausgangslage, um den Zapfen gedreht, danach um das Rohr gedreht](bilder/klemmen-drehachsen.png)

Code: `src/core/axes.ts` (Achsen), `src/core/coupler.ts` (Klemme wechseln). Die Modelle beschreibt die Library in `docs/klemmen.md`, viele ihrer Maße sind angenommen.

## Line-Array
- L208: vorn zwei Bolzen, hinten der Winkel in ganzen Grad. DRK-208: Flugpunkt im Lochraster von 22 mm, Regler zählt die Löcher von vorn. Eigene Ansicht: [line-array.md](line-array.md).
- Hängt ein Flugrahmen mit wählbarem Loch an genau einem Punkt, pendelt das Array aus, bis der Schwerpunkt unter dem Haken liegt.
  Der Schwerpunkt jedes Teils ist vereinfacht in seiner Mitte angenommen, Teile ohne Gewicht zählen nicht mit und werden genannt.
- Alle anderen Lasten: [lasten.md](lasten.md). Über der Tragfähigkeit des Flugrahmens (`loadKg`, Herstellerangabe) warnt Vision. Die Anzeige ersetzt nicht den dBTechnologies Composer und
  keinen Nachweis. Zwei Aufhängepunkte sind noch nicht gerechnet (#43).

Code: `src/core/axes.ts` (Achsen, Mitbewegen, Auspendeln, feste Verbindungen), `src/core/snap.ts` (`mates`), `src/app/gizmo.ts` (`Rings`).
