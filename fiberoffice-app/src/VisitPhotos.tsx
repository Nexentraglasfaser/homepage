import {saveBlob} from './save-blob';
import {useEffect,useRef,useState} from 'react';
import {operationsClient,readPrivateFile} from './operations-client';
import {cacheViewedOriginal,localOwner,requestRemoval,type Capture,type Route} from './photo-queue';
import {flushPhotos} from './photo-transfer';
import {OriginalPhoto} from './OriginalPhoto';

type ServerPhoto={id:string;name:string;path:string;mime:string;created_at:string;captured_at:string|null;own:boolean};
export function VisitPhotos({route,record,rows}:{route:Route;record:string;rows:Capture[]}){
 const [remote,setRemote]=useState<ServerPhoto[]|null>(null),[message,report]=useState('');
 const [view,setView]=useState<{blob:Blob;name:string}|null>(null),[confirm,ask]=useState<Capture|null>(null);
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
   if(active.current&&route.owner===localOwner())setView({blob,name:p.name});
  }catch{report('Dieses Original ist auf dem Gerät nicht verfügbar. Bitte bei Empfang erneut öffnen.');}
 }
 async function erase(){
  if(!confirm)return;
  try{await requestRemoval(confirm);setRemote(old=>(old??[]).filter(f=>f.id!==confirm.receipt));ask(null);void flushPhotos().catch(()=>{});}
  catch{report('Löschauftrag konnte nicht auf dem Gerät gesichert werden.');}
 }
 return <div className="visit-photos">{[...byKey.values()].map(({photo:p,own})=><article key={p.id} aria-label={p.name}><strong>{p.name}</strong>{!p.removing&&<small>{p.receipt?'Vom Server bestätigt':p.error?'Erneuter Versuch ausstehend':'Lokal gesichert · ausstehend'}</small>}
 {p.removing?<p role="status">Löschung vorgemerkt{p.error?' · '+p.error:''}</p>:<div><button type="button" onClick={()=>void open(p,own)}>Original ansehen</button>
 {p.original&&!p.receipt&&<button type="button" onClick={()=>saveBlob(p.original!,p.name)}>Original sichern</button>}
 {own&&<button type="button" onClick={()=>ask(p)}>Foto löschen</button>}</div>}</article>)}
 {confirm&&<div role="alertdialog" aria-label="Löschung bestätigen"><p>„{confirm.name}“ für diesen Anschluss und im Auftraggeberportal löschen?</p><button type="button" onClick={()=>ask(null)}>Behalten</button><button type="button" onClick={()=>void erase()}>Ja, dieses Foto löschen</button></div>}
 {message&&<p role="status">{message}</p>}{view&&<OriginalPhoto {...view} close={()=>setView(null)}/>}</div>;
}
