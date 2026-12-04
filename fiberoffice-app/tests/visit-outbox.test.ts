import {describe,it,expect} from 'vitest';
import {replayDecision,localRecord,type VisitEdit} from '../src/visit-outbox';
import type {OperationRecord} from '../src/operations-model';
const edit:VisitEdit={id:'edit-a',tenant:'t1',owner:'u1',record:'a',version:7,patch:{note:'Kabelstopp',meterEnd:'100'}};
describe('gespeicherte Montageänderungen',()=>{
 it('benutzt die bei der Eingabe gültige Serverversion und erkennt bereits übernommene Werte',()=>{
  expect(replayDecision(7,{},edit)).toBe('send');
  expect(replayDecision(8,{...edit.patch},edit)).toBe('confirmed');
  expect(replayDecision(9,{note:'Bürokorrektur'},edit)).toBe('conflict');
 });
 it('hält weitere lokale Eingaben getrennt nach Anschluss und Basisversion',()=>{
  const base={id:'a',version:7,overrides:{fiberCount:'12'}} as OperationRecord;
  const next=localRecord(base,[edit,{...edit,record:'b',patch:{note:'anderer Einsatz'}},{...edit,version:8,patch:{meterStart:'32'}}]);
  expect(next.version).toBe(9);expect(next.overrides).toEqual({fiberCount:'12',note:'Kabelstopp',meterEnd:'100',meterStart:'32'});
  expect(base.overrides).toEqual({fiberCount:'12'});
 });
});
