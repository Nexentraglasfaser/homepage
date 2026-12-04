import {localOwner,readRoute,type Route} from './photo-queue';
import {operationsClient,photoClient} from './operations-client';
import {validateFileContent} from './domain';
import type {OperationRecord} from './operations-model';

export const visitChange='fiber-visit-change';
type Patch=Record<string,unknown>;
export type VisitEdit={id:string;owner:string;tenant:string;record:string;version:number;patch?:Patch;file?:File;error?:string};
let opening:Promise<IDBDatabase>|undefined;
function database(){
 if(!opening)opening=new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('fiber-visit-outbox',1);
  req.onupgradeneeded=()=>{
   const edits=req.result.createObjectStore('edits',{keyPath:'id'});
   edits.createIndex('scope',['owner','tenant']);
   edits.createIndex('base',['owner','tenant','record','patchVersion'],{unique:true});
  };
  req.onerror=()=>{opening=undefined;reject(req.error);};
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=undefined;};resolve(db);};
 });
 return opening;
}
async function write(change:(store:IDBObjectStore)=>void){
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('edits','readwrite',{durability:'strict'});tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('Lokales Speichern fehlgeschlagen.'));
  change(tx.objectStore('edits'));
 });
 window.dispatchEvent(new Event(visitChange));
}
export async function listEdits(route:Route){
 if(route.owner!==localOwner())return [];
 const db=await database();
 return new Promise<VisitEdit[]>((resolve,reject)=>{
  const req=db.transaction('edits').objectStore('edits').index('scope').getAll([route.owner,route.tenant]);
  req.onsuccess=()=>resolve((req.result as VisitEdit[]).sort((a,b)=>a.version-b.version));req.onerror=()=>reject(req.error);
 });
}
export async function queueVisit(route:Route,record:OperationRecord,patch?:Patch,file?:File){
 if(route.owner!==localOwner()||readRoute()?.tenant!==route.tenant||!route.visits.some(v=>v.id===record.id))throw Error('Anmeldung oder Freigabe geändert.');
 if(file){if(file.type!=='application/pdf')throw Error('Bitte ein PDF auswählen.');await validateFileContent(file);}
 if(typeof patch?.note==='string'&&patch.note.length>20000)throw Error('Der Vermerk ist zu lang.');
 const edit={id:crypto.randomUUID(),owner:route.owner,tenant:route.tenant,record:record.id,version:record.version,patch,file,patchVersion:patch?record.version:undefined};
 try{await write(store=>store.add(edit));}catch(e){if((e as Error).name==='ConstraintError')throw Error('Auf diesem Gerät wurde der Einsatz bereits geändert. Bitte neu öffnen.');throw e;}
}
export function localRecord(record:OperationRecord,edits:VisitEdit[]){
 let result=record;
 for(const e of edits){if(e.record!==record.id||!e.patch)continue;
  result={...result,overrides:{...result.overrides,...e.patch},version:Math.max(result.version,e.version+1)};
 }
 return result;
}
export function replayDecision(version:number,overrides:Patch,edit:VisitEdit){
 if(version===edit.version)return 'send';
 if(version>edit.version&&Object.entries(edit.patch??{}).every(([k,v])=>JSON.stringify(overrides[k])===JSON.stringify(v)))return 'confirmed';
 return 'conflict';
}
export async function discardEdit(edit:VisitEdit){
 if(edit.owner!==localOwner()||edit.tenant!==readRoute()?.tenant)throw Error('Anmeldung hat gewechselt.');
 // Removing an older edit also invalidates all later edits based on its virtual version.
 await write(store=>{
  const req=store.index('scope').getAll([edit.owner,edit.tenant]);
  req.onsuccess=()=>{for(const other of req.result as VisitEdit[]){
   if(other.id===edit.id||(edit.patch&&other.patch&&other.record===edit.record&&other.version>=edit.version))store.delete(other.id);
  }};
 });
}
let sending:Promise<void>|undefined;
export function flushVisits(route:Route){
 if(!navigator.onLine||route.owner!==localOwner())return Promise.resolve();
 if(!sending)sending=deliver(route).finally(()=>{sending=undefined;});
 return sending;
}
async function deliver(route:Route){
 const edits=await listEdits(route);if(!edits.length)return;
 const client=await operationsClient();
 const session=(await client.auth.getSession()).data.session;
 if(!session||session.user.id!==route.owner||route.owner!==localOwner())return;
 // Pin every request to the account that enqueued this batch, including during account changes.
 const scoped=photoClient(session.access_token);
 const member=await scoped.from('ops_members').select('tenant_id').eq('user_id',route.owner).single();
 if(member.error||member.data.tenant_id!==route.tenant)return;
 const blocked=new Set<string>();
 for(const e of edits){
  if(route.owner!==localOwner()||!navigator.onLine)return;
  if(blocked.has(e.record)&&e.patch)continue;
  try{
   if(e.patch){
    const row=await scoped.from('ops_records').select('payload,version').eq('tenant_id',route.tenant).eq('id',e.record).single();
    if(row.error)throw row.error;
    const action=replayDecision(row.data.version,row.data.payload.overrides??{},e);
    if(action==='conflict')throw Error('Im Büro geändert. Lokale Eingabe und Serverstand vergleichen.');
    if(action==='send'){
     const res=await scoped.rpc('ops_update',{p_id:e.record,p_version:e.version,p_patch:e.patch});
     if(res.error)throw res.error;
    }
   }else if(e.file){
    const path=[e.tenant,e.record,e.id].join('/');
    const existing=await scoped.from('ops_files').select('id').eq('path',path).maybeSingle();
    if(existing.error)throw existing.error;
    if(!existing.data){
     const sent=await scoped.storage.from('operations-files').upload(path,e.file,{contentType:'application/pdf',upsert:false});
     if(sent.error&&!/already exists|duplicate/i.test(sent.error.message))throw sent.error;
     const res=await scoped.rpc('ops_register_file',{p_id:e.record,p_path:path,p_name:e.file.name});
     if(res.error)throw res.error;
    }
   }
   await write(store=>store.delete(e.id));
   window.dispatchEvent(new Event('fiber-visit-confirmed'));
  }catch(err){
   if(e.patch)blocked.add(e.record);
   const message=String((err as Error)?.message||'Übertragung ausstehend').slice(0,240);
   if(message!==e.error)await write(store=>{
    const req=store.get(e.id);req.onsuccess=()=>{if(req.result)store.put({...req.result,error:message});};
   });
  }
 }
}
