import {describe,it,expect} from 'vitest';
import {readFindingReason} from '../src/fault-finding';
import {removeAppointment,workResultNote} from '../src/operations-workflow';

describe('Direkte Begründung im Einsatz',()=>{
 it.each(['Fehlerstelle','Klärung'] as const)('liest mehrzeiligen Freitext zu %s nach dem Wiederöffnen',status=>{
  const reason='Keller geprüft.\nRückmeldung vom Tiefbau fehlt.';
  const note=workResultNote(status,[true,false,true],reason,'Vorheriger Stand');
  expect(readFindingReason(note,status)).toBe(reason);
  expect(readFindingReason(removeAppointment(status,'','',note).note,status)).toBe(reason);
 });
 it('trennt eine neue Klärung vom behobenen Kabelstopp im Verlauf',()=>{
  const old=workResultNote('Fehlerstelle',[],'Kabelstopp bei 37 m','');
  const current=workResultNote('Klärung',[],'Zugang prüfen',old);
  expect(readFindingReason(current,'Klärung')).toBe('Zugang prüfen');
  expect(readFindingReason(current,'Fehlerstelle')).toBe('');
  expect(current).toContain(old);
 });
 it('lässt alte unstrukturierte Notizen im Verlauf und das neue Feld leer',()=>{
  expect(readFindingReason('Altvermerk vom Tiefbau','Fehlerstelle')).toBe('');
 });
});
