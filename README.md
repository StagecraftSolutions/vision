# Vision

Bühnenplaner und Visualisierung in einem. Vision läuft einzeln im Browser, wie die
[Rack-Manufaktur](https://github.com/StagecraftSolutions/Rackmanufactur), und wird als abschaltbares Modul fest in
StageCraft eingebaut, zusammen mit der [Library](https://github.com/StagecraftSolutions/Library).

Die Materialliste sagt, **was und wie viel**, der Plan sagt, **wo**. Beide bleiben synchron.

Geplant ist eine Web-App (TypeScript, three.js). Der Stand steht in den
[Issues](https://github.com/StagecraftSolutions/vision/issues), gegliedert in vier Etappen.

## Betrieb

Zurzeit gibt es nur eine Vorschauseite (Skizze, ohne Funktion).

```bash
docker compose up -d --build      # danach http://<server>:8760
```

Der Port lässt sich mit `VISION_PORT` ändern. Den öffentlichen Zugriff (DynDNS, TLS) übernimmt der Reverse Proxy
des Servers. Server bauen aus dem Zweig `release`; er rückt nur nach ausdrücklicher Freigabe vor, ein Push auf
`main` allein ändert nichts.
