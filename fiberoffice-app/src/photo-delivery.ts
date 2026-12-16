import {signatureType} from './image-signature';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Capture} from './photo-queue';
export async function removeOriginal(photo:Capture,scoped:SupabaseClient){
 if(photo.teamCapture){
  if(!photo.receipt)throw Error('Fotozuordnung fehlt.');
  const result=await scoped.rpc('ops_remove_registered_photo',{
   p_tenant:photo.tenant,p_record:photo.record,p_file:photo.receipt,p_capture:photo.teamCapture
  });
  if(result.error||result.data!==true)throw result.error||Error('Löschung wird erneut geprüft.');
  return;
 }
 const retired=await scoped.rpc('ops_remove_photo',{p_record:photo.record,p_capture:photo.id});
 if(retired.error)throw retired.error;
 // Archived originals are retained. Only clean up a remaining unarchived object.
 const removed=()=>scoped.rpc('ops_photo_removed',{p_record:photo.record,p_capture:photo.id});
 const initial=await removed();
 if(initial.error)throw initial.error;
 if(initial.data===true)return;
 if(initial.data!==false)throw Error('Löschung wird erneut geprüft.');
 const path=[photo.tenant,photo.record,photo.id].join('/');
 const result=await scoped.storage.from('operations-files').remove([path]);
 if(result.error)throw result.error;
 const check=await removed();
 if(check.error||check.data!==true)throw check.error||Error('Löschung wird erneut geprüft.');
}
export async function sendOriginal(photo:Capture,scoped:SupabaseClient,token:string,config:{supabaseUrl:string;supabaseKey:string},activity:(id:string,text:string)=>void){
 const original=photo.original!;
 if(!original.size)throw Error('Die gespeicherte Datei ist leer. Bitte die ursprüngliche Aufnahme in Fotos oder Dateien prüfen.');
 if(original.size>50*1024*1024)throw Error('Original über 50 MiB. Bitte lokal sichern.');
 const mime=signatureType(new Uint8Array(await original.slice(0,48).arrayBuffer()));
 if(!mime)throw Error('Das Original enthält keine erkennbaren JPEG-, PNG- oder HEIF-Bilddaten. Bitte auf dem Gerät prüfen.');
 // Freeze the caller for both requests, even if another tab changes accounts.

 const path=[photo.tenant,photo.record,photo.id].join('/');
 const confirm=()=>scoped.rpc('ops_confirm_photo',{p_owner:photo.owner,p_record:photo.record,p_capture:photo.id,p_taken:photo.taken,p_name:photo.name});
 if(photo.error){
  const existing=await confirm();
  if(!existing.error && existing.data)return existing.data as string;
  // No object was stored. Other errors (e.g. revoked access) keep the original pending.
  if(existing.error?.code!=='P0002')throw existing.error||Error('Bestätigung fehlt.');
 }
 activity(photo.id,'Original wird übertragen …');
 if(original.size>6*1024*1024){
  const {supabaseUrl,supabaseKey}=config;
  const {uploadLarge}=await import('./photo-resume');
  try{await uploadLarge({...photo,mime},supabaseUrl,supabaseKey,token,n=>activity(photo.id,'Übertragung '+n+' %'));}
  catch(e){const registered=await confirm();if(!registered.error&&registered.data)return registered.data as string;throw e;}
 }else{
 // A raw binary request avoids WebKit's multipart handling of camera files.
 let bytes:ArrayBuffer;
 try{bytes=await original.arrayBuffer();}catch{throw Error('Das lokale Original lässt sich nicht lesen. Bitte die ursprüngliche Aufnahme in Fotos oder Dateien prüfen.');}
 if(bytes.byteLength!==original.size||!bytes.byteLength)throw Error('Die gespeicherte Bilddatei ist unvollständig. Bitte das Original auf dem Gerät prüfen.');
 const result=await scoped.storage.from('operations-files').upload(path,bytes,{contentType:mime,cacheControl:'0',upsert:false});
 if(result.error&&!['409','Duplicate','ResourceAlreadyExists'].includes(String((result.error as any).statusCode))&&!/already exists/i.test(result.error.message))throw result.error;
 }
 activity(photo.id,'Serverbestätigung wird geprüft …');
 const confirmed=await confirm();
 if(confirmed.error)throw confirmed.error;
 return confirmed.data as string;
}
