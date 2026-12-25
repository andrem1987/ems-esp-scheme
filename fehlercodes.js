'use strict';
/*
 * Bedeutung der Störungscodes (Buderus Logatherm WSW196i.2/186i, Bosch Compress 7800i LW, Bedieneinheit HMC300/310).
 * Grundlage: Buderus Servicehandbuch „CS 7800i LW / WSW196i.2“ (06/2023) und Anleitungen der Bedieneinheit HMC300;
 * Texte eigenständig und gekürzt formuliert. Nachgeschlagen wird über die vierstellige Nummer (Zusatz-Code).
 *
 * Eintrag: { t: Bedeutung, s: 'info' | 'alarm' | null, u: selbst prüfen, f: für den Fachbetrieb, a: [Folge-Alarm, Bedingung] }
 */
const C = {};
const add = (nr, s, t, u, f, a) => { C[nr] = { t, s, u: u || null, f: f || null, a: a || null }; };
const U = {
  beob: 'Beobachten. Kommt die Meldung wieder oder bleibt sie stehen, Fachbetrieb informieren.',
  fach: 'Meldung an der Bedieneinheit bestätigen. Kommt sie wieder, Fachbetrieb informieren.',
  fluss: 'Heizungsdruck prüfen, Thermostate und Ventile öffnen, Partikelfilter im Rücklauf reinigen (lassen).',
  sicher: 'Sicherungen der Wärmepumpe im Zählerschrank prüfen.',
  still: 'Anlage nicht mehrfach neu starten, Fachbetrieb rufen.',
};
const D15 = 'mehr als zweimal in 3 Stunden oder 15 Minuten am Stück', D30 = 'mehrmals in 3 Stunden oder 30 Minuten am Stück';

/* Bedieneinheit, Module, Raumfühler (die Einstufung nennt das Handbuch dort nicht) */
add(1000, null, 'Die Systemkonfiguration wurde nicht abgeschlossen oder nicht bestätigt', null, 'Konfiguration im Servicemenü vollständig durchführen und bestätigen.');
add(1001, null, 'Keine Verbindung zu einer Fernbedienung (Raumbedieneinheit)', 'Sitzt die Fernbedienung richtig in ihrer Wandhalterung?', 'EMS-Busleitung zur Fernbedienung prüfen.');
add(1010, null, 'Keine Kommunikation über den EMS-Bus', 'Sitzt die Bedieneinheit richtig in ihrer Halterung? Tritt auch nach einem Stromausfall auf.', 'Busleitung und Teilnehmer prüfen, Zubehör zum Test einzeln abklemmen.');
add(1037, null, 'Außentemperaturfühler gestört, die Heizung läuft im Ersatzbetrieb weiter', U.beob, 'Verbindung prüfen, sonst Installationsleiterplatte.');
add(1038, null, 'Uhrzeit oder Datum ist ungültig', 'Datum und Uhrzeit an der Bedieneinheit einstellen. Typisch nach längerem Stromausfall.');
add(1041, null, 'Stromausfall während der Estrichtrocknung', 'Sicherungen prüfen.');
for (let i = 1; i <= 4; i++) {
  add(1050 + i, null, `Externer Raumfühler für Heizkreis ${i} ist eingestellt, wird aber nicht gefunden`, null, 'Einstellung „Externer Raumtemperaturfühler“ prüfen.');
  add(1080 + i, null, `Zwei Bedieneinheiten sind als Regler eingestellt (Heizkreis ${i})`, null, 'Raumbedieneinheit als Fernbedienung konfigurieren.');
  add(3020 + i, null, `Vorlauffühler von Heizkreis ${i} am Mischermodul defekt`, U.beob, 'Fühler und Kabel messen, Fühler tauschen, sonst Mischermodul.');
  add(3060 + i, null, `Keine Kommunikation mit dem Mischermodul von Heizkreis ${i}`, 'Kurz und einmalig, etwa nach Spannungseinbruch oder Neustart: nichts zu tun. Leuchtet die Anzeige am Mischermodul nicht, Sicherung prüfen. Kommt es wiederholt vor, Busleitung vom Fachbetrieb prüfen lassen.', 'Busleitung (12–15 V DC), Klemmen und Kodierschalter am Mischermodul prüfen.');
  add(3070 + i, null, `Keine Kommunikation mit der Fernbedienung von Heizkreis ${i}`, 'Sitzt die Fernbedienung richtig in ihrer Halterung?', 'EMS-Busleitung und Kontakte prüfen.');
  add(3080 + i, null, `Fernbedienung ist einem nicht eingerichteten Heizkreis ${i} zugeordnet`, null, 'Zuordnung der Fernbedienung bzw. Konfiguration des Heizkreises prüfen.');
  add(3090 + i, null, `Raumtemperaturfühler von Heizkreis ${i} defekt`, U.beob, 'Fühlereinstellung prüfen, sonst Fernbedienung tauschen.');
  add(3120 + i, null, `Temperaturbegrenzer von Heizkreis ${i} hat ausgelöst: Vorlauf der Fußbodenheizung war zu heiß`, 'Vorlauftemperatur und Heizkurve prüfen.', 'Mischer, Abschalttemperatur und Verdrahtung am Eingang MC1 des Mischermoduls prüfen.');
  add(3140 + i, null, `Feuchtefühler der Fernbedienung von Heizkreis ${i} defekt`, null, 'Fernbedienung tauschen.');
}
add(3111, null, 'Fernbedienung wurde gegen einen anderen Typ getauscht', null, 'Konfigurationsassistent neu starten.');
add(3171, null, 'Batterie des Funk-Raumfühlers ist schwach', 'Batterie tauschen.');
add(3181, null, 'Funk-Raumfühler sendet kein Signal', 'Batterie und Abstand prüfen.');
add(6004, null, 'Keine Kommunikation mit dem Solarmodul', null, 'Konfiguration, Busleitung und Modul prüfen.');
add(6021, null, 'Kollektorfühler der Solaranlage defekt', null, 'Fühler und Verbindung zum Solarmodul prüfen.');

/* Fühler: Info „unterbrochen“, Info „Kurzschluss“, Alarm */
const fuehler = (name, bruch, kurz, alarm, folge, cond, more) => {
  const f = 'Fühlerwiderstand messen, Klemmen und Kabel prüfen, Fühler tauschen, sonst die zugehörige Leiterplatte.';
  if (bruch) add(bruch, 'info', `${name}: Leitung unterbrochen`, U.beob, f, alarm && [alarm, cond]);
  if (kurz) add(kurz, 'info', `${name}: Kurzschluss`, U.beob, f, alarm && [alarm, cond]);
  if (alarm) add(alarm, 'alarm', `${name} dauerhaft gestört${folge ? `, ${folge}` : ''}`, more || U.fach, f);
};
const STOP = 'der Kompressor ist gestoppt', M3 = 'mehrmals in 3 Stunden';
fuehler('Außentemperaturfühler T1', 5201, 5202, 5203, '', D30);
fuehler('Vorlauffühler T0', 5204, 5205, 5206, '', D30);
fuehler('Fühler nach dem Heizstab TC1', 5207, 5208, 5209, '', D30);
fuehler('Rücklauffühler TC0', 5213, 5214, 5215, STOP, M3);
fuehler('Poolfühler TP1', 5234, 5235, 5236, '', M3);
fuehler('Warmwasserfühler TW1', 5237, 5238, 5239, 'das Warmwasser wird nicht mehr bereitet', D15);
fuehler('Frostfühler TK2 der Kühlstation', 5243, 5244, 5245, '', M3);
fuehler('Heißgasfühler TR6', 5314, 5315, 5316, '', M3);
fuehler('Kondensatorfühler TC3', 5320, 5321, 5322, '', D30);
fuehler('Kältemittelfühler TR3', 5414, 5415, 5416, '', D15);
fuehler('Kältemittelfühler TR4', 5420, 5421, 5422, '', D15);
fuehler('Sauggasfühler TR5', 5426, 5427, 5428, '', D15);
fuehler('Niederdrucksensor JR0', 5432, null, 5434, '', 'mehrmals in 2 Stunden oder 15 Minuten am Stück');
fuehler('Hochdrucksensor JR1', 5438, null, 5440, '', 'mehrmals in 2 Stunden oder 15 Minuten am Stück');
fuehler('Kompressorfühler TR1', 5531, 5532, 5533, 'auch der Ersatzfühler TR6 fehlt', 'wenn zugleich der Heißgasfühler TR6 gestört ist');
fuehler('Solefühler Eintritt TB0', 5573, 5571, 5575, '', 'mehr als zweimal in 2 Stunden oder 15 Minuten am Stück');
fuehler('Solefühler Austritt TB1', 5579, 5577, 5581, '', 'mehr als zweimal in 2 Stunden oder 15 Minuten am Stück');
fuehler('Oberer Warmwasserfühler TW2', 6217, 6216, 6218, '', D15);
// Titel und Auslösebedingung widersprechen sich im Handbuch, deshalb ohne „Kurzschluss/Unterbrechung“
for (const n of [5240, 5241]) add(n, 'info', 'Kühlfühler TK1 liefert kein gültiges Signal', U.beob, 'Fühler, Klemmen und Kabel messen.', [5242, M3]);
add(5242, 'alarm', 'Kühlfühler TK1 dauerhaft gestört', U.fach, 'Fühler und Erweiterungsplatine der passiven Kühlstation prüfen.');

/* Heizstab, Volumenstrom, Heizwasser */
add(5246, 'alarm', 'Überhitzungsschutz des Heizstabs hat ausgelöst', U.fluss, 'Ursache klären (Durchfluss, Luft, Umwälzpumpe PC0, Schütze), dann den Sicherheitstemperaturbegrenzer zurücksetzen.');
add(5252, 'info', 'Zu wenig Durchfluss im Heizwasser, die Wärmepumpe läuft weiter', U.fluss, 'Filter reinigen, Ventile und Umwälzpumpe prüfen.');
add(5269, 'alarm', 'Temperatur nach dem Heizstab zu hoch', U.fluss, 'Filter, Durchfluss, Rückschlagventile und Fühler TC1 prüfen.');
add(5271, 'alarm', 'Vorlauf von Heizkreis 1 ist heißer als erlaubt', 'Heizungsdruck und eingestellte maximale Vorlauftemperatur prüfen.', 'Durchfluss, Entlüftung, Fühler T0 und 3-Wege-Ventil prüfen.');
add(5284, 'info', 'Thermische Desinfektion hat ihre Temperatur nicht rechtzeitig erreicht und wird am Folgetag wiederholt', 'Während der Desinfektion wenig Warmwasser zapfen oder einen anderen Zeitpunkt wählen. Zirkulation in dieser Zeit prüfen.', 'Heizstableistung, Lage des Fühlers, Luft im Wärmetauscher und maximale Dauer prüfen.');
add(5285, 'info', 'Frostgefahr: Heizwasser unter 5 °C', 'Heizung eingeschaltet lassen und Stromversorgung prüfen.', 'Umwälzpumpe PC0 und Fühler prüfen.');
add(5294, 'info', 'Taupunktwächter hat Feuchte an den Rohren erkannt', 'Beim Kühlen Vorlauftemperatur erhöhen, Rohre trocknen lassen.', 'Feuchtefühler und Kabel prüfen.', [5295, 'nach 30 Minuten']);
add(5295, 'alarm', 'Taupunktwächter meldet länger Feuchte an den Rohren', 'Rohre trocknen lassen, Meldung bestätigen.', 'Minimale Vorlauftemperatur beim Kühlen erhöhen, Kabel und Platine prüfen.');
add(5500, 'info', 'Temperaturbegrenzer der Fußbodenheizung hat ausgelöst: Vorlauf war zu heiß', 'Heizkurve prüfen, Begrenzer zurücksetzen.', 'Mischer und externen Eingang prüfen.');
add(5594, 'alarm', 'Luft im Heizsystem oder Durchfluss blockiert', 'Heizungsdruck prüfen und Heizung entlüften.', 'Filter und Ventile prüfen, Anschluss der Umwälzpumpe prüfen, befüllen und entlüften.');

/* Kältekreis */
add(5298, 'info', 'Druck im Kältekreis war zu hoch, meist wegen zu wenig Durchfluss im Heizwasser', U.fluss, 'Filter, Entlüftung, Fühler TC3/TC0/T0, Umschaltventil VW1 und Pumpe PC0 prüfen.', [5299, 'mehrmals in 2 Stunden']);
add(5299, 'alarm', 'Druck im Kältekreis wiederholt zu hoch', U.fluss, 'Wie 5298: Durchfluss, Luft, Fühler, Umschaltventil VW1 und Pumpe PC0 prüfen.');
add(5310, 'info', 'Heißgas am Kompressor war zu heiß', U.beob, 'Expansionsventil testen, Sensoren TR5 und JR0 prüfen.', [5311, M3]);
add(5311, 'alarm', 'Heißgas am Kompressor wiederholt zu heiß', U.fach, 'Fühler TR6 und Kältemittelmenge prüfen, Leck suchen.');
add(5366, 'info', 'Kältemittel wird nicht ausreichend überhitzt', U.beob, 'Expansionsventil mit Motor und Kabel prüfen.', [5367, D15]);
add(5367, 'alarm', 'Kältemittel wird dauerhaft nicht ausreichend überhitzt', U.fach, 'Expansionsventil prüfen, gegebenenfalls tauschen.');
add(5448, 'alarm', 'Zu wenig Kältemittel', 'Fachbetrieb rufen, möglicherweise gibt es ein Leck.', 'Leck suchen, reparieren und Füllmenge herstellen.');
add(5507, 'info', 'Hochdruckwächter hat den Kompressor gestoppt', U.fluss, 'Durchfluss, Druckwächter MR1 und Expansionsventil VR0 prüfen.', [5508, D15]);
add(5508, 'alarm', 'Hochdruckwächter hat wiederholt ausgelöst', U.fluss, 'Durchfluss, Druckwächter MR1 und Expansionsventil VR0 prüfen.');
add(5512, 'info', 'Wärmepumpe lief an der Grenze ihres Temperaturbereichs', 'Prüfen, ob Vorlauf oder Warmwasser sehr hoch eingestellt sind.', 'Einstellungen und Durchfluss prüfen.', [5513, D15]);
add(5513, 'alarm', 'Kondensationstemperatur dauerhaft zu hoch', 'Vorlauf- und Warmwassertemperatur senken.', 'Einstellungen und Durchfluss optimieren.');
add(5514, 'info', 'Druck im Verdampfer war zu niedrig, die Sole liefert zu wenig Wärme', 'Soledruck prüfen.', 'Solepumpe, Solefilter und Expansionsventil prüfen.', [5585, D15]);
add(5585, 'alarm', 'Druck im Verdampfer dauerhaft zu niedrig, Problem im Solekreis', 'Soledruck prüfen, Fachbetrieb informieren.', 'Solepumpe, Solefilter und Expansionsventil prüfen.');
add(5527, 'alarm', 'Zu viel Kältemittel im Kältekreis', U.fach, 'Kältekreis entleeren und nach Typenschild füllen.');
add(5543, 'info', 'Kältemittel wird stärker überhitzt als vorgesehen', U.beob, 'Sensoren TR5 und JR0, Kältemittelmenge und Expansionsventil prüfen.');
add(5984, 'alarm', 'Kein oder fast kein Kältemittel im Kältekreis', U.still, 'Sensoren prüfen, Leck suchen und reparieren.');

/* Solekreis */
const SOLE = 'Druck am Manometer des Solekreises ablesen. Fällt er, Fachbetrieb wegen Leck rufen.';
add(5276, 'alarm', 'Druck im Solekreis zu niedrig', SOLE, 'Leck suchen, Sole auf 2,5–3,0 bar auffüllen, Ausdehnungsgefäß und Druckwächter prüfen.');
add(5994, 'info', 'Druck im Solekreis war zu niedrig', SOLE, 'Leck suchen, Sole auf 2,5–3,0 bar auffüllen.', [5276, 'zweimal in 30 Minuten oder 15 Minuten am Stück']);
add(5547, 'info', 'Sole kommt zu kalt aus dem Erdreich', 'Verlauf der Soletemperatur beobachten.', 'Eingestellte Grenze, Fühler TB0 und Sole-Durchfluss prüfen.', [5549, D15]);
add(5549, 'alarm', 'Sole kommt dauerhaft zu kalt aus dem Erdreich', 'Meldung bestätigen, Fachbetrieb informieren.', 'Eingestellte Grenze, Fühler TB0 und Sole-Durchfluss prüfen.');
add(5551, 'info', 'Sole verlässt die Wärmepumpe zu kalt', 'Verlauf der Soletemperatur beobachten.', 'Fühler TB1 und Sole-Durchfluss prüfen.', [5553, D15]);
add(5553, 'alarm', 'Sole verlässt die Wärmepumpe dauerhaft zu kalt', 'Meldung bestätigen, Fachbetrieb informieren.', 'Fühler TB1 und Sole-Durchfluss prüfen.');
add(5555, 'info', 'Sole-Eintritt wärmer als 30 °C', U.beob, 'Fühler TB0 vergleichen.', [5557, D15]);
add(5557, 'alarm', 'Sole-Eintritt dauerhaft wärmer als 30 °C', U.fach, 'Fühler TB0 vergleichen.');
add(5559, 'info', 'Sole-Austritt wärmer als 30 °C', U.beob, 'Fühler TB1 vergleichen.', [5561, D15]);
add(5561, 'alarm', 'Sole-Austritt dauerhaft wärmer als 30 °C', U.fach, 'Fühler TB1 vergleichen.');
add(5563, 'info', 'Sole kühlt sich in der Wärmepumpe zu stark ab (über 10 °C), es fließt zu wenig Sole', 'Soledruck prüfen.', 'Solefilter reinigen, entlüften, Solepumpe PB3 und Fühler prüfen.', [5565, D15]);
add(5565, 'alarm', 'Sole kühlt sich dauerhaft zu stark ab, es fließt zu wenig Sole', 'Soledruck prüfen, Fachbetrieb informieren.', 'Solefilter reinigen, entlüften, Solepumpe PB3 und Fühler prüfen.');

/* Kompressor, Inverter, Stromversorgung */
const VERD = 'Netzspannung und Verdrahtung zwischen Inverter und Kompressor prüfen, Wicklungen messen.';
add(5273, 'alarm', 'Eine Phase der Stromversorgung fehlt', U.sicher, 'Phasen und Inverter prüfen.');
add(5302, 'info', 'Kompressorsteuerung (Inverter) war zu heiß, der Kompressor hat gestoppt', 'Raumtemperatur im Aufstellraum prüfen.', 'Kühlschlange am Inverter prüfen.', [5303, D15]);
add(5303, 'alarm', 'Kompressorsteuerung (Inverter) dauerhaft zu heiß', 'Raumtemperatur im Aufstellraum prüfen, Fachbetrieb informieren.', 'Kühlschlange befestigen, Wärmeleitpaste erneuern, sonst Inverter tauschen.');
add(5330, 'info', 'Verbindung zur Kompressorsteuerung (Inverter) gestört', U.beob, 'Stromversorgung und Modbus-Kabel prüfen.', [5331, 'bei mehr Übertragungsfehlern oder Ausfall']);
add(5331, 'alarm', 'Keine Verbindung zur Kompressorsteuerung (Inverter)', U.fach, 'Modbus-Kabel und 12-V-Versorgung prüfen, sonst Inverter tauschen.');
add(5347, 'info', 'Netzspannung war zu niedrig (unter 195 V)', 'Kurzzeitig oft vom Stromnetz verursacht. Häuft es sich, Elektriker oder Netzbetreiber fragen.', 'Netzanschluss messen.');
add(5350, 'info', 'Der Kompressor ist nicht richtig angelaufen', 'Einmalig: nichts tun, die Wärmepumpe versucht es selbst erneut. Häuft es sich, Fachbetrieb informieren.', 'Netzspannung (195–253 V), Verdrahtung zwischen Inverter und Kompressor, Fühler TR1 und Drehschalter A/P prüfen. Auch Flüssigkeit im Kompressor beim Start ist möglich.', [5351, D15]);
add(5351, 'alarm', 'Der Kompressor läuft wiederholt nicht an und bleibt gestoppt', 'Meldung bestätigen, danach versucht die Wärmepumpe einen neuen Start. Kommt sie wieder, Fachbetrieb rufen.', 'Wie 5350: Netzspannung, Verdrahtung zwischen Inverter und Kompressor, Fühler TR1 und Drehschalter A/P prüfen.');
add(5354, 'info', 'Kompressor hat kurz zu viel Strom gezogen', U.beob, VERD, [5355, D30]);
add(5355, 'alarm', 'Kompressor zieht wiederholt zu viel Strom', U.fach, `${VERD} Danach Inverter oder Kompressor tauschen.`);
add(5362, 'info', 'Überspannung in der Kompressorsteuerung', U.sicher, 'Versorgungsspannung messen.', [5370, 'sechsmal in 1 Stunde']);
add(5370, 'alarm', 'Kompressor läuft wegen wiederholter Überspannung nicht an', U.sicher, 'Hauptsicherung auf schlechten Kontakt prüfen.');
add(5371, 'alarm', 'Mischventil der passiven Kühlstation steht falsch', U.fach, 'Kabel und Motor des Ventils VK1 prüfen.');
add(5387, 'alarm', 'Leistungsteil der Kompressorsteuerung überhitzt', U.fach, 'Kühlschlange und Wärmeleitpaste prüfen, sonst Inverter tauschen.');
add(5394, 'info', 'Kompressorsteuerung hat einen Überstrom erkannt', U.beob, VERD, [5395, D30]);
add(5395, 'alarm', 'Kompressorsteuerung erkennt wiederholt Überstrom', U.fach, VERD);
add(5452, 'info', 'Interner Fehler der Kompressorsteuerung (Inverter)', U.fach, 'Inverter tauschen.');
add(5453, 'info', 'Kompressorteil hatte keine Stromversorgung', U.sicher, 'Netzspannung messen.');
add(5506, 'alarm', 'Kompressor startet nicht', U.fach, 'Kabel zwischen Inverter und Kompressor prüfen, Netz kurz trennen, sonst Inverter tauschen.');
add(5522, 'alarm', 'Eingestellte Gerätekombination passt nicht zusammen', U.fach, 'Drehschalter-Einstellungen prüfen.');
add(5523, 'info', 'Fehler im Leistungsteil der Kompressorsteuerung oder fehlende Phase', U.sicher, 'Phasen prüfen.', [5524, D15]);
add(5524, 'alarm', 'Leistungsteil der Kompressorsteuerung dauerhaft gestört', U.fach, 'Inverter tauschen.');
add(5900, 'alarm', 'Phase zwischen Kompressorsteuerung und Kompressor fehlt', U.fach, 'Anschluss und Kompressorwicklungen prüfen.');
add(5902, 'info', 'Kompressor war längere Zeit überlastet', U.beob, 'Netzspannung messen (mindestens 195 V).');
add(5903, 'info', 'Fehler der Motorsteuerung des Kompressors, meist Begleitmeldung', 'Auf weitere Meldungen zur gleichen Zeit achten.', 'Alarmprotokoll auf weitere Inverter-Meldungen prüfen.');
add(5904, 'alarm', 'Kompressorsteuerung wurde durch einen externen Fehler gestoppt', U.fach, 'Inverter prüfen, bei Defekt tauschen.');
add(5905, 'alarm', 'Netzspannung an der Kompressorsteuerung zu niedrig', U.sicher, 'Phasen messen, gegebenenfalls Netzbetreiber.');
add(5906, 'info', 'Kompressor war kurz stark überlastet', U.beob, VERD);
add(5908, 'alarm', 'Kompressorsteuerung konnte nicht starten, sie versucht es selbst erneut', U.fach);
add(5980, 'alarm', 'Ansteuersignal der Kompressorsteuerung ist ungültig', U.fach, 'Inverter tauschen.');
add(5981, 'info', 'Kompressor baut nach dem Start keinen Druck auf, möglicherweise falsche Drehrichtung', U.beob, 'Anschluss und Drehfeld prüfen.', [5983, 'mehr als zweimal in 2 Stunden']);
add(5983, 'alarm', 'Kompressor baut wiederholt keinen Druck auf und bleibt gestoppt', U.fach, 'Anschluss und Drehfeld prüfen.');
add(5987, 'alarm', 'Kompressor stark überlastet, möglicherweise blockiert', U.still, `${U.sicher} ${VERD}`);
add(5988, 'alarm', 'Kompressorsteuerung hat die Kontrolle über den Motor verloren', U.fach, 'Alarmprotokoll auf weitere Inverter-Meldungen prüfen.');
add(5989, 'alarm', 'Phase zwischen Kompressorsteuerung und Motor fehlt', U.fach, 'Anschlüsse und Wicklungen prüfen, sonst Inverter oder Kompressor tauschen.');
add(5990, 'alarm', 'Kompressor längere Zeit überlastet', U.fach, 'Netzspannung messen (mindestens 195 V).');
add(5993, 'info', 'Verbindung zwischen Kompressorsteuerung und Hauptsteuerung gestört', U.beob, 'Modbus-Kabel prüfen.');

/* Interne Verbindungen, Umwälzpumpe, Wartung */
add(5265, 'info', 'Kurzer Ausfall der internen Datenverbindung (CAN-Bus)', U.beob, 'CAN-Verbindungen prüfen.', [5266, D15]);
add(5266, 'alarm', 'Interne Datenverbindung (CAN-Bus) ausgefallen', U.fach, 'CAN-Verbindungen prüfen.');
add(5503, 'info', 'Verbindung zur Stromüberwachung gestört', U.beob, 'CAN-Kabel, Kabeltyp und Abstand zu Netzleitungen prüfen.', [5504, D30]);
add(5504, 'alarm', 'Verbindung zur Stromüberwachung dauerhaft gestört', U.fach, 'CAN-Kabel, Kabeltyp und Abstand zu Netzleitungen prüfen.');
add(5541, 'alarm', 'Keine Verbindung zum Poolmodul', U.fach, 'CAN-Bus, Abschirmung und Erdung prüfen.');
add(5593, 'info', 'Keine Verbindung zum Poolmodul', U.beob, 'Kabel zum Poolmodul prüfen.');
add(6212, 'alarm', 'Keine Verbindung zur passiven Kühlstation', U.fach, 'Drehschalter, CAN-Bus und Erweiterungsplatine prüfen.');
add(6213, 'info', 'Verbindung zur passiven Kühlstation gestört', U.beob, 'Drehschalter und CAN-Bus prüfen.');
add(5909, 'alarm', 'Umwälzpumpe ohne zugewiesene Aufgabe gefunden', U.fach, 'Zuletzt angeschlossene Pumpe als PC0 oder PC1 konfigurieren.');
add(5917, 'alarm', 'Keine Verbindung zur Umwälzpumpe PC0', U.fach, 'Stromversorgung und Modbus-Kabel der Pumpe prüfen.');
add(5918, 'alarm', 'Umwälzpumpe PC0 fördert zu wenig Wasser, meist wegen Luft', 'Heizungsdruck prüfen und Heizung entlüften.', 'Hydraulik prüfen, befüllen und entlüften.');
add(5919, 'alarm', 'Umwälzpumpe PC0 ist blockiert', U.fach, 'Filter und Wasserqualität prüfen, Pumpe instand setzen.');
add(5920, 'alarm', 'Netzspannung an der Umwälzpumpe PC0 zu niedrig', U.sicher, 'Netzspannung messen.');
add(5921, 'alarm', 'Interner Fehler der Umwälzpumpe PC0', U.fach, 'Pumpe stromlos machen und neu starten, sonst tauschen.');
add(5922, 'alarm', 'Netzspannung an der Umwälzpumpe PC0 zu hoch', U.fach, 'Netzspannung messen.');
add(5923, 'alarm', 'Umwälzpumpe PC0 läuft trocken', 'Heizungsdruck prüfen.', 'Heizung füllen und entlüften.');
add(5937, 'info', 'Eine andere Pumpe drückt Wasser durch die Umwälzpumpe PC0', null, 'Prüfen, ob eine zusätzliche Pumpe in Reihe mit PC0 eingebaut ist.');
add(5938, 'info', 'Elektronik der Umwälzpumpe PC0 zu warm', 'Raumtemperatur im Aufstellraum prüfen (höchstens 35 °C).', 'Pumpe tauschen, wenn der Raum kühl ist.');
add(5939, 'info', 'Netzspannung an der Umwälzpumpe PC0 war zu niedrig', U.beob, 'Netzspannung messen.');
add(5940, 'info', 'Luft in der Umwälzpumpe PC0', 'Heizungsdruck prüfen und Heizung entlüften.', 'Entlüftung durchführen.');
add(6219, 'info', 'Wartung der Wärmepumpe ist fällig', 'Wartungstermin vereinbaren.', 'Wartung durchführen und Meldung 6220 bestätigen.');
add(6220, 'info', 'Wartung der Wärmepumpe durchführen', 'Wartungstermin vereinbaren.', 'Wartung durchführen und Meldung bestätigen.');

const QUELLE = 'Buderus Servicehandbuch WSW196i.2 und Anleitung HMC300';
/** Nachschlagen: Anzeige-Code (A01, H01, A11 …) + Zusatz-Code; null = nicht hinterlegt */
function lookup(code, sub) {
  if (!/^[AH]\d{2}$/.test(code || '') || !/^\d{4}$/.test(sub || '')) return null;
  const c = C[sub]; if (!c) return null;
  const stufe = c.s === 'alarm' ? 'Alarm. Der Regler sieht eine anhaltende oder ernste Störung.'
    : c.s === 'info' ? `Hinweis, kein Alarm.${c.a ? ` Alarm ${c.a[0]} folgt erst${/^wenn /.test(c.a[1]) ? `, ${c.a[1]}` : /^(nach|bei) /.test(c.a[1]) ? ` ${c.a[1]}` : `, wenn das ${c.a[1]} auftritt`}.` : ''}` : null;
  return { bedeutung: c.t, art: c.s, stufe, selbst: c.u, fach: c.f, quelle: QUELLE };
}
module.exports = { lookup, CODES: C };
