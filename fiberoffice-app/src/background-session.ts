type Grant={owner:string;accessToken:string;expires:number};
let opened:Promise<IDBDatabase>|undefined;
function store(){
 if(!opened)opened=new Promise((resolve,reject)=>{
  const req=indexedDB.open('fiber-installer-background',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('session');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>{opened=undefined;reject(req.error);};
 });
 return opened;
}
// Only the current, expiring access token. Refresh credentials stay with the foreground login.
export async function backgroundSession(grant?:Grant|null):Promise<Grant|undefined>{
 const db=await store();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('session',grant===undefined?'readonly':'readwrite');
  const records=tx.objectStore('session');
  const req=grant===undefined?records.get('active'):grant===null?records.delete('active'):records.put(grant,'active');
  tx.oncomplete=()=>resolve(grant===undefined?req.result:undefined);
  tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });
}
export const syncTag='fiber-installer-photos-v1';
export async function schedulePhotos(){
 if(!('serviceWorker' in navigator)||!('SyncManager' in globalThis))return;
 const reg=await navigator.serviceWorker.ready as ServiceWorkerRegistration & {sync:{register:(tag:string)=>Promise<void>}};
 await reg.sync.register(syncTag);
}
