export const photoChange='fiber-photo-change';
export type Visit={id:string;address:string;project:string};
export type Route={owner:string;tenant:string;day:string;visits:Visit[];records?:import("./operations-model").OperationRecord[];me?:Pick<import("./OperationsApp").Me,"email"|"role"|"canEdit"|"canEditStatus"|"areas">;plans?:Record<string,import("./SpliceAllocation").Row[]>};
export type Capture={id:string;owner:string;tenant:string;record:string;taken:string;name:string;mime:string;original?:Blob;receipt?:string;teamCapture?:string;removing?:boolean;removed?:boolean;error?:string};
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
export function displayPhotoError(message:string){
 return message.replace(/https?:\/\/[^\s]+/gi,'[Speicherziel]').replace(/Bearer\s+[^\s,;]+/gi,'[Anmeldung]').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g,'[Anmeldung]').slice(0,320);
}
export async function saveCapture(item:Capture){
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('photos','readwrite');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  tx.objectStore('photos').put(item);
 });
 globalThis.dispatchEvent(new Event(photoChange));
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
let previousRoute:{text:string;route:Route}|undefined;
export function readRoute():Route|undefined{
 try{
  const owner=localOwner(),text=localStorage.getItem(routeKey);
  if(!owner||!text)return;
  if(text!==previousRoute?.text)previousRoute={text,route:JSON.parse(text)};
  const route=previousRoute.route;
  if(route.owner===owner&&(route.day===berlinDay()||route.records))return route;
 }catch{/* An unreadable snapshot must not unlock an offline session. */}
}
export function rememberRoute(route:Route){
 if(route.owner!==localOwner())throw Error('Anmeldung hat gewechselt.');
 const text=JSON.stringify(route);
 if(text!==localStorage.getItem(routeKey))localStorage.setItem(routeKey,text);
 previousRoute={text,route};
}
export function forgetRoute(){previousRoute=undefined;localStorage.removeItem(routeKey);}
export async function enqueue(route:Route,record:string,file:File,native?:{id:string;taken:string}){
 if(route.owner!==localOwner())throw Error('Anmeldung hat gewechselt.');
 // Materialize camera-backed files before the OS releases its temporary file.
 const bytes=await file.arrayBuffer();
 if(!bytes.byteLength||bytes.byteLength!==file.size)throw Error('Das Kamerabild enthält keine lesbaren Bilddaten.');
 const original=new Blob([bytes],{type:file.type});
 const item:Capture={id:native?.id??crypto.randomUUID(),owner:route.owner,tenant:route.tenant,record,taken:native?.taken??new Date().toISOString(),name:file.name.slice(0,240)||'Foto.jpg',mime:file.type.toLowerCase(),original};
 if(!native){await saveCapture(item);return item.id;}
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),existing=store.get(item.id);
  existing.onsuccess=()=>{const old=existing.result as Capture|undefined;
   if(!old)store.add(item);
   else if(old.owner!==item.owner||old.record!==item.record||old.tenant!==item.tenant)tx.abort();
  };
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });
 globalThis.dispatchEvent(new Event(photoChange));return item.id;
}
export async function cacheViewedOriginal(photo:Capture,original:Blob){
 if(!photo.receipt||photo.teamCapture||photo.owner!==localOwner())return;
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),req=store.get(photo.id);
  req.onsuccess=()=>{const current:Capture|undefined=req.result;
   if(!current||(!current.removed&&!current.removing&&current.receipt===photo.receipt&&!current.original))store.put({...photo,original});
  };
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });
 globalThis.dispatchEvent(new Event(photoChange));
}
export async function requestRemoval(item:Capture){
 if(item.owner!==localOwner())throw Error('Anmeldung hat gewechselt.');
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),req=store.get(item.id);
  req.onsuccess=()=>{const current:Capture=req.result??item;
   if(item.owner!==localOwner()||current.owner!==item.owner||current.record!==item.record||
      current.tenant!==item.tenant||current.teamCapture!==item.teamCapture||current.removed||current.removing||
      (item.receipt&&current.receipt&&item.receipt!==current.receipt)){tx.abort();return;}
   store.put({...current,removing:true,error:undefined});
  };
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });
 globalThis.dispatchEvent(new Event(photoChange));
}
export type SendPhoto=(p:Capture)=>Promise<string>;
export async function deliver(owner:string,send:SendPhoto,remove:(p:Capture)=>Promise<void>,priority?:string,activeOwner:()=>Promise<string|undefined>|string|undefined=localOwner){
 const db=await database();
 const ids=await new Promise<IDBValidKey[]>((resolve,reject)=>{
  const req=db.transaction('photos').objectStore('photos').index('owner').getAllKeys(owner);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 if(priority){const pos=ids.indexOf(priority);if(pos>0)ids.unshift(...ids.splice(pos,1));}
 for(const id of ids){
  if(await activeOwner()!==owner)return;
  const photo=await new Promise<Capture>((resolve,reject)=>{
   const req=db.transaction('photos').objectStore('photos').get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  if(!photo||photo.owner!==owner||photo.removed||(!photo.removing&&(photo.receipt||!photo.original)))continue;
  let receipt:string|undefined,error:string|undefined;
  try{if(photo.removing){await remove(photo);}else receipt=await send(photo);if(!photo.removing&&!receipt)throw Error('Serverbestätigung fehlt.');}
  catch(e){error=displayPhotoError((e as Error)?.message||'Übertragung unterbrochen');if(photo.error===error)continue;}
  // Re-read inside the write transaction: an older failure must never undo another tab's receipt.
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),req=store.get(id);
   req.onsuccess=()=>{const current:Capture=req.result;if(!current||current.removed||current.owner!==photo.owner||current.tenant!==photo.tenant||current.record!==photo.record||Boolean(current.removing)!==Boolean(photo.removing))return;
    if(photo.removing&&!error)store.put({...current,original:undefined,receipt:undefined,removed:true,removing:false,error:undefined});
    else if(receipt)store.put({...current,receipt,error:undefined});
    else if(!current.receipt||current.removing)store.put({...current,error});};
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  });
  if(!error)globalThis.dispatchEvent(new Event('fiber-photo-synced'));
  globalThis.dispatchEvent(new Event(photoChange));
 }
}
