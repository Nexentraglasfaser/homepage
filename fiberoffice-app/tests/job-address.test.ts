import {describe,expect,it} from 'vitest';
import type {OperationRecord} from '../src/operations-model';
import {jobAddress} from '../src/job-address';

const base = {street:'Am Mühlengraben',number:'1 a',project:'Projektregion',customer:'Kontakt',phone:'12345',reference:'HA123'} as OperationRecord;
describe('address on an installer appointment',()=>{
 it('passes only the encoded address, including postcode and district',()=>{
  const {href}=jobAddress({...base,city:'A & B',postcode:'01234',district:'Mitte'});
  const url=new URL(href!);
  expect(url.origin+url.pathname).toBe('https://www.google.com/maps/dir/');
  expect(Object.fromEntries(url.searchParams)).toEqual({api:'1',travelmode:'driving',dir_action:'navigate',destination:'Am Mühlengraben 1 a, 01234 A & B-Mitte, Deutschland'});
 });
 it('keeps two municipalities distinct inside a single project',()=>{
  expect(jobAddress({...base,city:'Erwitte-Norddorf',district:'Norddorf'}).locality).toBe('Erwitte-Norddorf');
  expect(jobAddress({...base,city:'Anröchte',district:'Altenmellrich'}).locality).toBe('Anröchte-Altenmellrich');
 });
 it('uses a consistent imported place, withholds ambiguous locality',()=>{
  const fields={ORT:'Beispielstadt',PLZ:'01234',Ortsteil:'Ost'};
  const source={sheet:'Liste',row:2,priority:1,status:'',appointment:'',date:'',time:'',note:'',fields};
  const imported={...base,sources:[source]};
  expect(jobAddress(imported).locality).toBe('01234 Beispielstadt-Ost');
  expect(jobAddress(base).href).toBeUndefined();
  expect(jobAddress({...imported,sources:[source,{...source,fields:{ORT:'Anderer Ort'}}]}).href).toBeUndefined();
  expect(jobAddress({...imported,number:''}).href).toBeUndefined();
 });
});
