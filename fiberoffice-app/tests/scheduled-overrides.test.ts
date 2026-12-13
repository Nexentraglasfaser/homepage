import {it,expect} from 'vitest';
import {activeOn,type OperationRecord} from '../src/operations-model';
const record=(status:string,appointment:string)=>({project:'Münster',date:'',appointment:'',overrides:{status,date:'2026-11-23',appointment}} as OperationRecord);
it('shows explicitly scheduled jobs with free-text appointment notes',()=>{
 expect(activeOn(record('Terminiert','23.11.2026, 11:00 Uhr – verbindlich bestätigt; Zugang geklärt.'),'2026-11-23')).toBe(true);
 expect(activeOn(record('Intern geplant','23.11.2026 – flexibel zum Anklingeln, keine feste Kundenuhrzeit.'),'2026-11-23')).toBe(true);
});
it('continues excluding cancelled and completed jobs from the pending appointments list',()=>{
 expect(activeOn(record('Terminiert','Termin abgesagt'),'2026-11-23')).toBe(false);
 expect(activeOn(record('Fertiggestellt','Termin bestätigt'),'2026-11-23')).toBe(false);
 expect(activeOn(record('Storniert','Termin bestätigt'),'2026-11-23')).toBe(false);
});
