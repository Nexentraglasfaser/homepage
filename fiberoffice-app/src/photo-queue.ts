export const photoChange='fiber-photo-change';
export type Visit={id:string;address:string;project:string};
export type Route={owner:string;tenant:string;day:string;visits:Visit[]};
export type Capture={id:string;owner:string;tenant:string;record:string;taken:string;name:string;mime:string;original?:Blob;receipt?:string;error?:string};
let opening:Promise<IDBDatabase>|undefined;
function database(){
 if(!opening) opening=new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('fiberoffice-field-photos',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('photos',{keyPath:'id'});const store=req.transaction!.objectStore('photos');store.createIndex('owner','owner');store.createIndex('visit',['owner','record']);};
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=undefined;};resolve(db);};
  req.onerror=()=>{opening=undefined;reject(req.error);};
 });
 return opening;
}
export async function saveCapture(item:Capture){
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('photos','readwrite');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  tx.objectStore('photos').put(item);
 });
 window.dispatchEvent(new Event(photoChange));
}
export async function captures(owner:string,record:string):Promise<Capture[]>{
 const db=await database();
 return new Promise((resolve,reject)=>{const req=db.transaction('photos').objectStore('photos').index('visit').getAll([owner,record]);
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
export function localOwner():string|undefined{
 try{if(!localStorage.getItem('fiber-installer-signed-out'))return JSON.parse(localStorage.getItem('fiber-installer-auth')||'null')?.user?.id;}catch{}
}
export const berlinDay=(date=new Date())=>date.toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'});
const routeKey='fiber-offline-day';
export function readRoute():Route|undefined{
 try{const r:Route=JSON.parse(localStorage.getItem(routeKey)||'null');if(r?.owner===localOwner()&&r?.day===berlinDay())return r;}catch{}
}
export function rememberRoute(route:Route){if(route.owner===localOwner())localStorage.setItem(routeKey,JSON.stringify(route));}
export function forgetRoute(){localStorage.removeItem(routeKey);}
export async function enqueue(route:Route,record:string,file:File){
 if(route.owner!==localOwner())throw Error('Anmeldung hat gewechselt.');
 const item:Capture={id:crypto.randomUUID(),owner:route.owner,tenant:route.tenant,record,taken:new Date().toISOString(),name:file.name.slice(0,240)||'Foto.jpg',mime:file.type.toLowerCase(),original:file};
 await saveCapture(item);
}
export type SendPhoto=(p:Capture)=>Promise<string>;
export async function deliver(owner:string,send:SendPhoto){
 const db=await database();
 const ids=await new Promise<IDBValidKey[]>((resolve,reject)=>{
  const req=db.transaction('photos').objectStore('photos').index('owner').getAllKeys(owner);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 for(const id of ids){
  if(localOwner()!==owner)return;
  const photo=await new Promise<Capture>((resolve,reject)=>{
   const req=db.transaction('photos').objectStore('photos').get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  if(!photo?.original)continue;
  let receipt:string|undefined,error:string|undefined;
  try{receipt=await send(photo);if(!receipt)throw Error('Serverbestätigung fehlt.');}
  catch(e){error=(e as Error)?.message||'Übertragung unterbrochen';if(photo.error===error)continue;}
  // Re-read inside the write transaction: an older failure must never undo another tab's receipt.
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),req=store.get(id);
   req.onsuccess=()=>{const current:Capture=req.result;if(current?.original)store.put(receipt?{...current,receipt,original:undefined,error:undefined}:{...current,error});};
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  });
  window.dispatchEvent(new Event(photoChange));
 }
}
