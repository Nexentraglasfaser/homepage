import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
const graph='https://graph.microsoft.com/v1.0';
const hash=data=>createHash('sha256').update(data).digest('hex');
const enc=encodeURIComponent;
const verified=(condition,code)=>{if(!condition)throw new Error(code);};
const json=(body)=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function check(response,stage){
 if(!response.ok)throw new Error(stage+' HTTP '+response.status);
 return response;
}
export async function connect({supabaseUrl,supabaseKey,email,password}){
 const base=async(path,options={},token)=>fetch(supabaseUrl+path,{...options,signal:AbortSignal.timeout(120000),headers:{apikey:supabaseKey,...(token?{Authorization:'Bearer '+token}:{}),...options.headers}});
 const login=await check(await base('/auth/v1/token?grant_type=password',json({email,password})),'Worker-Anmeldung');
 const {access_token}=await login.json();
 const req=(path,options)=>base(path,options,access_token);
 const storage='/storage/v1/object/operations-files/';
 const key=path=>path.split('/').map(enc).join('/');
 return {
  async rpc(name,args={}){const r=await check(await req('/rest/v1/rpc/ops_archive_'+name,json(args)),'Register '+name);return r.status===204?null:JSON.parse((await r.text())||'null');},
  async read(path){return Buffer.from(await (await check(await req(storage+key(path)),'Original lesen')).arrayBuffer());},
  async put(path,data,mime){
   const r=await req(storage+key(path),{method:'POST',body:data,headers:{'content-type':mime,'x-upsert':'false'}});
   if(!r.ok){const e=await r.json().catch(()=>({})); if(!['Duplicate','ResourceAlreadyExists'].includes(e.error)&&String(e.statusCode)!=='409')throw new Error('Original schreiben HTTP '+r.status);}
  },
  async clean(path){await check(await req('/storage/v1/object/operations-files',{...json({prefixes:[path]}),method:'DELETE'}),'Bereinigung');}
 };
}
export function archiveManifest(a,sha256){
 return {version:1,tenant:a.tenant,project:a.project,record:a.record_id,file:a.file_id,capture:a.capture_id,
  name:a.filename,type:a.mime,length:Number(a.bytes),capturedAt:a.captured_at,uploadedAt:a.created_at,sha256};
}
export function checkScope(scopes){
 const names=new Set((scopes||'').toLowerCase().split(/\s+/).filter(Boolean).map(s=>s.replace('https://graph.microsoft.com/','')));
 verified(names.has('files.readwrite.appfolder')&&[...names].every(s=>['files.readwrite.appfolder','offline_access'].includes(s)),'Microsoft-Berechtigungsumfang abweichend');
}
export async function cloud(config,rpc){
 const r=await check(await fetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token',{method:'POST',
  body:new URLSearchParams({client_id:config.client,grant_type:'refresh_token',refresh_token:config.refresh,scope:'https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access'})}),'Microsoft-Verbindung');
 const token=await r.json(); checkScope(token.scope);
 if(token.refresh_token&&token.refresh_token!==config.refresh)await rpc('token',{p_old:config.refresh,p_new:token.refresh_token});
 const headers={Authorization:'Bearer '+token.access_token};
 const req=(suffix,options={})=>fetch(graph+suffix,{...options,redirect:'manual',signal:AbortSignal.timeout(120000),headers:{...headers,...options.headers}});
 const root=await (await check(await req('/me/drive/special/approot'),'App-Ordner')).json();
 verified(root.id===config.root&&root.parentReference?.driveId===config.drive,'Microsoft-Zielordner abweichend');
 const folder='/drives/'+enc(config.drive)+'/items/'+enc(root.id);
 async function read(id){
  const item=await (await check(await req('/drives/'+enc(config.drive)+'/items/'+enc(id)),'Cloud-Metadaten')).json();
  verified(item.parentReference?.id===root.id&&item.parentReference?.driveId===config.drive,'Falscher Archivordner');
  let file=await req('/drives/'+enc(config.drive)+'/items/'+enc(id)+'/content');
  if([301,302,303,307,308].includes(file.status)){
   const link=new URL(file.headers.get('location')); verified(link.protocol==='https:','Unsichere Cloudantwort');
   file=await fetch(link,{signal:AbortSignal.timeout(120000)}); // No Microsoft bearer sent to the download host.
  }
  return Buffer.from(await (await check(file,'Cloud-Rücklesen')).arrayBuffer());
 }
 return {read,async ensure(name,bytes,mime){
  const path=folder+':/'+enc(name);
  let result=await req(path);
  if(result.status===404){
   result=await req(path+':/content?%40microsoft.graph.conflictBehavior=fail',{method:'PUT',body:bytes,headers:{'Content-Type':mime,'If-None-Match':'*'}});
   if(result.status===409||result.status===412)result=await req(path);
  }
  const item=await (await check(result,'OneDrive speichern')).json();
  verified(item.name===name&&Number(item.size)===bytes.length,'Cloud-Dateigröße abweichend');
  verified(hash(await read(item.id))===hash(bytes),'Cloud-Prüfsumme abweichend');
  return item.id;
 }};
}
export async function handle(a,db,archive){
 if(a.job==='clean'){await db.clean(a.current_path);return;}
 const restore=a.job==='restore', verifiedBackup=Boolean(a.verified_at);
 let bytes;
 if(restore&&verifiedBackup){
  verified(archive,'OneDrive nicht verbunden');
  bytes=await archive.read(a.item);
 }else bytes=await db.read(a.current_path);
 verified(bytes.length===Number(a.bytes)&&bytes.length>0,'Quellgröße abweichend');
 const digest=hash(bytes),manifest=Buffer.from(JSON.stringify(archiveManifest(a,digest)));
 let item=a.item,meta=a.manifest;
 if(restore){
  if(verifiedBackup){
   verified(digest===a.sha256,'Archiv-Prüfsumme abweichend');
   verified(manifest.equals(await archive.read(meta)),'Archiv-Zuordnung abweichend');
  }
  await db.put(a.restore_path,bytes,a.mime);
  verified(hash(await db.read(a.restore_path))===digest,'Rücksicherung nicht bestätigt');
 }else{
  verified(archive,'OneDrive nicht verbunden');
  const prefix=a.tenant+'_'+a.file_id;
  item=await archive.ensure(prefix+'.'+(a.mime.split('/')[1]||'image').replace(/[^a-z0-9]/gi,''),bytes,a.mime);
  meta=await archive.ensure(prefix+'.json',manifest,'application/json');
 }
 await db.rpc('result',{p_id:a.file_id,p_path:restore?a.restore_path:a.current_path,p_digest:digest,p_item:item||null,p_manifest:meta||null,p_error:null});
}
function safe(error){return /^[a-zA-ZäöüÄÖÜß\s-]+(?: HTTP \d{3})?$/.test(error?.message||'')?error.message:'Sicherungslauf unterbrochen';}
export async function run(db){
 const config=await db.rpc('session');
 let archive=null,issue=null,failed=0;
 try{if(config)archive=await cloud(config,db.rpc);else issue='Microsoft-App-Ordner noch nicht verbunden';}catch(e){issue=safe(e);}
 const jobs=await db.rpc('jobs');
 // Oldest attempted jobs first so a persistently failing item cannot block others.
 jobs.sort((x,y)=>Number(y.job==='restore')-Number(x.job==='restore')||String(x.last_attempt||'').localeCompare(String(y.last_attempt||'')));
 let attempted=0;const deadline=Date.now()+95000;
 for(const a of jobs.slice(0,40)){
  if(Date.now()>deadline)break;attempted++;
  try{await handle(a,db,archive);}
  catch(e){failed++;await db.rpc('result',{p_id:a.file_id,p_path:a.restore_path||a.current_path,p_digest:null,p_item:null,p_manifest:null,p_error:safe(e)}).catch(()=>{});}
 }
 await db.rpc('health',{p_error:issue||(failed?'Einzelfehler bei Fotosicherung':null)});
 console.log('Aufträge geprüft:',attempted,'Fehler:',failed,'Cloudverbindung:',archive?'bereit':'ausstehend');
 return {failed,connected:Boolean(archive),processed:attempted};
}
