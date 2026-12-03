import {Download,Eye,EyeOff} from 'lucide-react';
import {useEffect,useId,useMemo,useState} from 'react';
import {readPrivateFile} from './operations-client';
import {berlinDay} from './photo-queue';
import {readablePhoto} from './photo-display';
import {saveBlob} from './PhotoCapture';
import type {OperationRecord} from './operations-model';

type Attachment=NonNullable<OperationRecord['attachments']>[number];
type Entry={record:OperationRecord;file:Attachment;day:string};
export function photoFolders(records:OperationRecord[],photos=true,documents=false){
 return records.flatMap(record=>(record.attachments??[]).filter(f=>photos&&['image/jpeg','image/png','image/heic','image/heif'].includes(f.mime)||documents&&f.mime==='application/pdf').map(file=>({
  record,file,day:berlinDay(new Date(file.captured_at||file.createdAt))
 })));
}
function Photo({file}:{file:Attachment}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [expanded,setExpanded]=useState(false),[loading,setLoading]=useState(false);
 const previewId=useId();
 useEffect(()=>{
  if(!expanded)return;
  let active=true,preview='';
  setLoading(true);setError('');
  void fetchOriginal(file.id).then(async blob=>file.mime==='application/pdf'?blob:(await readablePhoto(blob)).display).then(blob=>{
   if(active){preview=URL.createObjectURL(blob);setUrl(preview);}
  }).catch(()=>{if(active)setError('Vorschau konnte nicht geladen werden.');}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;if(preview)URL.revokeObjectURL(preview);};
 },[file.id,file.mime,expanded]);
 function togglePreview(){
  setUrl('');setError('');setExpanded(!expanded);
 }
 async function download(){
  setError('');setBusy(true);
  try{saveBlob(await fetchOriginal(file.id),file.name);}catch{setError('Download fehlgeschlagen. Bitte Freigabe und Verbindung prüfen.');}finally{setBusy(false);}
 }
 const action=expanded?'Vorschau schließen':'Vorschau öffnen';
 const timestamp=file.captured_at||file.createdAt;
 return <article className="ops-source-detail documentation-file">
 <div className="documentation-file-row">
  <strong title={file.name}>{file.name}</strong>
  <button type="button" aria-label={action} title={action} aria-expanded={expanded} aria-controls={previewId} onClick={togglePreview}>{expanded?<EyeOff size={17} aria-hidden="true"/>:<Eye size={17} aria-hidden="true"/>}<span>{action}</span></button>
  <button type="button" aria-label="Original herunterladen" title="Original herunterladen" disabled={busy} onClick={()=>void download()}><Download size={17} aria-hidden="true"/><span>Original herunterladen</span></button>
 </div>
 <p>{file.captured_at?'Aufgenommen':'Hochgeladen'} am <time dateTime={timestamp}>{new Date(timestamp).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})}</time></p>
 <div id={previewId} hidden={!expanded} aria-busy={expanded&&loading}>
 {expanded&&loading&&<small role="status">Vorschau wird geladen …</small>}
 {expanded&&url&&(file.mime==='application/pdf'?<iframe title={file.name} src={url} style={{width:'100%',height:'55vh'}}/>:<img alt={file.name} src={url} style={{width:'100%',maxHeight:320,objectFit:'contain'}} onError={()=>setError('Bildvorschau nicht verfügbar.')}/>)}
 </div>
 {error&&<p role="alert">{error}</p>}</article>;
}
async function fetchOriginal(id:string){
 return readPrivateFile('operations-files',id);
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
import {readNavigation,saveNavigation} from './dashboard-navigation';
export function Documentation({records,project,allowPhotos,allowDocs,storageKey}:{storageKey:string;records:OperationRecord[];project:string;allowPhotos:boolean;allowDocs:boolean}){
 const [saved]=useState(()=>readNavigation(storageKey));
 const [kind,setKind]=useState<'all'|'photos'|'documents'>(allowPhotos&&allowDocs&&(saved.kind==='photos'||saved.kind==='documents')?saved.kind:'all');
 const entries=useMemo(()=>photoFolders(records,allowPhotos&&kind!=='documents',allowDocs&&kind!=='photos'),[records,kind,allowPhotos,allowDocs]);
 const [chosenDay,setDay]=useState(typeof saved.day==='string'?saved.day:''),[chosenRecord,setRecord]=useState(typeof saved.record==='string'?saved.record:''),[oldest,setOldest]=useState(saved.oldest===true);
 useEffect(()=>{saveNavigation(storageKey,{kind,day:chosenDay,record:chosenRecord,oldest});},[storageKey,kind,chosenDay,chosenRecord,oldest]);
 const days=group(entries.filter(e=>e.record.project===project),e=>e.day);
 const newest=[...days.keys()].sort().at(-1)??'';
 const day=days.has(chosenDay)?chosenDay:newest;
 const addresses=group(days.get(day)??[],e=>e.record.id);
 const record=addresses.has(chosenRecord)?chosenRecord:(addresses.size===1?[...addresses.keys()][0]:'');
 const dates=[...days.keys()].sort();if(!oldest)dates.reverse();
 return <section className="panel" aria-label="Dokumentation und Fotos">
 {allowPhotos&&allowDocs&&<label>Dateityp<select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setDay('');setRecord('');}}><option value="all">Alle</option><option value="photos">Fotos</option><option value="documents">Dokumentation (PDF)</option></select></label>}
 {!dates.length&&<p>Für {project} sind in dieser Auswahl noch keine Dateien hinterlegt.</p>}
 {dates.length>0&&<><label>Einsatztag<select value={day} onChange={e=>{setDay(e.target.value);setRecord('');}}><option value="">Tag auswählen</option>{dates.map(d=><option key={d} value={d}>{d.split('-').reverse().join('.')} · {days.get(d)!.length} {days.get(d)!.length===1?'Datei':'Dateien'}</option>)}</select></label><button onClick={()=>setOldest(!oldest)}>{oldest?'Älteste zuerst':'Neueste zuerst'}</button></>}
 {day&&<label>Anschlussadresse<select value={record} onChange={e=>setRecord(e.target.value)}><option value="">Adresse auswählen</option>{[...addresses.entries()].map(([id,rows])=>({id,label:[rows[0].record.street,rows[0].record.number,rows[0].record.postcode,rows[0].record.city].filter(Boolean).join(' '),count:rows.length})).sort((a,b)=>a.label.localeCompare(b.label,'de',{numeric:true})).map(a=><option key={a.id} value={a.id}>{a.label} · {a.count} {a.count===1?'Datei':'Dateien'}</option>)}</select></label>}
 {day&&!record&&<Bundle entries={days.get(day)??[]} label={'Tagesdokumentation '+day}/>}
 {record&&<Bundle entries={addresses.get(record)??[]} label="Anschlussdokumentation"/>}
 {(addresses.get(record)??[]).map(e=><Photo key={e.file.id} file={e.file}/>)}</section>;
}
