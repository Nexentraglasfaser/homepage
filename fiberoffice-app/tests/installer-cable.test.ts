import {describe,expect,it} from 'vitest';
import {installerCable} from '../src/installer-cable';
import type {OperationRecord} from '../src/operations-model';

function record(fields:Record<string,string>={},note='',target='') {
  return {project:'Test',reference:'ABC',id:'1',units:'1',overrides:{},note,
    sources:[{fields}],connectionPlan:{project:'Test',reference:'ABC',recordId:'1',splice:{target}}} as OperationRecord;
}
describe('Zu verwendendes Kabel',()=>{
  it.each(['1×12','12×1','GF-1x12mc 2,5','12','12F'])('reads %s in a dedicated field',v=>{
    expect(installerCable(record({'Kabelfasern laut Plan':v})).count).toBe(12);
  });
  it.each(['1×6','6×1','GF-1x6micro','6 GF','1 × 6 Fasern'])('reads %s in a dedicated field',v=>{
    expect(installerCable(record({'Hauskabel laut Plan':v})).count).toBe(6);
  });
  it.each(['1×60','2x6','1×12 oder 1×6','1x6/12','6 m','6 WE','24','12:1','F6'])('rejects %s',v=>{
    expect(installerCable(record({'Kabelfasern laut Plan':v,'Adressart':'regulär'})).count).toBeUndefined();
  });
  it('distinguishes address types even with 1 WE',()=>{
    expect(installerCable(record({Förderadresse:'ja'})).count).toBe(12);
    expect(installerCable(record({'FÖ / MV':'FÖ'})).count).toBe(12);
    expect(installerCable(record({Adressart:'regulär'})).count).toBe(6);
    expect(installerCable(record({'FÖ / MV':'MV'})).count).toBeUndefined();
    expect(installerCable(record({'FÖ / MV':'MV','Kabelfasern laut Plan':'12'})).count).toBe(12);
  });
  it('does not infer from splice, units, actuals, remarks in history or ports',()=>{
    const r=record({'Hausfaser':'1×6','Faser':'12','Pipe':'6','Planmeter':'12'},'6. Call','MUX 1x6 · HA-Faser 12');
    r.units='12';r.history=[{sheet:'Test',row:2,values:{Kabel:'12'}}];
    expect(installerCable(r).count).toBeUndefined();
  });
  it('keeps plan visible with restrictions and respects conflicting ratings',()=>{
    const r=record({},'','Einblasen laut Plan: 1×6 Fasern · 12 m · Baufreigabe vor Ausführung klären.');
    expect(installerCable(r)).toMatchObject({count:6,warning:'Baufreigabe offen'});
    r.connectionPlan!.network={source:'BBND · GF-1x12mc 2,5 | 129m'};
    expect(installerCable(r).count).toBeUndefined();
    expect(installerCable(record({Adressart:'regulär','Kabelfasern laut Plan':'12'})).count).toBeUndefined();
  });
  it('separates current technical notes from historic, unclear and negated text',()=>{
    expect(installerCable(record({},'Förderadresse 6. Call, Inbetriebnahme bis Jahresende erbeten.')).count).toBe(12);
    expect(installerCable(record({},'1 × 12 Fasern, Förderung 6. Call Erstversuch, ohne festen Termin.')).count).toBe(12);
    expect(installerCable(record({},'1 × 12 Fasern, Förderadresse, laut Netzbetreiber ca. 50 m vom NVT.')).count).toBe(12);
    expect(installerCable(record({},'1 × 6 Fasern, Förderadresse, laut Netzbetreiber ca. 50 m vom NVT.')).count).toBeUndefined();
    for(const text of ['1 × 6 oder 1 × 12 Fasern Erstversuch.','Förderadresse?','Keine Förderadresse','Früher Förderadresse','Verlauf: 1 × 6 Fasern','Förderung offen','6. Call','1 × 6 Fasern, Förderung 6. Call'])
      expect(installerCable(record({},text)).count).toBeUndefined();
    const r=record({},'Förderadresse');r.overrides.note='Zugang offen';
    expect(installerCable(r).count).toBeUndefined();
  });
  it('retains a technical specification across a result without mining appended history',()=>{
    const r=record({},'1 × 12 Fasern, Förderung 6. Call Erstversuch, ohne festen Termin.');
    r.overrides.note='2.12.2026: Arbeitsergebnis: Fertiggestellt.\n\nBisheriger Verlauf:\n1 × 6 Fasern';
    expect(installerCable(r).count).toBe(12);
    r.note='';expect(installerCable(r).count).toBeUndefined();
    r.overrides.note='Historie:\nFörderadresse 6. Call';expect(installerCable(r).count).toBeUndefined();
    r.overrides.note='Keine Förderadresse.\nBisheriger Verlauf:\nFörderadresse';
    expect(installerCable(r).count).toBeUndefined();
  });
  it('checks record, project, source ID and blank reference bindings',()=>{
    const r=record({},'','Hauskabel: 12 GF');
    r.connectionPlan!.recordId='2';expect(installerCable(r).count).toBeUndefined();
    r.connectionPlan!.recordId='1'; r.connectionPlan!.project='Other';expect(installerCable(r).count).toBeUndefined();
    r.connectionPlan!.project=r.project;r.reference='';r.connectionPlan!.reference='';
    expect(installerCable(r).count).toBeUndefined();
    const house={street:'Testweg',number:'1',postcode:'00000',city:'Dorf'};
    r.connectionPlan!.documentedHouse=house; Object.assign(r,house);
    expect(installerCable(r).count).toBe(12);
    r.number='1a';expect(installerCable(r).count).toBeUndefined();
    expect(installerCable(record({ID:'DEF','Kabelfasern laut Plan':'12'})).count).toBeUndefined();
  });
  it('uses Belm capacity separately from superseded splicing instructions',()=>{
    const r=record();r.connectionPlan!.project=r.project='Belm-Vehrte';
    r.connectionPlan!.belm={capacity:'6 GF',fibers:[1,2],issue:'handover'} as NonNullable<typeof r.connectionPlan>['belm'];
    expect(installerCable(r)).toMatchObject({count:6,warning:'Vor Ausführung prüfen'});
  });
});
