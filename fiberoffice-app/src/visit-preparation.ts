import {allowedArea} from './area-rights';
import {operationsClient,readPrivateFile} from './operations-client';
import {localOwner,readRoute,rememberRoute,type Route} from './photo-queue';

const pdfCache='fiber-prepared-visit-pdf-v1';
const key=(r:Route,id:string)=>new URL('/fiberoffice/offline-file/'+[r.owner,r.tenant,id].map(encodeURIComponent).join('/'),location.origin).href;
function permitted(r:Route,id:string){
 const current=readRoute();
 return current?.tenant===r.tenant&&r.owner===localOwner()&&allowedArea(current.me??null,'documents')&&current.records?.some(row=>row.attachments?.some(f=>f.id===id&&f.mime==='application/pdf'));
}
export async function savedVisitPdf(r:Route,id:string){
 if(!permitted(r,id))throw Error('Anmeldung oder Freigabe geändert.');
 const response=await (await caches.open(pdfCache)).match(key(r,id));
 if(!response)throw Error('Diese Datei ist bei Empfang verfügbar.');
 return response.blob();
}
export function clearVisitPdfs(){void globalThis.caches?.delete(pdfCache).catch(()=>{});}
let preparing='';
export async function prepareVisitExtras(route:Route){
 const signature=JSON.stringify([route.owner,route.tenant,route.day,route.me?.areas,route.records?.map(r=>[r.id,r.version,r.attachments?.filter(a=>a.mime==='application/pdf').map(a=>a.id)])]);
 if(preparing===signature)return;
 preparing=signature;
 const current=()=>preparing===signature&&route.owner===localOwner()&&readRoute()?.tenant===route.tenant;
 try{
  const c=await operationsClient();
  if(allowedArea(route.me??null,'projectFiles'))for(const row of route.records??[]){
   if(!current())return;
   const result=await c.rpc('ops_splice_plan',{p_record:row.id});
   if(result.error)throw result.error;
   const latest=readRoute();if(!current()||!latest?.records?.some(r=>r.id===row.id))return;
   rememberRoute({...latest,plans:{...latest.plans,[row.id]:result.data??[]}});
  }
  if(!current()||!globalThis.caches)return;
  const cache=await caches.open(pdfCache),keep=new Set<string>();
  let total=0;
  for(const row of route.records??[])for(const f of row.attachments??[]){
   if(f.mime!=='application/pdf'||!permitted(route,f.id)||f.size<=0||total+f.size>16*1024*1024)continue;
   total+=f.size;const url=key(route,f.id);keep.add(url);
   if(!current())return;
   if(await cache.match(url))continue;
   const bytes=await readPrivateFile('operations-files',f.id);
   if(current()&&permitted(route,f.id)&&bytes.size===f.size)await cache.put(url,new Response(bytes,{headers:{'Content-Type':'application/pdf'}}));
  }
  if(current())for(const item of await cache.keys()){if(current()&&!keep.has(item.url))await cache.delete(item);}
 }catch{if(preparing===signature)preparing='';}
}
export function resetVisitPreparation(){preparing='';clearVisitPdfs();}
