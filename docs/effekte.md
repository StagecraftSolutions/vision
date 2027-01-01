# Flammen, CO₂ und Nebel

Effektgeräte stehen in der Teileauswahl unter Licht, Effekte: Flammenwerfer, CO₂-Jet (stehend und hängend) und Nebelkanone. Zum Ausprobieren
gibt es unter „Dateien“ die Vorlage „Flammen, CO₂ und Nebel“. Im Plan zeigt ein schwacher Kegel Richtung und Reichweite.

## Auslösen

In der Live-Ansicht mit der Taste oder dem Knopf unter dem Bild:

| Taste | Löst aus |
|---|---|
| B | Flammen |
| C | CO₂ |
| N | Nebel |

- Tippen gibt einen Stoß in der eingestellten Dauer, Halten einen langen.
- Rechts lassen sich je Gerät Reichweite, Dauer und Taste ändern und nur die ausgewählten Geräte auslösen. Dieselbe Taste zündet zusammen.
- F und L sind vergeben (Vom Publikum, Live-Ansicht) und stehen nicht zur Wahl.
- „Bild speichern“ hält den Moment fest, auch bei gedrückter Taste.

## Im Plan

| Feld | Bedeutung |
|---|---|
| `part.effect` | `kind` (`flamme`, `co2`, `nebel`), `origin` und `axis` des Auslasses |
| `item.shot` | nur abweichende Werte: `reach` in m, `time` in s, `key` |

## So wird gerechnet

- `src/core/effects.ts`: Das Gas tritt schnell aus und wird langsamer. Zu jeder Höhe gehört so eine Zeit seit dem Austritt, und nur wenn damals ausgelöst war, ist dort etwas zu sehen. Deshalb steigt die Spitze auf, und nach dem Loslassen löst sich der Rest vom Gerät.
- `src/app/effects.ts`: Der Shader tastet jeden Strahl entlang des Blicks ab, Rauschen formt Wirbel und Ränder. Das ist kein Strömungsmodell, kein Wind und kein Anstoßen an Decken.
- Flammen leuchten selbst und beleuchten Bühne, Dunst und Dampf. Dieses Licht wirft keinen Schatten.
- CO₂ und Nebel bekommen das Licht der Lampen aus einem groben Raster, ohne Schatten anderer Teile.
- Nebelkanonen füllen den Raum: Der Dunst nimmt zu und verzieht sich mit der Zeit. Die Einstellung „Nebel“ im Plan ändert sich nicht.

## Grenzen

- Maße, Gewichte und Reichweiten sind angenommen, keinem Modell nachgebaut. Echte Geräte kommen später aus der Library.
- Vision prüft keine Sicherheitsabstände, keinen Brandschutz, keine CO₂-Konzentration und keine Genehmigungen.
- Auf echten Grafikkarten ist die Geschwindigkeit noch nicht gemessen.
