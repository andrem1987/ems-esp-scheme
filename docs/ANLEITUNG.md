# Anleitung: alle Werte und Eigenschaften

Diese Anleitung erklärt, was die einzelnen Werte in der App bedeuten, welche Eigenschaften du einstellen kannst und wie du beides liest. Zu jedem Wert gibt es ein Beispiel. Einrichtung, Datenbank und Fehlersuche stehen in der [README](../README.md).

Die Beispiele stammen überwiegend von einer Erdwärmepumpe mit Fußbodenheizung an einem Wintertag bei etwa 6 °C. Sie zeigen, wie ein Wert aussieht. **Es sind keine Empfehlungen für deine Anlage.** Werte von Gaskesseln und Solaranlagen sind frei gewählt.

## Inhalt

- [Grundbegriffe](#grundbegriffe)
- [Reiter „Anlage“](#reiter-anlage)
- [Reiter „Verlauf“](#reiter-verlauf)
- [Reiter „Heizkurve“](#reiter-heizkurve)
- [Reiter „Räume“](#reiter-räume)
- [Reiter „Energie“](#reiter-energie)
- [Reiter „Protokoll“](#reiter-protokoll)
- [Reiter „Einstellungen“](#reiter-einstellungen)
- [Messwerte der Heizung](#messwerte-der-heizung)
- [Einstellungen der Heizung](#einstellungen-der-heizung)
- [Schema bearbeiten: Elemente und Leitungen](#schema-bearbeiten-elemente-und-leitungen)
- [Namen der Werte in der App](#namen-der-werte-in-der-app)
- [Dateien im Analyse-Paket](#dateien-im-analyse-paket)
- [Einstellungen in der Datei .env](#einstellungen-in-der-datei-env)
- [Häufige Fragen](#häufige-fragen)

## Grundbegriffe

### Einheiten

| Einheit | Bedeutung | Beispiel |
|---|---|---|
| °C | Temperatur oder Abstand zwischen zwei Temperaturen. In Dateien des Analyse-Pakets heißt der Abstand K (Kelvin), 1 K = 1 °C Unterschied | Vorlauf 30 °C, Rücklauf 25 °C: 5 °C Unterschied |
| K·min | Wärmedefizit: fehlende Grad × Minuten | 5 °C zu kalt für 60 Minuten = 300 K·min |
| % | Drehzahl, Leistung, Öffnung oder Luftfeuchte | Mischer 100 % = ganz offen |
| l/min, l/h | Durchfluss. 1 l/min = 60 l/h | 12 l/min = 720 l/h |
| kW | Wärmeleistung in diesem Moment | 2,4 kW |
| W | Elektrische Leistung in diesem Moment. 1.000 W = 1 kW | 434 W |
| kWh | Energiemenge über eine Zeit | 2 kW für 3 Stunden = 6 kWh |
| min seit Mitternacht | Uhrzeit bei manchen Einstellungen. Durch 60 teilen | 1320 ÷ 60 = 22:00 Uhr |
| Anteil 0–1 | Wie lange etwas im Zeitraum an oder offen war | 0,25 in 60 Minuten = 15 Minuten an |

### Begriffe

| Begriff | Bedeutung | Beispiel |
|---|---|---|
| Vorlauf | Warmes Wasser auf dem Weg zur Heizung | 30,6 °C |
| Rücklauf | Abgekühltes Wasser auf dem Weg zurück | 25,4 °C |
| Spreizung (Abkühlung des Wassers) | Vorlauf minus Rücklauf | 30,6 − 25,4 = 5,2 °C |
| Soll und Ist | Gewünschter und gemessener Wert | Vorlauf-Soll 28 °C, Ist 30,6 °C |
| Gedämpfte Außentemperatur | Geglättete Außentemperatur. Kurze Schwankungen wirken dadurch kaum auf die Heizung | Es fällt abends von 8 auf 3 °C, gedämpft sind es erst einmal noch 7 °C |
| Heizkurve | Regel, wie warm der Vorlauf bei welcher Außentemperatur sein soll | bei 7 °C außen 28 °C Vorlauf |
| Arbeitszahl | Erzeugte Wärme ÷ verbrauchter Strom. Höher ist besser | 41 kWh Wärme ÷ 8 kWh Strom ≈ 5,1 |
| Kompressor | Herz der Wärmepumpe. In manchen Dateien heißt er Verdichter | läuft mit 34 % Drehzahl |
| Heizstab | Elektrische Zusatzheizung. Aus 1 kWh Strom wird nur 1 kWh Wärme | 6 kW, 1 Stunde an = 6 kWh Strom |
| Mischer | Mischt kühles Rücklaufwasser zum Vorlauf, wenn dieser zu warm ist | 70 % offen: 30 % der Stellung lassen Rücklaufwasser zu |
| Führungsraum | Raum, an dem die App die Heizkurve bewertet. Am besten ein großer, viel genutzter Raum mit offenem Ventil | Wohnzimmer |
| Hydraulischer Abgleich | Jeder Raum bekommt so viel Wasser, wie er braucht | Wohnzimmer 3,4 l/min, Bad 1,3 l/min |
| Takten | Der Kompressor startet oft und läuft jedes Mal nur kurz. Das kostet Lebensdauer | 40 Starts am Tag mit je 10 Minuten |
| Thermische Desinfektion | Der Speicher wird stark erwärmt, um Legionellen abzutöten | dienstags um 02:00 Uhr auf 62 °C |

## Reiter „Anlage“

### Kacheln unter dem Schema

Eine Zeile fehlt, wenn die Heizung den Wert nicht liefert.

| Kachel | Zeile | Bedeutung | Beispiel |
|---|---|---|---|
| Wärmepumpe | Betriebsart | Womit die Wärmepumpe beschäftigt ist | Heizen |
| | Kompressor | Drehzahl oder aus | 34 % |
| | Wärmeleistung | Erzeugte Wärme in diesem Moment | 2,4 kW |
| | Stromaufnahme | Verbrauchter Strom in diesem Moment | 434 W |
| | Arbeitszahl gerade | Wärmeleistung ÷ Stromaufnahme | 2.400 W ÷ 434 W = 5,5 |
| | Vorlauf ist / soll | Gemessen und gewünscht | 30,6 / 28 °C |
| | Rücklauf | Zurückkommendes Wasser | 25,4 °C |
| | Temperaturunterschied | Vorlauf minus Rücklauf | 5,2 °C |
| | Durchfluss | Wasser durch die Wärmepumpe | 11,2 l/min |
| | Anlagendruck | Wasserdruck der Heizung | 1,6 bar |
| | Heizungspumpe | Drehzahl der Umwälzpumpe | 32 % |
| | Heizstab | Aus, an oder Stufe | aus |
| Erdwärme und Kältekreis | Sole aus dem Erdreich / zurück ins Erdreich | Temperaturen des Solekreises | 7,4 / 4,6 °C |
| | Abkühlung der Sole | Unterschied der beiden | 2,8 °C |
| | Solepumpe | Drehzahl | 41 % |
| | Heißgas am Kompressor | Kältemittel nach dem Kompressor | 49,8 °C |
| | Verflüssiger | Heizwasser am Verflüssiger | 30,4 °C |
| Wärmeerzeuger (Kessel) | Brenner, Kesselpumpe | Leistung oder aus | 34 % |
| | Kesseltemperatur, Abgas | Temperaturen im Kessel | 58 °C, 62 °C |
| | Flammenstrom | Zeigt, dass die Flamme brennt | 24 µA |
| | Servicecode, Letzter Fehler | Codes des Kessels | 0Y |
| Warmwasser | Speicher / Soll | Temperatur oben und eingestellter Wert | 47,2 °C / 50 °C |
| | Speicher unten | Bestimmt meist, wann geladen wird | 42,2 °C |
| | Wird geladen, Zirkulation | Zustand | nein, aus |
| Heizkreis | Außentemperatur, gedämpft | Fühlerwert und geglätteter Wert | 6,1 °C, 6,0 °C |
| | Vorlauf ist / soll | Wasser nach dem Mischer | 27,6 / 28 °C |
| | Raum gemessen | Nur mit Raumfühler der Heizung | 21,4 °C |
| | Raum-Soll am Regler | Ohne Raumfühler verschiebt es nur die Heizkurve | 22 °C |
| | Betriebsart, Mischer offen, Heizkreispumpe | Zustand des Heizkreises | Manuell, 100 %, an |
| Solar | Kollektor, Speicher unten, Differenz, Solarpumpe | Zustand der Solaranlage | 68 °C, 42 °C, 26 K, 55 % |
| Zähler gesamt | Wärme erzeugt, Strom verbraucht, davon Heizstab | Seit Inbetriebnahme | 36.718, 12.116, 3.992 kWh |
| | Arbeitszahl | Wärme ÷ Strom seit Inbetriebnahme, Heizstab eingerechnet | 36.718 ÷ 12.116 = 3,03 |
| | Kompressorstarts, Kompressorlaufzeit | Zählerstände | 8.184, 9.447 h |
| | Laufzeit je Start | Laufzeit ÷ Starts. Länger ist schonender | 69 min |

### Was schaltet als Nächstes?

| Angabe | Bedeutung | Beispiel |
|---|---|---|
| Zustand und Dauer | Was gerade gilt und seit wann | Kompressor läuft seit 42 min |
| Voraussichtlich | Schätzung bei gleichbleibendem Trend | Warmwasserladung in etwa 3 h |
| Blauer Bereich | Hier schaltet das Gerät ein | Speicher unten unter 42 °C |
| Oranger Bereich | Hier schaltet es aus | Heizwasser bei 55 °C |
| Punkt mit Pfeil | Aktueller Wert und Richtung | 44,1 °C, fallend |
| Einstellung / gelernt / Annahme | Herkunft der Schwelle: aus der Heizung, aus den letzten 7 Tagen oder ein üblicher Wert | gelernt |

### Alle Werte von EMS-ESP

Die vollständige Liste, so wie EMS-ESP sie liefert. Das Suchfeld filtert, zum Beispiel nach `flowtemp` oder `hc1`. Was die Schlüssel bedeuten, steht unter [Messwerte der Heizung](#messwerte-der-heizung) und [Einstellungen der Heizung](#einstellungen-der-heizung).

## Reiter „Verlauf“

| Feld | Bedeutung | Beispiel |
|---|---|---|
| 24 h, 7 Tage, 30 Tage, 1 Jahr, Alles | Zeitraum. Je länger, desto gröber das Raster | 7 Tage = ein Punkt alle 15 min |
| Anzeigen | Vorlage: Heizkurve, Raumtemperaturen, Ventile der Räume, Luftfeuchte, Wärmepumpe, Warmwasser, Solekreis, Heizstab | Heizkurve |
| Werte einzeln auswählen | Bis zu 8 eigene Werte | Vorlauf und Sole warm |
| Gruppe „Nur im Betrieb“ | Nur Minuten, in denen der Kompressor seit mindestens 5 Minuten läuft. Ohne die Pausen sind Temperaturen besser vergleichbar | `lauf.brineIn` 6,9 °C |
| Änderungen und Notizen als Linien zeigen | Gestrichelte Linien im Diagramm | Auslegungstemperatur 35 → 34 |
| CSV | Speichert die angezeigten Werte | für eine Tabellenkalkulation |

**Vollständigkeit der Daten** zeigt je Quelle, wie viel Prozent der Minuten vorhanden sind. 100 % heißt: keine Lücke. 60 % an einem Tag heißt: Gut 9 von 24 Stunden fehlen.

## Reiter „Heizkurve“

### So rechnet die Heizung

Die App bestimmt aus den Sollwerten deines Reglers eine Formel. Sie stammt nicht vom Hersteller, die Zahlen F und p sind für jede Anlage anders. F liegt in der Nähe des eingestellten Fußpunkts (`baseflowtemp`), muss ihm aber nicht genau entsprechen:

`Vorlauf = F + (Auslegungstemperatur − F) × ((20 − gedämpfte Außentemperatur) ÷ (20 − kältester Tag))^p`

**Beispiel** mit Auslegungstemperatur 34 °C, kältestem Tag −12 °C, F = 22 und p = 0,8:

| Gedämpfte Außentemperatur | Rechnung | Vorlauf-Soll |
|---|---|---|
| 7 °C | 22 + 12 × (13 ÷ 32)^0,8 | 27,8 °C |
| −5 °C | 22 + 12 × (25 ÷ 32)^0,8 | 31,8 °C |
| −12 °C | 22 + 12 × 1 | 34,0 °C |

Eine Änderung der Auslegungstemperatur wirkt bei Kälte also stärker als bei mildem Wetter: 1 °C mehr Auslegung sind bei −12 °C genau 1 °C mehr Vorlauf, bei 7 °C nur etwa 0,5 °C.

### Felder

| Feld | Bedeutung | Beispiel |
|---|---|---|
| Gewünschte Raumtemperatur | Zielbereich für die Führungsräume | 22 bis 22,5 °C |
| Vorschlag | Neue Auslegungstemperatur, höchstens 3 °C je Schritt. Die App ändert nichts an der Heizung, du stellst den Wert selbst ein | 35 → 34 °C |
| Durchgezogene Linie | Bereich, in dem es Messwerte gibt | 3 bis 11 °C außen |
| Gestrichelte Linie | Nur geschätzt | unter 3 °C außen |

Bewertet wird die Nacht von 22 bis 8 Uhr, weil dann Sonne und Kochen nicht stören. Nach einer Änderung zählen die ersten 24 Stunden nicht mit.

### Was hat eine Änderung bewirkt?

| Zeile | Bedeutung | Beispiel vorher → nachher |
|---|---|---|
| Außentemperatur | Mittel beider Zeiträume | 6,8 → 2,1 °C |
| Raumtemperatur | Mittel der Führungsräume | 22,8 → 22,4 °C |
| Ventile offen | Weit offen ist gut: Dann bremsen die Thermostate nicht | 65 → 92 % |
| Vorlauf im Heizbetrieb | Mittlerer Vorlauf | 30,9 → 29,8 °C |
| Strom zum Heizen je Grad und Tag | Tagesverbrauch ÷ (20 °C − Außentemperatur). Macht milde und kalte Tage vergleichbar | 7 kWh ÷ 13,2 °C = 0,53 |
| Heizwärme je Grad und Tag | Dasselbe für die Wärme | 36 kWh ÷ 13,2 °C = 2,73 |

Bei Warmwasseränderungen stehen dort Speichertemperatur, Wärme, Strom, Arbeitszahl, Heizstab und Starts je Tag.

## Reiter „Räume“

### Temperaturen

| Angabe | Bedeutung | Beispiel |
|---|---|---|
| Temperatur und Soll | Gemessen und am Thermostat eingestellt | 21,6 °C, Soll 21,5 °C |
| Ventil | Farbig gefüllt = offen, zum Teil gefüllt = teilweise offen mit Prozent, nur grauer Umriss = zu, gestrichelt = unbekannt. Bis 5 % gilt als zu, ab 95 % als offen. Über der Liste steht, wie viele Ventile in welchem Zustand sind | Ventil 35 % offen |
| passt / zu kühl / wärmer | Vergleich mit dem Soll (±0,5 °C). Führungsräume werden mit dem Ziel der Heizkurve verglichen (±0,2 °C) | passt |
| Quelle, Rohwert, Alter | Woher der Wert kommt und wie alt er ist (aufgeklappt) | openHAB, „21.6 °C“, 2 min |

**Beispiel:** Schlafzimmer 20,4 °C, Soll 18 °C, Ventil zu. Der Raum ist wärmer, bekommt aber gar kein Heizwasser. Die Wärme kommt aus den Nachbarräumen oder von der Sonne, an der Heizung ist nichts zu ändern.

### Eigenschaften eines Raums

Eintragen unter „Einstellungen → Räume und Fühler“, gespeichert in `config/rooms.json`.

| Feld | In der Datei | Bedeutung | Beispiel |
|---|---|---|---|
| Kennung | `id` | Eindeutiger Name für Verlauf und Dateien. Später nicht mehr ändern, sonst beginnt ein neuer Verlauf | `wz` |
| Name | `name` | Anzeigename | Wohnzimmer |
| Etage | `floor` | Zum Gruppieren | EG |
| Fläche | `area` | In m², wichtig für den Abgleich | 30 |
| Heizkreis | `circuit` | Zu welchem Heizkreis der Raum gehört | `hc1` |
| Ventil gesteuert über | `thermostat` | Raum, dessen Thermostat das Ventil mitsteuert. Leer = eigener Thermostat | Küche hängt am Wohnzimmer: `wz` |
| Führungsraum | `lead` | Maßgeblich für die Heizkurve | `true` |
| Temperatur | `temp` | Quelle der gemessenen Temperatur | `openhab:Wohnzimmer_Temperatur` |
| Soll | `setpoint` | Quelle der eingestellten Temperatur | `ha:climate.wohnzimmer` |
| Ventil | `valve` | Quelle der Ventilstellung | `push:wz_ventil` |
| Fenster | `window` | Quelle des Fensterkontakts. Gekippt zählt als offen | `openhab:Wohnzimmer_Fenster` |
| Feuchte | `humidity` | Quelle der Luftfeuchte | `ha:sensor.wohnzimmer_feuchte` |
| Wärmebedarf in Watt | `heizlast_w` | Aus der Heizlastberechnung, optional | 1100 |
| Raumtemperatur für die Rechnung | `norm_innen_c` | Vorgabe 20 °C, Bad 24 °C | 22 |
| Anzahl Heizkreise am Verteiler | `kreise` | Schleifen im Boden dieses Raums | 4 |

Woher ein Wert kommt, sagt der Anfang der Quelle:

| Anfang | Woher | Beispiel |
|---|---|---|
| `openhab:` | Item aus openHAB | `openhab:Bad_Temperatur` |
| `ha:` | Entität aus Home Assistant, auch mit einzelnem Attribut | `ha:climate.bad.valve_position` |
| `ems:` | Wert aus EMS-ESP | `ems:thermostat.hc1.currtemp` |
| `push:` | Wert, den ein anderes Programm schickt. Gilt 15 Minuten | `push:bad_temp` |

So kommen die Werte an:

| Geliefert | Wird zu |
|---|---|
| `21.5 °C` oder `21,5` | 21,5 |
| `ON`, `OPEN`, `TILTED`, `offen`, `gekippt` | an bzw. offen |
| `OFF`, `CLOSED`, `geschlossen` | aus bzw. zu |
| Ventil `35 %` | 0,35 (35 % offen) |
| `NULL`, `UNDEF` | kein Wert |

### Hydraulischer Abgleich

| Angabe | Bedeutung | Beispiel |
|---|---|---|
| Wärmebedarf des Hauses am kältesten Tag | Aus dem Steckbrief, aus den Messdaten oder nach Dämmstand geschätzt | 6 kW |
| Kältester Tag | Dafür wird gerechnet | −12 °C |
| Abkühlung des Wassers im Boden | Spreizung. Vorgabe 5 °C bei Fußbodenheizung. Steht in deiner Heizlastberechnung eine andere, nimm diese | 8 °C (35/27 °C) |
| Wert beim Raum | Durchfluss je Heizkreis | 0,9 l/min |
| ▲ zu kühl: Durchfluss erhöhen | Raum zu kühl, obwohl das Ventil weit offen ist (ab 70 %) | in Schritten von etwa 10 % |
| ▼ zu warm: Durchfluss verringern | Raum zu warm bei mindestens 40 % offenem Ventil | in Schritten von etwa 10 % |
| ✓ passt / nichts ändern | Am Durchfluss liegt es nicht | |

**Rechenbeispiel:** Haus mit 150 m² und 6 kW Wärmebedarf, Wohnzimmer 30 m² mit 4 Kreisen, 5 °C Abkühlung.

1. Wärmebedarf Wohnzimmer: 6.000 W ÷ 150 m² × 30 m² = 1.200 W
2. Durchfluss: 1.200 ÷ (1,163 × 5) = 206 l/h = 3,4 l/min
3. Je Kreis: 3,4 ÷ 4 = 0,9 l/min. Diesen Wert stellst du am Verteiler ein.

Bei 8 °C Abkühlung wären es nur 1.200 ÷ (1,163 × 8) = 129 l/h = 2,1 l/min. Die richtige Abkühlung ist also wichtig.

Ein Bad mit 10 m² wird mit 24 °C gerechnet: 400 W × (24 + 12) ÷ (20 + 12) = 450 W, bei 5 °C Abkühlung 1,3 l/min.

## Reiter „Energie“

| Spalte oder Kachel | Bedeutung | Beispiel |
|---|---|---|
| Strom | Nur die Wärmepumpe mit Heizstab, ohne Haushalt | 8 kWh |
| Kosten | Strom × Arbeitspreis, ohne Grundgebühr | 8 kWh × 41,33 ct = 3,31 € |
| Hochrechnung | Kosten, wenn der Monat so weitergeht | 95 € |
| Strompreis „vorläufig“ | Ohne Smart Meter steht der Monatspreis erst mit der Rechnung fest. Bis zum 7. eines Monats gilt der Preis des Vormonats, danach das Mittel der Stundenpreise | 1. bis 7. Januar: 40,92 ct wie im Dezember |
| Arbeitszahl gesamt | Wärme ÷ Strom, mit Warmwasser und Heizstab | 41 ÷ 8 = 5,1 |
| Arbeitszahl Heizen | Nur Heizen, nur Kompressor | 36 ÷ 7 = 5,1 |
| Arbeitszahl Heizen mit Heizstab | Nur Heizen, Heizstab eingerechnet | 36 ÷ 7 = 5,1, ohne Heizstabbetrieb gleich |
| Außen | Mittlere Außentemperatur | 6,8 °C |
| Wärme | Heizen und Warmwasser | 36 + 5 = 41 kWh |
| Strom Heizen, Warmwasser, Heizstab | Aufteilung des Stroms | 7, 1 und 0 kWh |
| Aus dem Erdreich | Soletemperatur bei laufendem Kompressor | 7,1 °C |
| Tiefstes Tagesmittel | Kältester Tag der Sole | 5,8 °C |
| Starts | Kompressorstarts am Tag | 9 |
| Laufzeit je Start | Je länger, desto besser | 102 min |
| Warmwasser, Heizstab | Stunden am Tag | 0,9 h, 0 h |
| Vorlauf über Soll | Mittlerer Abstand beim Heizen | 2,0 °C |
| Daten | Vollständigkeit des Tages | 100 % |

Die Zähler der Heizung zeigen nur ganze kWh. Die Arbeitszahl eines einzelnen Tages ist deshalb grob, Monatswerte sind verlässlicher. Bei 7 kWh Strom kann ein Zählerschritt schon 0,7 ausmachen.

## Reiter „Protokoll“

| Liste | Was darin steht | Beispiel |
|---|---|---|
| Notizen | Deine Hinweise mit Zeitpunkt | „Kaminofen an“, „Urlaub bis 6.1.“ |
| Meldungen | Was die App gemeldet hat | „Bad ist zu kalt“ |
| Schaltprotokoll | Jeder Schaltvorgang mit abgeleiteter Ursache | Heizungspumpe, Stopp: Keine Wärmeanforderung mehr |
| Einstellungsänderungen | Alter und neuer Wert, nach etwa 2 Minuten | Auslegungstemperatur 35 → 34 |
| Warmwasserladungen | Dauer, Temperatur, Wärme, Strom | 57 min, 48,3 → 49,5 °C, 5,4 kWh Wärme, 1,5 kWh Strom, Arbeitszahl 3,7 |

### Kategorien im Schaltprotokoll

| Kategorie | Was dazugehört | Beispiel |
|---|---|---|
| Kompressor (oder Brenner) | Start und Stopp | Start: Vorlauf unter Soll |
| Heizstab | An, aus, Stufe | Stufe 1 |
| Pumpen | Heizung, Sole, Heizkreis, Zirkulation, Solar | Solepumpe Stopp: Kompressor aus |
| Ventile | Umschaltventil, Mischer | auf Warmwasser |
| Betriebsart | Wechsel der Betriebsart, Desinfektion | Heizen → Warmwasser |
| Störungen | Fehlercodes mit Erklärung | A01 (5350) |

### Störungen lesen

Beispiel `A01(5350) 14.12.2026 06:33 - 14.12.2026 06:33`:

| Teil | Bedeutung |
|---|---|
| A01 | Störungscode, den die Bedieneinheit zeigt |
| 5350 | Zusatzcode mit der genauen Ursache. Danach sucht die App |
| Beginn und Ende | Hier in derselben Minute wieder vorbei |

| Zeile im Protokoll | Beispiel für 5350 |
|---|---|
| Bedeutung | Der Kompressor ist nicht richtig angelaufen |
| Wie ernst ist das? | Hinweis (kein Alarm) |
| Das kannst du tun | Einmalig: nichts. Häuft es sich: Fachbetrieb informieren |
| Für den Fachbetrieb | Netzspannung, Verdrahtung, Fühler TR1 prüfen |

### Was nicht protokolliert wird

Einstellungen in der App selbst (Steckbrief, Strompreis, Benachrichtigungen) stehen nicht im Protokoll, nur Änderungen an der Heizung und an den Soll-Temperaturen der Räume.

## Reiter „Einstellungen“

### Strompreis

| Feld | Bedeutung | Beispiel |
|---|---|---|
| Preisquelle | Fester Preis oder Tibber | Tibber |
| Arbeitspreis | Bei festem Preis, brutto | 32,5 ct/kWh |
| So rechnet Tibber bei dir ab | Monatsdurchschnitt (kein Smart Meter), stündlich oder viertelstündlich | Monatsdurchschnitt |
| Token | Zugang zu deinem Tibber-Konto. Wird nach dem Speichern nur als `••••••` angezeigt | |
| Preis laut Rechnung | Je Monat, hat Vorrang vor allen anderen Preisen | Dezember: 34,20 ct |

### Benachrichtigungen

| Regel | Meldet sich, wenn | Vorgabe |
|---|---|---|
| Störung | die Heizung einen neuen Fehlercode liefert | an |
| Heizstab läuft lange | er am Tag länger läuft, ohne Desinfektion | 30 Minuten |
| Raum zu kalt | ein Raum lange unter dem Soll bleibt und das Fenster zu ist | 2,5 °C, 4 Stunden |
| Desinfektion fehlgeschlagen | der Speicher die Temperatur nicht erreicht oder der Lauf ausfällt | 60 °C |
| Keine Daten | EMS-ESP nichts liefert. Raumdaten doppelt so lange, Datenbank eine Stunde | 15 Minuten |

**Beispiel „Raum zu kalt“:** Soll 21 °C, Vorgabe 2,5 °C und 4 Stunden. Die Meldung kommt, wenn es mehr als 4 Stunden kälter als 18,5 °C ist. Ab 18,8 °C kommt die Entwarnung.

| Kanal | Felder | Beispiel |
|---|---|---|
| ntfy | Adresse mit Thema, Token | `https://ntfy.sh/mein-geheimes-thema` |
| Telegram | Bot-Token, Chat-ID | Chat-ID `123456789` |
| E-Mail | SMTP-Server, Port, Benutzer, Passwort, Absender, Empfänger | `mail.example.de`, 587 |
| Webhook | Adresse. Gesendet wird JSON mit `titel`, `text`, `art`, `wichtig`, `zeit` | `https://example.de/heizung` |

### Uhrzeit der Heizung

Zeigt die Uhrzeit der Heizung neben der Uhrzeit des Servers. Mit **Uhrzeit jetzt stellen** wird die Heizung einmalig gestellt. Eine richtige Uhr ist wichtig für Zeitprogramm, leisen Betrieb und Desinfektion.

| Feld | Bedeutung | Beispiel |
|---|---|---|
| Abweichung | Unterschied zur Uhr des Servers. Die Heizung meldet nur Minuten, bis 1 Minute gilt deshalb als richtig | 12 min nach |
| Server dieser App | Sendet die aktuelle Zeit in der Zeitzone aus `TZ` | `29.12.2026-15:50:00-1-0` |
| EMS-ESP (NTP) | EMS-ESP nimmt seine eigene Uhr. Dort muss NTP eingeschaltet sein | `ntp` |

So ist der gesendete Wert aufgebaut: `dd.mm.yyyy-hh:mm:ss-Wochentag-Sommerzeit`. Wochentag 0 ist Montag, 6 ist Sonntag. Sommerzeit ist 1, Winterzeit 0. `29.12.2026-15:50:00-1-0` heißt also: Dienstag, Winterzeit.

### Steckbrief

Gespeichert in `config/anlage.json`. Die Angaben helfen beim Abgleich und beim Auswerten des Analyse-Pakets.

| Feld | In der Datei | Bedeutung | Beispiel |
|---|---|---|---|
| Gerätetyp | `geraet.typ` | Wärmepumpe, Gaskessel, Ölkessel, Hybrid, Pellets, Sonstige | Wärmepumpe |
| Modell | `geraet.modell` | Laut Typenschild | Logatherm WSW196i |
| Nennleistung | `geraet.nennleistung_kw` | In kW | 8 |
| Wärmequelle | `waermequelle` | Luft, Sole, Grundwasser, Gas, Öl, Pellets, Fernwärme | `sole` |
| Pufferspeicher | `puffer.vorhanden`, `puffer.liter` | Vorhanden und Größe | ja, 50 |
| Warmwasserspeicher | `speicher_liter` | In Litern | 300 |
| Wohnfläche | `wohnflaeche_m2` | Beheizte Fläche | 150 |
| Baujahr | `baujahr` | | 2018 |
| Dämmstand | `daemmstand` | Erkannt werden Passivhaus, KfW 40, KfW 55, KfW 70, Neubau, saniert, teilsaniert, unsaniert | KfW 55 = 35 W/m² |
| Heizlast laut Berechnung | `heizlast_kw` | Aus der Heizlastberechnung. Das genaueste Maß für den Abgleich | 6 |
| Postleitzahl, Koordinaten | `standort.plz`, `standort.lat`, `standort.lon` | Koordinaten sind optional und werden im Paket auf 2 Stellen gerundet | 12345 |
| Stromtarif, Sperrzeiten | `strom.tarif`, `strom.sperrzeiten` | Zeiten, in denen der Netzbetreiber die Wärmepumpe sperrt | 11:00–12:00 |
| Heizkreise | `heizkreise[]` | Je Kreis `id`, `name`, `verteilung` (Fußboden, Heizkörper, beides), `gemischt` und `einzelraumregelung` (Thermostat je Raum) | `hc1`, `fussboden`, gemischt, mit Thermostaten |
| Freier Text | `freitext` | Alles, was sonst wichtig ist | „Büro nur werktags genutzt“ |

## Messwerte der Heizung

Diese Werte misst oder zählt die Heizung selbst. „Name in EMS-ESP“ ist die offizielle deutsche Bezeichnung. In älteren EMS-ESP-Versionen heißen manche Schlüssel anders, zum Beispiel `boiler.wwcurtemp` statt `boiler.dhw.curtemp`.

¹ Die Erklärung ist aus der Bezeichnung abgeleitet und nicht durch Herstellerunterlagen bestätigt.

„Nicht gemeldet“ oder 0 bei Geräten, die es bei dir nicht gibt, ist normal: Eine Erdwärmepumpe hat zum Beispiel keinen Lüfter.

### Außen, Vorlauf und Rücklauf

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.outdoortemp` | Außentemperatur | Außentemperatur am Fühler, ohne Glättung | 5,7 °C |
| `thermostat.dampedoutdoortemp` | Gedämpfte Außentemperatur | Geglättete Außentemperatur. Sie folgt dem Wetter langsam und bestimmt die Heizkurve | 6 °C |
| `boiler.curflowtemp` | Aktuelle Vorlauftemperatur | Vorlauf: So warm verlässt das Wasser die Wärmepumpe | 28,9 °C |
| `boiler.selflowtemp` | Gewählte Vorlauftemperatur | Vorlauf-Soll des Wärmeerzeugers. Bei manchen Geräten gilt der Wert während der Warmwasserladung für den Speicher | 32 °C |
| `boiler.rettemp` | Rücklauftemperatur | Rücklauf: So kühl kommt das Wasser zurück | 23,4 °C |
| `boiler.headertemp` | Hydr. Weiche | Temperatur an der hydraulischen Weiche bzw. am Puffer. Ohne eigenen Fühler oft gleich dem Vorlauf | 28,9 °C |
| `boiler.pc0lpm` | Durchfluss PC0 | Durchfluss der Umwälzpumpe PC0 der Wärmepumpe | 23,8 l/min |
| `thermostat.hc1.targetflowtemp` | berechnete Vorlauftemperatur | Vom Regler aus der Heizkurve berechneter Vorlauf für Heizkreis 1 | 32 °C |
| `mixer.hc1.flowsettemp` | Sollwert Vorlauftemperatur | Vorlauf-Soll, den der Mischer von Heizkreis 1 anfahren soll | 32 °C |
| `mixer.hc1.flowtemphc` | Vorlauftemperatur HK (TC1) | Tatsächlicher Vorlauf nach dem Mischer. So warm ist das Wasser für den Fußboden | 28,5 °C |
| `mixer.hc1.valvestatus` | Mischerventilposition (VC1) | Stellung des Mischers: 100 % = ganz offen, es wird kein Rücklauf beigemischt | 100 % |
| `mixer.hc1.pumpstatus` | Pumpenstatus HK (PC1) | Heizkreispumpe PC1 am Mischermodul läuft | An |

### Kompressor und Kältekreis

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.hpcompon` | WP Kompressor | Kompressor läuft | An |
| `boiler.hpactivity` | Kompressoraktivität | Womit der Kompressor gerade beschäftigt ist: Heizen, Warmwasser, Kühlen, Abtauen oder nichts | Heizen |
| `boiler.hpcompspd` | Kompressordrehzahl | Drehzahl des Kompressors | 89 % |
| `boiler.hptargetspd` | Kompressorsolldrehzahl | Drehzahl, die der Regler anfordert | 94 % |
| `boiler.hppower` | Kompressorleistung | Abgegebene Wärmeleistung | 6,2 kW |
| `boiler.hpcurrpower` | akt. Kompressorleistung | Aufgenommene elektrische Leistung | 1142 W |
| `boiler.curburnpow` | Aktuelle Brennerleistung | Aktuelle Leistung des Wärmeerzeugers. Bei Wärmepumpen etwa die Drehzahl des Kompressors | 89 % |
| `boiler.selburnpow` | Eingestellte maximale Brennerleistung | Vom Regler angeforderte Höchstleistung ¹ | 94 % |
| `boiler.hptc0` | Wärmeträgerrücklauf (TC0) | Rücklauf an der Wärmepumpe (Fühler TC0) | 23,5 °C |
| `boiler.hptc1` | Wärmeträgervorlauf (TC1) | Vorlauf an der Wärmepumpe (Fühler TC1) | 29 °C |
| `boiler.hptc3` | Wärmeträgerausgang (TC3) | Heizwasser direkt hinter dem Verflüssiger (Fühler TC3) | 28,8 °C |
| `boiler.hptr1` | Kompressortemperatur (TR1) | Temperatur des Kompressors (TR1) | 52,4 °C |
| `boiler.hptr3` | Kältemittel (flüssig) (TR3) | Flüssiges Kältemittel nach dem Verflüssiger (TR3) | 25,3 °C |
| `boiler.hptr5` | Kompressoreingang (TR5) | Kältemittel am Eingang des Kompressors, Sauggas (TR5) | 6,9 °C |
| `boiler.hptr6` | Kompressorausgang (TR6) | Kältemittel am Ausgang des Kompressors, Heißgas (TR6) | 54 °C |
| `boiler.hppl1` | Niederdrucktemperatur (PL1) | Verdampfungstemperatur, aus dem Niederdruck berechnet (PL1) | 0,6 °C |
| `boiler.hpph1` | Hochdrucktemperatur (PH1) | Verflüssigungstemperatur, aus dem Hochdruck berechnet (PH1) | 29 °C |
| `boiler.expvalve` | Ausdehnungsventil VR1 | Öffnung des Expansionsventils VR1 | 28 % |
| `boiler.recvalve` | Eingangsventil VR0 | Öffnung des Eingangsventils VR0 ¹ | 58 % |
| `boiler.hptl2` | Außenlufteintrittstemperatur (TL2) | Lufteintritt (TL2). Nur bei Luft-Wärmepumpen, bei Sole immer 0 | 0 °C |
| `boiler.fanspd` | Lüfter Geschw. | Drehzahl des Lüfters. Nur bei Luft-Wärmepumpen | 0 % |
| `boiler.hpea0` | Heizung Kondensatwanne (EA0) | Heizung der Kondensatwanne. Nur bei Luft-Wärmepumpen | Aus |
| `boiler.mandefrost` | Manuelle Enteisung | Abtauen von Hand starten. Nur bei Luft-Wärmepumpen | – |

### Sole (Erdwärme)

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.hpbrinein` | Sole in/Verdampfer | Sole, die aus dem Erdreich kommt | 6 °C |
| `boiler.hpbrineout` | Sole aus/Kondensator | Sole, die ins Erdreich zurückfließt | 2,8 °C |
| `boiler.hpbrinepumpspd` | Solepumpendrehzahl | Drehzahl der Solepumpe | 98 % |

### Pumpen, Ventile, Eingänge

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.heatingpump` | Heizungspumpe | Heizungspumpe läuft | An |
| `boiler.heatingpumpmod` | Modulation Heizungspumpe | Drehzahl der Heizungspumpe | 32 % |
| `boiler.hpcircspd` | Zirkulationspumpendrehzahl | Drehzahl der Umwälzpumpe an der Wärmepumpe (bei EMS-ESP „Zirkulationspumpe“ genannt, gemeint ist nicht die Warmwasser-Zirkulation) | 32 % |
| `boiler.pc1on` | PC1 | Pumpe PC1 am Wärmeerzeuger läuft | An |
| `boiler.pc1rate` | PC1 Rate | Drehzahl der Pumpe PC1 | 100 % |
| `boiler.primepump` | Hauptpumpe | Hauptpumpe läuft ¹ | Aus |
| `boiler.primepumpmod` | Modulation Hauptpumpe | Drehzahl der Hauptpumpe ¹ | 0 % |
| `boiler.hp3way` | 3-Wege-Ventil | 3-Wege-Ventil der Wärmepumpe | Aus |
| `boiler.hpswitchvalve` | Schaltventil | Umschaltventil zwischen Heizung und Warmwasser | Aus |
| `boiler.vc0valve` | VC0 Ventil | Ventil VC0 ¹ | Aus |
| `boiler.hpin1` | Status Eingang 1 | Externer Eingang 1 geschaltet, z. B. Sperre durch den Netzbetreiber | Aus |
| `boiler.hpin2` | Status Eingang 2 | Externer Eingang 2 geschaltet | Aus |
| `boiler.hpin3` | Status Eingang 3 | Externer Eingang 3 geschaltet | Aus |
| `boiler.hpin4` | Status Eingang 4 | Externer Eingang 4 geschaltet | Aus |
| `boiler.heatingactive` | Heizen aktiv | Der Wärmeerzeuger heizt gerade | An |

### Heizstab

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.auxheaterstatus` | Zusatzheizerstatus | Heizstab läuft | Aus |
| `boiler.auxheaterlevel` | Zusatzheizer | Leistung des Heizstabs | 0 % |
| `boiler.auxheatmix` | Mischventil Zusatzheizer | Mischventil des Zuheizers ¹ | 0 % |
| `boiler.elheatstep1` | El. Heizer Stufe 1 | Heizstab Stufe 1 an | Aus |
| `boiler.elheatstep2` | El. Heizer Stufe 2 | Heizstab Stufe 2 an | Aus |
| `boiler.elheatstep3` | El. Heizer Stufe 3 | Heizstab Stufe 3 an | Aus |

### Warmwasser

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.dhw.curtemp` | aktuelle interne Temperatur | Speicher oben (bei EMS-ESP „interne Temperatur“) | 54,5 °C |
| `boiler.dhw.curtemp2` | aktuelle externe Temperatur | Speicher unten (bei EMS-ESP „externe Temperatur“). Danach startet und endet die Ladung | 50,7 °C |
| `boiler.hptw1` | DHW Reservoir (TW1) | Speicherfühler TW1, oft derselbe Wert wie Speicher unten | 50,7 °C |
| `boiler.dhw.settemp` | Solltemperatur | Zurzeit wirksame Solltemperatur | 55 °C |
| `boiler.dhw.charging` | Laden | Speicher wird geladen | Aus |
| `boiler.dhw.recharging` | Nachladen | Speicher wird nachgeladen | Aus |
| `boiler.dhw.3wayvalve` | 3-Wege-Ventil aktiv | 3-Wege-Ventil steht auf Warmwasser | Aus |
| `boiler.dhw.tempok` | Temperatur ok | Solltemperatur ist erreicht ¹ | Aus |
| `boiler.dhw.circ` | Zirkulation aktiv | Zirkulation ist aktiv | Aus |
| `boiler.dhw.circpump` | Zirkulationspumpe vorhanden | Eine Zirkulationspumpe ist eingerichtet | Aus |
| `boiler.dhw.hpcircpump` | Zirkulation möglich bei WW-Bereitung | Zirkulation darf während der Warmwasserbereitung laufen | Aus |
| `boiler.dhw.curflow` | aktueller Durchfluss | Durchfluss beim Zapfen. Nur bei Geräten mit Durchflussmesser | 0 l/min |
| `boiler.dhw.disinfecting` | Desinfizieren | Thermische Desinfektion läuft gerade | Aus |
| `boiler.dhw.onetime` | Einmalladung | Einmalladung läuft bzw. starten | Aus |
| `boiler.tapwateractive` | Warmwasser aktiv | Warmwasserbereitung oder Zapfung ist aktiv | Aus |
| `thermostat.dhw.charge` | Laden | Ladung von Hand starten | Aus |

### Zähler: Energie

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.nrgsupptotal` | gesamte Energieabgabe | Erzeugte Wärme gesamt (Heizen + Warmwasser) | 36.409 kWh |
| `boiler.nrgsuppheating` | gesamte Energieabgabe heizen | Erzeugte Wärme zum Heizen | 27.463 kWh |
| `boiler.dhw.nrgsupp` | gesamte Energieabgabe Wärme | Erzeugte Wärme für Warmwasser | 8946 kWh |
| `boiler.nrgsuppcooling` | gesamte Energieabgabe kühlen | Abgeführte Wärme beim Kühlen | 0 kWh |
| `boiler.nrgsupppool` | gesamte Energieabgabe Pool | Erzeugte Wärme für den Pool | 0 kWh |
| `boiler.nrgconstotal` | Gesamtenergieverbrauch | Stromverbrauch gesamt (Kompressor + Heizstab) | 12.053 kWh |
| `boiler.nrgconscomptotal` | Gesamtenergieverbrauch Kompressor | Stromverbrauch des Kompressors gesamt | 8061 kWh |
| `boiler.nrgconscompheating` | Energieverbrauch Kompressor heizen | Stromverbrauch des Kompressors zum Heizen | 5139 kWh |
| `boiler.dhw.nrgconscomp` | Energieverbrauch Kompressor | Stromverbrauch des Kompressors für Warmwasser | 2922 kWh |
| `boiler.nrgconscompcooling` | Energieverbrauch Kompressor kühlen | Stromverbrauch des Kompressors zum Kühlen | 0 kWh |
| `boiler.nrgconscomppool` | Energieverbrauch Kompressor Pool | Stromverbrauch des Kompressors für den Pool | 0 kWh |
| `boiler.auxelecheatnrgconstotal` | Energieverbrauch el. Zusatzheizung | Stromverbrauch des Heizstabs gesamt | 3992 kWh |
| `boiler.auxelecheatnrgconsheating` | Energieverbrauch el. Zusatzheizung Heizen | Stromverbrauch des Heizstabs zum Heizen | 3807 kWh |
| `boiler.dhw.auxelecheatnrgcons` | Energieverbrauch el. Zusatzheizung | Stromverbrauch des Heizstabs für Warmwasser | 185 kWh |
| `boiler.auxelecheatnrgconspool` | Energieverbrauch el. Zusatzheizung Pool | Stromverbrauch des Heizstabs für den Pool | 0 kWh |

### Zähler: Starts und Laufzeiten

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.totalcompstarts` | Gesamtkompressorstarts | Kompressorstarts gesamt | 8127 |
| `boiler.heatingstarts` | Heizungsregelungstarts | Starts zum Heizen | 6693 |
| `boiler.dhw.startshp` | Anzahl Starts WP | Starts der Wärmepumpe für Warmwasser | 1434 |
| `boiler.coolingstarts` | Kühlregelungstarts | Starts zum Kühlen | 0 |
| `boiler.poolstarts` | Poolsteuerungstarts | Starts für den Pool | 0 |
| `boiler.uptimecompheating` | Betriebszeit Kompressor heizen | Kompressorlaufzeit zum Heizen | 469.180 min |
| `boiler.dhw.uptimecomp` | Betriebszeit Kompressor | Kompressorlaufzeit für Warmwasser | 91.062 min |
| `boiler.uptimecompcooling` | Betriebszeit Kompressor kühlen | Kompressorlaufzeit zum Kühlen | 0 min |
| `boiler.uptimecomppool` | Betriebszeit Kompressor Pool | Kompressorlaufzeit für den Pool | 0 min |
| `boiler.uptimecontrol` | Gesamtbetriebszeit Heizen | Betriebszeit gesamt laut Zähler des Reglers ¹ | 560.243 min |
| `boiler.uptimetotal` | Gesamtbetriebszeit Wärmepumpe | Zeit seit Inbetriebnahme der Wärmepumpe | 2.544.471 min |
| `boiler.ubauptime` | Anlagengesamtlaufzeit | Zeit seit Inbetriebnahme der Steuerung | 2.545.511 min |
| `boiler.burnstarts` | Brennerstarts | Brennerstarts. Nur bei Kesseln | 0 |
| `boiler.heatstarts` | Brennerstarts Heizen | Brennerstarts zum Heizen. Nur bei Kesseln | 0 |
| `boiler.dhw.starts` | Anzahl Starts | Brennerstarts für Warmwasser. Nur bei Kesseln | 0 |
| `boiler.burnworkmin` | Brennerlaufzeit | Brennerlaufzeit. Nur bei Kesseln | 0 min |
| `boiler.burn2workmin` | Brennerlaufzeit Stufe 2 | Laufzeit der 2. Brennerstufe. Nur bei Kesseln | 0 min |
| `boiler.heatworkmin` | Heizlaufzeit | Brennerlaufzeit zum Heizen. Nur bei Kesseln | 0 min |
| `boiler.dhw.workm` | aktive Zeit | Brennerlaufzeit für Warmwasser. Nur bei Kesseln | 0 min |

### Status, Meldungen und Befehle

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.lastcode` | Letzter Fehler | Letzte Störung des Wärmeerzeugers mit Code und Zeitraum | A01(5350) 14.12.2026 06:33 - 14.12.2026 06:33 |
| `thermostat.lastcode` | Letzter Fehler | Letzte Störung der Bedieneinheit mit Code und Zeitraum | A11(3061) 17.12.2026 05:52-17.12.2026 05:59 |
| `boiler.servicecodenumber` | Statusmeldungsnummer | Nummer der aktuellen Statusmeldung, 0 = keine | 0 |
| `thermostat.datetime` | Datum/Zeit | Uhrzeit des Reglers | 20.12.2026 17:07 |
| `thermostat.hc1.coolingon` | Kühlung an | Kühlen ist gerade aktiv | Aus |
| `thermostat.hc1.hpoperatingstate` | WP Betriebszustand | Was die Wärmepumpe für den Heizkreis gerade tut | Heizen |
| `thermostat.hc1.curroominfl` | aktueller Raumeinfluss | Wie stark ein Raumfühler den Vorlauf gerade verändert | 0 °C |
| `thermostat.hc1.currsolarinfl` | akt. Solareinfluss | Wie stark die Sonne den Vorlauf gerade verändert | 0 °C |
| `thermostat.hc1.remotetemp` | Raumtemperatur Remote | Raumtemperatur einer Fernbedienung, leer = keine vorhanden | – |
| `thermostat.hc1.remotehum` | Raumfeuchte Remote | Luftfeuchte einer Fernbedienung, leer = keine vorhanden | – |
| `thermostat.floordrytemp` | Estrichtrocknungstemperatur | Aktuelle Temperatur der Estrichtrocknung | 0 °C |
| `boiler.poolon` | Pool ein | Poolheizung ist aktiv | Aus |
| `boiler.hppoolon` | WP Pool | Wärmepumpe heizt gerade den Pool | Aus |
| `boiler.reset` | Reset | Befehl: Störung oder Wartungsmeldung zurücksetzen | – |
| `boiler.shutdown` | Abschalten | Befehl: Gerät abschalten | – |
| `boiler.chimneysweeper` | Schornsteinfeger | Befehl: Schornsteinfegerbetrieb. Nur bei Kesseln | – |

## Einstellungen der Heizung

Diese Werte stellst du an der Bedieneinheit oder in EMS-ESP ein. **Die App liest sie nur und ändert nichts.** Einzige Ausnahme ist die [Uhrzeit der Heizung](#uhrzeit-der-heizung), und die nur, wenn du sie selbst stellst. Jede Änderung erscheint im Protokoll. `hc1` steht für Heizkreis 1, bei weiteren Kreisen heißt es `hc2`, `hc3` und so weiter.

Einstellungen zu Heizstab, Pumpen und Mischer betreffen den Schutz der Anlage. Ändere sie nur, wenn du die Wirkung kennst, oder frage den Fachbetrieb.

¹ Die Erklärung ist aus der Bezeichnung abgeleitet und nicht durch Herstellerunterlagen bestätigt.

### Heizkurve und Vorlauf

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `thermostat.hc1.designtemp` | Auslegungstemperatur | Vorlauf am kältesten Tag. Macht die Heizkurve steiler oder flacher | 34 °C |
| `thermostat.minexttemp` | Min. Außentemperatur | Kältester Tag, für den ausgelegt wird | −12 °C |
| `thermostat.hc1.baseflowtemp` | Basis Vorlauftemperatur | Fußpunkt: Vorlauf bei +20 °C draußen. Wirkt vor allem bei mildem Wetter | 25 °C |
| `thermostat.hc1.offsettemp` | Temperaturanhebung | Verschiebt die ganze Heizkurve nach oben oder unten | 0 °C |
| `thermostat.hc1.maxflowtemp` | max. Vorlauftemperatur | Höchster erlaubter Vorlauf. Schützt Estrich und Boden | 45 °C |
| `thermostat.hc1.minflowtemp` | min. Vorlauftemperatur | Niedrigster Vorlauf, 0 = keine Vorgabe | 0 °C |
| `thermostat.hc1.hpminflowtemp` | WP minimale Vorlauftemperatur | Niedrigster Vorlauf der Wärmepumpe | 17 °C |
| `thermostat.hc1.controlmode` | Steuermodus | Wonach geregelt wird. „Wetter kompensiert“ = nach der Außentemperatur | Wetter kompensiert |
| `thermostat.hc1.heatingtype` | Heizungstyp | Art der Heizflächen | Fussboden |
| `thermostat.damping` | Dämpfung der Außentemperatur | Außentemperatur glätten | An |
| `thermostat.building` | Gebäudetyp | Wie träge das Haus ist (leicht, mittel, schwer). Schwer = die Außentemperatur wird stärker geglättet | Mittel |
| `thermostat.hc1.comftemp` | Komfortpunkt Temperatur | Außentemperatur, bei der die Kurve zusätzlich angehoben wird (Komfortpunkt) ¹ | 0 °C |
| `thermostat.hc1.comfoffset` | Komfortpunkt Anhebung | Höhe dieser Anhebung, 0 = aus ¹ | 0 °C |
| `mixer.hc1.flowtempoffset` | Anhebung Vorlauftemperatur Mischer | So viel wärmer soll die Wärmepumpe liefern, als der Mischer braucht | 0 °C |
| `mixer.hc1.valvesettime` | Zeit zum einstellen des Ventils | Zeit, die der Mischer von ganz zu bis ganz offen braucht | 120 s |
| `mixer.hc1.activated` | Aktiviert | Mischermodul ist aktiv | An |

### Raumtemperatur und Betriebsart

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `thermostat.hc1.seltemp` | gewählte Raumtemperatur | Raum-Soll des Heizkreises. Ohne Raumfühler verschiebt es nur die Heizkurve | 22 °C |
| `thermostat.hc1.manualtemp` | manuelle Temperatur | Raum-Soll in der Betriebsart „Manuell“ | 22 °C |
| `thermostat.hc1.comforttemp` | Komforttemperatur | Raum-Soll der Komfortstufe im Zeitprogramm | 21 °C |
| `thermostat.hc1.ecotemp` | eco Temperatur | Raum-Soll der Absenkstufe im Zeitprogramm | 19 °C |
| `thermostat.hc1.tempautotemp` | temporäre Solltemperatur Automatikmodus | Vorübergehendes Raum-Soll bis zum nächsten Schaltpunkt, −1 = aus | −1 °C |
| `thermostat.hc1.mode` | Betriebsart | Automatik (Zeitprogramm), manuell oder aus | Manuell |
| `thermostat.hc1.modetype` | Modustyp | Gerade wirksame Stufe | Komfort |
| `thermostat.hc1.program` | Programm | Gewähltes Zeitprogramm | prog 1 |
| `thermostat.hc1.switchprogmode` | Schaltprogrammmodus | Schaltet das Zeitprogramm zwischen Stufen oder freien Temperaturen | Level |
| `thermostat.hc1.switchonoptimization` | Einschaltoptimierung | Heizt früher los, damit der Raum zur Schaltzeit warm ist | Aus |
| `thermostat.hc1.fastheatup` | schnelles Aufheizen | Stärke des schnellen Aufheizens, 0 = aus | 0 % |
| `thermostat.hc1.boost` | Boost | Vorübergehend stärker heizen | Aus |
| `thermostat.hc1.boosttime` | Boost-Dauer | Dauer des Boosts | 1 h |
| `thermostat.hc1.control` | Fernsteuerung | Fernbedienung, die den Heizkreis steuert | Aus |
| `thermostat.hc1.roominfluence` | Raumeinfluss | Wie weit ein Raumfühler den Vorlauf verändern darf, 0 = kein Einfluss | 0 °C |
| `thermostat.hc1.roominflfactor` | Raumeinflussfaktor | Verstärkung des Raumeinflusses ¹ | 0 |
| `thermostat.hc1.solarinfl` | Solareinfluss | Absenkung des Vorlaufs bei Sonne, 0 = aus | 0 °C |
| `thermostat.hc1.roomtempdiff` | Raumtemperaturdifferenz | Erlaubte Abweichung der Raumtemperatur ¹ | 1 °C |
| `thermostat.intoffset` | Korrektur interner Temperatur | Korrektur des Fühlers in der Bedieneinheit | 0 °C |
| `thermostat.hc1.haclimate` | Discovery aktuelle Raumtemperatur | Welche Raumtemperatur EMS-ESP an Home Assistant meldet ¹ | Solltemperatur |
| `thermostat.absent` | Abwesend | Abwesenheit eingeschaltet | Aus |
| `thermostat.hc1.vacationmode` | Urlaubsmodus | Urlaubsprogramm aktiv | Aus |

### Sommer, Absenkung und Frostschutz

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `thermostat.hc1.summertemp` | Sommertemperatur | Ab dieser gedämpften Außentemperatur wird nicht mehr geheizt | 16 °C |
| `thermostat.hc1.summermode` | Sommerbetrieb | Aktueller Zustand: Winter (Heizen möglich) oder Sommer | Winter |
| `thermostat.hc1.heatoffdelay` | Ausschaltverzögerung Heizen | So lange muss es warm sein, bevor die Heizung ausgeht | 3 h |
| `thermostat.hc1.heatondelay` | Einschaltverzögerung Heizen | So lange muss es kühl sein, bevor die Heizung angeht | 3 h |
| `thermostat.hc1.instantstart` | Sofortstart | Liegt die Temperatur so weit unter der Sommerschwelle, startet die Heizung sofort ¹ | 4 °C |
| `thermostat.hc1.reducemode` | Absenkmodus | Was in der Absenkphase passiert: reduziert heizen, aus usw. | reduziert |
| `thermostat.hc1.reducetemp` | Absenkmodus unter | Außentemperatur, unter der statt „aus“ reduziert geheizt wird ¹ | 0 °C |
| `thermostat.hc1.noreducetemp` | Durchheizen unter | Unter dieser Außentemperatur wird nicht abgesenkt. −31 = Funktion aus | −31 °C |
| `thermostat.hc1.redthreshold` | Absenkschwelle | Raumtemperatur als Schwelle für die Absenkung ¹ | 0 °C |
| `thermostat.hc1.nofrostmode` | Frostschutzmodus | Wonach der Frostschutz schaltet: außen, Raum oder beides | Außen |
| `thermostat.hc1.nofrosttemp` | Frostschutztemperatur | Unter dieser Außentemperatur läuft die Heizkreispumpe zum Schutz | 5 °C |

### Wärmepumpe

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `thermostat.hc1.hpoperatingmode` | WP Betriebsmodus | Automatik, dauerhaft Heizen, Kühlen oder aus | auto |
| `thermostat.hc1.hpmode` | WP-Modus | Wozu die Wärmepumpe den Heizkreis nutzen darf: Heizen, Kühlen oder beides ¹ | Heizen |
| `boiler.heatingactivated` | Heizbetrieb aktiviert | Heizen ist grundsätzlich eingeschaltet | An |
| `boiler.heatingoff` | Heizen abschalten | Heizen gesperrt | Aus |
| `boiler.heatingtemp` | Heiztemperatur | Höchste Temperatur im Heizbetrieb am Wärmeerzeuger ¹ | 45 °C |
| `boiler.hpmaxpower` | max. Kompressorleistung | Höchste Leistung des Kompressors | 100 % |
| `boiler.tempdiffheat` | Temp.diff. TC3/TC0 Heizen | Gewünschter Unterschied zwischen Vorlauf (TC3) und Rücklauf (TC0) beim Heizen. Danach regelt die Pumpe PC0 | 5 °C |
| `boiler.tempdiffcool` | Temp.diff. TC3/TC0 Kühlen | Dasselbe beim Kühlen | 3 °C |
| `boiler.hphystheat` | Schalthysterese Heizen | Trägheit beim Ein- und Ausschalten im Heizbetrieb. Größer = seltener, aber längere Läufe. 0 = nicht gemeldet ¹ | 0 K·min |
| `boiler.hphystcool` | Schalthysterese Kühlen | Dasselbe beim Kühlen ¹ | 0 K·min |
| `boiler.hphystpool` | Schalthysterese Pool | Dasselbe für den Pool ¹ | 0 K·min |
| `boiler.silentmode` | Silentmodus | Leiser Betrieb: aus, nach Uhrzeit oder immer | Aus |
| `boiler.silentfrom` | Silentmodus Start | Beginn des leisen Betriebs in Minuten seit Mitternacht | 1320 = 22:00 Uhr |
| `boiler.silentto` | Silentmodus Ende | Ende des leisen Betriebs in Minuten seit Mitternacht | 420 = 07:00 Uhr |
| `boiler.mintempsilent` | Minimale Außentemperatur Silentmodus | Unter dieser Außentemperatur gilt der leise Betrieb nicht | −10 °C |
| `boiler.pumpcharacter` | Charakteristik der Kesselpumpe | Regelung der Pumpe. „proportional“ = Druck sinkt mit dem Durchfluss | proportional |
| `boiler.pumpmodmax` | Maximale Kesselpumpenleistung | Höchste Drehzahl der Pumpe, 0 = nicht gemeldet | 0 % |
| `boiler.pumpmodmin` | Minimale Kesselpumpenleistung | Niedrigste Drehzahl der Pumpe, 0 = nicht gemeldet | 0 % |
| `boiler.pumpkickday` | Tag Pumpkick | Tag, an dem stehende Pumpen kurz laufen, damit sie nicht festsitzen | Mi |
| `boiler.pumpkickhour` | Stunde Pumpkick | Uhrzeit dafür | 12 Uhr |
| `boiler.pumpkickdelay` | Pause vor Pumpkick | So lange muss eine Pumpe vorher gestanden haben | 1440 min |
| `boiler.hpin1opt` | Einstellung Eingang 1 | Funktion des externen Eingangs 1, je Stelle eine Option. Nur Nullen = nicht benutzt ¹ | nur Nullen |
| `boiler.hpin2opt` | Einstellung Eingang 2 | Funktion des externen Eingangs 2 ¹ | nur Nullen |
| `boiler.hpin3opt` | Einstellung Eingang 3 | Funktion des externen Eingangs 3 ¹ | nur Nullen |
| `boiler.hpin4opt` | Einstellung Eingang 4 | Funktion des externen Eingangs 4 ¹ | nur Nullen |
| `boiler.heatcable` | Heizband | Heizband vorhanden. Nur bei Luft-Wärmepumpen | Aus |
| `boiler.poolsettemp` | Pool Soll | Soll des Pools | 28 °C |

### Heizstab

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `boiler.auxheater` | Zusatzheizer | Heizstab ist vorhanden und eingerichtet ¹ | An |
| `boiler.auxheateroff` | Zusatzheizer deaktivieren | AN = Heizstab gesperrt | Aus |
| `boiler.auxheateronly` | nur Zusatzheizer | AN = nur der Heizstab heizt, der Kompressor bleibt aus. Sehr teuer | Aus |
| `boiler.auxheatersource` | Quelle Zusatzheizer | Art des Zuheizers | Elektroheizer |
| `boiler.auxheatrmode` | Zusatzheizungsmodus | Wie bereitwillig der Heizstab hilft. „Eco“ = sparsam ¹ | Eco |
| `boiler.tempparmode` | Heizstab Parallelbetrieb | Unter dieser Außentemperatur darf ein Zuheizer gleichzeitig mit dem Kompressor laufen. Laut Buderus-Anleitung (HMC310) gilt das für Zuheizer mit Mischer und ist in Deutschland nicht verfügbar. Ob der Wert beim eingebauten Heizstab wirkt, ist nicht sicher | −7 °C |
| `boiler.auxheaterdelay` | Zusatzheizer verzögert ein | Wärmedefizit, ab dem der Heizstab hilft. Größer = später | 300 K·min |
| `boiler.auxlimitstart` | Zusatzheizer Grenze Start | Abstand zur Temperaturgrenze, ab dem der Heizstab starten darf ¹ | 2 °C |
| `boiler.auxmaxlimit` | Zusatzheizer max. Grenze | Abstand zur Höchstgrenze, ab dem der Heizstab gebremst wird ¹ | 2 °C |
| `boiler.maxheatcomp` | Heizstab Limit mit Kompressor | Höchste Heizstab-Leistung, während der Kompressor läuft | 6 kW |
| `boiler.maxheatheat` | Heizstab Limit Leistung | Höchste Heizstab-Leistung beim Heizen | 9 kW |
| `boiler.dhw.maxheat` | Heizstab Limit für WW | Höchste Heizstab-Leistung für Warmwasser | 9 kW |
| `boiler.emergencyops` | Notbetrieb | Notbetrieb: Bei Ausfall des Kompressors übernimmt der Heizstab von selbst | Aus |
| `boiler.emergencytemp` | Notfalltemperatur | Vorlauf im Notbetrieb, 0 = nicht gemeldet | 0 °C |

### Warmwasser

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `thermostat.dhw.mode` | Betriebsart | Betriebsart: Eco+, Eco, Komfort, Automatik oder aus | Eco+ |
| `thermostat.dhw.modetype` | Modustyp | Gerade wirksame Betriebsart | Eco+ |
| `boiler.dhw.activated` | aktiviert | Warmwasserbereitung ist eingeschaltet | An |
| `boiler.dhw.tempecoplus` | ausgewählte ECO+ Temperatur | Eco+: Fällt der Speicher unter diesen Wert, wird geladen | 42 °C |
| `boiler.dhw.ecoplusoff` | ECO+ Ausschalttemp. | Eco+: Die Ladung endet, wenn das Heizwasser der Wärmepumpe so warm ist. Gemeint ist nicht der Speicher, er bleibt einige Grad kühler | 55 °C |
| `boiler.dhw.ecooff` | ECO Ausschalttemp. | Eco: dasselbe für die Betriebsart Eco ¹ | 63 °C |
| `boiler.dhw.comfoff` | Komfort Ausschalttemp. | Komfort: dasselbe für die Betriebsart Komfort ¹ | 62 °C |
| `boiler.dhw.seltemp` | gewählte Temperatur | Eingestellte Warmwassertemperatur | 50 °C |
| `boiler.dhw.seltemplow` | ausgewählte untere Temperatur | Eingestellte Temperatur der niedrigeren Stufe ¹ | 50 °C |
| `boiler.dhw.seltempsingle` | Einmalladungstemperatur | Temperatur der Einmalladung („Extra-Warmwasser“) | 65 °C |
| `boiler.dhw.comfort1` | Komfort-Modus | Komfort-Modus des Wärmeerzeugers ¹ | gehobener Komfort |
| `boiler.dhw.hyston` | Einschalttemperaturdifferenz | Abstand zum Soll, bei dem die Ladung startet, 0 = nicht gemeldet | 0 °C |
| `boiler.dhw.hystoff` | Ausschalttemperaturdifferenz | Abstand zum Soll, bei dem die Ladung endet | 0 °C |
| `boiler.dhw.flowtempoffset` | Anhebung Vorlauftemperatur | So viel wärmer als das Soll ist der Vorlauf beim Laden | 0 °C |
| `boiler.dhw.alternatingop` | Wechselbetrieb | Heizen und Warmwasser wechseln sich ab, wenn beides gebraucht wird | Aus |
| `boiler.dhw.altopprio` | bevorzugt vor Heizen | Im Wechselbetrieb: Dauer für Warmwasser ¹ | 45 min |
| `boiler.dhw.altopprioheat` | Heizen bevorzugt vor WW | Im Wechselbetrieb: Dauer für die Heizung ¹ | 35 min |
| `boiler.dhw.dhwprio` | WW-Vorrang | Warmwasser hat Vorrang vor der Heizung ¹ | Aus |
| `mixer.hc1.dhwprio` | WW-Vorrang | Der Mischerkreis pausiert, während Warmwasser geladen wird ¹ | Aus |
| `thermostat.dhw.chargeduration` | Ladedauer | Dauer der Einmalladung | 60 min |
| `thermostat.dhw.extra` | Extra | Einmalladung läuft | Aus |
| `thermostat.dhw.dailyheating` | täglich Heizen | Speicher einmal am Tag auf eine höhere Temperatur bringen | Aus |
| `thermostat.dhw.dailyheattime` | tägliche Heizzeit | Uhrzeit dafür in Minuten seit Mitternacht | 120 = 02:00 Uhr |
| `thermostat.dhw.disinfecting` | Desinfizieren | Automatische thermische Desinfektion ein oder aus | An |
| `boiler.dhw.disinfectiontemp` | Desinfektionstemperatur | Temperatur der Desinfektion gegen Legionellen | 62 °C |
| `thermostat.dhw.disinfectday` | Desinfektionstag | Wochentag der Desinfektion | Di |
| `thermostat.dhw.disinfecttime` | Desinfektionszeit | Uhrzeit der Desinfektion in Minuten seit Mitternacht | 120 = 02:00 Uhr |
| `boiler.dhw.disinfectduration` | Desinfektionsdauer | Höchstdauer der Desinfektion | 180 min |
| `boiler.dhw.circmode` | Zirkulationspumpenmodus | Takt der Zirkulationspumpe. „3x3min“ = dreimal je Stunde 3 Minuten | 3x3min |
| `thermostat.dhw.circmode` | Zirkulationspumpenmodus | Betriebsart der Zirkulation am Regler | Aus |

### Kühlen, Photovoltaik und Sonstiges

| Schlüssel | Name in EMS-ESP | Erklärung | Beispiel |
|---|---|---|---|
| `thermostat.hc1.hpcooling` | WP Kühlen | Kühlen über den Heizkreis erlaubt | Aus |
| `thermostat.hc1.coolstart` | Kühlbetrieb ab | Ab dieser Außentemperatur wird gekühlt | 23 °C |
| `thermostat.hc1.cooltemp` | Kühltemperatur | Raum-Soll beim Kühlen | 26 °C |
| `thermostat.hc1.coolondelay` | Einschaltverzögerung Kühlen | So lange muss es warm sein, bevor gekühlt wird | 1 h |
| `thermostat.hc1.cooloffdelay` | Ausschaltverzögerung Kühlen | So lange muss es kühler sein, bevor das Kühlen endet | 1 h |
| `thermostat.hc1.dewoffset` | Taupunktdifferenz | Sicherheitsabstand zum Taupunkt, damit sich kein Wasser am Boden bildet | 3 °C |
| `boiler.vpcooling` | Ventil/Pumpe für Kühlen | Ventil oder Pumpe für das Kühlen vorhanden | Aus |
| `boiler.pvcooling` | Kühlen nur mit PV | Nur mit eigenem Solarstrom kühlen | Aus |
| `boiler.pvmaxcomp` | PV max. Kompressorleistung | Höchste Kompressorleistung bei Solarstrom, 0 = keine Vorgabe ¹ | 0 kW |
| `thermostat.pvraiseheat` | Anhebung Heizen mit PV | So viel höher wird geheizt, wenn Solarstrom da ist | 2 °C |
| `thermostat.pvenabledhw` | aktiviere WW-Anhebung | Warmwasser bei Solarstrom höher laden | Aus |
| `thermostat.pvlowercool` | Absenkung Kühlen mit PV | So viel tiefer wird bei Solarstrom gekühlt | 0 °C |
| `thermostat.energycostratio` | Energie-/Kostenverhältnis | Verhältnis der Energiepreise, nur bei Hybridanlagen wichtig ¹ | 0 |
| `thermostat.floordry` | Estrichtrocknung | Estrichtrocknung läuft | Aus |
| `thermostat.solar` | Solar | Solarthermie vorhanden | Aus |

### Beispiele, wie Einstellungen zusammenwirken

**Warmwasser mit Eco+:** `tempecoplus` 42 °C und `ecoplusoff` 55 °C. Der Speicher kühlt ab, bis unten weniger als 42 °C gemessen werden. Dann lädt die Wärmepumpe, bis ihr Heizwasser 55 °C erreicht. Der Speicher selbst hat danach etwa 49 °C. Diese Zahlen sind an der Beispielanlage gemessen.

**Heizstab beim Heizen:** Entscheidend ist `auxheaterdelay`. Bei 300 K·min hilft der Heizstab erst, wenn genug Wärme fehlt, zum Beispiel wenn der Vorlauf 60 Minuten lang 5 °C unter dem Soll liegt. Ob `tempparmode` (hier −7 °C) den eingebauten Heizstab bei milderem Wetter zusätzlich sperrt, ist nicht sicher. Verlass dich nicht darauf: Fehlt lange genug Wärme, kann er auch bei 6 °C draußen anspringen.

**Sommerabschaltung:** `summertemp` 16 °C und `heatoffdelay` 3 h. Liegt die gedämpfte Außentemperatur 3 Stunden über 16 °C, geht die Heizung aus. Warmwasser gibt es weiter.

**Leiser Betrieb:** `silentfrom` 1320 und `silentto` 420 bedeuten 22:00 bis 07:00 Uhr. Das gilt nur, wenn `silentmode` nicht „aus“ ist.

**Desinfektion:** `disinfectday` Di, `disinfecttime` 120 und `disinfectiontemp` 62 °C bedeuten dienstags um 02:00 Uhr auf 62 °C.

## Schema bearbeiten: Elemente und Leitungen

Oben rechts auf **Bearbeiten** tippen und ein Element oder eine Leitung antippen. Jedes Element hat Position (X, Y) und Größe, viele lassen sich drehen. „Wert“ in den Tabellen heißt: Name eines Werts, zum Beispiel `flowTemp`.

| Element | Eigenschaft | Bedeutung | Beispiel |
|---|---|---|---|
| Bereich | Titel, Titel-Position | Rahmen mit Überschrift | HEIZRAUM, mittig |
| Kessel / Wärmeerzeuger | Titel, Flamme zeigen | | KESSEL, ja |
| Wärmepumpe | Darstellung | Klassisch, mit Rohrschlange, Wendel oder U-Rohr | Gefäß mit Wendel |
| | Kompressor an, Heizwasser strömt, Sole strömt | Werte für die Animation | `hpCompressor` |
| | Heißgas, Kondensator VL/RL, Sole ein/aus | Angezeigte Temperaturen | `hotGas`, `brineIn` |
| | Kompressor ein (TR5), aus (TR6), Kompressor (TR1), Verflüssiger ein (TR7), aus (TR3), Verdampfer ein (TR4), Niederdruck (PL1), Hochdruck (PH1) | Fühler im Kältekreis | `hpCompIn` |
| | Expansionsventil Öffnung, Durchfluss Heizkreis | Zusatzwerte | `hpExpValve`, `flowRate` |
| | Zeile 1 bis 5 | Eigene Textzeilen | |
| Erdsonden | Anzahl Sonden, Beschriftung, Sole zur WP / von WP, Strömt wenn | | 2, „2 × 80 m“, `brineIn` |
| Pumpe | Läuft wenn | Wert, der die Pumpe dreht | `heatingPump` |
| | Drehzahl | `auto` sucht den passenden Wert | `hpCircSpeed` |
| 3-Wege-Ventil / Mischer | Anschluss A, B, C offen | Je Anschluss ein Wert | `anyFlow`, `heatOn`, `dhwOn` |
| Speicher | Temp. oben / unten | Bestimmt den Farbverlauf | `dhwTemp`, `tankBottom` |
| | Wendel Temp., Wendel aktiv | Heizwendel im Speicher | `flowTemp`, `dhwOn` |
| | Solarwendel, Solar Temp., Solar aktiv | automatisch, immer oder nie | automatisch |
| Heizkörper / Fußboden | Heizkreis, Darstellung | | `hc1`, Fußboden |
| Heizkreis-Info | Heizkreis | Kasten mit Raum, Soll und Betriebsart | `hc1` |
| Heizstab | An wenn, Stufe, Bauform | Im Rohr oder im Speicher | `auxOn`, `auxStage` |
| Messwert | Wert, Präfix, Einheit, Nachkommastellen, Überschrift, Stil, Markierung, Ausrichtung | Eine einzelne Zahl | `raw.boiler.dhw.curtemp2`, °C, 1 |
| Text | Text, Stil, Ausrichtung | | „Puffer 50 l“ |
| Anschlusspunkt | Beschriftung, Leitung von, Medium | Zum Beispiel Kaltwasser | Kaltwasser, von unten |
| Solarkollektor, Abzweig | | Keine eigenen Angaben | |

| Leitung | Bedeutung | Beispiel |
|---|---|---|
| Medium | Farbe: Vorlauf, Rücklauf, Sole, Warmwasser, Zirkulation, Kaltwasser, Solar, Kältemittel oder nach Temperatur | Vorlauf |
| Temperatur | Wert für die Färbung nach Temperatur | `flowTemp` |
| Temp.-Versatz | Zuschlag oder Abzug, wenn ein Fühler fehlt | −5 |
| Strömt wenn | Animation läuft, solange dieser Wert „an“ ist | `heatOn` |
| Tempo aus | Wert, der die Geschwindigkeit bestimmt | `circSpeed` |
| Ausblenden ohne | Leitung verschwindet, solange der Wert fehlt | `collectorTemp` |
| Bei Kreuzungen | Welche Leitung den Bogen macht | automatisch |

### Abgeleitete Werte

Diese Werte rechnet die App selbst aus. Du kannst sie wie jeden anderen Wert eintragen.

| Name | Bedeutung | Beispiel |
|---|---|---|
| `genOn` | Kompressor oder Brenner läuft | an |
| `pumpOn` | Heizungspumpe läuft | an |
| `heatOn` | Es strömt Heizwasser, aber nicht fürs Warmwasser | an |
| `dhwOn` | Warmwasser wird bereitet | aus |
| `anyFlow` | Heizung oder Warmwasser strömt | an |
| `ret` | Rücklauf. Fehlt er: Vorlauf − 8 °C | 25,4 °C |
| `tankBottom` | Speicher unten. Fehlt er: oben − 12 °C | 35,2 °C |
| `dhwCircTemp` | Zirkulation: Speicher − 5 °C | 42,2 °C |
| `circSpeed`, `brinePumpOn` | Drehzahl der Heizungspumpe, Solepumpe läuft | 32 %, an |
| `cop` | Arbeitszahl gerade, sonst aus den Zählern | 5,5 |
| `auxOn`, `auxStage`, `auxText` | Heizstab: an, Stufe, Text | aus, 0, „aus“ |
| `cold` | Kaltwasser, fester Wert | 12 °C |
| `always`, `never` | Immer an, immer aus | |
| `hc.hc1.active`, `hc.hc1.flow` | Heizkreis läuft, sein Vorlauf | an, 27,6 °C |
| `hc.hc1.mixHot`, `hc.hc1.mixBypass`, `hc.hc1.mixReturn` | Mischer: heißer Zulauf, Beimischung, Öffnung der Beimischung | an, aus, 0 % |
| `raw.` + Schlüssel | Jeder Wert aus EMS-ESP | `raw.boiler.hpph1` |

## Namen der Werte in der App

EMS-ESP benennt Werte je nach Gerät und Version unterschiedlich. Die App nutzt deshalb eigene Namen. Welche Quelle dahintersteckt, steht in `config/mapping.json`. Die App nimmt die erste Quelle, die es gibt.

**Beispiel:** Dein Kessel liefert die Kesseltemperatur unter `boiler.meintemp`. Dann trägst du ein:

```json
"boilerTemp": ["boiler.meintemp", "boiler.boiltemp"]
```

| Name in der App | Bedeutung | Quelle in EMS-ESP (erste vorhandene gilt) | Beispiel |
|---|---|---|---|
| `outdoorTemp` | Außentemperatur (Fühler am Wärmeerzeuger, ungedämpft) | `boiler.outdoortemp`, `thermostat.dampedoutdoortemp`, `thermostat.outdoortemp` | 6,1 °C |
| `flowTemp` | Vorlauf Heizkreis (Ist, nach Mischer) | `boiler.curflowtemp`, `boiler.hptc1` | 30,6 °C |
| `flowSet` | Vorlauf-Soll Heizkreis | `boiler.selflowtemp` | 28 °C |
| `returnTemp` | Rücklauftemperatur Wärmeerzeuger | `boiler.rettemp`, `boiler.hptc0` | 25,4 °C |
| `boilerTemp` | Kesseltemperatur | `boiler.boiltemp` | 58 °C |
| `exhaustTemp` | Abgastemperatur | `boiler.exhausttemp` | 62 °C |
| `pressure` | Anlagendruck | `boiler.syspress` | 1,6 bar |
| `burner` | Brenner an | `boiler.burngas` | an |
| `burnerPower` | Brennerleistung (Modulation) | `boiler.curburnpow` | 34 % |
| `flameCurrent` | Flammenstrom | `boiler.flamecurr` | 24 µA |
| `heatingActive` | Heizbetrieb aktiv | `boiler.heatingactive` | an |
| `heatingPump` | Heizungspumpe an | `boiler.heatingpump` | an |
| `pumpMod` | Modulation Heizungspumpe | `boiler.heatingpumpmod`, `boiler.pumpmod` | 32 % |
| `dhwActive` | Warmwasser-Zapfung/Betrieb aktiv | `boiler.tapwateractive`, `boiler.dhw.tapwateractive` | aus |
| `dhwCharging` | Warmwasserladung | `boiler.dhw.charging`, `boiler.wwcharging` | aus |
| `threeWayValve` | Umschaltventil auf Warmwasser | `boiler.dhw.3wayvalve`, `boiler.ww3wayvalve`, `boiler.hpswitchvalve` | aus |
| `dhwTemp` | Warmwasser-Speicher oben | `boiler.dhw.curtemp`, `boiler.wwcurtemp`, `boiler.dhw.storagetemp1`, `boiler.wwstoragetemp1`, `boiler.dhw.curtemp2`, `boiler.wwcurtemp2` | 47,2 °C |
| `dhwSet` | Warmwasser-Soll | `boiler.dhw.seltemp`, `boiler.wwseltemp`, `boiler.dhw.settemp`, `boiler.wwsettemp` | 50 °C |
| `dhwCirc` | Zirkulationspumpe an | `boiler.dhw.circpump`, `boiler.wwcircpump`, `boiler.dhw.circ`, `boiler.wwcirc` | aus |
| `tankBottomTemp` | Speicher unten | `solar.cylbottomtemp`, `solar.tankbottomtemp`, `boiler.dhw.storagetemp2`, `boiler.wwstoragetemp2` | 42 °C |
| `collectorTemp` | Solarkollektor | `solar.collectortemp` | 68 °C |
| `solarPump` | Solarpumpe an | `solar.solarpump` | an |
| `solarPumpMod` | Modulation Solarpumpe | `solar.solarpumpmod` | 55 % |
| `burnerStarts` | Brennerstarts (Zähler) | `boiler.burnstarts` | 12.450 |
| `burnerMinutes` | Brennerlaufzeit (Zähler) | `boiler.burnworkmin` | 310.200 min |
| `serviceCode` | Servicecode | `boiler.servicecode` | 0Y |
| `lastCode` | Letzter Fehlercode | `boiler.lastcode` | A01(5350) … |
| `hpCompressor` | Kompressor an | `boiler.hpcompon` | an |
| `hpActivity` | Betriebsart Wärmepumpe | `boiler.hpactivity` | Heizen |
| `hpCompSpeed` | Kompressor-Drehzahl/Modulation | `boiler.hpcompspd` | 34 % |
| `hpPower` | Thermische Leistung Wärmepumpe | `boiler.hppower` | 2,4 kW |
| `hpFlow` | Vorlauf Wärmepumpe (TC1) | `boiler.hptc1` | 30,6 °C |
| `hpReturn` | Rücklauf Wärmepumpe (TC0) | `boiler.hptc0` | 25,4 °C |
| `condenserTemp` | Verflüssiger (TC3) | `boiler.hptc3` | 30,4 °C |
| `brineIn` | Sole Eintritt (vom Erdreich) | `boiler.hpbrinein` | 7,4 °C |
| `brineOut` | Sole Austritt (zum Erdreich) | `boiler.hpbrineout` | 4,6 °C |
| `brinePumpSpeed` | Solepumpe Drehzahl | `boiler.hpbrinepumpspd` | 41 % |
| `hpCircSpeed` | Heizungs-Umwälzpumpe Drehzahl | `boiler.hpcircspd` | 5,7 % |
| `energyTotal` | Wärme gesamt (Zähler) | `boiler.nrgtotal`, `boiler.nrgsupptotal` | 36.718 kWh |
| `energyConsTotal` | Strom gesamt (Zähler, je nach Gerät inkl. Heizstab) | `boiler.nrgconstotal` | 12.116 kWh |
| `hpElecPower` | Elektrische Leistungsaufnahme | `boiler.hpcurrpower`, `boiler.hpelpower` | 434 W |
| `hotGas` | Heißgas | `boiler.hphotgas`, `boiler.hptr6` | 49,8 °C |
| `auxHeater` | Heizstab an | `boiler.auxheaterstatus` | aus |
| `auxStep1` | Heizstab Stufe 1 | `boiler.elheatstep1` | aus |
| `auxStep2` | Heizstab Stufe 2 | `boiler.elheatstep2` | aus |
| `auxStep3` | Heizstab Stufe 3 | `boiler.elheatstep3` | aus |
| `auxEnergy` | Strom Heizstab gesamt (Zähler) | `boiler.auxelecheatnrgconstotal`, `boiler.metereheat` | 3.992 kWh |
| `hpCompIn` | Kompressor Eintritt / Sauggas (TR5) | `boiler.hptr5` | 9,2 °C |
| `hpCompOut` | Kompressor Austritt / Heißgas (TR6) | `boiler.hptr6` | 49,8 °C |
| `hpCondIn` | Verflüssiger Eintritt Gasseite (TR7) | `boiler.hptr7` | 48 °C |
| `hpCondOut` | Verflüssiger Austritt Flüssigseite (TR3) | `boiler.hptr3` | 27,3 °C |
| `hpEvapIn` | Verdampfer Eintritt (TR4) | `boiler.hptr4` | 1 °C |
| `hpCompTemp` | Kompressortemperatur (TR1) | `boiler.hptr1` | 47,8 °C |
| `hpLowPTemp` | Verdampfungstemperatur / Niederdruck (PL1) | `boiler.hppl1` | 3,1 °C |
| `hpHighPTemp` | Verflüssigungstemperatur / Hochdruck (PH1) | `boiler.hpph1` | 29,8 °C |
| `hpExpValve` | Öffnung Expansionsventil | `boiler.expvalve` | 11 % |
| `outdoorTempDamped` | Gedämpfte Außentemperatur des Reglers (Grundlage der Heizkurve) | `thermostat.dampedoutdoortemp` | 6,0 °C |
| `flowRate` | Durchfluss Heizkreis Wärmepumpe | `boiler.pc0lpm`, `boiler.hpflowrate` | 11,2 l/min |
| `energyHeat` | Wärme Heizen (Zähler) | `boiler.nrgsuppheating`, `boiler.nrgheat` | 27.729 kWh |
| `energyDhw` | Wärme Warmwasser (Zähler) | `boiler.dhw.nrgsupp`, `boiler.nrgsuppww`, `boiler.nrgww` | 8.989 kWh |
| `energyConsComp` | Strom Kompressor gesamt (Zähler) | `boiler.nrgconscomptotal` | 8.124 kWh |
| `energyConsHeat` | Strom Kompressor Heizen (Zähler) | `boiler.nrgconscompheating` | 5.190 kWh |
| `energyConsDhw` | Strom Kompressor Warmwasser (Zähler) | `boiler.dhw.nrgconscomp`, `boiler.nrgconscompww` | 2.934 kWh |
| `auxEnergyHeat` | Strom Heizstab Heizen (Zähler) | `boiler.auxelecheatnrgconsheating` | 3.807 kWh |
| `auxEnergyDhw` | Strom Heizstab Warmwasser (Zähler) | `boiler.dhw.auxelecheatnrgcons`, `boiler.auxelecheatnrgconsww` | 185 kWh |
| `hpStarts` | Kompressorstarts gesamt (Zähler) | `boiler.totalcompstarts` | 8.184 |
| `hpStartsDhw` | Kompressorstarts Warmwasser (Zähler) | `boiler.dhw.startshp` | 1.437 |
| `compRuntimeHeat` | Kompressorlaufzeit Heizen (Zähler) | `boiler.uptimecompheating` | 475.328 min |
| `compRuntimeDhw` | Kompressorlaufzeit Warmwasser (Zähler) | `boiler.dhw.uptimecomp` | 91.496 min |
| `compRuntimeTotal` | Kompressorlaufzeit gesamt (Zähler) | `boiler.uptimecomptotal`, `boiler.uptimecompressor` | 566.824 min |
| `burnerStartsDhw` | Brennerstarts Warmwasser (Zähler) | `boiler.dhw.starts`, `boiler.wwstarts` | 3.100 |
| `burnerMinutesDhw` | Brennerlaufzeit Warmwasser (Zähler) | `boiler.dhw.workm`, `boiler.wwworkm` | 41.000 min |
| `auxLevel` | Heizstab Leistungsstufe | `boiler.auxheaterlevel` | 0 % |
| `hpTargetSpeed` | Kompressor Soll-Drehzahl | `boiler.hptargetspd` | 14,9 % |

Je Heizkreis (`circuits` in `mapping.json`):

| Name | Bedeutung | Beispiel |
|---|---|---|
| `id`, `name` | Kennung und Anzeigename | `hc1`, Heizkreis 1 |
| `type` | `radiator` (Heizkörper) oder `floor` (Fußboden) | `floor` |
| `mixed` | Mit Mischer: `true`, `false` oder `auto` | `auto` |
| `enabled` | `false` blendet den Kreis aus | `true` |
| `roomTemp`, `roomSet` | Raumtemperatur und Raum-Soll | 21,4 °C, 22 °C |
| `mode` | Betriebsart | Manuell |
| `flowSet`, `flowTemp` | Vorlauf-Soll und Vorlauf nach dem Mischer | 28 °C, 27,6 °C |
| `pump`, `valve` | Heizkreispumpe, Mischerstellung | an, 100 % |

Weitere Listen in `mapping.json`, `*` steht für beliebige Zeichen:

| Name | Bedeutung | Beispiel |
|---|---|---|
| `historyRaw` | EMS-ESP-Werte, die zusätzlich in den Verlauf sollen | `boiler.hptw1` |
| `settingsInclude` | Welche Werte als Einstellung gelten und protokolliert werden | `boiler.aux*` |
| `settingsExclude` | Ausnahmen davon, zum Beispiel reine Messwerte | `*.curtemp*` |

## Dateien im Analyse-Paket

Jedes Paket enthält eine eigene `README.md`, die alle Spalten des gewählten Zeitraums beschreibt. Hier das Wichtigste:

| Datei | Eine Zeile ist | Beispiel |
|---|---|---|
| `verlauf.csv` | ein Zeitabschnitt mit allen Werten der Anlage | 12:00, `flowTemp` 30,6 |
| `raeume.csv` | ein Raum zu einem Zeitpunkt | 12:00, Wohnzimmer, 22,1 °C |
| `tageswerte.csv` | ein Tag | 9 Starts, 41 kWh Wärme |
| `schaltprotokoll.csv` | ein Schaltvorgang | Solepumpe, Stopp |
| `einstellungen_aenderungen.csv` | eine Änderung | `thermostat.hc1.designtemp`, 35, 34 |
| `warmwasser.csv` | eine Ladung | 3.411 s, Arbeitszahl 3,66 |
| `meldungen.csv` | eine Meldung | `raum_kalt` |
| `stromkosten.csv` | ein Tag | 8 kWh, 41,33 ct, 3,31 € |
| `notizen.csv` | eine Notiz | „Kaminofen an“ |
| `anlage.json` | – | Steckbrief, Einstellungen, Räume |

### So liest du `verlauf.csv`

| Spalte | Bedeutung | Beispiel |
|---|---|---|
| `flowTemp` | Mittelwert im Zeitabschnitt | 30,6 |
| `flowTemp_min`, `flowTemp_max` | Kleinster und größter Wert | 29,8 und 31,2 |
| `hpCompressor` | Anteil der Zeit „an“ | 0,4 bei 5 Minuten = 2 Minuten |
| `hpStarts` | Zählerstand. Starts = Differenz zweier Zeilen | 8.184 − 8.175 = 9 Starts |
| `hc.hc1.…` | Wert von Heizkreis 1 | `hc.hc1.valve` 100 |
| `raw.…` | Wert direkt aus EMS-ESP | `raw.boiler.hptw1` 42,2 |
| `abfragen` | Anzahl der Abfragen. 0 = keine Daten | 30 |

### `raeume.csv`

| Spalte | Bedeutung | Beispiel |
|---|---|---|
| `raum_id`, `raum` | Kennung und Name | `wz`, Wohnzimmer |
| `ist_c`, `soll_c` | Temperatur und Soll | 22.1, 22 |
| `ventil_anteil`, `fenster_anteil` | Wie weit bzw. wie lange offen, 0 bis 1 | 0.35, 0 |
| `feuchte_pct` | Luftfeuchte in % | 48 |

### `tageswerte.csv`

| Spalte | Bedeutung | Beispiel |
|---|---|---|
| `minuten`, `vollstaendig_ems_pct` | Minuten mit Daten, Vollständigkeit | 1440, 100 |
| `aussen_mittel`, `aussen_min`, `aussen_max`, `aussen_gedaempft_mittel` | Außentemperatur | 6.8, 5.8, 9.1, 7.2 |
| `waerme_kwh`, `waerme_heizen_kwh`, `waerme_ww_kwh` | Wärme gesamt, Heizen, Warmwasser | 41, 36, 5 |
| `strom_kwh` | Strom gesamt | 8 |
| `strom_verdichter_heizen_kwh`, `strom_verdichter_ww_kwh` | Strom des Kompressors | 7, 1 |
| `strom_heizstab_kwh`, `strom_heizstab_heizen_kwh`, `strom_heizstab_ww_kwh` | Strom des Heizstabs | 0, 0, 0 |
| `waerme_quelle`, `strom_quelle`, `starts_quelle` | `zaehler` = aus den Zählern, sonst berechnet | zaehler |
| `az_gesamt` | Arbeitszahl gesamt | 5.13 |
| `az_heizen_ohne_heizstab`, `az_heizen_mit_heizstab`, `az_warmwasser` | Arbeitszahl getrennt | 5.14, 5.14, 5 |
| `starts`, `starts_ww` | Starts gesamt, davon Warmwasser | 9, 0 |
| `laufzeit_h`, `laufzeit_je_start_min` | Laufzeit am Tag und je Start | 15.35, 102.3 |
| `warmwasser_h`, `heizstab_h` | Stunden am Tag | 0.87, 0 |
| `vorlauf_abw_erzeuger_k`, `vorlauf_abw_hc1_k` | Vorlauf minus Soll | 2.03, −1.79 |
| `mischer_hc1_pct` | Mittlere Mischerstellung | 98.3 |
| `raum_<id>_abw_k` | Raumtemperatur minus Soll | 0.3 |
| `raum_<id>_unter_h`, `raum_<id>_ueber_h` | Stunden mehr als 0,5 °C unter oder über Soll | 0, 4.2 |
| `raum_<id>_ventil_offen_pct`, `raum_<id>_fenster_h` | Zeit mit offenem Ventil in %, mit offenem Fenster in Stunden | 87, 0.3 |
| `vollstaendig_raum_<id>_pct` | Vollständigkeit der Raumdaten | 99.8 |

## Einstellungen in der Datei .env

Vorlage ist `.env.example`. Nach einer Änderung `docker compose up -d` ausführen.

| Name | Bedeutung | Beispiel |
|---|---|---|
| `EMSESP_HOST` | Adresse von EMS-ESP. Leer = Demo | `http://192.168.1.50` |
| `EMSESP_TOKEN` | Zugang, falls EMS-ESP geschützt ist | |
| `EMSESP_DEVICES` | Abgefragte Geräte | `boiler,thermostat,mixer,solar` |
| `POLL_INTERVAL` | Abfrage alle … Sekunden | `10` |
| `APP_TITLE` | Titel der Seite | `Heizung Musterhaus` |
| `HTTP_PORT` | Port auf dem Docker-Server | `8080` |
| `EDIT_PASSWORD` | Schützt Schema, Räume, Steckbrief, Notizen und Einstellungen | ein eigenes Passwort |
| `TZ` | Zeitzone | `Europe/Berlin` |
| `PUID`, `PGID` | Benutzer, dem `./config` gehört | `1000` |
| `DEMO`, `DEMO_TYPE` | Beispieldaten, `boiler` oder `heatpump` | `true`, `heatpump` |
| `HISTORY_ENABLED` | Verlauf aufzeichnen | `true` |
| `HISTORY_DAYS` | Tage, die als Datei bleiben. 0 = unbegrenzt | `0` |
| `OPENHAB_URL`, `OPENHAB_TOKEN` | Zugang zu openHAB | `http://openhab:8080` |
| `HOMEASSISTANT_URL`, `HOMEASSISTANT_TOKEN` | Zugang zu Home Assistant | `http://homeassistant:8123` |
| `INGEST_TOKEN` | Erlaubt anderen Programmen, `push:`-Werte zu schicken. Leer = gesperrt | ein langes, zufälliges Wort |
| `TIBBER_TOKEN` | Tibber-Zugang, statt ihn in der App einzutragen | |
| `CONTAINER_NAME` | Name des Containers | `ems-heizung` |

Diese Werte reicht die `docker-compose.yml` nicht weiter. Du setzt sie in `docker-compose.override.yml` unter `environment`:

| Name | Bedeutung | Vorgabe |
|---|---|---|
| `EMSESP_TIMEOUT` | Sekunden, bis eine Abfrage abbricht | `8` |
| `EVENT_LOG_MAX`, `SETTINGS_LOG_MAX` | Einträge in der aktuellen Protokolldatei. Ältere kommen ins Archiv | `5000` |
| `DHW_LOG_MAX` | Dasselbe für Warmwasserladungen | `3000` |
| `DATABASE_URL` | Eigene PostgreSQL-Datenbank statt der mitgelieferten | – |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Dasselbe in einzelnen Angaben. Für die mitgelieferte Datenbank schon richtig gesetzt | `/run/db`, –, `ems`, `ems`, – |
| `PORT` | Port im Container | `8080` |
| `LOG_DIR`, `HISTORY_DIR` | Ordner für Protokolle und Verlauf | `config/logs`, `config/history` |
| `MAPPING_FILE`, `ROOMS_FILE`, `PROFILE_FILE`, `LAYOUT_FILE` | Andere Speicherorte der Dateien | in `config/` |

```yaml
services:
  ems-heizung:
    environment:
      EMSESP_TIMEOUT: 15
```

## Häufige Fragen

**Ein Wert zeigt „–“.** Die Heizung liefert ihn nicht oder er heißt anders. Suche ihn unter „Alle Werte von EMS-ESP“ und trage ihn in `config/mapping.json` ein.

**Der Vorlauf ist höher als das Soll.** Das ist beim Heizen normal. Der Kompressor kann nicht beliebig wenig leisten, deshalb liegt der Vorlauf im Betrieb oft 2 bis 3 °C darüber und fällt in der Pause darunter.

**Warum ist die Arbeitszahl gesamt niedriger als die von heute?** Im Gesamtwert stecken Warmwasser, der Heizstab und alle Jahre. Beispiel: 3.992 kWh Heizstab von 12.116 kWh drücken den Wert deutlich, auch wenn die Wärmepumpe heute mit 5 arbeitet.

**Eine Einstellung steht auf 0 oder −1.** Oft heißt das „aus“ oder „nicht gemeldet“. Bei `offsettemp` und `roominfluence` bedeutet 0: keine Verschiebung, kein Einfluss.
