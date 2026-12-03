import {removeOriginal,sendOriginal} from './photo-delivery';
import {boundedRead} from './session-recovery';
import {operationsClient,photoClient,photoEndpoint} from './operations-client';
import {deliver,localOwner,type Capture} from './photo-queue';
let sending:Promise<void>|undefined, nextPass=false,priority:string|undefined;
export const transferEvent='fiber-photo-progress';
let live:{id:string;text:string}|undefined;
export function transferStatus(id:string){return live?.id===id?live.text:undefined;}
function activity(id:string,text:string){if(live?.id===id&&live.text===text)return;live={id,text};window.dispatchEvent(new Event(transferEvent));}
async function scopedClient(photo:Capture,renew=false){
 const client=await boundedRead(operationsClient(),12000);
 let session=(await boundedRead(client.auth.getSession(),12000)).data.session;
 let renewed=false;
 if(session?.user.id===photo.owner&&localOwner()===photo.owner&&(renew||(session.expires_at??0)<Date.now()/1000+15)){
  const result=await boundedRead(client.auth.refreshSession(),12000);
  if(result.error)throw Error('Die Anmeldung konnte nicht erneuert werden. Bitte bei Empfang mit dem Aufnahmekonto öffnen.');
  session=result.data.session;renewed=true;
 }
 if(!session||session.user.id!==photo.owner||localOwner()!==photo.owner)throw Error('Bitte mit dem Aufnahmekonto anmelden.');
 return {scoped:photoClient(session.access_token),token:session.access_token,renewed};
}
async function remove(photo:Capture){
 const {scoped}=await scopedClient(photo);
 await removeOriginal(photo,scoped);
}
async function send(photo:Capture){
 activity(photo.id,'Anmeldung prüfen …');
 const {scoped,token,renewed}=await scopedClient(photo);
 try{return await sendOriginal(photo,scoped,token,photoEndpoint(),activity);}
 catch(e){
  if(renewed)throw e;
  const cause=e as {status?:number;statusCode?:string;message?:string;code?:string};
  if(cause.status!==401&&cause.statusCode!=='401'&&cause.code!=='PGRST303'&&!/jwt expired|invalid jwt/i.test(cause.message??''))throw e;
  const fresh=await scopedClient(photo,true);
  return sendOriginal({...photo,error:'Quittung prüfen'},fresh.scoped,fresh.token,photoEndpoint(),activity);
 }
}
export function flushPhotos(preferred?:string){
 if(preferred)priority=preferred;
 const owner=localOwner();
 if(!owner||!navigator.onLine)return Promise.resolve();
 if(sending){if(preferred)nextPass=true;return sending;}
 sending=(async()=>{
  do{nextPass=false;const first=priority;priority=undefined;await deliver(owner,send,remove,first);}
  while(nextPass&&localOwner()===owner&&navigator.onLine);
 })().finally(()=>{sending=undefined;live=undefined;window.dispatchEvent(new Event(transferEvent));});
 return sending;
}
