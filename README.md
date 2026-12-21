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
- Live-Updates per Server-Sent Events, keine externen Abhängigkeiten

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

Alle Werte werden in `.env` gesetzt (`HTTP_PORT` ändert zusätzlich den Port auf dem Host).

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
| `EDIT_PASSWORD` | – | Optionales Passwort zum Speichern des Layouts |
| `EVENT_LOG_MAX` | `5000` | Max. Einträge im Schaltprotokoll |
| `PORT` | `8080` | Port im Container |

Geräte, die EMS-ESP nicht kennt, werden erkannt und nur noch gelegentlich erneut abgefragt.

## Werte zuordnen (`config/mapping.json`)

Beim ersten Start wird `config/mapping.json` aus der Vorlage `mapping.default.json` angelegt. Änderungen werden **ohne Neustart** übernommen.

Schlüssel haben die Form `<gerät>.<shortname>`, verschachtelte Werte mit Punkt:

- `boiler.curflowtemp`
- `boiler.dhw.curtemp` (EMS-ESP 3.7+) bzw. `boiler.wwcurtemp` (ältere Versionen)
- `thermostat.hc1.seltemp`
- `mixer.hc2.valvestatus`

Pro Wert sind mehrere Kandidaten möglich, der erste vorhandene gewinnt – so funktionieren ältere und neuere EMS-ESP-Versionen. **Alle verfügbaren Schlüssel** stehen in der Oberfläche unten unter „Rohdaten“.

Heizkreise unter `circuits`:

```json
{ "id": "hc2", "name": "Fußbodenheizung", "type": "floor", "mixed": "auto", "values": { "...": [] } }
```

- `type`: `radiator` oder `floor`
- `mixed`: `true`, `false` oder `auto` (gemischt, sobald eine Mischerstellung vorhanden ist)
- `enabled: false` blendet einen Kreis aus; Kreise ohne Daten werden automatisch ausgeblendet

Schaltwerte wie `on/off`, `true/false`, `1/0` oder `an/aus` werden automatisch erkannt.

> Der Container startet kurz als root, setzt die Rechte von `./config` auf `PUID:PGID` (Standard `1000:1000`) und läuft dann unprivilegiert weiter. Soll `./config` deinem eigenen Benutzer gehören, setze `PUID`/`PGID` in der `docker-compose.yml` auf dessen IDs (`id -u`, `id -g`).

## Warmwasser-Protokoll

![Warmwasser-Protokoll](docs/warmwasser-protokoll.png)

Reiter **Protokoll** (direkt: `http://<host>:8080/#protokoll`). Der Server erfasst jede Warmwasserladung – auch ohne geöffneten Browser – mit Start/Ende, Dauer, Speichertemperatur vorher/nachher, Soll, max. Vorlauf, Wärme und Strom (aus Leistungswerten integriert, sonst aus den Energiezählern), Arbeitszahl, Heizstab-Minuten, Verdichter-/Brennerstarts und Außentemperatur. Dazu eine Übersicht (heute / 7 Tage) und CSV-Export (`/api/logs/dhw.csv`, Excel-tauglich mit Semikolon).

Gespeichert wird in `config/logs/dhw.json` (Standard max. 3000 Einträge, `DHW_LOG_MAX`; Ordner über `LOG_DIR` änderbar). Ladungen unter 30 Sekunden werden ignoriert. Leeren ist mit `EDIT_PASSWORD` geschützt.

**Kreuzungen:** Wo sich zwei Leitungen ohne Verbindung kreuzen, springt standardmäßig die waagerechte in einem Bogen über die senkrechte. Bei einer Leitung lässt sich unter *Bei Kreuzungen* festlegen, dass sie selbst springt (auch senkrecht) oder die andere Leitung springt.

**T-Stücke:** Verlassen zwei Leitungen einen Abzweig in dieselbe Richtung und liegen ein Stück übereinander, mündet die kürzere automatisch mit einem T-Stück in die andere. Das gemeinsame Stück zeigt die Strömung der Leitung, die gerade strömt.

**Kältekreis-Fühler:** Bei den Darstellungen mit Gefäß zeigt die Wärmepumpe dezent die Temperaturen im Kältekreis, sofern EMS-ESP sie liefert: Verdichter ein/aus (TR5/TR6), Verflüssiger ein/aus (TR7/TR3), Verdampfer ein (TR4), Verdampfungs-/Verflüssigungstemperatur (PL1/PH1) und Verdichtertemperatur (TR1). Ein Tooltip nennt den Fühler; die Zuordnung lässt sich in `mapping.json` (`hpCompIn`, `hpCompOut`, `hpCondIn`, `hpCondOut`, `hpEvapIn`, `hpCompTemp`, `hpLowPTemp`, `hpHighPTemp`) oder am Element ändern.

## Schaltprotokoll

Unter *Protokoll* steht zusätzlich das Schaltprotokoll. Es erfasst jeden Schaltvorgang von Kompressor bzw. Brenner, Heizstab (mit Stufe), Heizungs-, Sole-, Zirkulations-, Solar- und Heizkreispumpen, Umschaltventil Warmwasser, Mischern sowie Wechsel der Betriebsart. Zu jedem Eintrag gehören:

- **Ursache (abgeleitet)** – z. B. *„Warmwasserbereitung: Speicher 44,0 °C liegt 6,0 K unter dem Warmwasser-Soll 50,0 °C“* oder *„Heizanforderung: Vorlauf 32,4 °C unter Vorlauf-Soll 34,0 °C; Heizkreis 1: Raum 20,8 °C unter Soll 21,0 °C“*
- **Datengrundlage** – die Messwerte zum Schaltzeitpunkt, auf denen die Ableitung beruht (Temperaturen, Sollwerte, Betriebsart, Leistung, Raumwerte …)

EMS-ESP liefert keine Begründungen der Regelung. Die Ursache wird aus den Werten abgeleitet; ist sie nicht eindeutig (z. B. Sperrzeit des Netzbetreibers, Taktsperre), steht das im Eintrag. Neue Fehlercodes (`lastcode` von Bedieneinheit, Wärmeerzeuger, Mischermodul …) erscheinen als eigene Einträge unter *Störungen*, mit Bedeutung (soweit bekannt), Zeitraum und den Messwerten zu diesem Zeitpunkt – auch wenn sie auftraten, während die App nicht lief. Schaltvorgänge werden mit der Genauigkeit des Abfrageintervalls (`POLL_INTERVAL`) erkannt. Filter nach Kategorie, CSV-Export; gespeichert in `config/logs/events.json`.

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
- `/healthz` – Healthcheck

## Fehlersuche

- **Offline / Zeitüberschreitung**: IP statt `ems-esp.local` verwenden, vom Docker-Host prüfen: `curl http://IP/api/boiler`
- **HTTP 401/403**: Lesezugriff in EMS-ESP geschützt → `EMSESP_TOKEN` setzen
- **„Speichern fehlgeschlagen: Keine Schreibrechte auf /app/config“**: Image neu bauen (`docker compose up -d --build`) – der Container korrigiert die Rechte dann selbst. Sofort-Lösung ohne Neubau: auf dem Host `sudo chown -R 1000:1000 ./config`.
- **`git pull` meldet „lokale Änderungen … docker-compose.yml“**: eigene Werte nach `.env` übernehmen, dann `git checkout -- docker-compose.yml && git pull` (siehe unten).
- **Es wird noch die alte Ansicht angezeigt**: 1) Image neu bauen (`git pull && docker compose up -d --build`) – die Version steht unten auf der Seite und im Container-Log. 2) Ein im Bearbeitungsmodus gespeichertes Layout (`config/layout.json`) bleibt bei Updates erhalten; ist es älter als das aktuelle Standard-Layout, erscheint oben ein Hinweis mit „Neues Standard-Layout übernehmen“. 3) Browser-Cache: Strg+F5.
- **Wert fehlt („–“)**: Unter „Rohdaten“ den passenden Schlüssel suchen und in `config/mapping.json` eintragen

## Hinweise zur Wärmepumpe

Die Zuordnungen für elektrische Leistung (`boiler.hpcurrpower`) und Heißgas (`boiler.hphotgas`) sind Annahmen – je nach Gerät und EMS-ESP-Version heißen die Werte anders oder fehlen. Unter „Rohdaten“ prüfen und ggf. in `config/mapping.json` anpassen. Ohne elektrische Leistung wird die Arbeitszahl aus den Energiezählern (`nrgtotal` / `nrgconstotal`) berechnet.

![Beispiel Erdwärmepumpe hell](docs/beispiel-erdwaermepumpe-light.png)

![Beispiel Gaskessel](docs/beispiel-gaskessel-dark.png)
