import {useInstallerText} from './installer-language';
import {saveBlob} from './save-blob';
export {saveBlob} from './save-blob';
import {schedulePhotos} from './background-session';
import {VisitPhotos} from './VisitPhotos';
import {useEffect,useRef,useState} from 'react';
import {captures,enqueue,localOwner,photoChange,readRoute,type Capture,type Route} from './photo-queue';
import {flushPhotos,transferEvent} from './photo-transfer';
declare global {
 interface Window {fiberNativeCamera?:{take:(route:Route,record:string)=>Promise<string>;resume:()=>Promise<void>};}
}
export function PhotoCapture({record,route=readRoute(),address}:{record:string;route?:Route;address?:string}){
 const t=useInstallerText();
 const [rows,setRows]=useState<Capture[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [choices,setChoices]=useState(false),[,refreshProgress]=useState(0);
 useEffect(()=>{const update=()=>refreshProgress(n=>n+1);for(const ev of [transferEvent,'online','offline'])window.addEventListener(ev,update);return()=>{for(const ev of [transferEvent,'online','offline'])window.removeEventListener(ev,update);};},[]);
 const retry=useRef<File[]>([]),owner=route?.owner;
 useEffect(()=>{let active=true;
 const update=()=>{if(owner)void captures(owner,record).then(list=>{if(active)setRows(list);}).catch(()=>{if(active)setMessage('Der lokale Fotospeicher ist nicht verfügbar.');});};
 update();void window.fiberNativeCamera?.resume().catch(()=>{if(active)setMessage('Die letzte Kameraaufnahme wartet auf lokale Sicherung.');});window.addEventListener(photoChange,update);return()=>{active=false;window.removeEventListener(photoChange,update);};
 },[owner,record]);
 async function take(files:File[]){
  if(!route||!files.length)return;
  retry.current=files;setBusy(true);setMessage('');
  try{
   while(retry.current.length){const id=await enqueue(route,record,retry.current[0]);retry.current=retry.current.slice(1);void schedulePhotos().catch(()=>{});void flushPhotos(id).catch(()=>setMessage('Übertragung ausstehend. Bitte erneut versuchen.'));}
   setMessage('Auf diesem Gerät gesichert.');setChoices(false);
  }catch(error){setMessage(error instanceof Error && error.message.includes('lesbaren Bilddaten')?error.message:'Lokal speichern fehlgeschlagen. Foto vor dem Schließen sichern oder erneut versuchen.');}
  finally{setBusy(false);}
 }
 if(!route||owner!==localOwner())return <p>{t("Offlinekamera wird nach der nächsten Onlineprüfung verfügbar.")}</p>;
 return <section aria-label={t("Fotodokumentation")}><h4>{t("Fotos zum Anschluss")}</h4>
 <button type="button" aria-expanded={choices} onClick={()=>setChoices(!choices)}>{t("Fotos hinzufügen")}</button>
 {choices&&<div className="photo-choices">{window.fiberNativeCamera?<button type="button" disabled={busy} onClick={async()=>{
  setBusy(true);setMessage('');
  try{setMessage(await window.fiberNativeCamera!.take(route,record));setChoices(false);}
  catch{setMessage('Kameraaufnahme nicht abgeschlossen. Bitte Kamera- und Fotofreigabe in den Geräteeinstellungen prüfen.');}
  finally{setBusy(false);}
 }}>{t("Kamera öffnen")}</button>:<label>{t("Kamera öffnen")}<input aria-label={t("Kamera öffnen")} type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void take(files);void navigator.storage?.persist?.().catch(()=>{});}}/></label>}
 <label>{t("Aus Galerie auswählen")}<input type="file" multiple accept="image/*" disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void take(files);}}/></label></div>}
 {message&&<p role="status">{t(message)}</p>}
 <VisitPhotos address={address} key={JSON.stringify([owner,route.tenant,record])} route={route} record={record} rows={rows.filter(p=>p.owner===owner&&p.tenant===route.tenant&&p.record===record)}/>
 {retry.current.length>0&&!busy&&<><button type="button" onClick={()=>void take(retry.current)}>{t("Speichern erneut versuchen")}</button>{retry.current.map((f,i)=><button type="button" key={i} onClick={()=>saveBlob(f,f.name)}>{t("Original sichern · ")}{f.name}</button>)}</>}

 </section>;
}
export function OfflineTour({route,logout}:{route:Route;logout:()=>void}){
 const t=useInstallerText();
 const [id,choose]=useState('');
 const visit=route.visits.find(r=>r.id===id);
 return <main className="installer-main"><h1>{t("Deine Offline-Tour")}</h1><p>{t("Fotos werden auf diesem Gerät gesichert. Zum Übertragen die App bei Empfang öffnen.")}</p>
 {visit?<><button onClick={()=>choose('')}>{t("Zur Tagesliste")}</button><h2>{visit.address}</h2><p>{visit.project}</p><PhotoCapture key={visit.id} route={route} record={visit.id}/></>:route.visits.map(v=><p key={v.id}><button onClick={()=>choose(v.id)}>{v.address} · {v.project}</button></p>)}
 <button onClick={logout}>{t("Abmelden")}</button></main>;
}
