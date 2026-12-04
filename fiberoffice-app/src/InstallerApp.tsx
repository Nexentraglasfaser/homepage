import {VisitSyncStatus} from './VisitSyncStatus';
import {prepareVisitExtras,resetVisitPreparation,savedVisitPdf} from './visit-preparation';
import {listEdits,visitChange,flushVisits,queueVisit,localRecord,type VisitEdit} from './visit-outbox';
import {useInstallerViewport} from './installer-viewport';
import {useInstallerText} from './installer-language';
import {backgroundSession,schedulePhotos} from './background-session';
import {allowedArea} from './area-rights';
import {InstallerDocuments} from './InstallerDocuments';
import {boundedRead,requiresLogin,temporaryConnectionFailure,accessTokenExpired} from './session-recovery';
import {InstallApp} from './InstallApp';
import {useEffect,useRef,useState} from 'react';
import {CalendarDays,FolderOpen,Search,LogOut,RefreshCw,Network} from 'lucide-react';
import {operationApi as api,operationsClient} from './operations-client';
import {readReportRecords} from './operations-client';
import {OfflineTour} from './PhotoCapture';
import {readRoute,forgetRoute,rememberRoute,berlinDay} from './photo-queue';
import {flushPhotos} from './photo-transfer';
import {StaffDay,dayJobs} from './StaffDay';
import {RecordDialog,type Me} from './OperationsApp';
import {type OperationsData,type OperationRecord} from './operations-model';
import {inOverview} from './operations-overview';
import {InstallerAddressSearch} from './InstallerAddressSearch';
import {canUseInstallerApp,installerLoginEmail} from './installer-access';
import './installer.css';
const signedOutHere='fiber-installer-signed-out';
export function InstallerApp(){
 useInstallerViewport();
 const t=useInstallerText();
 const [onlineData,setData]=useState<OperationsData|null>(null),[onlineMe,setMe]=useState<Me|null>(null);
 const [edits,setEdits]=useState<VisitEdit[]>([]);
 const [storageHint,setStorageHint]=useState('');
 const recent=useRef<string[]>([]);
 const [authenticated,setAuthenticated]=useState<boolean|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[tab,setTab]=useState<'day'|'search'|'documents'>('day');
 const [savedRevisions,setSavedRevisions]=useState<Record<string,number>>({});
 const [selected,setSelected]=useState<OperationRecord|null>(null);
 const epoch=useRef(0),flight=useRef<Promise<void>|null>(null);
 const owner=useRef<string|null>(null);
 const subscription=useRef<{unsubscribe:()=>void}|null>(null);
 const retry=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const retryDelay=useRef(1500);
 const active=useRef(true);
 const connectionHint='Verbindung unterbrochen. Die App verbindet sich automatisch wieder.';
 const cancelRetry=()=>{clearTimeout(retry.current);retry.current=undefined;};
 const clear=()=>{
  if('SyncManager' in window)void backgroundSession(null).catch(()=>{});
  resetVisitPreparation();forgetRoute();recent.current=[];setEdits([]);setStorageHint('');epoch.current++;flight.current=null;owner.current=null;cancelRetry();
  setAuthenticated(false);setData(null);setMe(null);setSelected(null);setSavedRevisions({});setTab('day');setNotice('');setError('');
 };
 const refresh=():Promise<void>=>{
  if(localStorage.getItem(signedOutHere)){
   setAuthenticated(false);setReady(true);return Promise.resolve();
  }
  if(flight.current)return flight.current;
  let generation=epoch.current;
  const current=()=>active.current&&generation===epoch.current;
  const task=(async()=>{
   try {
    const client=await boundedRead(operationsClient());
    if(!current())return;
    if(!subscription.current){
     subscription.current=client.auth.onAuthStateChange((event,session)=>{
      if(!active.current)return;
      if(event==='SIGNED_OUT'){clear();setReady(true);return;}
      if(session && owner.current && owner.current!==session.user.id){
       clear();owner.current=session.user.id;setAuthenticated(true);
       // Start outside the SDK callback, after the auth lock has been released.
       retry.current=setTimeout(()=>{retry.current=undefined;void refresh();},0);
      }
     }).data.subscription;
    }
    const result=await boundedRead(client.auth.getSession());
    if(!current())return;
    if(result.error)throw result.error;
    const session=result.data.session;
    if(!session){clear();setReady(true);return;}
    if(owner.current && owner.current!==session.user.id){
     clear();generation=epoch.current;
    }
    owner.current=session.user.id;setAuthenticated(true);
    const identity:Me=await boundedRead(api('me'));
    if(!current())return;
    setMe(identity);
    if(!identity.canEditStatus){forgetRoute();resetVisitPreparation();}
    if(!canUseInstallerApp(identity.role)){forgetRoute();setData(null);setSelected(null);setError('');return;}
    const next=await boundedRead(api('operations/sync'),60000);
    if(!current())return;
    setMe(next.me);
    if(!canUseInstallerApp(next.me.role)){forgetRoute();resetVisitPreparation();setData(null);setSelected(null);setError('');return;}
    if('SyncManager' in window){
     const latest=await boundedRead(client.auth.getSession());
     if(!current())return;
     if(latest.error)throw latest.error;
     const grant=latest.data.session;
     if(!grant||grant.user.id!==session.user.id)return;
     await backgroundSession(next.me.canEditStatus?{owner:grant.user.id,accessToken:grant.access_token,expires:grant.expires_at??0}:null).catch(()=>{});
    }
    if(!current())return;
    if(next.me.canEditStatus){
     const day=berlinDay(),user=session.user.id;
     try{
      const membership=await client.from('ops_members').select('tenant_id').eq('user_id',user).single();
      if(membership.error)throw membership.error;
      const tenant=membership.data?.tenant_id;
      if(!current())return;
      if(!tenant)throw Error('Mandant konnte nicht bestätigt werden.');
      const jobs=dayJobs(next.data.records.filter(inOverview),day,'');
      for(const row of next.data.records as OperationRecord[])if(recent.current.includes(row.id)&&!jobs.some(r=>r.id===row.id))jobs.push(row);
      const {email,role,canEdit,canEditStatus,areas}=next.me;
      const previous=readRoute();
      const plans=Object.fromEntries(jobs.filter(r=>allowedArea(next.me,'projectFiles')&&previous?.tenant===tenant&&previous?.plans?.[r.id]).map(r=>[r.id,previous!.plans![r.id]]));
      const route={day,owner:user,tenant,me:{email,role,canEdit,canEditStatus,areas},records:jobs,plans,
       visits:jobs.map(r=>({id:r.id,project:r.project,address:[r.street+' '+r.number,r.postcode,r.city].filter(Boolean).join(' ')}))};
      rememberRoute(route);
      if('serviceWorker' in navigator)void navigator.serviceWorker.ready.then(()=>{
       if(current()&&readRoute()?.owner===user)setStorageHint('Tagesroute für den Offline-Einsatz gespeichert.');
      });
      else setStorageHint('Für den Offline-Neustart die installierbare Monteur-App öffnen.');
      void prepareVisitExtras(route);void flushVisits(route).catch(()=>{});
     }catch(error){
      if(!current())return;
      if(temporaryConnectionFailure(error)||accessTokenExpired(error))throw error;
      forgetRoute();setStorageHint('Tagesroute konnte auf diesem Gerät nicht gesichert werden.');
     }
     void flushPhotos().catch(()=>{});
    }else forgetRoute();
    setData(next.data);setError('');cancelRetry();retryDelay.current=1500;
    setSelected(old=>old&&next.data.records.some((r:OperationRecord)=>r.id===old.id)?old:null);
   }catch(e){
    if(!current())return;
    if(temporaryConnectionFailure(e)||accessTokenExpired(e)){
     setError(connectionHint);
     if(document.visibilityState==='visible' && !retry.current){
      retry.current=setTimeout(()=>{retry.current=undefined;if(active.current&&document.visibilityState==='visible')void refresh();},retryDelay.current);
      retryDelay.current=Math.min(retryDelay.current*2,15000);
     }
    } else {
     if(requiresLogin(e))clear();
     else {forgetRoute();setData(null);setSelected(null);}
     setError((e as Error).message||'Zugriff konnte nicht geprüft werden.');
     setReady(true);
    }
   }finally{if(current())setReady(true);}
  })().finally(()=>{if(flight.current===task)flight.current=null;});
  flight.current=task;return task;
 };
 useEffect(()=>{
  active.current=true;
  const check=()=>{if(document.visibilityState==='visible'&&navigator.onLine){cancelRetry();void flushPhotos().catch(()=>{});void refresh();}};
  const confirmed=()=>{setNotice('Eingabe vom Server bestätigt.');void Promise.resolve(flight.current).then(check);};
  window.addEventListener('fiber-visit-confirmed',confirmed);
  const suspend=()=>{epoch.current++;flight.current=null;cancelRetry();};
  const visibility=()=>{if(document.visibilityState==='hidden'){suspend();void schedulePhotos().catch(()=>{});}else check();};
  const offline=()=>{suspend();setError(connectionHint);};
  const storage=(event:StorageEvent)=>{
   if(event.key===signedOutHere){
    if(event.newValue){clear();setReady(true);}else check();
   }
   if(event.key==='fiber-installer-auth' && owner.current){
    let nextUser:string|undefined;
    try{const stored=localStorage.getItem('fiber-installer-auth');nextUser=stored?JSON.parse(stored)?.user?.id:undefined;}catch{/* Unreadable session needs a fresh identity check. */}
    if(nextUser!==owner.current){clear();setReady(true);if(nextUser)check();}
   }
  };
  const synced=(e:MessageEvent)=>{if(e.data?.type==='fiber-photo-wake')void flushPhotos().catch(()=>{});if(e.data?.type==='fiber-photo-refresh'){window.dispatchEvent(new Event('fiber-photo-change'));window.dispatchEvent(new Event('fiber-photo-synced'));}};
  navigator.serviceWorker?.addEventListener('message',synced);
  window.addEventListener('fiber-photo-synced',check);window.addEventListener('storage',storage);
  if(navigator.onLine)void refresh();else{setError(connectionHint);setReady(true);}
  const timer=setInterval(check,15000);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('online',check);
  window.addEventListener('focus',check);window.addEventListener('pageshow',check);window.addEventListener('pagehide',suspend);window.addEventListener('offline',offline);
  return()=>{
   window.removeEventListener('fiber-visit-confirmed',confirmed);active.current=false;epoch.current++;flight.current=null;cancelRetry();clearInterval(timer);
   subscription.current?.unsubscribe();subscription.current=null;
   navigator.serviceWorker?.removeEventListener('message',synced);window.removeEventListener('fiber-photo-synced',check);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',check);
   window.removeEventListener('focus',check);window.removeEventListener('pageshow',check);window.removeEventListener('pagehide',suspend);window.removeEventListener('offline',offline);
  };
 },[]);
 const logout=async()=>{
  localStorage.setItem(signedOutHere,'1');clear();setReady(true);setBusy(true);setPassword('');setEmail('');
  try{const result=await (await operationsClient()).auth.signOut({scope:'local'});if(result.error)throw result.error;}
  catch{
   if(localStorage.getItem(signedOutHere))localStorage.removeItem('fiber-installer-auth');
   setError('Auf diesem Gerät abgemeldet. Der Server konnte die Abmeldung noch nicht bestätigen.');}
  finally{setBusy(false);}
 };
 const login=async()=>{setBusy(true);setError('');try{const {error}=await (await operationsClient()).auth.signInWithPassword({email:installerLoginEmail(email),password});if(error)throw Error('Anmeldung fehlgeschlagen. Bitte Benutzername oder E-Mail und Passwort prüfen.');localStorage.removeItem(signedOutHere);setPassword('');await refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const offlineRoute=readRoute();
 const offlineMode=Boolean(offlineRoute?.me?.role==='installer'&&offlineRoute?.records&&(!navigator.onLine||error===connectionHint||(!onlineData&&!ready)));
 const me=offlineMode?(offlineRoute!.me??null):onlineMe;
 const data:OperationsData|null=offlineMode?{records:offlineRoute!.records!,detailsOnDemand:true,audits:[],source:{title:'Tagesroute',url:'',modifiedAt:'',importedAt:'',sha256:'',sheets:0,scope:''}}:onlineData;
 const scopeOwner=offlineRoute?.owner,scopeTenant=offlineRoute?.tenant;
 useEffect(()=>{
  let active=true;let generation=0;
  const load=()=>{const seq=++generation;const route=readRoute();if(!route){setEdits([]);return;}
   void listEdits(route).then(items=>{if(active&&seq===generation&&readRoute()?.owner===route.owner)setEdits(items);}).catch(()=>{if(active)setStorageHint('Lokaler Speicher ist nicht verfügbar.');});};
  load();window.addEventListener(visitChange,load);
  return ()=>{active=false;window.removeEventListener(visitChange,load);};
 },[scopeOwner,scopeTenant]);
 const ownEdits=edits.filter(e=>e.owner===scopeOwner&&e.tenant===scopeTenant);

 useEffect(()=>{if(tab==='documents'&&me&&!allowedArea(me,'projectFiles'))setTab('day');},[tab,me]);
 if(!data&&offlineRoute&&(!navigator.onLine||error===connectionHint))return <OfflineTour route={offlineRoute} logout={()=>void logout()}/>;
 if(!data)return <main className="installer-login"><Network size={40}/><h1>{t("FiberOffice ")}<span>{t("Connect")}</span></h1><p>{t("Deine Einsätze. Alles dabei.")}</p><InstallApp/>{error&&<p role="alert" className="error">{t(error)}</p>}{!ready?<p>{t("Verbindung wird geprüft …")}</p>:me&&!canUseInstallerApp(me.role)?<><p>{t("Diese App ist für Monteure. Bitte lass dir von der Administration die Rolle „Mitarbeiter – Monteur“ und die passenden Listen freigeben.")}</p><button onClick={()=>void logout()}>{t("Abmelden")}</button></>:authenticated!==false?<><p>{t("Die Verbindung ist unterbrochen. Bitte erneut versuchen; eine gespeicherte Anmeldung wird automatisch wiederhergestellt.")}</p><button onClick={()=>void logout()}>{t("Abmelden")}</button></>:<form onSubmit={e=>{e.preventDefault();void login();}}><label>{t("Benutzername oder E-Mail")}<input required type="text" autoCapitalize="none" spellCheck={false} autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{t("Passwort")}<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?t("Anmeldung läuft …"):t("Anmelden")}</button><small>{t("Nur mit einem von Nexentra angelegten Konto. Keine Selbstregistrierung. Passwort vergessen? Bitte die Administration kontaktieren.")}</small></form>}{ready&&error&&<button onClick={()=>void refresh()}>{t("Verbindung erneut prüfen")}</button>}<small>{t("Zum Abrufen und Speichern ist Internet erforderlich.")}</small></main>;
 const filesAllowed=!offlineMode&&allowedArea(me,'projectFiles');
 const records=data.records.filter(inOverview).map(r=>localRecord(r,ownEdits));
 const prepared=!!(selected&&offlineRoute?.records?.some(r=>r.id===selected.id)&&me?.role==='installer'&&me.canEditStatus);
 const openVisit=(record:OperationRecord)=>{
  if(!offlineMode&&me?.role==='installer'&&offlineRoute?.records&&me.canEditStatus&&!offlineRoute.records.some(r=>r.id===record.id)){
   recent.current=[record.id,...recent.current.filter(id=>id!==record.id)].slice(0,5);
   const expanded={...offlineRoute,records:[...offlineRoute.records,record],visits:[...offlineRoute.visits,{id:record.id,project:record.project,address:[record.street+' '+record.number,record.postcode,record.city].filter(Boolean).join(' ')}]};
   try{rememberRoute(expanded);void prepareVisitExtras(expanded);}catch{setStorageHint('Tagesroute konnte auf diesem Gerät nicht gesichert werden.');}
  }
  setSelected(record);
 };
 const persist=async(patch?:Record<string,unknown>,file?:File)=>{
  const route=readRoute();if(!selected||!route||!prepared)throw Error('Anmeldung oder Freigabe geändert.');
  if(ownEdits.some(e=>e.record===selected.id&&e.error&&e.patch)&&patch)throw Error('Bitte die ausstehende Eingabe zuerst prüfen.');
  await queueVisit(route,selected,patch,file);const pending=await listEdits(route);setEdits(pending);
 };

 return <div className="ops-shell installer-shell"><header className="installer-header"><div><strong>{t("FiberOffice Connect")}</strong><small>{me?.role==='admin'?t("Administration · Monteuransicht"):t("Monteur · Nexentra")}</small></div><button aria-label={t("Abmelden")} onClick={()=>void logout()}><LogOut size={20}/></button></header><main className="installer-main"><InstallApp/><div className="installer-title"><h1>{tab==='day'?t("Deine Einsätze"):tab==='documents'&&filesAllowed?t("Projektunterlagen"):t("Adressen suchen")}</h1><button aria-label={t("Aktualisieren")} onClick={()=>void refresh()}><RefreshCw size={20}/></button></div><p className="installer-hint">{me?.canEditStatus?t("Arbeitsschritte und Dokumentation freigegeben"):t("Leserechte · Statusänderungen nicht freigegeben")}</p>{offlineMode&&<p role="status">{t('Offline · zuletzt gespeicherte Tagesroute')} · {offlineRoute!.day}</p>}
 {storageHint&&!offlineMode&&<p className="installer-hint">{t(storageHint)}</p>}
 <VisitSyncStatus edits={ownEdits} records={data.records}/>
 {error&&!selected&&<p role="status" className="installer-hint">{t(error)}</p>}{notice&&<p role="status" className="success">{t(notice)}</p>}{tab==='day'?<StaffDay savedRevisions={savedRevisions} initialDate={offlineMode?offlineRoute?.day:undefined} compact records={records} open={openVisit} loadRecords={offlineMode?async ids=>records.filter(r=>ids.includes(r.id)):readReportRecords}/>:null}{tab==='documents'&&filesAllowed&&<InstallerDocuments projects={data.projects||[]}/>}<div hidden={tab!=='search'}><InstallerAddressSearch records={records} open={openVisit}/></div></main><nav className="installer-nav" aria-label={t("Monteur-Navigation")}><button aria-current={tab==='day'?'page':undefined} onClick={()=>setTab('day')}><CalendarDays/>{t("Termine")}</button><button aria-current={tab==='search'?'page':undefined} onClick={()=>setTab('search')}><Search/>{t("Adressen")}</button>{filesAllowed&&<button aria-current={tab==='documents'?'page':undefined} onClick={()=>setTab('documents')}><FolderOpen/>{t("Projektunterlagen")}</button>}</nav>{selected&&me&&<RecordDialog key={selected.id+':'+selected.version} updatedRecord={records.find(r=>r.id===selected.id)} loadUpdated={setSelected} connectionHint={error} installerView offlineMode={offlineMode} offlinePlans={offlineMode?offlineRoute?.plans?.[selected.id]:undefined}
 offlineFile={offlineRoute?file=>savedVisitPdf(offlineRoute,file):undefined}
 offlineSave={prepared?patch=>persist(patch):undefined} offlinePdf={prepared?file=>persist(undefined,file):undefined}
 record={selected} data={data} me={me} close={()=>setSelected(null)} saved={async local=>{setSavedRevisions(previous=>({...previous,[selected.id]:(previous[selected.id]??0)+1}));setSelected(null);if(local&&offlineRoute){setNotice('Auf diesem Gerät gesichert.');if(navigator.onLine)void flushVisits(offlineRoute).catch(()=>{});}
 else{await refresh();setNotice('Gespeichert. Der neue Stand ist im Portal verfügbar.');}}}/>}</div>;
}
