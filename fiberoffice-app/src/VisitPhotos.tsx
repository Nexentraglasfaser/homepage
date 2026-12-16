import {allowedArea} from './area-rights';
import {canUseInstallerApp} from './installer-access';
import {useInstallerText} from './installer-language';
import {Image as ImageIcon,Trash2} from 'lucide-react';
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
function ConfirmRemoval({photo,address,cancel,erase}:{photo:Capture;address?:string;cancel:()=>void;erase:()=>Promise<void>}){
 const t=useInstallerText(),dialog=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{dialog.current?.showModal();},[]);
 async function submit(){
  if(busy)return;
  setBusy(true);
  try{await erase();}catch{setFailed(true);setBusy(false);}
 }
 return <dialog ref={dialog} className="photo-confirm" role="alertdialog" aria-label={t("Löschung bestätigen")}
  onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)cancel();}}>
  <strong>{t("Foto löschen")}</strong>
  <div className="photo-identity"><Thumbnail photo={photo}/><span>{address&&<strong>{address}<br/></strong>}{photo.name}<br/>{new Date(photo.taken).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})}</span></div>
  <p>{photo.teamCapture?t("Dieses Foto eines anderen Kontos für alle löschen? Es verschwindet auch aus dem Auftraggeberportal."):photo.receipt?t("Dieses bestätigte Foto auch im Auftraggeberportal löschen?"):t("Dieses Foto hat noch keine Serverbestätigung. Beim Löschen kann die einzige Kopie verloren gehen.")}</p>
  {!navigator.onLine&&<p>{t("Offline. Die Löschung wird beim nächsten Verbinden mit der App abgeglichen.")}</p>}
  {failed&&<p role="alert">{t("Löschauftrag konnte nicht auf dem Gerät gesichert werden.")}</p>}
  <button type="button" disabled={busy} onClick={cancel}>{t("Behalten")}</button>
  <button className="photo-erase" type="button" disabled={busy} onClick={()=>void submit()}>{t("Ja, dieses Foto löschen")}</button>
 </dialog>;
}
function guidance(error:string){
 if(/No content provided/i.test(error))return 'Der Speicher hat keine Bilddaten erhalten. Bei Empfang erneut versuchen.';
 if(/JWT|Anmeld|401/i.test(error))return 'Anmeldung abgleichen und bei Empfang erneut versuchen.';
 if(/403|freigabe|policy|permission|denied/i.test(error))return 'Bitte die Schreibfreigabe für diesen Anschluss prüfen lassen.';
 if(/[Ll]eer|[Oo]riginal|50 MiB|Bildformat/.test(error))return '';
 return 'Verbindung prüfen und bei Empfang erneut versuchen.';
}
export function VisitPhotos({route,record,rows,address}:{route:Route;record:string;rows:Capture[];address?:string}){
 const t=useInstallerText();
 const [remote,setRemote]=useState<ServerPhoto[]|null>(null),[message,report]=useState('');
 const [view,setView]=useState<{blob:Blob;display:Blob;name:string;photo:Capture}|null>(null),[confirm,ask]=useState<Capture|null>(null);
 const active=useRef(false),opening=useRef(0);
 useEffect(()=>{
  let seq=0,live=true;active.current=true;
  const refresh=async()=>{
   if(!navigator.onLine||route.owner!==localOwner())return;
   const stamp=++seq;
   try{const c=await operationsClient(),r=await c.rpc('ops_record_photos',{p_record:record});
    if(live&&stamp===seq&&route.owner===localOwner()){
     if(!r.error)setRemote(r.data??[]);
     else if(r.status===401||r.status===403){setRemote([]);setView(null);ask(null);opening.current++;}
    }
   }catch{/* Local originals are usable offline. */}
  };
  const check=()=>{if(document.visibilityState==='visible')void refresh();};
  const timer=setInterval(check,15000);void refresh();window.addEventListener('fiber-photo-synced',refresh);window.addEventListener('online',refresh);window.addEventListener('focus',refresh);
  return()=>{clearInterval(timer);live=false;active.current=false;opening.current++;window.removeEventListener('fiber-photo-synced',refresh);window.removeEventListener('online',refresh);window.removeEventListener('focus',refresh);};
 },[route.owner,record]);
 const writable=route.me?.canEditStatus&&canUseInstallerApp(route.me.role);
 const teamAccess=writable&&allowedArea(route.me??null,'photos');
 const removed=new Set(rows.filter(p=>p.removed).map(p=>p.id));
 const byKey=new Map<string,{photo:Capture;own:boolean}>();
 for(const p of rows){
  if(p.removed)continue;
  if(!p.removing&&p.receipt&&remote&&!remote.some(f=>f.own&&f.id===p.receipt&&f.path===[p.tenant,p.record,p.id].join('/')))continue;
  byKey.set(p.id,{photo:p,own:!p.teamCapture});
 }
 for(const r of remote??[]){
  const capture=r.path.split('/').pop()!;
  if(r.path!==[route.tenant,record,capture].join('/'))continue;
  const own=r.own===true;
  // A second account on the same phone must never overwrite the uploader's local capture.
  const key=own?capture:['team',route.owner,route.tenant,record,r.id,capture].join(':');
  if(removed.has(key)||byKey.has(key))continue;
  byKey.set(key,{photo:{id:key,receipt:r.id,owner:route.owner,tenant:route.tenant,record,
   teamCapture:own?undefined:capture,name:r.name,mime:r.mime,taken:r.captured_at??r.created_at},own});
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
    setView({blob:image.original,display:image.display,name:p.name,photo:p});report('');
   }
  }catch{if(active.current&&current===opening.current)report(navigator.onLine?'Das Original konnte nicht geöffnet werden. Bitte bei Empfang erneut antippen.':'Dieses Original lässt sich offline nicht öffnen. Bei Empfang erneut antippen.');}
 }
 // A colleague can retire a photo while its viewer or confirmation is open.
 useEffect(()=>{
  if(!remote)return;
  const absent=(p:Capture)=>p.receipt&&!remote.some(f=>f.id===p.receipt&&f.path===[p.tenant,p.record,p.teamCapture??p.id].join('/'));
  if(view&&absent(view.photo))setView(null);
  if(confirm&&absent(confirm))ask(null);
 },[remote,view,confirm]);
 function canRemove(p:Capture){
  const current=byKey.get(p.id);
  if(!writable||!current||current.photo.removing||p.receipt!==current.photo.receipt)return false;
  const valid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  if(current.own)return valid.test(p.id);
  return Boolean(teamAccess&&p.receipt&&p.teamCapture&&valid.test(p.teamCapture)&&valid.test(p.receipt));
 }
 function promptRemoval(photo:Capture){
  opening.current++;report('');ask(photo);
 }
 async function erase(){
  if(!confirm||!canRemove(confirm))throw Error();
  await requestRemoval(confirm);
  if(active.current){setView(null);ask(null);}
  void flushPhotos(confirm.id).catch(()=>{if(active.current)report('Erneuter Versuch fehlgeschlagen.');});
 }
 function close(){ask(null);setView(null);}
 const visible=[...byKey.values()];
 return <div className="visit-photos"><p role="status">{visible.filter(v=>!v.photo.receipt&&!v.photo.removing).length}{t(" ausstehend · ")}{visible.filter(v=>v.photo.receipt&&!v.photo.removing).length}{t(" vom Server bestätigt")}</p>{visible.map(({photo:p,own})=>{
  const progress=transferStatus(p.id);
  return <article key={p.id} aria-label={p.name}><div className="photo-row">
  <button className="photo-tile" type="button" disabled={p.removing} onClick={()=>void open(p,own)} aria-label={t("Foto öffnen · ")+p.name}>
  <Thumbnail photo={p}/><span><strong>{p.name}</strong><small>{p.removing?t("Löschung vorgemerkt"):p.receipt?t("Vom Server bestätigt"):t(progress||'')||(!navigator.onLine?t("Offline auf diesem Gerät"):p.error?t("Übertragung ausstehend"):t("Lokal gespeichert"))}</small></span></button>
  {canRemove(p)&&<button type="button" className="photo-delete" aria-label={t("Foto löschen")+' · '+p.name} onClick={()=>promptRemoval(p)}><Trash2 size={17} aria-hidden="true"/>{t("Löschen")}</button>}
  </div>
  {p.error&&(!p.receipt||p.removing)&&<div className="photo-failure"><small role="status">{p.removing?t("Löschung noch nicht bestätigt. Verbindung und Berechtigung prüfen."):t(displayPhotoError(p.error))+' '+t(guidance(p.error))}</small>
   <button type="button" onClick={()=>void flushPhotos(p.id).catch(()=>report('Erneuter Versuch fehlgeschlagen.'))}>{t("Erneut versuchen")}</button></div>}
  </article>;
 })}
 {message&&<p role="status">{t(message)}</p>}
 {view&&<OriginalPhoto blob={view.blob} display={view.display} name={view.name} close={close}>{canRemove(view.photo)&&<button type="button" onClick={()=>promptRemoval(view.photo)}>{t("Foto löschen")}</button>}</OriginalPhoto>}
 {confirm&&canRemove(confirm)&&<ConfirmRemoval photo={byKey.get(confirm.id)!.photo} address={address??route.visits.find(v=>v.id===record)?.address} cancel={()=>ask(null)} erase={erase}/>}
 </div>;
}
