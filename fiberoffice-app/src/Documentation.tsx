import {useEffect,useMemo,useState} from 'react';
import {operationsClient} from './operations-client';
import {berlinDay} from './photo-queue';
import {saveBlob} from './PhotoCapture';
import type {OperationRecord} from './operations-model';

type Attachment=NonNullable<OperationRecord['attachments']>[number];
type Entry={record:OperationRecord;file:Attachment;day:string};
export function photoFolders(records:OperationRecord[]){
 return records.flatMap(record=>(record.attachments??[]).filter(f=>['image/jpeg','image/png','image/heic','image/heif'].includes(f.mime)).map(file=>({
  record,file,day:berlinDay(new Date(file.captured_at||file.createdAt))
 })));
}
function unique(items:string[]){return [...new Set(items)];}
function Photo({file}:{file:Attachment}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [requested,request]=useState(0);
 useEffect(()=>{
  let active=true,preview='';
  if(requested){
   setBusy(true);setError('');
   void fetchOriginal(file.id).then(blob=>{
    if(active){preview=URL.createObjectURL(blob);setUrl(preview);}
   }).catch(()=>{if(active)setError('Vorschau konnte nicht geladen werden.');}).finally(()=>{if(active)setBusy(false);});
  }
  return()=>{active=false;if(preview)URL.revokeObjectURL(preview);};
 },[file.id,requested]);
 async function download(){
  setError('');setBusy(true);
  try{saveBlob(await fetchOriginal(file.id),file.name);}catch{setError('Download fehlgeschlagen. Bitte Freigabe und Verbindung prüfen.');}finally{setBusy(false);}
 }
 return <article className="ops-source-detail"><strong>{file.name}</strong><p>{file.captured_at?'Aufgenommen':'Hochgeladen'} am {new Date(file.captured_at||file.createdAt).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})}</p>
 {url?<img alt={file.name} src={url} style={{width:'100%',maxHeight:320,objectFit:'contain'}} onError={()=>setError('Dieser Browser kann das Bildformat nicht anzeigen. Das Original ist herunterladbar.')}/>:<button disabled={busy} onClick={()=>request(n=>n+1)}>Vorschau öffnen</button>}
 <button disabled={busy} onClick={()=>void download()}>Original herunterladen</button>{error&&<p role="alert">{error}</p>}</article>;
}
async function fetchOriginal(id:string){
 const client=await operationsClient();
 const file=await client.from('ops_files').select('path').eq('id',id).single();
 if(file.error)throw file.error;
 const bytes=await client.storage.from('operations-files').download(file.data.path);
 if(bytes.error)throw bytes.error;
 return bytes.data;
}
function Bundle({entries,label}:{entries:Entry[];label:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 // Keep memory bounded on phones. Larger selections remain available per address and original.
 if(entries.length<2||entries.length>100||entries.reduce((n,e)=>n+e.file.size,0)>40*1024*1024)return null;
 async function download(){
  setBusy(true);setError('');
  try{
   const {zipSync}=await import('fflate');
   const parts:Record<string,Uint8Array>={};
   for(const {record,file} of entries){
    const safe=(s:string)=>s.replace(/[^\p{L}\p{N}._ -]/gu,'_').replace(/^\.+/,'_');
    parts[safe(record.street+' '+record.number)+'/'+file.id+'-'+safe(file.name)]=new Uint8Array(await (await fetchOriginal(file.id)).arrayBuffer());
   }
   saveBlob(new Blob([new Uint8Array(zipSync(parts,{level:0}))],{type:'application/zip'}),label+'.zip');
  }catch{setError('Download unterbrochen. Bitte erneut versuchen.');}finally{setBusy(false);}
 }
 return <><button disabled={busy} onClick={()=>void download()}>{busy?'Originale werden geladen …':label+' als ZIP'}</button>{error&&<p role="alert">{error}</p>}</>;
}
function group(entries:Entry[],key:(e:Entry)=>string){
 const map=new Map<string,Entry[]>();for(const e of entries){const id=key(e);const list=map.get(id)??[];list.push(e);map.set(id,list);}return map;
}
export function Documentation({records}:{records:OperationRecord[]}){
 const entries=useMemo(()=>photoFolders(records),[records]);
 const projects=unique(entries.map(e=>e.record.project)).sort((a,b)=>a.localeCompare(b,'de'));
 const [project,setProject]=useState(''),[day,setDay]=useState(''),[record,setRecord]=useState(''),[oldest,setOldest]=useState(false);
 const days=group(entries.filter(e=>e.record.project===project),e=>e.day);
 const addresses=group(days.get(day)??[],e=>e.record.id);
 const dates=[...days.keys()].sort();if(!oldest)dates.reverse();
 return <section className="panel" aria-label="Dokumentation">
 {!projects.length?<p>Für deine freigegebenen Projekte sind noch keine Anschlussfotos hinterlegt.</p>:<label>Projekt / Ort<select value={project} onChange={e=>{setProject(e.target.value);setDay('');setRecord('');}}><option value="">Projekt auswählen</option>{projects.map(p=><option key={p}>{p}</option>)}</select></label>}
 {project&&<><label>Einsatztag<select value={day} onChange={e=>{setDay(e.target.value);setRecord('');}}><option value="">Tag auswählen</option>{dates.map(d=><option key={d} value={d}>{d.split('-').reverse().join('.')} · {days.get(d)!.length} Fotos</option>)}</select></label><button onClick={()=>setOldest(!oldest)}>{oldest?'Älteste zuerst':'Neueste zuerst'}</button></>}
 {day&&<label>Anschlussadresse<select value={record} onChange={e=>setRecord(e.target.value)}><option value="">Adresse auswählen</option>{[...addresses.entries()].map(([id,rows])=>({id,label:[rows[0].record.street,rows[0].record.number,rows[0].record.postcode,rows[0].record.city].filter(Boolean).join(' '),count:rows.length})).sort((a,b)=>a.label.localeCompare(b.label,'de',{numeric:true})).map(a=><option key={a.id} value={a.id}>{a.label} · {a.count} Fotos</option>)}</select></label>}
 {day&&!record&&<Bundle entries={days.get(day)??[]} label={'Tagesfotos '+day}/>}
 {record&&<Bundle entries={addresses.get(record)??[]} label="Adressfotos"/>}
 {(addresses.get(record)??[]).map(e=><Photo key={e.file.id} file={e.file}/>)}</section>;
}
