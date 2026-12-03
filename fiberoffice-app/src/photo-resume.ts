import {Upload} from 'tus-js-client';
import type {Capture} from './photo-queue';

export async function uploadLarge(photo:Capture,origin:string,key:string,token:string,progress:(percent:number)=>void){
 const base=new URL(origin);
 if(base.hostname.endsWith('.supabase.co'))base.hostname=base.hostname.replace('.supabase.co','.storage.supabase.co');
 const endpoint=new URL('/storage/v1/upload/resumable',base);
 const path=[photo.tenant,photo.record,photo.id].join('/');
 await new Promise<void>((resolve,reject)=>{
  let watchdog:ReturnType<typeof setTimeout>;
  const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>{void upload.abort().catch(()=>{});reject(Error('Seit 60 Sekunden kein Uploadfortschritt. Original lokal gesichert.'));},60000);};
  const upload=new Upload(photo.original!,{endpoint:endpoint.href,chunkSize:6*1024*1024,retryDelays:[0,2000,5000],
   fingerprint:async()=>['fiber-tus',endpoint.origin,photo.owner,path].join('/'),
   headers:{authorization:'Bearer '+token,apikey:key,'x-upsert':'false'},
   metadata:{bucketName:'operations-files',objectName:path,contentType:photo.mime,cacheControl:'0'},
   uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,
   onBeforeRequest:req=>{
    const url=new URL(req.getURL());if(url.origin!==endpoint.origin||!url.pathname.startsWith(endpoint.pathname))throw Error('Unerwartetes Uploadziel.');
   },
   onProgress:(sent,total)=>{arm();if(total)progress(Math.floor(sent*100/total));},
   onError:err=>{clearTimeout(watchdog);reject(err);},onSuccess:()=>{clearTimeout(watchdog);resolve();}
  });
  arm();
  upload.findPreviousUploads().then(previous=>{
   const saved=previous.find(p=>p.uploadUrl&&new URL(p.uploadUrl).origin===endpoint.origin);
   if(saved)upload.resumeFromPreviousUpload(saved);upload.start();
  }).catch(()=>{upload.start();});
 });
}
