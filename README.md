# EMS-ESP Heizungs-Schema

![Beispiel Erdwärmepumpe](docs/beispiel-erdwaermepumpe-dark.png)

Web-App im Docker-Container, die die Daten von **EMS-ESP** über die REST-API liest und die Heizungsanlage als **animiertes Schema live** darstellt.

- Brenner mit Flamme (Größe nach Modulation), drehende Pumpen, Strömung in den Leitungen
- Leitungen nach Medium eingefärbt – **Vorlauf rot, Rücklauf blau**, Sole grün/türkis, Warmwasser orange, Solar gelb; ruhende Leitungen blass, strömende mit Animation. Werte-Chips tragen den passenden Farbpunkt. Pfeile auf allen Rohren zeigen jederzeit die Flussrichtung, auch wenn gerade nichts strömt. Kreuzen sich Leitungen ohne Verbindung, wird eine Brücke gezeichnet; Ventile zeigen offene Anschlüsse gefüllt, geschlossene hohl. Mischer mit Beimischleitung aus dem Rücklauf. Per Knopf in der Legende umschaltbar auf Temperaturfarben (Blau → Orange → Rot)
- 3-Wege-Ventil zeigt Heizbetrieb oder Warmwasserladung
- Heizkreise automatisch (hc1–hc3): gemischt oder ungemischt, Heizkörper oder Fußboden
- Warmwasserspeicher mit Zirkulation; Solar wird nur angezeigt, wenn Daten vorhanden sind
- **Wärmepumpen** (z. B. Sole/Wasser mit Erdsonden): animierter Kältekreis mit Verdichter, Verdampfer und Kondensator, Solekreis mit Erdsonden, Arbeitszahl aus den Energiezählern. Liefert EMS-ESP Wärmepumpenwerte (`hpcompon`, `hpbrinein`, `hptc1` …), wird automatisch das Wärmepumpen-Layout verwendet. Ein **Heizstab** (Zuheizer) sitzt im Vorlauf nach der Wärmepumpe und zeigt aus/an und die aktive Stufe (`auxheaterstatus`, `elheatstep1–3`, Verbrauch `auxelecheatnrgconstotal`); als „Tauchheizstab“ lässt er sich auch in den Speicher setzen. Drehzahl, Wärmeleistung/Strom, Arbeitszahl und Heißgas stehen in den Kennzahlen oben; optional lässt sich in der Wärmepumpe eine Werteliste einblenden (Bearbeitungsmodus: Zeile 1–5 als `Beschriftung|Wert|Einheit|Nachkommastellen`). Verdampfer und Verflüssiger sind beschriftet.
- Kennzahlen, Detailkarten je Baugruppe, Rohdaten-Ansicht mit Filter
- Hell- und Dunkelmodus, für Handy optimiert (Schema vergrößerbar)
- **Bearbeitungsmodus**: alle Elemente verschieben, Größe ändern, drehen, hinzufügen, löschen, Leitungen verbinden – das Layout wird auf dem Server gespeichert
- Live-Updates per Server-Sent Events, nur zwei Abhängigkeiten (`pg` für PostgreSQL, `nodemailer` für E-Mails)

**[Anleitung: alle Werte und Eigenschaften mit Beispielen](docs/ANLEITUNG.md)**

## Schnellstart

```bash
git clone https://github.com/andrem1987/ems-esp-scheme.git
cd ems-esp-scheme
cp .env.example .env      # EMSESP_HOST usw. in .env eintragen
docker compose up -d --build
```

Eigene Einstellungen gehören in `.env` (von Git ignoriert), nicht in die `docker-compose.yml`. Updates dann einfach mit `git pull && docker compose up -d --build`. Traefik-Labels o. Ä. in `docker-compose.override.yml` (Vorlage: `docker-compose.override.example.yml`).

Danach `http://<docker-host>:8080` öffnen. Ohne EMS-ESP ausprobieren: `DEMO: "true"` setzen, für das Wärmepumpen-Beispiel zusätzlich `DEMO_TYPE: "heatpump"`. Die `public/index.html` direkt im Browser geöffnet zeigt eine Vorschau, umschaltbar zwischen Kessel und Wärmepumpe (oder `index.html?demo=wp`).

## Umgebungsvariablen

Die Werte werden in `.env` gesetzt (`HTTP_PORT` ändert zusätzlich den Port auf dem Host). Ausnahmen: `EMSESP_TIMEOUT`, `EVENT_LOG_MAX`, `SETTINGS_LOG_MAX`, `DATABASE_URL` und `PORT` gibt die `docker-compose.yml` nicht weiter. Sie gehören in `docker-compose.override.yml` unter `environment`.

| Variable | Standard | Beschreibung |
|---|---|---|
| `EMSESP_HOST` | – | Adresse von EMS-ESP, z. B. `http://192.168.1.50`. Leer = Demo |
| `EMSESP_TOKEN` | – | Access Token (Bearer), nur bei geschütztem Lesezugriff |
| `EMSESP_DEVICES` | `boiler,thermostat,mixer,solar` | Abgefragte Geräte (`/api/<gerät>`) |
| `POLL_INTERVAL` | `10` | Abfrageintervall in Sekunden (min. 2) |
| `EMSESP_TIMEOUT` | `8` | Timeout pro Anfrage in Sekunden |
| `APP_TITLE` | `Heizungsanlage` | Titel in der Oberfläche |
| `DEMO` | `false` | Simulierte Daten statt EMS-ESP |
| `DEMO_TYPE` | `boiler` | Demo-Anlage: `boiler` (Gaskessel) oder `heatpump` (Erdwärmepumpe) |
| `EDIT_PASSWORD` | – | Optionales Passwort zum Speichern von Schema, Räumen, Steckbrief, Notizen und Einstellungen und zum Leeren der Protokolle |
| `DATABASE_URL` | – | Nur ohne die mitgelieferte Datenbank: eigene PostgreSQL-Verbindung, `postgres://…` (in der Override-Datei setzen) |
| `EVENT_LOG_MAX` | `5000` | Einträge in `events.json`, ältere wandern in `events-archiv.ndjson` |
| `HISTORY_ENABLED` | `true` | Minutenverlauf für Analyse und Analyse-Paket aufzeichnen |
| `HISTORY_DAYS` | `0` | Aufbewahrung der Tagesdateien in Tagen, `0` = unbegrenzt. Die Datenbank löscht nie |
| `OPENHAB_URL` | – | openHAB-Adresse für Raumdaten, überschreibt `rooms.json` |
| `OPENHAB_TOKEN` | – | openHAB-API-Token, überschreibt `rooms.json` |
| `HOMEASSISTANT_URL` | – | Home-Assistant-Adresse für Raumdaten, z. B. `http://homeassistant:8123` |
| `HOMEASSISTANT_TOKEN` | – | Langzeit-Zugangstoken aus Home Assistant |
| `INGEST_TOKEN` | – | Token für `POST /api/ingest` (Werte für `push:`-Quellen); leer = gesperrt |
| `SETTINGS_LOG_MAX` | `5000` | Einträge in `settings.json`, ältere wandern in `settings-archiv.ndjson` |
| `TIBBER_TOKEN` | – | Tibber-API-Token, überschreibt die Angabe in der Oberfläche |
| `PORT` | `8080` | Port im Container |

Geräte, die EMS-ESP nicht kennt, werden erkannt und nur noch gelegentlich erneut abgefragt.

## Werte zuordnen (`config/mapping.json`)

Beim ersten Start wird `config/mapping.json` aus der Vorlage `mapping.default.json` angelegt. Änderungen werden **ohne Neustart** übernommen.

Schlüssel haben die Form `<gerät>.<shortname>`, verschachtelte Werte mit Punkt:

- `boiler.curflowtemp`
- `boiler.dhw.curtemp` (EMS-ESP 3.7+) bzw. `boiler.wwcurtemp` (ältere Versionen)
- `thermostat.hc1.seltemp`
- `mixer.hc2.valvestatus`

Pro Wert sind mehrere Kandidaten möglich, der erste vorhandene gewinnt – so funktionieren ältere und neuere EMS-ESP-Versionen. **Alle verfügbaren Schlüssel** stehen im Reiter „Anlage“ unter „Alle Werte von EMS-ESP“.

Heizkreise unter `circuits`:

```json
{ "id": "hc2", "name": "Fußbodenheizung", "type": "floor", "mixed": "auto", "values": { "...": [] } }
```

- `type`: `radiator` oder `floor`
- `mixed`: `true`, `false` oder `auto` (gemischt, sobald eine Mischerstellung vorhanden ist)
- `enabled: false` blendet einen Kreis aus; Kreise ohne Daten werden automatisch ausgeblendet

Schaltwerte wie `on/off`, `true/false`, `1/0` oder `an/aus` werden automatisch erkannt.

> Der Container startet kurz als root, setzt die Rechte von `./config` auf `PUID:PGID` (Standard `1000:1000`) und läuft dann unprivilegiert weiter. Soll `./config` deinem eigenen Benutzer gehören, setze `PUID`/`PGID` in der `docker-compose.yml` auf dessen IDs (`id -u`, `id -g`).

## Menü

| Reiter | Adresse | Inhalt |
|---|---|---|
| Anlage | `/` | Schema, Messwerte, nächste Schaltvorgänge, alle Werte von EMS-ESP |
| Verlauf | `#verlauf` | Diagramme, Daten herunterladen (Analyse-Paket) |
| Heizkurve | `#heizkurve` | Heizkurve mit Vorschlag, Wirkung von Änderungen |
| Räume | `#raeume` | Temperaturen, hydraulischer Abgleich |
| Energie | `#energie` | Strom, Kosten, Arbeitszahl, Erdwärme, Betrieb je Tag |
| Protokoll | `#protokoll` | Notizen, Meldungen, Schaltprotokoll, Einstellungsänderungen, Warmwasserladungen |
| Einstellungen | `#einstellungen` | Räume mit openHAB und Home Assistant, Strompreis, Benachrichtigungen, Steckbrief |

`#analyse` führt weiter auf „Verlauf“.

## Verlauf

Bis zu 8 Werte frei kombinieren oder eine Vorlage wählen, von 24 Stunden bis zum gesamten Zeitraum. Jede Einheit bekommt ein eigenes Feld. Das Raster passt sich an: 2 Minuten bis 1,5 Tage, 5 Minuten bis 4 Tage, 15 Minuten bis 10 Tage, Stundenmittel bis 3 Monate, darüber Tagesmittel. Gestrichelte Linien markieren Einstellungsänderungen und Notizen. „CSV“ speichert die angezeigten Werte. Für lange Zeiträume legt die App Stundenwerte unter `config/history/stunden` an; sie lassen sich jederzeit neu berechnen.

## Heizkurven-Assistent

Vergleicht die Nachttemperatur (22 bis 8 Uhr) der Führungsräume mit der Zieltemperatur und rechnet die Abweichung in eine neue Auslegungstemperatur um. **Die App ändert nichts an der Heizung.**

- Die ersten 24 Stunden nach einer Änderung zählen nicht, danach braucht es mindestens 9 Nachtstunden; belastbar wird es ab etwa zwei Tagen.
- Vorlauf-Änderung = Abweichung × (1 + (mittlere Heizwassertemperatur − Raum) ÷ (Raum − außen)), umgerechnet mit der Heizkurve.
- Die gezeichnete Kurve wird an die Sollwerte angepasst, die der Regler in den letzten 60 Tagen ausgegeben hat: `F + (Auslegung − F) × ((20 − gedämpfte Außentemp.) ÷ (20 − min. Außentemp.)) ^ p`. Reichen die Daten nicht (unter 24 Stunden oder 3 K Außentemperatur-Spanne) oder bringt die Anpassung nichts, bleibt es bei der Geraden durch Fußpunkt und Auslegung. Außerhalb des gemessenen Bereichs ist die Linie gestrichelt, weil sie dort nur geschätzt ist.
- Höchstens 3 K je Schritt. Sind die Ventile der Führungsräume im Mittel unter 70 % offen, drosseln die Thermostate; dann schlägt die App eine niedrigere Kurve vor oder verweist auf den Thermostat.

## Vorher/Nachher

Jede Einstellungsänderung mit bis zu 7 Tagen davor und danach, begrenzt durch die nächste Änderung derselben Art (Heizung oder Warmwasser). „Je Kelvin und Tag“ heißt: Tagesverbrauch ÷ (20 °C − Außentemperatur). Bei Heizungsänderungen zählen die ersten 12 Stunden danach nicht mit. Dauerhafte Soll-Änderungen der Räume (alter und neuer Wert je mindestens 20 Stunden) zählen mit: Bei Führungsräumen begrenzen sie den Vergleichszeitraum wie eine Heizungsänderung, bei anderen Räumen werden sie als „im selben Zeitraum auch geändert“ genannt.

## Stromkosten

Gerechnet wird nur der Strom der Wärmepumpe, ohne Haushaltsstrom und ohne Grundgebühr. Die Preisquelle steht unter „Einstellungen → Strompreis“:

| Einstellung | Rechnung |
|---|---|
| Fester Arbeitspreis | Verbrauch × Preis |
| Tibber, Monatsdurchschnitt (kein Smart Meter) | Verbrauch × Monatspreis |
| Tibber, stündlich | Verbrauch je Stunde × Stundenpreis |
| Tibber, viertelstündlich | wie stündlich, mit dem Mittel der vier Viertelstundenpreise |

Der Monatspreis kommt aus der ersten verfügbaren Quelle: eingetragener Rechnungspreis, Monatsabrechnung aus der Tibber-API, Mittel der Stundenpreise. Wie Tibber den Monatsdurchschnitt gewichtet, ist nicht dokumentiert. Das Mittel der Stundenpreise ist deshalb eine Näherung und wird mit der Abweichung der letzten bis zu drei Rechnungen korrigiert. In den ersten 7 Tagen eines Monats gilt stattdessen der Preis des Vormonats, weil wenige Tage (etwa Feiertage mit sehr billigem Strom) das Mittel verzerren. Ab dem 8. wird der ganze Monat mit dem Mittel gerechnet.

Den Token gibt es auf [developer.tibber.com](https://developer.tibber.com). Er liegt in `config/einstellungen.json` (nur für die App lesbar), nicht in Datenbank oder Analyse-Paket. Stündlich werden neue Preise geholt und dauerhaft unter `config/preise` und in der Tabelle `strompreise` gespeichert.

## Benachrichtigungen

Kanäle: ntfy, Telegram, E-Mail (SMTP) und Webhook (JSON mit `titel`, `text`, `art`, `wichtig`, `zeit`). Regeln: Störung, Heizstab läuft lange, Raum zu kalt, thermische Desinfektion fehlgeschlagen oder ausgefallen, keine Daten. Jede Lage wird einmal gemeldet, dazu die Entwarnung. Alle Meldungen stehen auch ohne Kanal im Protokoll und in der Tabelle `meldungen`.

## Warmwasserladungen

Karte **Warmwasserladungen** im Reiter **Protokoll** (direkt: `http://<host>:8080/#protokoll`). Der Server erfasst jede Warmwasserladung – auch ohne geöffneten Browser – mit Start/Ende, Dauer, Speichertemperatur vorher/nachher, Soll, max. Vorlauf, Wärme und Strom (aus Leistungswerten integriert, sonst aus den Energiezählern), Arbeitszahl, Heizstab-Minuten, Verdichter-/Brennerstarts und Außentemperatur. Dazu eine Übersicht (heute / 7 Tage) und CSV-Export (`/api/logs/dhw.csv`, Excel-tauglich mit Semikolon).

Gespeichert wird in `config/logs/dhw.json` (die neuesten 3000 Einträge, `DHW_LOG_MAX`, ältere in `dhw-archiv.ndjson`; Ordner über `LOG_DIR` änderbar). Ladungen unter 30 Sekunden werden ignoriert. Leeren ist mit `EDIT_PASSWORD` geschützt.

**Kreuzungen:** Wo sich zwei Leitungen ohne Verbindung kreuzen, springt standardmäßig die waagerechte in einem Bogen über die senkrechte. Bei einer Leitung lässt sich unter *Bei Kreuzungen* festlegen, dass sie selbst springt (auch senkrecht) oder die andere Leitung springt.

**T-Stücke:** Verlassen zwei Leitungen einen Abzweig in dieselbe Richtung und liegen ein Stück übereinander, mündet die kürzere automatisch mit einem T-Stück in die andere. Das gemeinsame Stück zeigt die Strömung der Leitung, die gerade strömt.

**Kältekreis-Fühler:** Bei den Darstellungen mit Gefäß zeigt die Wärmepumpe dezent die Temperaturen im Kältekreis, sofern EMS-ESP sie liefert: Verdichter ein/aus (TR5/TR6), Verflüssiger ein/aus (TR7/TR3), Verdampfer ein (TR4), Verdampfungs-/Verflüssigungstemperatur (PL1/PH1) und Verdichtertemperatur (TR1). Ein Tooltip nennt den Fühler; die Zuordnung lässt sich in `mapping.json` (`hpCompIn`, `hpCompOut`, `hpCondIn`, `hpCondOut`, `hpEvapIn`, `hpCompTemp`, `hpLowPTemp`, `hpHighPTemp`) oder am Element ändern.

## Schaltprotokoll

Unter *Protokoll* steht zusätzlich das Schaltprotokoll. Es erfasst jeden Schaltvorgang von Kompressor bzw. Brenner, Heizstab (mit Stufe), Heizungs-, Sole-, Zirkulations-, Solar- und Heizkreispumpen, Umschaltventil Warmwasser, Mischern sowie Wechsel der Betriebsart. Die Liste zeigt je Eintrag Zeit, Komponente und Aktion; ein Klick klappt Ursache und Datengrundlage aus, *Alle ausklappen* öffnet alle Einträge (die Wahl merkt sich der Server). Zu jedem Eintrag gehören:

- **Ursache (abgeleitet)** – z. B. *„Warmwasserbereitung: Speicher 44,0 °C liegt 6,0 K unter dem Warmwasser-Soll 50,0 °C“* oder *„Heizanforderung: Vorlauf 32,4 °C unter Vorlauf-Soll 34,0 °C; Heizkreis 1: Raum 20,8 °C unter Soll 21,0 °C“*
- **Datengrundlage** – die Messwerte zum Schaltzeitpunkt, auf denen die Ableitung beruht (Temperaturen, Sollwerte, Betriebsart, Leistung, Raumwerte …)

EMS-ESP liefert keine Begründungen der Regelung. Die Ursache wird aus den Werten abgeleitet; ist sie nicht eindeutig (z. B. Sperrzeit des Netzbetreibers, Taktsperre), steht das im Eintrag. Neue Fehlercodes (`lastcode` von Bedieneinheit, Wärmeerzeuger, Mischermodul …) erscheinen als eigene Einträge unter *Störungen*, mit Bedeutung, Einstufung (Hinweis oder Alarm), was man selbst prüfen kann und was der Fachbetrieb prüft, Zeitraum und den Messwerten zu diesem Zeitpunkt – auch wenn sie auftraten, während die App nicht lief. Schaltvorgänge werden mit der Genauigkeit des Abfrageintervalls (`POLL_INTERVAL`) erkannt. Filter nach Kategorie, CSV-Export; gespeichert in `config/logs/events.json`.

Die Bedeutungen stehen in `fehlercodes.js`. Grundlage sind das Buderus-Servicehandbuch zur Logatherm WSW196i.2/186i (Bosch CS 7800i LW, 06/2023) und die Anleitung der Bedieneinheit HMC300, in eigenen Worten gekürzt. Nicht hinterlegte Codes, z. B. von Gas- und Ölkesseln, werden mit Verweis auf das Servicehandbuch angezeigt. Ältere Störungseinträge erhalten die Texte bei der Ausgabe ebenfalls.

## Schaltprognose (Reiter „Anlage“)

Unter dem Schema zeigt die Karte **Was schaltet als Nächstes?** (Schaltprognose; Regeln und Schwellen zum Aufklappen) für Kompressor/Brenner, Heizstab, Warmwasser, Heizungs-, Sole- und Heizkreispumpen:

- den aktuellen Zustand und seit wann er besteht,
- wann die Komponente voraussichtlich wieder an- bzw. ausgeht (bei gleichbleibendem Trend der letzten 15–120 Minuten),
- die Schaltschwellen als Skala (blau = schaltet hier ein, grau = Hysterese, orange = schaltet hier aus) mit dem aktuellen Wert,
- die Regeln im Klartext mit ihrer Herkunft: **Einstellung** (Rohwert aus EMS-ESP, z. B. `boiler.auxheaterdelay`, `boiler.dhw.settemp`, `thermostat.hc1.summertemp`), **gelernt** (aus den Schaltvorgängen der letzten 7 Tage im Verlauf) oder **Annahme**.

Warmwasser: Ist der untere Speicherfühler (`boiler.dhw.curtemp2`) vorhanden, gilt er als Schaltgröße – Wärmepumpen starten die Ladung danach (bei Eco+ unter `boiler.dhw.tempecoplus`). Gelernt werden: Vorlauf-Abweichung zum Soll beim Start und Stopp des Kompressors/Brenners (nur Heizbetrieb), die Wärmebilanz seit dem Stopp beim Start (K·min), typische Lauf- und Pausenzeiten, die Speichertemperatur beim Start einer Warmwasserladung und der Nachlauf der Pumpen. Ergibt das Gelernte keine sinnvolle Hysterese, werden die Einstellungen bzw. Annahmen verwendet. Die Prognose ist eine Abschätzung; Mindestlaufzeiten, Sperrzeiten des Netzbetreibers und interne Regelparameter, die EMS-ESP nicht liefert, kann sie nicht kennen.

## Analyse-Paket

Die App zeichnet dauerhaft alles auf, was man zur Optimierung der Heizung braucht (Heizkurve, Heizstab, Takten, Warmwasser), und gibt es auf Knopfdruck als ZIP-Paket aus. Das Paket ist so beschrieben, dass ein Mensch oder ein KI-Assistent es ohne Rückfragen auswerten kann.

### Was aufgezeichnet wird

- **Minutenverlauf** in `config/history/JJJJ-MM-TT.ndjson(.gz)`: alle normalisierten Werte, alle Heizkreiswerte (`hc.<id>.*`), Raumwerte (`room.<id>.*`) und zusätzliche Rohwerte (`historyRaw` in `mapping.json`, Muster mit `*`). Pro Minute: Zahlen als Mittel mit Min/Max, Schaltwerte als Anteil „an“, Texte und Zählerstände als letzter Wert. Der laufende Tag wird minütlich fortgeschrieben, am Tageswechsel komprimiert. Bei Neustart geht höchstens die laufende Minute verloren. Tage richten sich nach `TZ`.
- **Einstellungsänderungen** in `config/logs/settings.json`: alle Regler- und Wärmeerzeuger-Einstellungen (Heizkurve, Sollwerte, Heizstab, Warmwasser, Silent-Modus …) mit altem und neuem Wert. Welche Rohwerte als Einstellung gelten, legen `settingsInclude` und `settingsExclude` in `mapping.json` fest. Beim ersten Start wird ein Ausgangsstand gespeichert; ein Wert gilt erst als geändert, wenn er zwei Abfragen lang gleich bleibt. Die Liste steht im Reiter **Protokoll**.
- **Raumdaten** aus `config/rooms.json` (siehe unten).
- **Steckbrief** der Anlage (`config/anlage.json`) und **Notizen** (`config/logs/notes.json`), bearbeitbar unter „Einstellungen“ bzw. „Protokoll“ (mit `EDIT_PASSWORD` geschützt).
- **Tageswerte** (`config/history/daily.json`, Zwischenspeicher): Außentemperatur, Wärme und Strom (aus den Zählern, sonst aus der Leistung integriert), Arbeitszahl mit und ohne Heizstab, Starts und Laufzeit je Start, Warmwasser- und Heizstab-Stunden, Vorlauf Ist − Soll, Mischerstellung, je Raum Abweichung vom Soll, Stunden unter/über Soll, Anteil mit offenem Stellantrieb, Vollständigkeit je Quelle.

### Analyse-Paket herunterladen (Reiter „Verlauf“)

Zeitraum wählen (Schnellwahl 7/30/90 Tage), Raster wählen (1, 5 oder 15 Minuten), bei Bedarf „Vollständigkeit der Daten“ aufklappen, dann **Herunterladen**. Steckbrief und Räume stehen unter „Einstellungen“, Notizen unter „Protokoll“. Ist ein Strompreis eingerichtet, enthält das Paket zusätzlich `stromkosten.csv`.

### Inhalt des Pakets `heizung-analyse_<von>_<bis>.zip`

| Datei | Inhalt |
|---|---|
| `README.md` | Zweck, Zeitraum, App- und EMS-ESP-Version, Geräte, Dateiliste, **Datenwörterbuch** (jede Spalte mit Bedeutung, Einheit, Quellschlüssel, Aggregation), bekannte Lücken, Auswertungshinweise |
| `anlage.json` | Steckbrief, aktuelle Einstellungen und Ausgangsstand, Heizkreise, Räume (ohne Zugangsdaten), Zuordnung der Werte |
| `einstellungen_aenderungen.csv` | Einstellungsänderungen der Heizung, Soll-Temperaturen der Räume (`raum.<id>.soll`) |
| `meldungen.csv` | Meldungen der App |
| `notizen.csv` | Notizen |
| `tageswerte.csv` | Kennzahlen je Tag |
| `verlauf.csv` | Anlage im gewählten Raster (Mittel, Min, Max) |
| `raeume.csv` | Raumwerte im Langformat (Zeit, Raum, Ist, Soll, Ventil, Fenster, Feuchte) |
| `schaltprotokoll.csv`, `warmwasser.csv` | die bestehenden Protokolle, auf den Zeitraum gefiltert |

CSV im Maschinenformat: Komma als Trenner, Dezimalpunkt, UTF-8, Zeit in ISO 8601 mit Zeitzone. Die Excel-CSVs im Reiter Protokoll bleiben unverändert (Semikolon, Dezimalkomma). Zeitraum höchstens 366 Tage, bei mehr als 60 Tagen mindestens 15-Minuten-Raster. Das Paket wird beim Download erzeugt, ohne alles im Speicher zu halten. Es enthält keine IP-Adressen, Hostnamen, Tokens oder Passwörter; Koordinaten sind auf zwei Nachkommastellen gerundet.

Direkt abrufbar: `GET /api/analysis/package?from=2026-11-01&to=2026-11-30&step=300`

### Raumdaten (`config/rooms.json`)

Die Datei wird beim ersten Start als leere Vorlage angelegt; Änderungen werden ohne Neustart übernommen (oder unter „Einstellungen → Räume und Fühler“ bearbeiten). Quellen je Wert:

- `openhab:<Item>` (oder nur der Item-Name) – openHAB-REST (`/rest/items`), Einheiten wie „21.5 °C“ und ON/OFF/OPEN/CLOSED werden umgewandelt
- `ha:<Entität>` (oder nur die Entität, z. B. `sensor.wz_temperatur`) – Home Assistant. Bei `climate.…` wird das passende Attribut automatisch gewählt; ein bestimmtes Attribut geht mit `ha:climate.wz.valve_position`
- `ems:<Schlüssel>` – Rohwert aus EMS-ESP, z. B. `ems:thermostat.hc1.currtemp`
- `push:<Name>` – Wert, der per `POST /api/ingest` kommt

```json
{
  "sources": { "openhab": { "url": "http://openhab:8080", "token": "" } },
  "rooms": [
    { "id": "ogSz", "name": "Schlafzimmer", "floor": "OG", "area": 15, "circuit": "hc1", "lead": false,
      "temp": "openhab:ogSzThermostat_temperatur", "setpoint": "openhab:ogSzThermostat_soll",
      "valve": "openhab:ogSzThermostat_stellantrieb", "window": "openhab:ogSzFenster",
      "humidity": "openhab:ogSzThermostat_feuchte" }
  ]
}
```

`circuit` ordnet den Raum einem Heizkreis zu, `lead: true` markiert einen Führungsraum. Ventilwerte in Prozent werden als Anteil 0–1 gespeichert. Die Ursachen im Schaltprotokoll („Räume unter Soll …“) nutzen diese Raumdaten mit.

**openHAB-API-Token anlegen:** In openHAB (ab 3.0) als Administrator anmelden → unten links auf den Benutzernamen (Profil) → **API-Tokens** → **Neues API-Token erstellen**, Name z. B. `heizung`, Gültigkeitsbereich leer lassen → Token kopieren und in `.env` als `OPENHAB_TOKEN=…` eintragen (oder unter „Einstellungen → Räume“). Ohne Token funktioniert es nur, wenn in openHAB der anonyme Lesezugriff auf die REST-API erlaubt ist.

**Home Assistant verbinden:** Dort unten links auf den Benutzernamen (Profil) → **Sicherheit** → **Langlebige Zugriffstoken** → **Token erstellen**. Adresse und Token unter „Einstellungen → Räume → Verbindung zu Home Assistant“ eintragen (oder in `.env`). Am besten einen eigenen Benutzer ohne Administratorrechte dafür anlegen. Die App liest nur und fragt nur die eingetragenen Entitäten ab.

| Feld | `climate.…` liefert | sonst |
|---|---|---|
| Temperatur | `current_temperature` | Zustand, z. B. `sensor.…` |
| Soll | `temperature` | Zustand, z. B. `number.…` |
| Ventil | `valve_position`, `position` oder `pi_heating_demand`; fehlt alles: heizt/heizt nicht aus `hvac_action` | Zustand in % oder an/aus |
| Feuchte | `current_humidity` | Zustand |
| Fenster | – | `binary_sensor.…` (an = offen) oder Zustand offen/gekippt/geschlossen |

Lehnt Home Assistant den Token ab, versucht es die App erst nach 10 Minuten oder nach dem Speichern eines neuen Tokens wieder, damit Home Assistant die Adresse nicht sperrt.

**Werte per Push liefern** (z. B. aus Node-RED oder einem Skript) – `INGEST_TOKEN` in `.env` setzen, dann:

```sh
curl -X POST http://<host>:8080/api/ingest \
  -H "Authorization: Bearer $INGEST_TOKEN" -H "Content-Type: application/json" \
  -d '{"wz_temp": 21.4, "wz_soll": 21.5, "wz_ventil": "35 %", "wz_fenster": "CLOSED"}'
```

und in `rooms.json` z. B. `"temp": "push:wz_temp"`. Push-Werte gelten 15 Minuten.

Im Demo-Modus werden drei Demo-Räume simuliert, solange `rooms.json` keine eigenen Räume enthält.


### Heizkurve im Analyse-Paket

Die README des Pakets enthält einen Abschnitt „Heizkurve“ mit der Formel für die berechnete Vorlauftemperatur (Gerade zwischen Fußpunkt bei +20 °C und Auslegungstemperatur bei der min. Außentemperatur, über der gedämpften Außentemperatur). Bei jedem Export wird die Formel an den aufgezeichneten Minutenwerten geprüft, mit den Einstellungen, die zum jeweiligen Zeitpunkt galten. Passt sie nicht, steht das dort, zusammen mit einer an die Messwerte angepassten Formel.

### Thermische Desinfektion im Protokoll

Meldet EMS-ESP über `boiler.dhw.disinfecting`, dass gerade desinfiziert wird, stehen Start und Stopp der thermischen Desinfektion im Schaltprotokoll (Gruppe „Betriebsart“), beim Stopp mit der erreichten Speichertemperatur und dem Vergleich mit `boiler.dhw.disinfectiontemp`. Im Warmwasser-Protokoll bekommt die zugehörige Ladung die Markierung „Desinfektion“. Im Analyse-Paket stehen die Einträge in `schaltprotokoll.csv`. `thermostat.dhw.disinfecting` ist dagegen die Einstellung „automatische thermische Desinfektion ein/aus“; Änderungen daran stehen bei den Einstellungsänderungen.

### Seitenumschaltung und eingeklappte Karten

Protokolle und Tageswerte sind in Seiten aufgeteilt, die Anzahl der Einträge pro Seite (10 bis 250) ist je Liste wählbar. Alle Karten außer Schema und Protokollen lassen sich über den Pfeil oder die Überschrift einklappen. Seitengröße, eingeklappte Karten und die Berechnungsgrundlage des Abgleichs merkt sich der Server in `config/ui.json` und in der Tabelle `oberflaeche` der Datenbank. Sie gelten damit auf allen Geräten.

### Hydraulischer Abgleich (Reiter „Räume“)

Die Karte berechnet je Raum den Soll-Durchfluss: `Durchfluss [l/h] = Raumheizlast [W] ÷ (1,163 × Spreizung [K])`.

- **Wärmebedarf des Hauses (Gebäudeheizlast)** – wählbar: aus dem Steckbrief, aus den Messdaten (Wärme fürs Heizen je Tag über der Außentemperatur, linear bis zur Norm-Außentemperatur; ab 5 vollständigen Heiztagen mit mind. 3 K Temperaturspanne) oder geschätzt über Dämmstand × Wohnfläche.
- **Raumheizlast** – eigener Wert (z. B. aus einer Heizlastberechnung) oder anteilig nach Fläche, korrigiert um die Norm-Innentemperatur (Standard 20 °C, Bad 24 °C).
- **Abkühlung des Wassers (Spreizung)** – je Heizkreis einstellbar; Vorgabe 5 K bei Fußbodenheizung, sonst 7 K (Wärmepumpe) bzw. 15 K (Kessel).
- **Norm-Außentemperatur** – aus `thermostat.minexttemp`, sonst −12 °C.
- **Kreise** – Anzahl der Heizkreise (Schleifen) im Raum; angezeigt wird dann der Wert je Kreis, so wie er am Verteiler einzustellen ist.
- **Empfehlung** – aus Raumtemperatur und Ventilöffnung der letzten 48 Stunden. Führungsräume werden mit der Zieltemperatur aus dem Heizkurven-Assistenten verglichen (±0,2 K), alle anderen mit dem Soll des Thermostats (±0,5 K). „Mehr Durchfluss“ nur bei weit offenem Ventil (ab 70 %), „Weniger Durchfluss“ nur, wenn das Ventil mindestens 40 % offen ist; sonst liegt die Ursache nicht am Durchfluss.

Raumheizlast, Norm-Innentemperatur und Anzahl der Kreise werden als optionale Felder `heizlast_w`, `norm_innen_c` und `kreise` in `config/rooms.json` gespeichert. Die übrigen Parameter merkt sich der Server (`config/ui.json`). Das Ergebnis ist ein Richtwert und ersetzt keine Heizlastberechnung nach DIN EN 12831.

### Räume ohne eigenen Thermostat

Hängt das Ventil eines Raums am Thermostat eines anderen (z. B. Küche und HWR am Thermostat des Esszimmers), wählt man in der Karte „Räume“ unter **Ventil gesteuert über** den steuernden Raum. Felder für Temperatur, Soll und Ventil bleiben dann leer. Der Raum übernimmt die Ventilstellung des Thermostats, erscheint in der Karte „Thermostate“ als weiterer Kreis des steuernden Raums und im hydraulischen Abgleich als eigene Zeile mit eigenem Durchfluss. Gespeichert wird das optionale Feld `thermostat` in `config/rooms.json`; Verweise auf nicht vorhandene Räume, auf sich selbst oder über mehrere Stufen werden abgelehnt.

### Temperaturen im Reiter „Räume“

Je Raum eine Zeile mit Temperatur, Soll, Ventil und Bewertung („passt“, „zu kühl“, „wärmer“). Der Führungsraum wird mit dem Ziel aus dem Reiter „Heizkurve“ verglichen (±0,2 °C), alle anderen mit dem Soll des Thermostats (±0,5 °C). Ist ein Raum bei geschlossenem Ventil wärmer, wird das neutral angezeigt. Aufgeklappt erscheinen der Verlauf der letzten 24 Stunden, die Statistik des gewählten Zeitraums und die empfangenen Werte mit Quelle, Rohwert und Alter.


## Datenbank

Die `docker-compose.yml` legt eine PostgreSQL-Datenbank mit an (Container `ems-heizung-db`, Daten in `./db-data`). Dort landet alles dauerhaft, gelöscht wird nichts:

| Tabelle | Inhalt |
|---|---|
| `verlauf` | Minutenverlauf: Mittel (`v`), Min/Max (`lo`/`hi`) aller Werte einschließlich Räume |
| `rohwerte` | Alle übrigen EMS-ESP-Werte bei Änderung (Zahlen höchstens alle 5 Minuten) |
| `schaltungen`, `einstellungen`, `warmwasser` | Die drei Protokolle |
| `tageswerte` | Tageswerte der Analyse |
| `strompreise`, `meldungen` | Tibber-Preis je Stunde, gesendete Meldungen |
| `notizen` | Notizen, gelöschte sind mit `geloescht` markiert |
| `oberflaeche` | Seitengrößen, eingeklappte Karten, Berechnungsgrundlage |
| `konfiguration` | Jeder Stand von Steckbrief, Räumen, Layout, Mapping und Einstellungen – ohne Adressen und Token der Smart-Home-Systeme |

Die Ansicht `verlauf_werte` (`t`, `key`, `zahl`, `wert`) macht aus dem Verlauf eine Zeile je Wert.

**Dateien bleiben die Grundlage.** Oberfläche und Analyse-Paket lesen weiter aus `config/`. Beim ersten Start übernimmt die App alle vorhandenen Dateien. Fällt die Datenbank aus, läuft die App weiter und trägt später nach. Der Zustand steht im Reiter „Verlauf“ unter „Vollständigkeit der Daten“ und in `/api/db`. „Leeren“ bei den Protokollen leert nur die Dateien, die Datenbank behält die Einträge. Im Demo-Modus wird nichts in die Datenbank geschrieben.

**Abfragen**

```bash
docker compose exec ems-heizung-db psql -U ems ems
```
```sql
-- Außentemperatur und Vorlauf je Stunde
SELECT date_trunc('hour', t) AS stunde, round(avg((v->>'outdoorTemp')::numeric), 1) AS aussen, round(avg((v->>'flowTemp')::numeric), 1) AS vorlauf
FROM verlauf WHERE t > now() - interval '2 days' GROUP BY 1 ORDER BY 1;
-- alle vorhandenen Werte
SELECT DISTINCT key FROM verlauf_werte WHERE t > now() - interval '1 hour' ORDER BY 1;
```

**Sichern und Zurückspielen**

```bash
docker compose exec -T ems-heizung-db pg_dump -U ems -Fc ems > ems-$(date +%F).dump
docker compose exec -T ems-heizung-db pg_restore -U ems -d ems --clean --if-exists < ems-2026-12-24.dump
```

`./db-data` nicht im laufenden Betrieb kopieren, die Kopie kann unbrauchbar sein.

**Zugriff von außen (z. B. Grafana).** Die Datenbank hat absichtlich kein Netzwerk. Wer es braucht, gibt ihr in `docker-compose.override.yml` eines und legt einen Benutzer an, der nur lesen darf:

```yaml
services:
  ems-heizung-db:
    network_mode: !reset null
    networks: [monitoring]
networks:
  monitoring:
    external: true
```
```bash
docker compose up -d
docker compose exec ems-heizung-db psql -U ems ems -c "CREATE ROLE grafana LOGIN PASSWORD 'eigenes-passwort'" -c "GRANT pg_read_all_data TO grafana"
docker compose exec ems-heizung-db sh -c 'sed -i "1i host ems grafana all scram-sha-256" "$PGDATA/pg_hba.conf"'
docker compose exec ems-heizung-db psql -U ems ems -c "SELECT pg_reload_conf()"
```

## Bedienung

**Aktualisieren:** Auf dem Handy die Seite am oberen Rand herunterziehen und loslassen. Alle Werte der Ansicht werden neu geladen, ungespeicherte Eingaben bleiben stehen. Läuft auf dem Server eine neuere Version, lädt die Seite komplett neu.

**Diagramme:** Antippen oder Anklicken zeigt die Werte und lässt sie stehen, erneutes Antippen oder ein Tipp daneben blendet sie aus. Vergrößern mit zwei Fingern, Doppeltippen oder Strg + Mausrad, danach seitlich verschieben; „Ganzer Bereich“ setzt zurück. Im Reiter „Verlauf“ werden beim Vergrößern feinere Werte nachgeladen. Mit der Tastatur: Pfeiltasten blättern, `+`/`-` vergrößern, Esc blendet aus.

**Zoom:** Die Seite selbst lässt sich nicht vergrößern, nur Schema und Diagramme. Im Schema rechts unten: **−**, **+** und **Ganze Anlage**. Außerdem Strg/⌘ + Mausrad (zoomt auf die Mausposition), Doppelklick (2×, beim Höchstwert zurück), Zwei-Finger-Geste auf Touchgeräten und die Tasten `+`, `-`, `0`. Vergrößert lässt sich das Schema durch Ziehen verschieben; im Bearbeitungsmodus mit der mittleren Maustaste, mit gedrückter Alt- oder Leertaste.

## Bearbeitungsmodus

Oben rechts auf **Bearbeiten** tippen. Dann:

- **Element ziehen** zum Verschieben (Raster 10 px, abschaltbar), **Ecke unten rechts** für die Größe, Pfeiltasten zum Feinjustieren (Umschalt = 10 px)
- **Magnet**: Ist eine Leitung fast gerade (Versatz < 15 px), rastet das Element beim Ziehen so ein, dass sie exakt gerade wird (abschalten mit „Raster“). Versätze bis 4 px werden ohnehin gerade gezeichnet
- **Mehrfachauswahl**: mit gedrückter **Strg** (Mac: Cmd) weitere Elemente anklicken – oder Knopf „Mehrfach“ (Touch). Ein markiertes Element ziehen verschiebt alle; Pfeiltasten, „Waagerecht/Senkrecht ausrichten“ (an der Mitte des zuerst gewählten Elements) und Löschen wirken auf die ganze Auswahl
- Die Werkzeugleiste bleibt im Bearbeitungsmodus oben stehen; andere Bereiche der Seite sind währenddessen ausgeblendet
- **Element antippen** öffnet die Eigenschaften: Position, Größe, Datenbindungen, Titel, Stil, *Drehen 90°*, *Duplizieren*, *Nach vorne/hinten*, *Löschen*
- **+ Element** fügt Kessel, Pumpe, 3-Wege-Ventil/Mischer, Speicher, Heizkörper/Fußboden, Kollektor, Heizkreis-Info, Messwert, Text, Bereich oder Abzweig hinzu
- **Verbinden**: erst einen Anschluss, dann einen zweiten antippen – die Leitung wird automatisch rechtwinklig mit runden Bögen verlegt und folgt beim Verschieben
- **Leitung antippen**: Medium (Vorlauf, Rücklauf, Sole …; „automatisch“ erkennt es an der Temperaturbindung), Temperatur- und Strömungsbindung, Temperaturversatz, *Abzweig einfügen*, *Richtung umkehren* (Strömungsrichtung der Animation), Verlauf über den Punkt in der Mitte verschieben
- **Rückgängig** (Strg+Z), **Standard** (automatisches Layout), **Export/Import** als JSON
- **Speichern** schreibt `config/layout.json`; ohne gespeichertes Layout passt sich das Standard-Layout automatisch an die vorhandenen Heizkreise an

**Datenbindungen** sind Namen aus dem normalisierten Datensatz, z. B. `flowTemp`, `returnTemp`, `dhwTemp`, `burnerPower`, abgeleitete Werte wie `heatOn`, `dhwOn`, `anyFlow`, `ret`, `tankBottom`, Heizkreiswerte wie `hc.hc2.flow`, `hc.hc2.active`, `hc.hc2.valve` oder beliebige Rohwerte mit `raw.` davor, z. B. `raw.boiler.exhausttemp`. Das Eingabefeld schlägt alle verfügbaren Namen vor. *Ausblenden ohne* blendet ein Element aus, solange der genannte Wert fehlt.

## Endpunkte

- `/` – Oberfläche
- `/api/state` – aktueller Zustand als JSON (normalisiert und Rohdaten)
- `/api/events` – Live-Stream (Server-Sent Events)
- `/api/layout` – Layout lesen (GET), speichern (PUT), zurücksetzen (DELETE)
- `/api/logs/events` – Schaltprotokoll (JSON), `/api/logs/events.csv` – als CSV, DELETE leert
- `/api/logs/dhw` – Warmwasser-Protokoll (JSON), `/api/logs/dhw.csv` – als CSV
- `/api/history?from=&to=&step=60|300|900&keys=a,b` – Minutenverlauf als JSON
- `/api/ui` – gemerkter Zustand der Oberfläche (GET, PUT; nur bekannte Schlüssel)
- `/api/rooms/items` – vorhandene Items aus openHAB und Home Assistant (mit `EDIT_PASSWORD` geschützt)
- `/api/chart?from=&to=&keys=` (Millisekunden), `/api/chart/keys` – Diagrammdaten und verfügbare Werte
- `/api/heizkurve`, `/api/vergleich`, `/api/energie` – Auswertungen
- `/api/einstellungen` (GET, PUT), `/api/tibber/test`, `/api/meldungen/test` (POST), `/api/meldungen` – Strompreis, Zieltemperatur, Benachrichtigungen
- `/api/uhrzeit` – Uhrzeit der Heizung und Abweichung (GET), stellen mit `{"art":"zeit"}` oder `{"art":"ntp"}` (POST, mit `EDIT_PASSWORD` geschützt)
- `/api/db` – Zustand der Datenbank (Verbindung, Umfang)
- `/api/analysis/summary?from=&to=` – Tageswerte und Datenlage, `/api/analysis/package?from=&to=&step=` – Analyse-Paket (ZIP)
- `/api/logs/settings` – Einstellungsänderungen
- `/api/rooms` – Raumdaten (GET), Raumkonfiguration speichern (PUT), `/api/ingest` – Werte für `push:` (POST, `INGEST_TOKEN`)
- `/api/anlage` – Steckbrief (GET/PUT), `/api/notes` – Notizen (GET/POST, `/api/notes/<id>` PUT/DELETE)
- `/healthz` – Healthcheck

## Fehlersuche

- **Offline / Zeitüberschreitung**: IP statt `ems-esp.local` verwenden, vom Docker-Host prüfen: `curl http://IP/api/boiler`
- **HTTP 401/403**: Lesezugriff in EMS-ESP geschützt → `EMSESP_TOKEN` setzen
- **Uhrzeit der Heizung lässt sich nicht stellen**: Zum Schreiben braucht EMS-ESP den Token eines Administrators in `EMSESP_TOKEN` (in EMS-ESP unter „Sicherheit“). Der Nur-Lesen-Modus in EMS-ESP muss aus sein. Manche Regler lassen das Stellen nicht zu
- **„Speichern fehlgeschlagen: Keine Schreibrechte auf /app/config“**: Image neu bauen (`docker compose up -d --build`) – der Container korrigiert die Rechte dann selbst. Sofort-Lösung ohne Neubau: auf dem Host `sudo chown -R 1000:1000 ./config`.
- **`git pull` meldet „lokale Änderungen … docker-compose.yml“**: eigene Werte nach `.env` übernehmen, dann `git checkout -- docker-compose.yml && git pull` (siehe unten).
- **Es wird noch die alte Ansicht angezeigt**: 1) Image neu bauen (`git pull && docker compose up -d --build`) – die Version steht unten auf der Seite und im Container-Log. 2) Ein im Bearbeitungsmodus gespeichertes Layout (`config/layout.json`) bleibt bei Updates erhalten; ist es älter als das aktuelle Standard-Layout, erscheint oben ein Hinweis mit „Neues Standard-Layout übernehmen“. 3) Browser-Cache: Strg+F5.
- **Wert fehlt („–“)**: Unter „Alle Werte von EMS-ESP“ den passenden Schlüssel suchen und in `config/mapping.json` eintragen

## Hinweise zur Wärmepumpe

Die Zuordnungen für elektrische Leistung (`boiler.hpcurrpower`) und Heißgas (`boiler.hphotgas`) sind Annahmen – je nach Gerät und EMS-ESP-Version heißen die Werte anders oder fehlen. Unter „Alle Werte von EMS-ESP“ prüfen und ggf. in `config/mapping.json` anpassen. Ohne elektrische Leistung wird die Arbeitszahl aus den Energiezählern (`nrgtotal` / `nrgconstotal`) berechnet.

![Beispiel Erdwärmepumpe hell](docs/beispiel-erdwaermepumpe-light.png)

![Beispiel Gaskessel](docs/beispiel-gaskessel-dark.png)
