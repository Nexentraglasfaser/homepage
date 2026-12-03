import {operationsClient,photoClient} from './operations-client';
import {deliver,localOwner,type Capture} from './photo-queue';
let sending:Promise<void>|undefined;
async function scopedClient(photo:Capture){
 const client=await operationsClient();
 const session=(await client.auth.getSession()).data.session;
 if(!session||session.user.id!==photo.owner||localOwner()!==photo.owner)throw Error('Bitte mit dem Aufnahmekonto anmelden.');
 return photoClient(session.access_token);
}
async function remove(photo:Capture){
 const scoped=await scopedClient(photo);
 const retired=await scoped.rpc('ops_remove_photo',{p_record:photo.record,p_capture:photo.id});
 if(retired.error)throw retired.error;
 const path=[photo.tenant,photo.record,photo.id].join('/');
 const result=await scoped.storage.from('operations-files').remove([path]);
 if(result.error)throw result.error;
 const check=await scoped.rpc('ops_photo_removed',{p_record:photo.record,p_capture:photo.id});
 if(check.error||!check.data)throw check.error||Error('Löschung wird erneut geprüft.');
}
async function send(photo:Capture){
 const scoped=await scopedClient(photo);
 const original=photo.original!;
 if(original.size>50*1024*1024)throw Error('Original über 50 MiB. Bitte lokal sichern.');
 if(!['image/jpeg','image/png','image/heic','image/heif'].includes(photo.mime))throw Error('Dieses Bildformat bitte lokal sichern.');
 // Freeze the caller for both requests, even if another tab changes accounts.

 const path=[photo.tenant,photo.record,photo.id].join('/');
 const confirm=()=>scoped.rpc('ops_confirm_photo',{p_owner:photo.owner,p_record:photo.record,p_capture:photo.id,p_taken:photo.taken,p_name:photo.name});
 if(photo.error){
  const existing=await confirm();
  if(!existing.error && existing.data)return existing.data as string;
  // No object was stored. Other errors (e.g. revoked access) keep the original pending.
  if(existing.error?.code!=='P0002')throw existing.error||Error('Bestätigung fehlt.');
 }
 const result=await scoped.storage.from('operations-files').upload(path,original,{contentType:photo.mime,upsert:false});
 if(result.error&&!['409','Duplicate','ResourceAlreadyExists'].includes(String((result.error as any).statusCode))&&!/already exists/i.test(result.error.message))throw result.error;
 const confirmed=await confirm();
 if(confirmed.error)throw confirmed.error;
 return confirmed.data as string;
}
export function flushPhotos(){
 const owner=localOwner();
 if(!owner||!navigator.onLine)return Promise.resolve();
 if(!sending)sending=deliver(owner,send,remove).finally(()=>{sending=undefined;});
 return sending;
}
