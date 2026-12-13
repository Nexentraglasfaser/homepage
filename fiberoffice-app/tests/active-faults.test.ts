import {it,expect,vi} from 'vitest';
import {activeOn,berlinToday,needsFollowup,resultDate,type OperationRecord,type OperationStatus} from '../src/operations-model';
import {overviewSummary} from '../src/operations-overview';
import {plannedAppointment,appointmentTimes} from '../src/operations-appointments';
import {matchesInstallerFilters} from '../src/installer-search';
import {dayJobs} from '../src/StaffDay';
import {faultCounts,faultReasons} from '../src/fault-types';
function make(status:OperationStatus,note='',date='2026-12-13'){
 return {project:'Projekt',date,appointment:plannedAppointment(date,'','',''),overrides:{status,note},sources:[]} as unknown as OperationRecord;
}
const error='13.12.2026: Arbeitsergebnis: Fehlerstelle. Bestätigte Schritte: keine einzeln bestätigt. Keine Luft.';
it('trennt eine neue Planung vom abgeschlossenen Einsatz und erhält die Tageshistorie',()=>{
 const r=make('Fehlerstelle',error);
 expect(resultDate(r)).toBe('2026-12-13');
 expect(activeOn(r,'2026-12-13')).toBe(false);
 expect(dayJobs([r],'2026-12-13','Projekt')).toEqual([r]);
 expect(activeOn(make('Fehlerstelle',error,'2026-12-14'),'2026-12-13')).toBe(true);
 expect(activeOn(make('Fehlerstelle','Kein aktueller Termin'),'2026-12-13')).toBe(false);
 r.overrides.note='Keine Luft.';
 r.overrides.appointment=plannedAppointment(r.date,'10:00','11:00','Zugang',true);
 expect(activeOn(r,'2026-12-13')).toBe(true);
 expect(appointmentTimes(r)).toEqual({start:'10:00',end:'11:00'});
 r.overrides.note=error;
 expect(activeOn(r,'2026-12-13')).toBe(false);
});
it('zählt nur aktuelle Termine und trennt unklare alte Planungen von den Ergebnissen',()=>{
 vi.useFakeTimers();
 try{
  vi.setSystemTime(new Date('2026-12-12T23:15Z'));
  expect(berlinToday()).toBe('2026-12-13');
  const past=make('Terminiert','','2026-12-12');
  const partial=make('Teilleistung',error.replace('Fehlerstelle','Teilleistung'));
  const all=[past,partial,make('Fertiggestellt'),make('Storniert'),make('Fehlerstelle',error),make('Terminiert','',''),make('Terminiert')];
  expect(overviewSummary(all).scheduled).toBe(1);
  expect(all.filter(r=>matchesInstallerFilters(r,'','Terminiert',''))).toEqual([all.at(-1)]);
  expect(needsFollowup(past)).toBe(true);
  expect(needsFollowup(partial,'2026-12-14')).toBe(false);
 }finally{vi.useRealTimers();}
});
it('erkennt kombinierte Befunde, Tippfehler und sonstige Fehler und zählt Adressen je Kategorie einmal',()=>{
 const rows=['Keine Luft, keine Pipe. Keine Luft.','Kabeltopp bei 20 m','Kabel sitzt fest','Kein Rotlicht','Fehlverbindung','Noch zu klären'].map(n=>make('Fehlerstelle',n));
 expect(faultCounts(rows)).toEqual({'Keine Luft':1,'Pipe fehlt':1,'Kabelstopp':1,'Kabel sitzt fest':1,'Kein Rotlicht':1,'Rohrverbindung / Tiefbau':1,'Sonstige / unklar':1});
});
it('wertet behobene und frühere Befunde nicht als aktive Fehlerart',()=>{
 for(const s of ['Fertiggestellt','Repariert · Montage offen','Offen','Storniert'] as const)expect(faultReasons(make(s,error))).toEqual([]);
 const reasons=(n:string)=>faultReasons(make('Fehlerstelle',n));
 expect(reasons(error+'\n\nBisheriger Verlauf:\nKabelstopp')).toEqual(['Keine Luft']);
 expect(reasons('Kabelstopp behoben.\nBisheriger Verlauf:\nKeine Luft')).toEqual(['Sonstige / unklar']);
 expect(reasons('Neuer Blasstopp bei 101 m. Frühere fehlende Pipe war als behoben gemeldet.')).toEqual(['Kabelstopp']);
 expect(reasons('Kein Kabelstopp. Keine Luft.')).toEqual(['Keine Luft']);
 expect(reasons('Keine Luft, technisch noch nicht verifiziert.')).toEqual(['Sonstige / unklar']);
});
