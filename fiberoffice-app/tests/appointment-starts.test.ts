import {describe,expect,it} from 'vitest';
import {availableStarts} from '../src/appointment-starts';
describe('öffentliche Startzeiten im Dashboard',()=>{
 it('berücksichtigt die Zeitgrenzen und den tatsächlichen veröffentlichten Bestand',()=>{
  const day={starts:['08:00','12:29','12:30','13:59','14:00','17:00']};
  expect(availableStarts(day,['Vormittags','Nachmittags'])).toEqual(['08:00','12:29','14:00','17:00']);
  expect(availableStarts(day,['Mittags'])).toEqual(['12:30','13:59']);
  expect(availableStarts(day,[])).toEqual([]);
 });
 it('trennt eine ausgebuchte Startliste von Tagen mit Zeitbereichen',()=>{
  expect(availableStarts({starts:[]},['Mittags'])).toEqual([]);
  expect(availableStarts({starts:[],requestPeriods:true},['Mittags'])).toBeUndefined();
  expect(availableStarts(undefined,['Vormittags'])).toBeUndefined();
 });
});
