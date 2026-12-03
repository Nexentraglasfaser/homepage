import {removeOriginal,sendOriginal} from './photo-delivery';
import {boundedRead} from './session-recovery';
import {operationsClient,photoClient,photoEndpoint} from './operations-client';
import {deliver,localOwner,type Capture} from './photo-queue';
let sending:Promise<void>|undefined, nextPass=false,priority:string|undefined;
export const transferEvent='fiber-photo-progress';
let live:{id:string;text:string}|undefined;
export function transferStatus(id:string){return live?.id===id?live.text:undefined;}
function activity(id:string,text:string){if(live?.id===id&&live.text===text)return;live={id,text};window.dispatchEvent(new Event(transferEvent));}
async function scopedClient(photo:Capture){
 const client=await boundedRead(operationsClient(),12000);
 const session=(await boundedRead(client.auth.getSession(),12000)).data.session;
 if(!session||session.user.id!==photo.owner||localOwner()!==photo.owner)throw Error('Bitte mit dem Aufnahmekonto anmelden.');
 return {scoped:photoClient(session.access_token),token:session.access_token};
}
async function remove(photo:Capture){
 const {scoped}=await scopedClient(photo);
 await removeOriginal(photo,scoped);
}
async function send(photo:Capture){
 activity(photo.id,'Anmeldung prüfen …');
 const {scoped,token}=await scopedClient(photo);
 return sendOriginal(photo,scoped,token,photoEndpoint(),activity);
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
