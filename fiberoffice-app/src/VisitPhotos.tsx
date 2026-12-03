import {useInstallerText} from './installer-language';
import {Image as ImageIcon} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {operationsClient,readPrivateFile} from './operations-client';
import {cacheViewedOriginal,displayPhotoError,localOwner,requestRemoval,type Capture,type Route} from './photo-queue';
import {flushPhotos,transferStatus} from './photo-transfer';
import {readablePhoto} from './photo-display';
import {OriginalPhoto} from './OriginalPhoto';

type ServerPhoto={id:string;name:string;path:string;mime:string;created_at:string;captured_at:string|null;own:boolean};
function Thumbnail({photo}:{photo:Capture}){
 const t=useInstallerText();
 const ref=useRef<HTMLSpanElement>(null);
 const [url,setUrl]=useState(''),[online,setOnline]=useState(navigator.onLine),[remote,setRemote]=useState(false),[failed,setFailed]=useState(false);
 const hasLocal=Boolean(photo.original);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
 useEffect(()=>{
  let live=true,href='';
  setFailed(false);setUrl('');
  async function load(){
   try{
    let blob:Blob;
    if(hasLocal&&!remote)blob=photo.original!;
    else if(photo.receipt&&online)blob=await readPrivateFile('operations-files',photo.receipt,'thumbnail');
    else if(photo.original)blob=(await readablePhoto(photo.original)).display;
    else throw Error();
    if(live){href=URL.createObjectURL(blob);setUrl(href);}
   }catch{if(live)setFailed(true);}
  }
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void load();}},{rootMargin:'64px'});
  if(ref.current)observer.observe(ref.current);
  return()=>{live=false;observer.disconnect();if(href)URL.revokeObjectURL(href);};
 },[photo.id,photo.receipt,hasLocal,remote,online]);
 return <span className="photo-thumb" ref={ref}>{url&&!failed?<img src={url} alt="" onError={()=>{if(hasLocal&&!remote)setRemote(true);else setFailed(true);}}/>:<span aria-label={failed?t("Vorschau nicht verfügbar"):t("Vorschau wird geladen")}><ImageIcon aria-hidden="true"/></span>}</span>;
}
function guidance(error:string){
 if(/No content provided/i.test(error))return 'Der Speicher hat keine Bilddaten erhalten. Bei Empfang erneut versuchen.';
 if(/JWT|Anmeld|401/i.test(error))return 'Anmeldung abgleichen und bei Empfang erneut versuchen.';
 if(/403|freigabe|policy|permission|denied/i.test(error))return 'Bitte die Schreibfreigabe für diesen Anschluss prüfen lassen.';
 if(/[Ll]eer|[Oo]riginal|50 MiB|Bildformat/.test(error))return '';
 return 'Verbindung prüfen und bei Empfang erneut versuchen.';
}
export function VisitPhotos({route,record,rows}:{route:Route;record:string;rows:Capture[]}){
 const t=useInstallerText();
 const [remote,setRemote]=useState<ServerPhoto[]|null>(null),[message,report]=useState('');
 const [view,setView]=useState<{blob:Blob;display:Blob;name:string;photo:Capture;own:boolean}|null>(null),[confirm,ask]=useState<Capture|null>(null);
 const active=useRef(false),opening=useRef(0);
 useEffect(()=>{
  let seq=0,live=true;active.current=true;
  const refresh=async()=>{
   if(!navigator.onLine||route.owner!==localOwner())return;
   const stamp=++seq;
   try{const c=await operationsClient(),r=await c.rpc('ops_record_photos',{p_record:record});
    if(live&&stamp===seq&&route.owner===localOwner()){
     if(!r.error)setRemote(r.data??[]);
     else if(r.status===401||r.status===403){setRemote([]);setView(null);opening.current++;}
    }
   }catch{/* Local originals are usable offline. */}
  };
  const check=()=>{if(document.visibilityState==='visible')void refresh();};
  const timer=setInterval(check,15000);void refresh();window.addEventListener('fiber-photo-synced',refresh);window.addEventListener('online',refresh);window.addEventListener('focus',refresh);
  return()=>{clearInterval(timer);live=false;active.current=false;opening.current++;window.removeEventListener('fiber-photo-synced',refresh);window.removeEventListener('online',refresh);window.removeEventListener('focus',refresh);};
 },[route.owner,record]);
 const removed=new Set(rows.filter(p=>p.removed).map(p=>p.id));
 const byKey=new Map(rows.filter(p=>!p.removed&&(p.removing||!p.receipt||!remote||!navigator.onLine||remote.some(f=>f.id===p.receipt))).map(p=>[p.id,{photo:p,own:true}]));
 for(const r of remote??[]){
  const key=r.path.split('/').pop()!;
  if(!removed.has(key)&&!byKey.has(key))byKey.set(key,{photo:{id:key,receipt:r.id,owner:route.owner,tenant:route.tenant,record,name:r.name,mime:r.mime,taken:r.captured_at??r.created_at},own:r.own});
 }
 async function open(p:Capture,own:boolean){
  const current=++opening.current;
  report('Original wird geöffnet …');
  try{
   let image;
   if(p.original){try{image=await readablePhoto(p.original);}catch{/* Retry from the file's current authorized receipt. */}}
   if(!image){
    if(!p.receipt||!navigator.onLine)throw Error();
    image=await readablePhoto(await readPrivateFile('operations-files',p.receipt));
    if(own&&active.current&&current===opening.current)void cacheViewedOriginal(p,image.original).catch(()=>{});
   }
   if(active.current&&current===opening.current&&route.owner===localOwner()){
    setView({blob:image.original,display:image.display,name:p.name,photo:p,own});report('');
   }
  }catch{if(active.current&&current===opening.current)report(navigator.onLine?'Das Original konnte nicht geöffnet werden. Bitte bei Empfang erneut antippen.':'Dieses Original lässt sich offline nicht öffnen. Bei Empfang erneut antippen.');}
 }
 async function erase(){
  if(!confirm)return;
  try{await requestRemoval(confirm);setView(null);setRemote(old=>(old??[]).filter(f=>f.id!==confirm.receipt));ask(null);void flushPhotos().catch(()=>{});}
  catch{report('Löschauftrag konnte nicht auf dem Gerät gesichert werden.');}
 }
 function close(){ask(null);setView(null);}
 const visible=[...byKey.values()];
 return <div className="visit-photos"><p role="status">{visible.filter(v=>!v.photo.receipt&&!v.photo.removing).length}{t(" ausstehend · ")}{visible.filter(v=>v.photo.receipt&&!v.photo.removing).length}{t(" vom Server bestätigt")}</p>{visible.map(({photo:p,own})=>{
  const progress=transferStatus(p.id);
  return <article key={p.id} aria-label={p.name}><button className="photo-tile" type="button" disabled={p.removing} onClick={()=>void open(p,own)} aria-label={t("Foto öffnen · ")+p.name}>
  <Thumbnail photo={p}/><span><strong>{p.name}</strong><small>{p.removing?t("Löschung vorgemerkt"):p.receipt?t("Vom Server bestätigt"):t(progress||'')||(!navigator.onLine?t("Offline auf diesem Gerät"):p.error?t("Übertragung ausstehend"):t("Lokal gespeichert"))}</small></span></button>
  {p.error&&!p.receipt&&!p.removing&&<div className="photo-failure"><small role="status">{t(displayPhotoError(p.error))} {t(guidance(p.error))}</small>
   <button type="button" onClick={()=>void flushPhotos(p.id).catch(()=>report('Erneuter Versuch fehlgeschlagen.'))}>{t("Erneut versuchen")}</button></div>}
  </article>;
 })}
 {message&&<p role="status">{t(message)}</p>}
 {view&&<OriginalPhoto blob={view.blob} display={view.display} name={view.name} close={close}>{view.own&&(confirm?<div role="alertdialog" aria-label={t("Löschung bestätigen")}>
 <p>{rows.find(p=>p.id===confirm.id)?.receipt||confirm.receipt?t("Dieses bestätigte Foto auch im Auftraggeberportal löschen?"):t("Dieses Foto hat noch keine Serverbestätigung. Beim Löschen kann die einzige Kopie verloren gehen.")}</p>
 <button type="button" onClick={()=>ask(null)}>{t("Behalten")}</button><button type="button" onClick={()=>void erase()}>{t("Ja, dieses Foto löschen")}</button></div>:<button type="button" onClick={()=>ask(view.photo)}>{t("Foto löschen")}</button>)}</OriginalPhoto>}
 </div>;
}
