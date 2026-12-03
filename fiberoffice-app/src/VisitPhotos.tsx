import {Image as ImageIcon} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {operationsClient,readPrivateFile} from './operations-client';
import {cacheViewedOriginal,displayPhotoError,localOwner,requestRemoval,type Capture,type Route} from './photo-queue';
import {flushPhotos,transferStatus} from './photo-transfer';
import {OriginalPhoto} from './OriginalPhoto';

type ServerPhoto={id:string;name:string;path:string;mime:string;created_at:string;captured_at:string|null;own:boolean};
function Thumbnail({photo}:{photo:Capture}){
 const [url,setUrl]=useState(''),[failed,setFailed]=useState(false);
 useEffect(()=>{
  if(!photo.original)return;
  const href=URL.createObjectURL(photo.original);setUrl(href);setFailed(false);
  return()=>URL.revokeObjectURL(href);
 },[photo.id,Boolean(photo.original)]);
 return url&&!failed?<img src={url} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<ImageIcon aria-hidden="true"/>;
}
function guidance(error:string){
 if(/No content provided/i.test(error))return 'Der Speicher hat keine Bilddaten erhalten. Bei Empfang erneut versuchen.';
 if(/JWT|Anmeld|401/i.test(error))return 'Anmeldung abgleichen und bei Empfang erneut versuchen.';
 if(/403|freigabe|policy|permission|denied/i.test(error))return 'Bitte die Schreibfreigabe für diesen Anschluss prüfen lassen.';
 if(/[Ll]eer|[Oo]riginal|50 MiB|Bildformat/.test(error))return '';
 return 'Verbindung prüfen und bei Empfang erneut versuchen.';
}
export function VisitPhotos({route,record,rows}:{route:Route;record:string;rows:Capture[]}){
 const [remote,setRemote]=useState<ServerPhoto[]|null>(null),[message,report]=useState('');
 const [view,setView]=useState<{blob:Blob;name:string;photo:Capture;own:boolean}|null>(null),[confirm,ask]=useState<Capture|null>(null);
 const active=useRef(false);
 useEffect(()=>{
  let seq=0,live=true;active.current=true;
  const refresh=async()=>{
   if(!navigator.onLine||route.owner!==localOwner())return;
   const stamp=++seq;
   try{const c=await operationsClient(),r=await c.rpc('ops_record_photos',{p_record:record});
    if(live&&stamp===seq&&route.owner===localOwner()&&!r.error)setRemote(r.data??[]);
   }catch{/* Local originals are usable offline. */}
  };
  const check=()=>{if(document.visibilityState==='visible')void refresh();};
  const timer=setInterval(check,15000);void refresh();window.addEventListener('fiber-photo-synced',refresh);window.addEventListener('online',refresh);window.addEventListener('focus',refresh);
  return()=>{clearInterval(timer);live=false;active.current=false;window.removeEventListener('fiber-photo-synced',refresh);window.removeEventListener('online',refresh);window.removeEventListener('focus',refresh);};
 },[route.owner,record]);
 const removed=new Set(rows.filter(p=>p.removed).map(p=>p.id));
 const byKey=new Map(rows.filter(p=>!p.removed&&(p.removing||!p.receipt||!remote||!navigator.onLine||remote.some(f=>f.id===p.receipt))).map(p=>[p.id,{photo:p,own:true}]));
 for(const r of remote??[]){
  const key=r.path.split('/').pop()!;
  if(!removed.has(key)&&!byKey.has(key))byKey.set(key,{photo:{id:key,receipt:r.id,owner:route.owner,tenant:route.tenant,record,name:r.name,mime:r.mime,taken:r.captured_at??r.created_at},own:r.own});
 }
 async function open(p:Capture,own:boolean){
  report('');
  try{
   let blob=p.original;
   if(!blob){
    if(!p.receipt)throw Error();
    blob=await readPrivateFile('operations-files',p.receipt);
    if(own&&active.current)void cacheViewedOriginal(p,blob).catch(()=>report('Original geöffnet. Zum Offline-Ansehen fehlt lokaler Speicher.'));
   }
   if(active.current&&route.owner===localOwner())setView({blob,name:p.name,photo:p,own});
  }catch{report('Dieses Original ist auf dem Gerät nicht verfügbar. Bitte bei Empfang erneut öffnen.');}
 }
 async function erase(){
  if(!confirm)return;
  try{await requestRemoval(confirm);setView(null);setRemote(old=>(old??[]).filter(f=>f.id!==confirm.receipt));ask(null);void flushPhotos().catch(()=>{});}
  catch{report('Löschauftrag konnte nicht auf dem Gerät gesichert werden.');}
 }
 function close(){ask(null);setView(null);}
 return <div className="visit-photos">{[...byKey.values()].map(({photo:p,own})=>{
  const progress=transferStatus(p.id);
  return <article key={p.id} aria-label={p.name}><button className="photo-tile" type="button" disabled={p.removing} onClick={()=>void open(p,own)} aria-label={'Foto öffnen · '+p.name}>
  <span className="photo-thumb"><Thumbnail photo={p}/></span><span><strong>{p.name}</strong><small>{p.removing?'Löschung vorgemerkt':p.receipt?'Vom Server bestätigt':progress||(!navigator.onLine?'Offline auf diesem Gerät':p.error?'Übertragung ausstehend':'Lokal gespeichert')}</small></span></button>
  {p.error&&!p.receipt&&!p.removing&&<div className="photo-failure"><small role="status">{displayPhotoError(p.error)} {guidance(p.error)}</small>
   <button type="button" onClick={()=>void flushPhotos(p.id).catch(()=>report('Erneuter Versuch fehlgeschlagen.'))}>Erneut versuchen</button></div>}
  </article>;
 })}
 {message&&<p role="status">{message}</p>}
 {view&&<OriginalPhoto blob={view.blob} name={view.name} close={close}>{view.own&&(confirm?<div role="alertdialog" aria-label="Löschung bestätigen">
 <p>{rows.find(p=>p.id===confirm.id)?.receipt||confirm.receipt?'Dieses bestätigte Foto auch im Auftraggeberportal löschen?':'Dieses Foto hat noch keine Serverbestätigung. Beim Löschen kann die einzige Kopie verloren gehen.'}</p>
 <button type="button" onClick={()=>ask(null)}>Behalten</button><button type="button" onClick={()=>void erase()}>Ja, dieses Foto löschen</button></div>:<button type="button" onClick={()=>ask(view.photo)}>Foto löschen</button>)}</OriginalPhoto>}
 </div>;
}
