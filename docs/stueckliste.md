# Stückliste und Anfrage

Stand 31.12.2026. Zählt alles, was für einen Plan oder ein Rack nötig ist, mit Artikelnummern, Bezugsquellen und Preisen.

## Bedienung

Rechts unter „Material“ auf „Stückliste“.

- **Zählt mit:** Teile und Geräte, Stecker, Blindplatten unter kleinen Einbausteckern im D-Loch, M3-Schrauben der Stecker, fertige Kabel
  je Länge, Leitung in Metern, Kabelstecker, hintere Schienen, Deckel,
  Rollenbrett, Einlagen der Schubladen, Bleche und Schrauben der SYSBOXX, Podestfüße. Eine eigene Rackblende zählt als Leerblende ihrer Höhe.
- **Zusätzliches Material** (Käfigmuttern, Geräteschrauben, Kabelbinder, eigene Positionen) trägt man im Rack selbst ein. Es gehört zum
  Gehäuse und wandert mit Kopien und Baugruppen mit.
- **Eigene Angaben:** Artikelnummer, Bezugsquelle und Einzelpreis lassen sich überschreiben, leeren stellt den Wert der Library wieder
  her. „Vorhanden“ nimmt eine Position aus Summe, Bestellung und Anfrage.
- **Bezugsquellen:** nach Händler gruppiert, je Händler ein Bestelltext zum Kopieren. Dieselbe Liste steht in der Bauanleitung.
- **Anfrage:** Text für eine Mail an Händler oder Werkstatt, mit gewünschten Arbeiten und Material, ohne Preise. Vision verschickt nichts.
- **Ausgabe:** Druckdialog (auch als PDF) und CSV für Excel.

## Preise

- **Im Repo stehen keine Preise und keine Bestände.** Richtpreise liest Vision zur Laufzeit aus der Library. Sie sind als „Richtpreis“
  gekennzeichnet und können veraltet sein.
- Eigene Angaben stehen je Artikel in `Plan.buy` und damit nur im eigenen Plan und seiner Datei. Wer die Datei weitergibt, gibt sie mit.
  Beispiele in `public/vorlagen/` dürfen kein `buy` enthalten.
- Wird ein Rack aus einem Design heraus bearbeitet, gelten dieselben Angaben. „Fertig“ übernimmt nur, was dort geändert wurde.
- Aus der Rack-Manufaktur kommen eigene Preise, Kleinmaterial und vorhandene Geräte mit. „Vorhanden“ gilt in Vision je Artikel, nicht je
  Gerät: nur wenn alle Geräte dieser Art so markiert waren.

## Beschriftungsstreifen

„Streifen als PDF“ im Rack oder „Als PDF“ am Streifen: Originalgröße auf A4 quer mit Kontrollmaß. Streifen über 277 mm kommen in zwei Teilen,
getrennt an der Feldgrenze nächst der Mitte.

## Offen gegenüber der Rack-Manufaktur

- Die Anfrage direkt an die Bestellseite zu senden. Dafür müsste die Bestellseite Vision als Absender zulassen, und das Format verlangt eine
  Projektdatei der Rack-Manufaktur.
- Artikelnummern der Deckel sind nur für 2 HE belegt. Für andere Höhen leitet Vision sie nach demselben Muster ab und sagt das dazu.

Rechnung: `src/core/order.ts`, Fenster: `src/app/order.ts`, Streifen: `stripPdf` in `src/core/drill.ts`.
