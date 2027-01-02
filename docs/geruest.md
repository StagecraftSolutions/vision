# Gerüst

Vision stellt Gerüste aus Layher Allround nach Maß zusammen: Türme, Regieplätze, Arbeitsgerüste und Delay-Tower.
Es ist eine Planungshilfe und **kein Standsicherheitsnachweis**. Aussteifung, Verankerung, Ballast und Wind legt eine Fachperson fest.

![Delay-Tower aus Layher-Gerüst](bilder/geruest-delay.webp)

## Bedienung

- Links „Gerüst“ setzt ein Gerüst neben das, was schon steht. Allein gibt es den Konfigurator unter `?start=geruest` und auf der Startseite.
- Ist ein Gerüst gewählt, stehen rechts die Einstellungen: Vorlage, Felder breit und tief mit ihrer Länge, oberster Belag, Höhe, breiter Fuß,
  Ballast, Belag alle 2 m, Geländer, Durchstiege mit Leitern und Ausleger.
- Jede Änderung baut das Gerüst an derselben Stelle neu auf. Was am Ausleger hängt, geht mit. Rückgängig nimmt sie zurück.
- Wurde ein Teil von Hand verschoben, gelöscht oder ersetzt, warnt Vision, dass der Neuaufbau das verwirft.
- Ungleiche Feldlängen bleiben erhalten und stehen als „gemischt“ da. Im Konfigurator selbst lassen sie sich nicht einzeln setzen.
- Einzelne Teile stehen in der Library unter Bühne, Gerüst, und rasten an Rosetten, Spindeln und Stielen ein.

![Einstellungen eines Gerüsts](bilder/geruest-einstellen.webp)

## Aufbau der Daten

- `src/core/scaffold.ts` rechnet aus den Angaben (`Scaffold`) alle Teile mit Lage. Die Gruppe im Plan trägt die Angaben unter `scaffold`.
- Die unterste Rosette liegt 210 mm über dem Boden, jede weitere 500 mm höher. Ein Belag liegt 48 mm über seiner Rosette.
- Leitern gibt es zwischen Lagen im Abstand von 2 m. Ballastkörper (1.250 kg) passen nur in Felder mit 2,07 m Länge und mindestens 2,07 m Tiefe.
- Maße, Gewichte und Traglasten kommen aus der Library (dort `docs/geruest.md` mit Quellen).

## Lasten

- Geprüft werden einzelne Riegel und Gitterträger gegen die Herstellerangabe für eine Last in Feldmitte, siehe [lasten.md](lasten.md).
- Ein Gerüst ist deshalb nie „unter der Herstellerangabe“: Es ist entweder überschritten oder **nicht beurteilbar**. Stiele, Knoten, Kippen und Wind rechnet Vision nicht.

## Delay-Tower

`src/core/delay.ts`: Turm mit breitem Fuß, vier Ballastkörpern und Ausleger. Am vorderen Gitterträger hängen Steelflex, Schäkel, Kettenzug (1 t),
Flugrahmen Z5721 und 6 d&b KSL8. Er ist ein eigenes Beispiel und steht zweimal in der [Festivalbühne](vorlagen.md), dort abschaltbar.
Höhe, Ballast, Ausleger und Winkel sind angenommen.
