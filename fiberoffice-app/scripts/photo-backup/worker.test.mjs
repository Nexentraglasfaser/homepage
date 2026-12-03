import {test} from 'vitest';
import assert from 'node:assert/strict';
import {handle,checkScope} from './worker.mjs';
function fixture(){
 const bytes=Buffer.from('synthetisches Foto'), a={job:'backup',tenant:'t1',record_id:'r1',file_id:'f1',project:'p1',bytes:bytes.length,mime:'image/png',current_path:'t1/r1/c1',capture_id:'c1',filename:'Test.png',captured_at:'2026-12-03T08:00:00Z',created_at:'2026-12-03T11:00:00Z'};
 const storage=new Map([[a.current_path,bytes]]),copies=new Map(),reports=[];
 const db={read:async p=>storage.get(p),put:async(p,b)=>{if(!storage.has(p))storage.set(p,b);},rpc:async(_,x)=>reports.push(x)};
 const remote={ensure:async(k,b)=>{if(copies.has(k))assert.deepEqual(copies.get(k),b);copies.set(k,b);return k;},read:async k=>copies.get(k)};
 return {a,db,remote,storage,copies,reports,bytes};
}
test('Archiv nach Löschung: Original und Identität, Wiederholungen ohne Duplikate',async()=>{
 const {a,db,remote,storage,copies,reports,bytes}=fixture();
 await handle(a,db,remote);await handle(a,db,remote);assert.equal(copies.size,2);
 const result=reports[0];storage.clear();
 Object.assign(a,{job:'restore',verified_at:'now',item:result.p_item,manifest:result.p_manifest,sha256:result.p_digest,restore_path:'t1/r1/c2'});
 await handle(a,db,remote);await handle(a,db,remote);assert.equal(storage.size,1);assert.deepEqual(storage.get(a.restore_path),bytes);
 a.record_id='r2';await assert.rejects(handle(a,db,remote),/Zuordnung/);
});
test('Fehler/volles Ziel lässt Original bestehen und bestätigt nichts',async()=>{
 const {a,db,remote,reports,storage}=fixture();
 remote.ensure=async()=>{throw Error('HTTP 507');};await assert.rejects(handle(a,db,remote),/507/);
 assert.equal(storage.size,1);assert.equal(reports.length,0);
});
test('Rücksicherung eines noch nicht extern gesicherten Originals',async()=>{
 const {a,db,storage,bytes}=fixture();Object.assign(a,{job:'restore',restore_path:'t1/r1/new'});
 await handle(a,db,null);assert.deepEqual(storage.get(a.restore_path),bytes);
});
test('nur eng begrenzter Microsoft-Berechtigungsumfang',()=>{
 checkScope('Files.ReadWrite.AppFolder offline_access');assert.throws(()=>checkScope('Files.ReadWrite.All Files.ReadWrite.AppFolder'));assert.throws(()=>checkScope(''));
});
