import {createClient} from '@supabase/supabase-js';
import {backgroundSession,syncTag} from './background-session';
import {deliver,type Capture} from './photo-queue';
import {sendOriginal} from './photo-delivery';

interface WorkerHost{
 registration:{scope:string};
 clients:{matchAll:()=>Promise<{visibilityState?:string;postMessage:(v:unknown)=>void}[]>};
 addEventListener:(type:'sync',cb:(event:{tag:string;waitUntil:(value:Promise<void>)=>void})=>void)=>void;
}
const worker=globalThis as unknown as WorkerHost;
async function sync(){
 const windows=await worker.clients.matchAll();
 if(windows.some(page=>page.visibilityState==='visible')){for(const page of windows)page.postMessage({type:'fiber-photo-wake'});return;}
 const grant=await backgroundSession();
 if(!grant||grant.expires<=Date.now()/1000)return;
 const config=await (await fetch(new URL('config.json',worker.registration.scope))).json();
 const client=createClient(config.supabaseUrl,config.supabaseKey,{accessToken:async()=>{
  const current=await backgroundSession();
  if(current?.owner!==grant.owner||current.expires<=Date.now()/1000)throw Error('Anmeldung erneuern');
  return current.accessToken;
 },global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(45000)})}});
 let retry=false;
 async function send(photo:Capture){
  try{return await sendOriginal(photo,client,grant!.accessToken,config,()=>{});}
  catch(e){retry=true;throw e;}
 }
 // Deletions require the foreground session. Never clear a pending deletion here.
 await deliver(grant.owner,send,async()=>{throw Error('Löschung beim Öffnen abgleichen');},undefined,async()=>(await backgroundSession())?.owner);
 for(const page of await worker.clients.matchAll())page.postMessage({type:'fiber-photo-refresh'});
 if(retry)throw Error('Übertragung ausstehend');
}
worker.addEventListener('sync',event=>{if(event.tag===syncTag)event.waitUntil(sync());});
