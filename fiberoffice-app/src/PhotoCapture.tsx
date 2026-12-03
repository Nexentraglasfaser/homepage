import {VisitPhotos} from './VisitPhotos';
import {useEffect,useRef,useState} from 'react';
import {captures,enqueue,localOwner,photoChange,readRoute,type Capture,type Route} from './photo-queue';
import {flushPhotos} from './photo-transfer';
export function saveBlob(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function PhotoCapture({record,route=readRoute()}:{record:string;route?:Route}){
 const [rows,setRows]=useState<Capture[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const retry=useRef<File[]>([]),owner=route?.owner;
 useEffect(()=>{let active=true;
 const update=()=>{if(owner)void captures(owner,record).then(list=>{if(active)setRows(list);}).catch(()=>{if(active)setMessage('Der lokale Fotospeicher ist nicht verfügbar.');});};
 update();window.addEventListener(photoChange,update);return()=>{active=false;window.removeEventListener(photoChange,update);};
 },[owner,record]);
 async function take(files:File[]){
  if(!route||!files.length)return;
  retry.current=files;setBusy(true);setMessage('');
  try{
   while(retry.current.length){await enqueue(route,record,retry.current[0]);retry.current=retry.current.slice(1);}
   setMessage('Auf diesem Gerät gesichert.');void flushPhotos().catch(()=>{});
  }catch{setMessage('Lokal speichern fehlgeschlagen. Foto vor dem Schließen sichern oder erneut versuchen.');}
  finally{setBusy(false);}
 }
 if(!route||owner!==localOwner())return <p>Offlinekamera wird nach der nächsten Onlineprüfung verfügbar.</p>;
 return <section aria-label="Fotodokumentation"><h4>Fotos zum Anschluss</h4>
 <label>Foto aufnehmen<input aria-label="Foto aufnehmen" type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void take(files);void navigator.storage?.persist?.().catch(()=>{});}}/></label>
 <label>Vorhandene Fotos auswählen<input type="file" multiple accept="image/*" disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void take(files);}}/></label>
 <p role="status">{message} {rows.filter(p=>p.original&&!p.receipt&&!p.removing).length} ausstehend · {rows.filter(p=>p.receipt&&!p.removing).length} vom Server bestätigt</p>
 <VisitPhotos route={route} record={record} rows={rows}/>
 {retry.current.length>0&&!busy&&<><button type="button" onClick={()=>void take(retry.current)}>Speichern erneut versuchen</button>{retry.current.map((f,i)=><button type="button" key={i} onClick={()=>saveBlob(f,f.name)}>Original sichern · {f.name}</button>)}</>}
 {rows.filter(p=>p.error&&p.original).map(p=><p key={p.id}>{p.name} · {p.error} <button type="button" onClick={()=>saveBlob(p.original!,p.name)}>Original sichern</button></p>)}
 </section>;
}
export function OfflineTour({route,logout}:{route:Route;logout:()=>void}){
 const [id,choose]=useState('');
 const visit=route.visits.find(r=>r.id===id);
 return <main className="installer-main"><h1>Deine Offline-Tour</h1><p>Fotos werden auf diesem Gerät gesichert. Zum Übertragen die App bei Empfang öffnen.</p>
 {visit?<><button onClick={()=>choose('')}>Zur Tagesliste</button><h2>{visit.address}</h2><p>{visit.project}</p><PhotoCapture key={visit.id} route={route} record={visit.id}/></>:route.visits.map(v=><p key={v.id}><button onClick={()=>choose(v.id)}>{v.address} · {v.project}</button></p>)}
 <button onClick={logout}>Abmelden</button></main>;
}
