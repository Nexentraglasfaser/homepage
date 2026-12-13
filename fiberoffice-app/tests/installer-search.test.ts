import {expect,it} from 'vitest';
import {matchesInstallerFilters} from '../src/installer-search';
import type {OperationRecord,OperationStatus} from '../src/operations-model';

function address(status:OperationStatus, appointment = '', project = 'Recklinghausen-Süd') {
 return {project, street:'Testweg', number:'7', sources:[], overrides:{status}, appointment, date:appointment==='Terminiert'?'2099-12-01':'',note:''} as unknown as OperationRecord;
}
it('kombiniert Projekt, offene Adressen ohne Termin und Textsuche',()=>{
 const rows=[address('Offen'),address('Offen','Terminiert'),address('Offen','Termin abgesagt'),address('Fehlerstelle'),address('Fertiggestellt'),address('Offen','','Münster')];
 expect(rows.filter(r=>matchesInstallerFilters(r,'Recklinghausen-Süd','Offen · ohne Termin','Testweg 7'))).toEqual([rows[0],rows[2]]);
 expect(matchesInstallerFilters(rows[0],'','Offen','Unbekannt')).toBe(false);
 expect(rows.filter(r=>matchesInstallerFilters(r,'','Alle Status',''))).toHaveLength(6);
});
it('unterscheidet offene Termine, alte Fehlerstellen und erledigte Anschlüsse mit Alttermin',()=>{
 const rows=[address('Offen','Terminiert'),address('Fehlerstelle','Terminiert'),address('Fertiggestellt','Terminiert')];
 expect(rows.filter(r=>matchesInstallerFilters(r,'','Offen · terminiert',''))).toEqual([rows[0]]);
 expect(rows.filter(r=>matchesInstallerFilters(r,'','Terminiert',''))).toEqual([rows[0]]);
 expect(rows.filter(r=>matchesInstallerFilters(r,'','Fehlerstelle',''))).toEqual([rows[1]]);
 expect(rows.filter(r=>matchesInstallerFilters(r,'','Abgeschlossen',''))).toEqual([rows[2]]);
});

it('zeigt bei Spontanmontage nur offene Adressen ohne Termin oder hinterlegtes Datum im gewählten Projekt', async()=>{
 const {spontaneousJobs}=await import('../src/installer-search');
 const open=address('Offen');
 const rows=[open,address('Terminiert'),{...open,date:'2026-11-26'},address('Fehlerstelle'),address('Fertiggestellt'),address('Offen','','Münster')];
 expect(spontaneousJobs(rows,'Recklinghausen-Süd')).toEqual([open]);
 expect(spontaneousJobs(rows,'')).toEqual([]);
});

it('findet die Pipe-Belegung mit neuen und früheren Bezeichnungen und trennt Nummern',()=>{
 const r={...address('Offen'),pipe:'Strang 4 Rohr 11 orange'};
 for(const q of ['Verband 4 Pipe 11 orange','Strang 4 Rohr 11 orange'])expect(matchesInstallerFilters(r,'','Alle Status',q)).toBe(true);
 expect(matchesInstallerFilters(r,'','Alle Status','Verband 4 Pipe 1')).toBe(false);
 expect(matchesInstallerFilters({...r,overrides:{...r.overrides,actualPipe:'Verband 2 Pipe 8 rot'}},'','Alle Status','Verband 4 Pipe 8')).toBe(false);
});

it('erkennt frühere Belegungsspalten und Formate, auch mit noch unvollständiger Eingabe',async()=>{
 const {pipeColumn,pipeValue}=await import('../src/installer-pipe');
 expect(pipeColumn('Strangfarbe')).toBe('Verband');
 expect(pipeColumn('Rohrnummer')).toBe('Pipe');
 expect(pipeColumn('Bemerkung')).toBeUndefined();
 expect(pipeValue('Strang Nr. 4, Rohr: 11 orange')).toBe('Verband 4 Pipe 11 orange');
 expect(pipeValue('Verband 4 ')).toBe('Verband 4 ');
 expect(pipeValue('Leerrohr beschädigt')).toBe('Leerrohr beschädigt');
});
