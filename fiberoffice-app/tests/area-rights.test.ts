import {describe,it,expect} from 'vitest';
import {allowedArea,type Areas} from '../src/area-rights';
import {photoFolders} from '../src/Documentation';
import type {OperationRecord} from '../src/operations-model';
describe('getrennte Bereichsrechte',()=>{
 const areas:Areas={photos:true,documents:false,projectFiles:false};
 it('beginnt geschlossen, Admin kann alle Bereiche öffnen',()=>{
  expect(allowedArea({role:'gu'},'photos')).toBe(false);
  for(const area of ['documents','photos','projectFiles'] as const)expect(allowedArea({role:'admin'},area)).toBe(true);
  expect(allowedArea({role:'installer',areas},'photos')).toBe(true);
  expect(allowedArea({role:'installer',areas},'projectFiles')).toBe(false);
 });
 it('trennt PDF-Dokumente von Fotos auch bei gemischten Anschlüssen',()=>{
  const record={attachments:[{id:'p',mime:'image/png',createdAt:'2026-12-03'},{id:'d',mime:'application/pdf',createdAt:'2026-12-03'}]} as OperationRecord;
  expect(photoFolders([record],false,true).map(e=>e.file.id)).toEqual(['d']);
  expect(photoFolders([record],true,false).map(e=>e.file.id)).toEqual(['p']);
 });
});
