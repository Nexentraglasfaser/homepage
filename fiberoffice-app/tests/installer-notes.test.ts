import {expect,it} from 'vitest';
import {installerAppointmentNotes,installerNote} from '../src/installer-notes';

it('keeps the promised window in an imported single-line appointment',()=>{
 expect(installerAppointmentNotes('Geplanter Termin: 2026-12-04 | 10:00 Uhr | Telefonisch bestätigt. Ankunft 09:30–10:30 Uhr.')).toBe('Telefonisch bestätigt. Ankunft 09:30–10:30 Uhr.');
});
it('hides citation text without removing adjoining access instructions or confirmations',()=>{
 expect(installerNote('09:40 Uhr zugesagt. Quelle: Tagesliste. Obere Klingel benutzen.')).toBe('09:40 Uhr zugesagt. Obere Klingel benutzen.');
 expect(installerNote('Quelle: NVT-Adressliste, Planstand 03.03.2026.\nSchrank gegenüber Nr. 61.')).toBe('Schrank gegenüber Nr. 61.');
 expect(installerNote('Kunde hat per E-Mail abgesagt.')).toBe('Kunde hat per E-Mail abgesagt.');
 expect(installerNote('Quelle: Zugang nur über den Hof')).toBe('Zugang nur über den Hof');
 expect(installerNote('Bestätigung versandt und in Gesendet geprüft.')).toBe('Bestätigung versandt.');
});
