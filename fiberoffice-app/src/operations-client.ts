import {singleFlightFactory,authIdentityChanged,readWithSession} from './session-recovery';
import {createSnapshotSync} from './operations-sync';
const snapshotSync=createSnapshotSync<any,any>();
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {inspectProjectFile} from './project-files';
import {validateFileContent} from './domain';
let client:SupabaseClient|null=null;
let publicConfig:{supabaseUrl:string;supabaseKey:string};
export function photoEndpoint(){return publicConfig;}
export function photoClient(accessToken:string){return createClient(publicConfig.supabaseUrl,publicConfig.supabaseKey,{accessToken:async()=>accessToken,global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(45000)})}});}
export const isLocal=()=>new URLSearchParams(location.search).get('workspace')==='local';
export const operationsClient=singleFlightFactory(async()=>{
 if(client)return client;
 const r=await fetch(import.meta.env.VITE_STATIC_HOST==='true'?import.meta.env.BASE_URL+'config.json':'/api/config',import.meta.env.VITE_INSTALLER_APP==='true'?{signal:AbortSignal.timeout(20000)}:undefined);const cfg=await r.json();if(!cfg.supabaseUrl||!cfg.supabaseKey)throw Error('Die Supabase-Verbindung wird noch eingerichtet. Kundendaten sind bis dahin nicht online verfügbar.');
 publicConfig=cfg;client=createClient(cfg.supabaseUrl,cfg.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:import.meta.env.VITE_INSTALLER_APP==='true'?'fiber-installer-auth':'fiber-operations-auth'}});let identity:string|undefined;client.auth.onAuthStateChange((event,session)=>{const next=session?.user.id;if(authIdentityChanged(event,next,identity))snapshotSync.clear();identity=next;});return client;
});
// A new authorization decision for every preview, original and ZIP member.
export async function readPrivateFile(bucket:'operations-files'|'project-files',id:string,thumbnail?:'thumbnail'):Promise<Blob>{
 const c=await operationsClient();
 const table=bucket==='project-files'?'ops_project_files':'ops_files';
 const row=await c.from(table).select('path').eq('id',id).single();
 if(row.error)throw row.error;
 const signed=await c.storage.from(bucket).createSignedUrl(row.data.path,10,thumbnail?{transform:{width:128,height:128,resize:'cover',quality:70}}:undefined);
 if(signed.error)throw signed.error;
 const original=await fetch(signed.data.signedUrl,{cache:'no-store',credentials:'omit'});
 if(!original.ok)throw Error('Das Original konnte nicht geladen werden.');
 return original.blob();
}
const collections = ['ops_records','ops_files','ops_sources','ops_projects'] as const;

async function all(client: SupabaseClient, table: string) {
 const key = table === 'ops_sources' ? 'tenant_id' : table === 'ops_members' ? 'user_id' : 'id';
 const rows: Record<string,any>[] = [];
 let cursor: string | null = null;
 do {
  let query = client.from(table).select('*').order(key).limit(80);
  if (cursor !== null) query = query.gt(key, cursor);
  const {data,error} = await query;
  if (error) throw error;
  rows.push(...data);
  cursor = data.length === 80 ? String(data[data.length-1][key]) : null;
 } while (cursor !== null);
 return rows;
}

async function revision(client: SupabaseClient) {
 const state = await client.rpc('ops_me');
 if (state.error) throw state.error;
 const digests = await Promise.all(collections.map(async table => {
  let cursor: string | null = null;
  const pages: string[] = [];
  do {
   const result = await client.rpc('ops_sync_page', {p_collection:table, p_after:cursor});
   if (result.error) throw result.error;
   const page = result.data as {digest:string;next:string|null};
   pages.push(page.digest);
   cursor = page.next;
  } while (cursor !== null);
  return pages;
 }));
 return {me:state.data, token:JSON.stringify([state.data, digests])};
}
export async function operationApi(path:string,options?:RequestInit):Promise<any>{
 if(isLocal()&&path==='operations/sync')return {data:await operationApi('operations'),me:await operationApi('me')};
 if(isLocal()){const r=await fetch('/api/'+path,options),d=await r.json();if(!r.ok)throw Error(d.error||'Anfrage fehlgeschlagen');return d;}
 const c=await operationsClient();const rpc=async(name:string,args:Record<string,unknown>={})=>{const {data,error,status}=await c.rpc(name,args);if(error)throw Object.assign(new Error(error.message),{code:error.code,status});return data;};
 const input=typeof options?.body==='string'?JSON.parse(options.body):{};
 if(path==='operations/sync')return readWithSession(c.auth,()=>snapshotSync.read(()=>revision(c),async(token,previous)=>{
  if(previous){
   const [identity,now]=JSON.parse(token),[oldIdentity,before]=JSON.parse(previous.token);
   const changed=collections.filter((_,i)=>JSON.stringify(before[i])!==JSON.stringify(now[i]));
   if(JSON.stringify(identity)===JSON.stringify(oldIdentity)&&changed.length===1&&changed[0]==='ops_files'){
    const files=await all(c,'ops_files'),byRecord=new Map<string,any[]>();
    for(const f of files){const group=byRecord.get(f.record_id)??[];group.push({...f,createdAt:f.created_at});byRecord.set(f.record_id,group);}
    return {...previous.data,records:previous.data.records.map((r:{id:string})=>({...r,attachments:byRecord.get(r.id)??[]}))};
   }
  }
  return operationApi('operations/list');
 }));
 if(path==='project-files')return all(c,'ops_project_files');
 if(path.startsWith('project-upload?')){
  const params=new URLSearchParams(path.split('?')[1]),projectId=params.get('project')!,category=params.get('category')!;
  const file=options?.body as File;const {mime,sha256}=await inspectProjectFile(file);
  const existing=await c.from('ops_project_files').select('id').eq('project_id',projectId).eq('sha256',sha256).maybeSingle();if(existing.error)throw existing.error;if(existing.data)return {duplicate:true};
  const user=(await c.auth.getUser()).data.user;if(!user)throw Error('Bitte neu anmelden.');
  const m=await c.from('ops_members').select('tenant_id').eq('user_id',user.id).single();if(m.error)throw m.error;
  const filePath=`${m.data.tenant_id}/${projectId}/${crypto.randomUUID()}`;
  const up=await c.storage.from('project-files').upload(filePath,file,{contentType:mime,cacheControl:'0'});if(up.error)throw up.error;
  try{await rpc('ops_register_project_file',{p_project:projectId,p_path:filePath,p_name:file.name,p_category:category,p_sha256:sha256});}catch(e){await c.storage.from('project-files').remove([filePath]);throw e;}return {ok:true};
 }
 if(path.startsWith('project-file?')){
  const id=new URLSearchParams(path.split('?')[1]).get('id');const f=await c.from('ops_project_files').select('path,name').eq('id',id).single();if(f.error)throw f.error;
  const s=await c.storage.from('project-files').createSignedUrl(f.data.path,60,{download:f.data.name});if(s.error)throw s.error;return {url:s.data.signedUrl};
 }
 if(path==='users/installer')return rpc('ops_manage_installer',{p_email:input.email,p_action:input.action,p_name:input.name??null});
 if(path==='users/disabled')return rpc('ops_set_user_disabled',{p_email:input.email,p_disabled:input.disabled});
 if(path==='users/create'||path==='users/password'){const {data,error}=await c.functions.invoke(path==='users/create'?'create-workspace-user':'reset-workspace-password',{body:input});if(error){let message='Benutzer konnte nicht angelegt werden.';try{message=(await error.context.json()).error||message;}catch{}throw Error(message);}return data;}
 if(path==='appointment-days')return rpc('website_appointment_days');
 if(path==='appointment-days/range')return rpc('ops_set_appointment_range',{p_project:input.project,p_start:input.date,p_end:input.end,p_windows:input.windows});
 if(path==='appointment-days/set')return rpc('ops_set_appointment_day',{p_project:input.project,p_day:input.date,p_windows:input.windows});
 if(path==='me')return readWithSession(c.auth,()=>rpc('ops_me'));
 if(path==='projects/create')return rpc('ops_create_project',{p_id:input.id,p_name:input.name,p_city:input.city,p_client:input.client,p_code:input.code,p_note:input.note});
 if(path==='addresses/import')return rpc('ops_import_addresses',{p_project:input.projectId,p_request:input.requestId,p_rows:input.rows,p_file:input.file,p_sheet:input.sheet});
 if(path==='project-permissions')return rpc('ops_project_permissions',{p_email:input.email,p_projects:input.projectIds});
 if(path==='users/role')return rpc('ops_set_user_role',{p_email:input.email,p_role:input.role});
 if(path==='permissions')return rpc('ops_permissions',{p_email:input.email,p_allowed:input.canEditStatus});
 if(path==='update')return rpc('ops_update',{p_id:input.id,p_version:input.version,p_patch:input.patch});
 if(path==='operations'||path==='operations/list'){
  const [records,files,sources,projects]=await Promise.all(collections.map(table=>all(c,table)));
  const [audits,histories]=path==='operations'?await Promise.all(['ops_audits','ops_history'].map(table=>all(c,table))):[[],[]];
  const source=sources[0]?.payload||{title:'Freigegebene Projektlisten',url:'',modifiedAt:'',importedAt:'',sha256:'',sheets:0,scope:'Nur freigegebene Projekte'};
  return {detailsOnDemand:path==='operations/list',projects,source,records:records.map(r=>({...r.payload,history:histories.find(h=>h.id===r.id)?.payload||[],version:r.version,attachments:files.filter(f=>f.record_id===r.id).map(f=>({...f,createdAt:f.created_at}))})),audits:audits.sort((a,b)=>b.at.localeCompare(a.at)).map(a=>({...a,recordId:a.record_id,before:a.before_data,after:a.after_data}))};
 }
 if(path.startsWith('upload?')){
  const id=new URLSearchParams(path.split('?')[1]).get('id')!;const file=options?.body as File;await validateFileContent(file);
  const {data:m,error}=await c.from('ops_members').select('tenant_id').eq('user_id',(await c.auth.getUser()).data.user!.id).single();if(error)throw error;
  const filePath=`${m.tenant_id}/${id}/${crypto.randomUUID()}`;const up=await c.storage.from('operations-files').upload(filePath,file,{contentType:file.type,cacheControl:'0'});if(up.error)throw up.error;
  try{await rpc('ops_register_file',{p_id:id,p_path:filePath,p_name:file.name});}catch(e){await c.storage.from('operations-files').remove([filePath]);throw e;}return {ok:true};
 }
 if(path.startsWith('file?')){const id=new URLSearchParams(path.split('?')[1]).get('id');const f=await c.from('ops_files').select('path').eq('id',id).single();if(f.error)throw f.error;const s=await c.storage.from('operations-files').createSignedUrl(f.data.path,60,{download:true});if(s.error)throw s.error;return {url:s.data.signedUrl};}
 throw Error('Unbekannte Aktion');
}


// Read only the selected addresses. Postgres applies the current user's row policies
// on every batch, including after a project permission has been removed.
export async function readReportRecords(ids:string[]):Promise<import('./operations-model').OperationRecord[]>{
 const selected=[...new Set(ids)];
 if(!selected.length)return [];
 if(isLocal()){
  const snapshot=await operationApi('operations');
  const wanted=new Set(selected);
  return snapshot.records.filter((r:import('./operations-model').OperationRecord)=>wanted.has(r.id));
 }
 const client=await operationsClient();
 const records:import('./operations-model').OperationRecord[]=[];
 for(let offset=0;offset<selected.length;offset+=40){
  const {data,error}=await client.from('ops_records').select('payload,version').in('id',selected.slice(offset,offset+40));
  if(error)throw Error(error.code==='57014'?'Die Datenbank hat die Abfrage abgebrochen. Bitte den Export erneut öffnen.':error.message);
  for(const row of data)records.push({...row.payload,version:row.version});
 }
 return records;
}

export async function readRecordTrail(id: string) {
 const client = await operationsClient();
 const histories = await client.from('ops_history').select('payload').eq('id',id).maybeSingle();
 if (histories.error) throw histories.error;
 const audits: any[] = [];
 let cursor: string | null = null;
 do {
  let query = client.from('ops_audits').select('id,at,actor,before_data,after_data').eq('record_id',id).order('id').limit(80);
  if (cursor) query = query.gt('id',cursor);
  const result = await query;
  if (result.error) throw result.error;
  const page = result.data;
  audits.push(...page.map(a => ({...a, recordId:id, before:a.before_data, after:a.after_data})));
  cursor = page.length === 80 ? String(page[page.length-1].id) : null;
 } while (cursor);
 return {history:histories.data?.payload || [],audits:audits.sort((a,b)=>b.at.localeCompare(a.at))};
}
