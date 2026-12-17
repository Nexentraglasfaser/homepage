import {InstallerCable} from './InstallerCable';
import {FaultFilter} from './FaultFilter';
import {faultReasons,faultTypes,type FaultType} from './fault-types';
import {useBerlinToday} from './use-berlin-today';
import {activeOn,resultDate} from './operations-model';
import {pipeValue,pipeColumn} from './installer-pipe';
import {matchingConnectionPlan} from './matching-connection-plan';
import {installerNote,installerAppointmentNotes} from './installer-notes';
import {readFindingReason} from './fault-finding';
import {LanguageSwitch,useInstallerText} from './installer-language';
import {allowedArea,areaLabels,type Area,type Areas} from './area-rights';
import {ProjectPicker} from './ProjectPicker';
import {PhotoArchive} from './PhotoArchive';
import {Documentation} from './Documentation';
import {PhotoCapture} from './PhotoCapture';
import {distributorLocation} from './distributor-location';
import {HouseRoute,CabinetRoute} from './JobRoutes';
import {saveBlob} from './save-blob';
import {SpliceAllocation} from './SpliceAllocation';
import {ConnectionDetails,hasPlanProject} from './ConnectionPlan';
import {AppointmentDays} from './AppointmentDays';
import {readReportRecords} from './operations-client';
import {StatusReportButton} from './StatusReportButton';
import {CableMeasurements} from './CableMeasurements';
import {cableFields,cableValues,cablePatch} from './cable-measurement';
import {requiresLogin,temporaryConnectionFailure,boundedRead,accessTokenExpired} from './session-recovery';
import {StaffDay} from './StaffDay';
const sourceField=(key:string)=>/^(?:source(?:s|_label)?|quelle[n]?|quellenangabe|herkunft|terminquelle|sheet|reiter|row|zeile)$/i.test(key);
const roleLabel=(role:string)=>({admin:'Nexentra · Administration',gu:'Generalunternehmer',viewer:'Projektleser',nu:'Nachunternehmer',planner:'Mitarbeiter – Terminplanung',installer:'Mitarbeiter – Monteur'}[role]||role);
import {ManageWorkspaceUser} from './ManageWorkspaceUser';
import {CreateWorkspaceUser} from './CreateWorkspaceUser';
import {ProjectFiles} from './ProjectFiles';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Building2,Network,Search,Download,Upload,Clock3,Wrench,HelpCircle,CircleX,ShieldCheck,ArrowUpRight,SlidersHorizontal,CheckCircle2,AlertTriangle,CalendarDays,X,RefreshCw,FileText,LockKeyhole,Users} from 'lucide-react';
import {classify,isScheduled,operationStatuses,appointmentDate,needsFollowup,recordNote,type OperationRecord,type OperationsData,type OperationStatus} from './operations-model';
import {appointmentTimes,appointmentTimeLabel,appointmentNotes,plannedAppointment,compareAppointments,localDateOffset} from './operations-appointments';
import {exportOperations} from './operations-export';
import './operations.css';
import {matchesOperationSearch,operationSearchScore} from './operations-search';
import {statusAfterSteps,workResultNote,removeAppointment} from './operations-workflow';
import {inOverview,overviewStatus,overviewStatuses,overviewSummary} from './operations-overview';
import {OperationsCreateDialog} from './OperationsCreateDialog';
export type Me={areas?:Areas;email:string;role:'admin'|'gu'|'nu'|'planner'|'installer'|'viewer';canEdit:boolean;canEditStatus:boolean;members?:{areas?:Areas;displayName?:string;email:string;role:string;disabled?:boolean;canEditStatus:boolean;projectIds?:string[]}[]};
import {operationApi as api,operationsClient,isLocal,readPrivateFile,readRecordTrail} from './operations-client';
const post=(path:string,value:unknown)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
import {readNavigation,saveNavigation,navigationKey} from './dashboard-navigation';
export function OperationsApp(){
 const [libraryId,setLibraryId]=useState('');
 const [globalQuery,setGlobalQuery]=useState('');
 const today=useBerlinToday();
 const [fault,setFault]=useState<FaultType|''>('');
 const [scheduledOnly,setScheduledOnly]=useState(false);
 const [createMode,setCreateMode]=useState<'project'|'address'|'import'|null>(null);
 const [login,setLogin]=useState(false),[loginEmail,setLoginEmail]=useState(''),[loginPassword,setLoginPassword]=useState('');
 const [data,setData]=useState<OperationsData|null>(null),[me,setMe]=useState<Me>({email:'',role:'gu',canEdit:false,canEditStatus:false}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[project,setProject]=useState(''),[status,setStatus]=useState(''),[nvt,setNvt]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[review,setReview]=useState(false),[page,setPage]=useState(0),[pageSize,setPageSize]=useState(100),[view,setView]=useState<'overview'|'customers'|'appointments'|'faults'|'completed'|'files'|'documentation'|'staff'>('overview'),[selected,setSelected]=useState<OperationRecord|null>(null),[settings,setSettings]=useState(false),[toast,setToast]=useState('');
 useLayoutEffect(()=>{window.scrollTo({top:0,left:0,behavior:'instant'});},[view,settings]);
 const refreshFlight=useRef<Promise<void>|null>(null);
 const authGeneration=useRef(0);
 const loadRefresh=async()=>{
  const generation=authGeneration.current;
  try{
   const {data:d,me:m}=await boundedRead(api('operations/sync'),60000);
   if(generation!==authGeneration.current)return;
   setData(d);setMe(m);setLogin(false);setError('');
   setSelected(old=>old&&d.records.some((r:OperationRecord)=>r.id===old.id)?old:null);
  }catch(e){
   if(generation!==authGeneration.current)return;
   if(temporaryConnectionFailure(e)||accessTokenExpired(e)){
    setError('Verbindung wird wiederhergestellt. Bitte kurz warten.');return;
   }
   setData(null);setSelected(null);setCreateMode(null);setSettings(false);setLogin(requiresLogin(e));throw e;
  }
 };
 const refresh=()=>{
  if(refreshFlight.current)return refreshFlight.current;
  const task=loadRefresh().finally(()=>{if(refreshFlight.current===task)refreshFlight.current=null;});
  refreshFlight.current=task;return task;
 };
 useEffect(()=>{let alive=true;const init=async()=>{try{if(isLocal() && location.hash.length>20){const token=location.hash.slice(1);history.replaceState(null,'',location.pathname+location.search);await post('session',{token});}if(alive)await refresh();}catch(e){if(alive)setError((e as Error).message);}};void init();const check=()=>{if(document.visibilityState==='visible')void refresh().catch(e=>setError(e.message));};const timer=setInterval(check,15000);window.addEventListener('online',check);window.addEventListener('focus',check);window.addEventListener('pageshow',check);document.addEventListener('visibilitychange',check);return()=>{window.removeEventListener('online',check);window.removeEventListener('focus',check);window.removeEventListener('pageshow',check);alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',check);};},[]);
 const photosAllowed=allowedArea(me,'photos',isLocal()),docsAllowed=allowedArea(me,'documents',isLocal()),filesAllowed=allowedArea(me,'projectFiles',isLocal());
 useEffect(()=>{if((view==='files'&&!filesAllowed)||(view==='documentation'&&!docsAllowed&&!photosAllowed))setView('overview');},[view,filesAllowed,docsAllowed,photosAllowed]);
 const records=data?.records||[];
 const scopedRecords=useMemo(()=>records.filter(inOverview),[records]);
 const projects=data?.projects||[];
 const libraryProject=projects.find(p=>p.id===libraryId);
 const projectNames=[...new Set([...projects.map(p=>p.name),...records.map(r=>r.project)])];
 const actor=data&&me.email?navigationKey(me.email.toLowerCase(),me.role):'';
 const [restored,setRestored]=useState('');
 useLayoutEffect(()=>{
  if(!actor){setRestored('');return;}
  if(restored===actor)return;
  const saved=readNavigation(actor);
  const initial=me.role==='installer'?'staff':me.role==='planner'?'appointments':'overview';
  const views=['overview','customers','appointments','faults','completed',...(filesAllowed?['files']:[]),...(docsAllowed||photosAllowed?['documentation']:[]),...(['installer','planner'].includes(me.role)?['staff']:[])];
  const next=typeof saved.view==='string'&&views.includes(saved.view)?saved.view as typeof view:initial;
  setView(next);setSettings(me.role==='admin'&&saved.settings===true);
  setLibraryId(projects.find(p=>p.id===saved.libraryId)?.id??'');
  setProject(projectNames.find(p=>p===saved.project)??'');
  setScheduledOnly(typeof saved.scheduledOnly==='boolean'?saved.scheduledOnly:next==='appointments');
  setFault(faultTypes.find(f=>f===saved.fault)??'');
  setStatus(overviewStatuses.find(s=>s===saved.status)??'');
  setNvt(records.some(r=>r.nvt===saved.nvt)?String(saved.nvt):'');
  const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';
  setFrom(date(saved.from));setTo(date(saved.to));setReview(saved.review===true);
  setQuery('');setGlobalQuery('');setRestored(actor);
 },[actor,restored,data,filesAllowed,docsAllowed,photosAllowed]);
 useEffect(()=>{
  if(!actor||restored!==actor)return;
  saveNavigation(actor,{view,settings,libraryId,project,status,fault,nvt,from,to,review,scheduledOnly});
 },[actor,restored,view,settings,libraryId,project,status,fault,nvt,from,to,review,scheduledOnly]);
 useEffect(()=>{
  if(!data||actor!==restored)return;
  if(libraryId&&!libraryProject)setLibraryId('');
  if(project&&!projectNames.includes(project))setProject('');
 },[data,restored,actor,libraryId,project]);
 const selectedProject=projects.find(p=>p.name===project);
 const canCreate=me.role==='admin'||me.role==='gu';
 const candidates=useMemo(()=>scopedRecords.filter(r=>(!project||r.project===project)&&(!status||overviewStatus(r)===status)&&(!scheduledOnly||activeOn(r,today))&&(!nvt||r.nvt===nvt)&&matchesOperationSearch(r,query)&&(!from||appointmentDate(r)>=from)&&(!to||!!appointmentDate(r)&&appointmentDate(r)<=to)&&(!review||r.conflicts.length>0||needsFollowup(r)||['Klärung','Altbestand prüfen','Rückmeldung offen'].includes(classify(r).status))).sort((a,b)=>scheduledOnly?compareAppointments(a,b):operationSearchScore(b,query)-operationSearchScore(a,query)||a.project.localeCompare(b.project,'de')||a.street.localeCompare(b.street,'de')||a.number.localeCompare(b.number,'de',{numeric:true})),[scopedRecords,project,status,nvt,query,from,to,review,scheduledOnly,today]);
 const rows=status==='Fehlerstelle'&&fault?candidates.filter(r=>faultReasons(r).includes(fault)):candidates;
 useEffect(()=>setPage(0),[query,project,status,nvt,from,to,review,pageSize,scheduledOnly,fault,today]);
 const statusSummary=useMemo(()=>overviewSummary(scopedRecords.filter(r=>!project||r.project===project)),[scopedRecords,project,today]);
 const counts=statusSummary.counts;
 useEffect(()=>{
  if(isLocal())return;
  let unsubscribe:(()=>void)|undefined,disposed=false,previous:string|undefined;
  void operationsClient().then(c=>{
   if(disposed)return;
   const sub=c.auth.onAuthStateChange((event,session)=>{
    const next=session?.user.id;
    if(event==='SIGNED_OUT'||(previous&&previous!==next)){
     authGeneration.current++;refreshFlight.current=null;
     setData(null);setCreateMode(null);setSelected(null);setSettings(false);setLogin(!next);setLoginPassword('');
     if(next)setTimeout(()=>{if(!disposed)void refresh().catch(e=>setError(e.message));},0);
    }
    previous=next;
   });
   unsubscribe=()=>sub.data.subscription.unsubscribe();
  }).catch(()=>{});
  return()=>{disposed=true;unsubscribe?.();};
 },[]);
 const resetFilters=()=>{setFault('');setScheduledOnly(false);setQuery('');setStatus('');setNvt('');setFrom('');setTo('');setReview(false);setPage(0);};
 const openCustomers=(p:string)=>{resetFilters();setProject(p);setSettings(false);setView('customers');};
 const pageCount=Math.max(1,Math.ceil(rows.length/pageSize));
 const safePage=Math.min(page,pageCount-1);
 const perform=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const download=(format:'xlsx'|'pdf',faults=false)=>void perform(async()=>{if(data){const ids=new Set(rows.map(r=>r.id));const fresh:OperationsData=format==='pdf'?{...data,records:await readReportRecords([...ids])}:await api('operations');if(format==='xlsx')setData(fresh);const allowed=fresh.records.filter(r=>ids.has(r.id)&&(!scheduledOnly||isScheduled(r))&&(!faults||classify(r).status==='Fehlerstelle')&&(status!=='Fehlerstelle'||(classify(r).status==='Fehlerstelle'&&(!fault||faultReasons(r).includes(fault)))));if(!allowed.length)throw Error('Keine freigegebenen Adressen für diesen Export.');await exportOperations(allowed,fresh,format,faults,scheduledOnly&&!faults);}});
 if(!data)return <div className="ops-login"><Network size={44}/><h1>FiberOffice <span>Connect</span></h1><p>Der geschützte Projektbereich von Nexentra.</p>{error&&<p role="alert">{error}</p>}{login?<form className="ops-login-form" onSubmit={e=>{e.preventDefault();void perform(async()=>{const c=await operationsClient();const result=await c.auth.signInWithPassword({email:loginEmail,password:loginPassword});if(result.error)throw Error('Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen.');setLoginPassword('');setMe(await api('me'));await refresh();setLogin(false);});}}><label>E-Mail<input disabled={busy} type="email" autoComplete="username" required value={loginEmail} onChange={e=>setLoginEmail(e.target.value)}/></label><label>Passwort<input disabled={busy} type="password" autoComplete="current-password" required value={loginPassword} onChange={e=>setLoginPassword(e.target.value)}/></label><button className="primary" disabled={busy}>Anmelden</button><small>Zugang nur für freigegebene Projektpartner.</small></form>:<><p>{error?'Die Verbindung ist unterbrochen. Deine gespeicherte Anmeldung bleibt erhalten.':'Arbeitsbereich wird vorbereitet …'}</p>{error&&<button onClick={()=>void refresh().catch(e=>setError(e.message))}>Erneut laden</button>}</>}</div>;
 return <div className="ops-shell"><aside className="ops-sidebar"><a className="ops-brand" href={import.meta.env.BASE_URL}><Network/><span>FiberOffice<small>CONNECT · NEXENTRA</small></span></a><div className="ops-workspace"><ShieldCheck size={19}/><div>Projekt-Arbeitsbereich<small>{roleLabel(me.role)}</small></div></div><small className="ops-caption">ARBEITSBEREICH</small>{(me.role==='installer'||me.role==='planner')&&<button className={view==='staff'?'active':''} onClick={()=>{setSettings(false);setView('staff');}}><CalendarDays/>Tageseinsätze</button>}<button className={view==='overview'&&!settings?'active':''} onClick={()=>{resetFilters();setProject('');setSettings(false);setView('overview');}}><Building2/>Gesamtübersicht</button><button className={view==='customers'&&!settings?'active':''} onClick={()=>openCustomers('')}><Users/>Alle Kunden <b>{scopedRecords.length}</b></button><button className={view==='faults'&&!settings?'active':''} onClick={()=>{resetFilters();setView('faults');setStatus('Fehlerstelle');setSettings(false);}}><AlertTriangle/>Fehlerstellen <b>{counts.Fehlerstelle}</b></button><button className={view==='appointments'&&!settings?'active':''} onClick={()=>{resetFilters();setView('appointments');setScheduledOnly(true);setSettings(false);}}><CalendarDays/>Termine</button><button className={view==='completed'&&!settings?'active':''} onClick={()=>{resetFilters();setView('completed');setStatus('Fertiggestellt');setSettings(false);}}><CheckCircle2/>Fertiggestellt</button>{(docsAllowed||photosAllowed)&&<button className={view==='documentation'&&!settings?'active':''} onClick={()=>{setSettings(false);setView('documentation');}}><Upload/>Dokumentation und Fotos</button>}{filesAllowed&&<button className={view==='files'&&!settings?'active':''} onClick={()=>{resetFilters();setSettings(false);setLibraryId(current=>current||selectedProject?.id||'');setView('files');}}><Upload/>Projektdateien</button>}{me.role==='admin'&&<button className={settings?'active':''} onClick={()=>setSettings(true)}><Users/>Zugänge & Rechte</button>}<div className="ops-sidebar-foot"><LockKeyhole size={20}/><strong>Geschützter Testbetrieb</strong><p>Persönliche Zugänge. Änderungen mit Bearbeiter und Zeitstempel.</p><small>{me.email}</small><button onClick={()=>void perform(async()=>{if(isLocal())await post('logout',{});else await (await operationsClient()).auth.signOut({scope:'local'});setData(null);setCreateMode(null);setSelected(null);setSettings(false);setQuery('');setProject('');setStatus('');setLoginEmail('');setLogin(true);})}>Abmelden</button></div></aside><main className="ops-main"><header className="ops-topbar"><span>NEXENTRA <span className="muted">/ {me.role==='admin'?'Administration':'Projektportal'}</span></span><span className="sync"><i/> Änderungsprüfung alle 15 Sekunden <button aria-label="Aktualisieren" onClick={()=>void perform(refresh)}><RefreshCw size={15}/></button></span></header><div className="ops-content"><div className="ops-heading"><div><h1>{settings?'Zugänge & Rechte':view==='staff'?'Tageseinsätze':view==='documentation'?'Dokumentation und Fotos':view==='files'?'Projektdateien':view==='overview'?'Gesamtübersicht':view==='appointments'?'Termine':view==='faults'?'Fehlerstellen':view==='completed'?'Fertiggestellt':'Alle Kunden'}</h1></div><span className="ops-access"><ShieldCheck size={17}/>{me.canEditStatus?'Statusbearbeitung freigegeben':'Ausbaustatus schreibgeschützt'}</span></div>
 <form className="ops-global-search" role="search" aria-label="Projektübergreifende Suche" onSubmit={e=>{e.preventDefault();resetFilters();setProject('');setQuery(globalQuery.trim());setSettings(false);setView('customers');}}><label><Search size={20}/><input type="search" aria-label="Alle Projekte durchsuchen" placeholder="Adresse, Name, ID …" value={globalQuery} onChange={e=>setGlobalQuery(e.target.value)}/></label><button className="primary" type="submit">Suchen</button></form>
 {error&&<div role="alert" className="error">{error}<button aria-label="Meldung schließen" onClick={()=>setError('')}><X size={15}/></button></div>}{toast&&<div role="status" className="success">{toast}</div>}
 {settings&&me.role==='admin'?<section className="panel ops-settings"><CreateWorkspaceUser projects={projects} saved={refresh}/><h2>Listen je Benutzer freigeben</h2><p>Wähle für jeden Zugang die sichtbaren Projektlisten. Die Auswahl gilt auch für Suche, Exporte, Dokumente und Änderungsverlauf. Neue Listen sind zunächst nur für dich sichtbar.</p>{me.members?.map(m=><div className="ops-member" key={m.email}><div><strong>{m.displayName||m.email}</strong>{m.displayName&&<small>{m.email}</small>}{m.role==='installer'&&m.email==='monteur@nexentra.de'&&<small>Gemeinsamer Monteur-Login: nexentra</small>}<small>{roleLabel(m.role)}</small></div>{m.role!=='admin'&&<div className="ops-member-access">{!isLocal()&&<fieldset disabled={busy}><legend>Bereichsrechte</legend>{(Object.keys(areaLabels) as Area[]).map(area=><label key={area}><input type="checkbox" checked={Boolean(m.areas?.[area])} onChange={e=>{const checked=e.target.checked;void perform(async()=>{const c=await operationsClient(),r=await c.rpc('ops_set_area',{p_email:m.email,p_area:area,p_allowed:checked});if(r.error)throw r.error;await refresh();});}}/>{areaLabels[area]}</label>)}</fieldset>}<fieldset disabled={busy}><legend>Rolle & sichtbare Listen</legend><label>Benutzerrolle<select value={m.role} onChange={e=>{const role=e.target.value;void perform(async()=>{await post('users/role',{email:m.email,role});await refresh();setToast('Rolle gespeichert. Statusbearbeitung bitte bei Bedarf neu freigeben.');});}}>{['gu','nu','planner','installer','viewer'].map(role=><option value={role} key={role}>{roleLabel(role)}</option>)}</select></label>{projects.map(p=><label key={p.id}><input type="checkbox" aria-label={`${p.name} für ${m.email}`} checked={(m.projectIds||[]).includes(p.id)} onChange={e=>{const ids=e.target.checked?[...(m.projectIds||[]),p.id]:(m.projectIds||[]).filter(id=>id!==p.id);void perform(async()=>{await post('project-permissions',{email:m.email,projectIds:ids});await refresh();setToast('Listenfreigabe gespeichert und protokolliert.');});}}/>{p.name}</label>)}{!m.projectIds?.length&&<small>Keine Liste freigegeben.</small>}</fieldset><label><input type="checkbox" checked={m.role!=='planner'&&m.canEditStatus} disabled={busy||m.role==='planner'||m.role==='viewer'} onChange={e=>void perform(async()=>{await post('permissions',{email:m.email,canEditStatus:e.target.checked});setMe(await api('me'));setToast('Berechtigung gespeichert und protokolliert.');})}/> Ausbaustatus bearbeiten</label><ManageWorkspaceUser installer={m.role==='installer'} displayName={m.displayName||''} email={m.email} disabled={!!m.disabled} saved={refresh}/></div>}</div>)}<small>Neue Projekte benötigen deine Listenfreigabe. Statusbearbeitung wird separat freigegeben; neue GU-Zugänge sind standardmäßig schreibgeschützt.</small></section>:<>
 {canCreate&&view!=='files'&&view!=='documentation'&&<div className="ops-create-actions">{view==='overview'&&<button className="primary" onClick={()=>setCreateMode('project')}>+ Projekt hinzufügen</button>}<button onClick={()=>setCreateMode('address')}>+ Adresse hinzufügen</button><button onClick={()=>setCreateMode('import')}><Upload size={16}/> Excel / CSV importieren</button></div>}
 {view==='staff'&&<StaffDay key={actor} storageKey={navigationKey(actor,'staff-day')} records={scopedRecords} open={setSelected} loadRecords={readReportRecords}/>}
 {view==='overview'&&<>{me.role==='admin'&&<AppointmentDays projects={projects}/>}
 <section className="ops-projects"><button className={!project?'selected':''} onClick={()=>{setProject('');setNvt('');setPage(0);}}><span>Alle Projekte</span><strong>{scopedRecords.length}</strong><small>Adressen</small></button>{projectNames.map(p=><button className={project===p?'selected':''} key={p} onClick={()=>{setProject(p);setNvt('');setPage(0);}}><span>{p}<ArrowUpRight size={15}/></span><strong>{scopedRecords.filter(r=>r.project===p).length}</strong><small>Adressen</small></button>)}</section>
 {selectedProject&&<section className="ops-project-info"><strong>{selectedProject.name}</strong><span>{selectedProject.city}</span>{selectedProject.client&&<span>Auftraggeber: {selectedProject.client}</span>}{selectedProject.code&&<span>Projektnummer: {selectedProject.code}</span>}{selectedProject.note&&<p>{selectedProject.note}</p>}</section>}
 {data&&<><div className="ops-status-heading"><div><strong>Statusübersicht · {project||'Alle Projekte'} · {'Gesamt'}</strong></div><button onClick={()=>{resetFilters();setScheduledOnly(true);setView('appointments');}}><CalendarDays size={16}/> Terminiert · {statusSummary.scheduled}</button><span className={statusSummary.balanced?'ops-total-ok':'error'}>{statusSummary.balanced?<CheckCircle2 size={16}/>:<AlertTriangle size={16}/>} {statusSummary.total} Adressen gesamt</span></div>
 <section className="ops-metrics" aria-label="Vollständige Statusverteilung">{[['Fertiggestellt',CheckCircle2],['Fehlerstelle',AlertTriangle],['Offen',Clock3],['Storniert',CircleX],['Klärungsbedarf',HelpCircle]].map(([s,I])=>{const Icon=I as typeof Building2,key=s as keyof typeof counts;return <button className={status===key&&!scheduledOnly?'selected':''} aria-pressed={status===key&&!scheduledOnly} key={key} onClick={()=>{const active=status===key&&!scheduledOnly;resetFilters();setStatus(active?'':key);setView('customers');}}><Icon/><div><small>{key}</small><strong>{counts[key]}</strong></div></button>;})}</section>
 <button onClick={()=>openCustomers(project)}>Kundenliste öffnen · {statusSummary.total} Adressen <ArrowUpRight size={16}/></button></>}</>}
 {(view==='files'||view==='documentation')&&<ProjectPicker projects={projects} id={libraryProject?.id||''} onChange={setLibraryId}/>}
 {view==='documentation'&&(photosAllowed||docsAllowed)&&<>{libraryProject&&<Documentation key={[me.email,libraryProject.id,libraryProject.name,photosAllowed,docsAllowed].join('|')} storageKey={navigationKey(actor,libraryProject.id)} records={records} project={libraryProject.name} allowPhotos={photosAllowed} allowDocs={docsAllowed}/>}{me.role==='admin'&&<PhotoArchive key={me.email}/>}</>}
 {view==='files'&&filesAllowed&&libraryProject&&<ProjectFiles key={me.email+libraryProject.id} project={libraryProject} projects={projects} canRelease={me.role==='admin'&&!isLocal()} canUpload={canCreate}/>}
 {view!=='overview'&&view!=='files'&&view!=='documentation'&&view!=='staff'&&<>
 <div className="ops-list-project"><label>Projekt<select aria-label="Projekt auswählen" value={project} onChange={e=>{setProject(e.target.value);setNvt('');setPage(0);}}><option value="">Alle Projekte</option>{projectNames.map(p=><option key={p}>{p}</option>)}</select></label><span>{scopedRecords.length} Kunden gesamt · {rows.length} in dieser Auswahl</span></div>
 {scheduledOnly&&<div className="ops-appointment-hint"><CalendarDays size={18}/><span>Terminliste · {statusSummary.scheduled} aktive Einsätze ab heute. Frühere Einsätze bleiben im Verlauf erhalten.</span><button onClick={()=>{setScheduledOnly(false);setView('customers');}}>Alle Kunden anzeigen</button></div>}
 <section className="panel ops-list"><div className="ops-list-title"><div><h2>{scheduledOnly?'Terminliste':status==='Fehlerstelle'?'Fehlerstellen':'Kundenliste'} <span className="pill">{rows.length}</span></h2><small>{status==='Terminiert'?'Inklusive eingeplanter G-Box-Einsätze. Zugangshinweise bleiben maßgeblich. ':''}Exportiert wird die gesamte gefilterte Auswahl, nicht nur diese Seite.</small></div><div className="ops-export"><button disabled={busy||!rows.length} onClick={()=>download('xlsx')}><Download size={15}/> Excel</button><button disabled={busy||!rows.length} onClick={()=>download('pdf')}>PDF</button><button disabled={busy||!rows.some(r=>classify(r).status==='Fehlerstelle')} onClick={()=>download('xlsx',true)}>Fehlerstellen Excel</button><button disabled={busy||!rows.some(r=>classify(r).status==='Fehlerstelle')} onClick={()=>download('pdf',true)}>Fehlerstellen PDF</button></div></div>
 {scheduledOnly&&<div className="ops-day-filter"><label>Termine am<input aria-label="Termine am" type="date" value={from===to?from:''} onChange={e=>{setFrom(e.target.value);setTo(e.target.value);}}/></label>{[['Heute',0],['Morgen',1]].map(([label,days])=><button key={label} onClick={()=>{const d=localDateOffset(Number(days));setFrom(d);setTo(d);}}>{label}</button>)}<button onClick={()=>{setFrom('');setTo('');}}>Alle Tage</button>{me.canEdit&&<button onClick={()=>{setScheduledOnly(false);setView('customers');setFrom('');setTo('');setToast('Adresse auswählen und in den Details Datum und Uhrzeit eintragen.');}}>+ Termin anlegen</button>}</div>}<div className="ops-filters"><label className="ops-search"><Search size={17}/><input placeholder="Adresse, Kunde, ID, Telefon oder Bemerkung suchen …" aria-label="Adressen durchsuchen" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Status filtern" value={status} onChange={e=>{setStatus(e.target.value);setFault('');}}><option value="">Alle Status</option>{overviewStatuses.map(s=><option key={s}>{s}</option>)}</select><details className="ops-more-filters"><summary>Weitere Filter</summary><div><select aria-label="NVT filtern" value={nvt} onChange={e=>setNvt(e.target.value)}><option value="">Alle NVT / GVS</option>{[...new Set(records.filter(r=>!project||r.project===project).map(r=>r.nvt).filter(Boolean))].sort().map(n=><option key={n}>{n}</option>)}</select><label>Termin von<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>bis<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label><input type="checkbox" checked={review} onChange={e=>setReview(e.target.checked)}/> Klärbedarf / Ergebnis offen</label></div></details><button onClick={resetFilters}>Zurücksetzen</button></div>
  {status==='Fehlerstelle'&&<FaultFilter rows={candidates} value={fault} change={setFault}/>}
 <div className="ops-list-summary"><span>{rows.length} von {scopedRecords.filter(r=>!project||r.project===project).length} Kundenadressen{(status||query||nvt||from||to||review)?' · Filter aktiv':''}</span><label>Anzeige<select aria-label="Adressen pro Seite" value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}><option value={40}>40 pro Seite</option><option value={100}>100 pro Seite</option><option value={100000}>Alle anzeigen</option></select></label></div><div className="ops-table-wrap"><table><thead><tr><th>Adresse / Projekt</th><th>Kunde / Kontakt</th><th>Aktueller Status</th><th>Termin</th><th>NVT / GVS</th><th>Bemerkung</th><th/></tr></thead><tbody>{rows.slice(safePage*pageSize,(safePage+1)*pageSize).map(r=><tr key={r.id}><td><button className="ops-address" onClick={()=>setSelected(r)}>{r.street} {r.number}</button><small>{r.project} · {r.reference||'Anschluss-ID offen'}</small></td><td>{r.customer||'Nicht hinterlegt'}<small>{r.phone}</small><small>{r.email}</small></td><td><StatusBadge status={overviewStatus(r)}/>{resultDate(r)&&<small>Gemeldet am {resultDate(r).split('-').reverse().join('.')}</small>}{faultReasons(r).map(f=><small key={f}>{f}</small>)}{r.conflicts.length>0&&<small className="ops-warning">Quellabweichungen prüfen</small>}</td><td>{isScheduled(r)?<strong>Aktiver Termin</strong>:appointmentDate(r)?<small>Frühere Planung</small>:null}{appointmentDate(r)?new Date(appointmentDate(r)+'T12:00').toLocaleDateString('de-DE'):'—'}{appointmentDate(r)&&<strong className="ops-appointment-time">{appointmentTimeLabel(r)}</strong>}{isScheduled(r)&&<small>{r.overrides.appointment??r.appointment}</small>}{needsFollowup(r)&&<small className="ops-warning">Termin vergangen · Ergebnis offen</small>}</td><td>{r.nvt||'—'}</td><td><span className="ops-note-preview">{recordNote(r)||'Keine Bemerkung'}</span></td><td><button aria-label={`Details ${r.street} ${r.number}`} onClick={()=>setSelected(r)}>{scheduledOnly&&me.canEditStatus?'Bearbeiten':<ArrowUpRight size={16}/>}</button></td></tr>)}</tbody></table>{!rows.length&&<div className="empty"><p>Keine Adressen für diese Filter.</p><button onClick={resetFilters}>Alle Kunden dieses Projekts anzeigen</button></div>}</div><footer className="ops-pagination"><span>{rows.length?`${safePage*pageSize+1}–${Math.min((safePage+1)*pageSize,rows.length)}`:'0'} von {rows.length} Adressen</span><div><button disabled={safePage===0} onClick={()=>setPage(safePage-1)}>Zurück</button><button disabled={(safePage+1)*pageSize>=rows.length} onClick={()=>setPage(safePage+1)}>Weiter</button></div></footer></section></>}</>}
 <footer className="ops-footer"><span>FiberOffice Connect · Nexentra</span><span>Änderungen werden protokolliert</span></footer></div></main>
 {createMode&&canCreate&&<OperationsCreateDialog mode={createMode} isAdmin={me.role==='admin'} projects={projects} records={records} initialProject={project} close={()=>setCreateMode(null)} saved={async p=>{await refresh();openCustomers(p);}}/>}
 {selected&&<RecordDialog record={selected} data={data} me={me} close={()=>setSelected(null)} saved={async()=>{await refresh();setSelected(null);setToast('Änderung gespeichert. Alle berechtigten Zugänge sehen den neuen Stand.');}}/>}</div>;
}
function StatusBadge({status}:{status:string}){const t=useInstallerText();return <span className={'ops-status '+(status==='Fertiggestellt'?'done':status==='Fehlerstelle'?'fault':status==='Terminiert'?'scheduled':'')}>{t(status)}</span>;}
export function RecordDialog({record:r,data,me,close,saved,installerView=false,updatedRecord,loadUpdated,connectionHint,offlineSave,offlinePdf,offlinePlans,offlineMode=false,offlineFile}:{offlineFile?:(id:string)=>Promise<Blob>;offlineMode?:boolean;offlinePlans?:import("./SpliceAllocation").Row[];offlineSave?:(patch:Record<string,unknown>)=>Promise<void>;offlinePdf?:(file:File)=>Promise<void>;connectionHint?:string;updatedRecord?:OperationRecord;loadUpdated?:(record:OperationRecord)=>void;installerView?:boolean;record:OperationRecord;data:OperationsData;me:Me;close:()=>void;saved:(local?:boolean)=>Promise<void>}){
 const t=useInstallerText();
 const [trail,setTrail]=useState<{history:OperationRecord['history'];audits:OperationsData['audits']}|null>(null);
 const [trailError,setTrailError]=useState('');
 const trailBusy=useRef(false);
 const loadTrail=async()=>{
  if(offlineMode){setTrailError('Der vollständige Verlauf ist bei Empfang verfügbar.');return;}
  if(!data.detailsOnDemand||trailBusy.current)return;
  trailBusy.current=true;setTrailError('');
  try{setTrail(await readRecordTrail(r.id));}
  catch(e){setTrail(null);setTrailError((e as Error).message);}
  finally{trailBusy.current=false;}
 };
 const openTrail=(event:React.SyntheticEvent<HTMLDetailsElement>)=>{if(event.currentTarget.open)void loadTrail();};
 const historyRows=data.detailsOnDemand?trail?.history??[]:r.history;
 const auditRows=data.detailsOnDemand?trail?.audits??[]:data.audits.filter(a=>a.recordId===r.id);
 const trailNotice=data.detailsOnDemand&&!trail?<p role="status">{t(trailError)||t("Verlauf wird geladen …")} {trailError&&<button type="button" onClick={()=>void loadTrail()}>{t("Erneut versuchen")}</button>}</p>:null;

 const [resultNote,setResultNote]=useState(''),[resultChanged,setResultChanged]=useState(false);
 const resultInput=useRef<HTMLInputElement>(null),saveError=useRef<HTMLDivElement>(null);
 const ref=useRef<HTMLDialogElement>(null),[note,setNote]=useState(recordNote(r)),[status,setStatus]=useState<OperationStatus>(classify(r).status),[appointment,setAppointment]=useState(()=>(installerView?installerAppointmentNotes:appointmentNotes)(r.overrides.appointment??r.appointment)),[start,setStart]=useState(appointmentTimes(r).start),[end,setEnd]=useState(appointmentTimes(r).end),[scheduleChanged,setScheduleChanged]=useState(false),[date,setDate]=useState(appointmentDate(r)),[steps,setSteps]=useState(r.overrides.steps||[false,false,false,false,false]),[assignee,setAssignee]=useState(r.overrides.assignee||''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [reasons,setReasons]=useState(()=>({
  Fehlerstelle:status==='Fehlerstelle'?readFindingReason(note,status):'',
  Klärung:status==='Klärung'?readFindingReason(note,status):''
 }));
 const reasonInput=useRef<HTMLTextAreaElement>(null);
 const findingStatus=installerView&&(status==='Fehlerstelle'||status==='Klärung')?status:null;
 const activeRemark=findingStatus?reasons[findingStatus]:resultNote;
 const currentResultNote=()=>resultChanged?workResultNote(status,steps,activeRemark,note):note;
 const contactFields = [['customer','Kunde / Ansprechpartner'],['phone','Telefon'],['phone2','Weiterer Kontakt'],['email','E-Mail']] as const;
 const [contacts,setContacts]=useState({customer:r.customer??'',phone:r.phone??'',phone2:r.phone2??'',email:r.email??''});
 const [cable,setCable]=useState(()=>cableValues(r.overrides));
 const cableChanged=cableFields.some(key=>cable[key] !== (r.overrides[key]??''));
 const hasDraft=cableChanged||resultChanged||Boolean(resultNote)||steps.some((checked,i)=>checked!==Boolean(r.overrides.steps?.[i]))||scheduleChanged||note!==recordNote(r)||assignee!==(r.overrides.assignee||'')||contactFields.some(([key])=>contacts[key]!== (r[key]??''));
 useEffect(()=>{
  if(updatedRecord && updatedRecord.version>r.version && !hasDraft && !busy)loadUpdated?.(updatedRecord);
 },[updatedRecord,r.version,hasDraft,busy,loadUpdated]);
 const reasonRequired=['Klärung','Storniert'].includes(status);
 useEffect(()=>{ref.current?.showModal();},[]);
 useEffect(()=>{if(error&&findingStatus&&reasonRequired&&!activeRemark.trim())reasonInput.current?.focus();else if(error)saveError.current?.scrollIntoView({block:'nearest'});},[error]);
 const chooseResult=(next:OperationStatus)=>{
  if(installerView && next==='Fertiggestellt'){
   setSteps(current=>[!!current[0],!!current[1],true,true,true]);
  }
  setStatus(next);setResultChanged(true);setError('');if(next==='Storniert'||(!installerView&&next==='Klärung'))revealReason();};
 const changeStep=(i:number,checked:boolean)=>{const next=steps.map((v,j)=>i===j?checked:v);setSteps(next);setStatus(statusAfterSteps(status,next));setResultChanged(true);};
 const clearAppointment=()=>{const cleared=removeAppointment(status,date,appointment,note);setDate(cleared.date);setStart('');setEnd('');setScheduleChanged(true);setAppointment(cleared.appointment);setNote(cleared.note);setStatus(cleared.status);};
 const save=async()=>{setBusy(true);setError('');try{if(resultChanged&&reasonRequired&&!activeRemark.trim()){if(findingStatus)throw Error('Bitte den Klärungsbedarf kurz beschreiben.');revealReason();throw Error('Bitte unter „Neue Bemerkung“ den Grund eintragen, zum Beispiel „keine Luft“. Es wurde noch nichts gespeichert.');}const patch:Record<string,unknown>={};if(me.canEdit){patch.note=note;patch.appointment=scheduleChanged?plannedAppointment(date,start,end,appointment && !/^Geplanter Termin:/.test(r.overrides.appointment??r.appointment) && (date!==appointmentDate(r)||start!==appointmentTimes(r).start||end!==appointmentTimes(r).end)?'Bisheriger Termin-/Zugangshinweis (aktuelle Planung siehe oben): '+appointment:appointment, status==='Fehlerstelle'&&!resultChanged&&(date>appointmentDate(r)||(date===appointmentDate(r)&&isScheduled(r)))):(r.overrides.appointment??r.appointment);patch.date=date;if(me.role==='admin')patch.assignee=assignee;}if(me.canEditStatus){patch.status=status;patch.steps=steps;patch.note=currentResultNote();}if(me.role==='admin'){
  const changedContacts=Object.fromEntries(contactFields.filter(([key])=>contacts[key].trim()!==(r[key]??'')).map(([key])=>[key,contacts[key].trim()]));
  if(Object.keys(changedContacts).length && !resultChanged && !scheduleChanged && note===recordNote(r) && assignee===(r.overrides.assignee||'')){
   for(const key of Object.keys(patch))delete patch[key];
  }
  Object.assign(patch,changedContacts);
 }
 if(me.canEditStatus && cableChanged){
  if(!resultChanged && !scheduleChanged && note===recordNote(r) && assignee===(r.overrides.assignee||'')){
   for(const key of ['status','steps','note','date','appointment','assignee'])delete patch[key];
  }
  Object.assign(patch,cablePatch(cable,r.overrides));
 }
 if(Object.keys(patch).length){if(offlineSave)await offlineSave(patch);else await post('update',{id:r.id,version:r.version,patch});}await saved(Boolean(offlineSave));}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const [remarks,setRemarks]=useState(false);
 const revealReason=()=>{setRemarks(true);requestAnimationFrame(()=>resultInput.current?.focus());};
 const resultNoteField=me.canEditStatus&&<label>{t("Neue Bemerkung")}{reasonRequired?t(" (Pflichtfeld bei Statusänderung)"):status==='Fehlerstelle'?t(" (optional: Grund der Fehlerstelle)"):''}<input ref={resultInput} aria-required={reasonRequired&&resultChanged} aria-invalid={!!error&&reasonRequired&&!resultNote.trim()} aria-label={t("Neue Ergebnisbemerkung")} value={resultNote} onChange={e=>{setResultNote(e.target.value);setResultChanged(true);}} placeholder={t("Zum Beispiel: Kabelstopp oder fehlender Zugang")}/></label>;
 const [editingOriginal,setEditingOriginal]=useState({appointment:false,note:false});
 const showOriginal=(kind:'appointment'|'note',value:string,editable:boolean)=>installerView&&editable&&!editingOriginal[kind]&&installerNote(value)!==value&&<button type="button" onClick={()=>setEditingOriginal(old=>({...old,[kind]:true}))}>{t("Originalvermerk bearbeiten")}</button>;
 const filtered=(kind:'appointment'|'note',value:string)=>installerView&&!editingOriginal[kind]&&installerNote(value)!==value;
 const appointmentField=<><label>{t("Termin / Zugang / Zeitfenster")}<textarea aria-label={t("Termin / Zugang / Zeitfenster")} disabled={!me.canEdit} readOnly={filtered('appointment',appointment)} value={filtered('appointment',appointment)?installerNote(appointment):appointment} onChange={e=>{setAppointment(e.target.value);setScheduleChanged(true);}}/></label>{showOriginal('appointment',appointment,me.canEdit)}</>;
 const noteField=<><label>{t("Bemerkung und Änderungsbegründung")}<textarea aria-label={t("Bemerkung und Änderungsbegründung")} rows={8} disabled={!me.canEdit&&!me.canEditStatus} readOnly={filtered('note',note)} value={filtered('note',note)?installerNote(note):note} onChange={e=>setNote(e.target.value)}/></label>{showOriginal('note',note,me.canEdit||me.canEditStatus)}</>;
 const trailFields=<><details onToggle={openTrail}><summary>{t("Frühere Meldungen und Termine")}{(!data.detailsOnDemand||trail) && ' ('+historyRows.length+')'}</summary>{trailNotice}<p>{t("Historische Meldungen bestimmen nicht automatisch den aktuellen Status. Bei mehrfach verwendeten Anschluss-IDs muss der Adressbezug zusätzlich geprüft werden.")}</p>{historyRows.map((h,i)=><details key={i}><summary>{installerView?(h.values.Datum||t("Meldung")+" "+(i+1)):<>{h.sheet}{t(" · Zeile ")}{h.row}</>}{(h as {ambiguousId?:boolean}).ambiguousId?t(" · ID MEHRDEUTIG"):''}</summary><dl>{Object.entries({...h.values,...h.notes}).filter(([k])=>!installerView||!sourceField(k)).map(([k,v])=><div key={k}><dt>{installerView?t(pipeColumn(k)??k):k}</dt><dd>{installerView?(pipeColumn(k)?pipeValue(v):installerNote(v)):v}</dd></div>)}</dl></details>)}</details><details onToggle={openTrail}><summary>{t("Änderungsprotokoll")}</summary>{trailNotice}{auditRows.map(a=><section key={a.id}><strong>{a.actor} · {new Date(a.at).toLocaleString('de-DE')}</strong><pre>{JSON.stringify({vorher:a.before,nachher:a.after},installerView?(k,v)=>sourceField(k)?undefined:typeof v==='string'?installerNote(v):v:undefined,2)}</pre></section>)}</details></>;
 return <dialog ref={ref} className="ops-dialog" onCancel={close} aria-labelledby="record-title">{installerView&&<LanguageSwitch/>}<header><div><small>{r.project} · {r.reference||t("Anschluss-ID nicht eindeutig hinterlegt")}</small>{installerView?<HouseRoute record={r} id="record-title"/>:<h2 id="record-title">{r.street} {r.number}</h2>}</div><button aria-label={t("Details schließen")} onClick={close}><X/></button></header>{connectionHint&&<p role="status" className="installer-hint">{t(connectionHint)}</p>}<StatusBadge status={overviewStatus(r)}/>{installerView&&<InstallerCable record={updatedRecord??r}/>}{!installerView&&<p className="ops-basis">{classify(r).basis}</p>}{error&&<div className="error" role="alert">{t(error)}</div>}
 {updatedRecord && updatedRecord.version>r.version && hasDraft && <div role="status" className="error">{t("Diese Adresse wurde auf einem anderen Gerät geändert. Deine Eingaben sind noch offen. ")}<button type="button" disabled={busy} onClick={()=>loadUpdated?.(updatedRecord)}>{t("Entwurf verwerfen und neuen Stand laden")}</button></div>}
 {installerView&&me.canEditStatus&&<PhotoCapture record={r.id} address={[r.street,r.number,r.postcode,r.city].filter(Boolean).join(" ")}/>}
 {installerView&&<section><button type="button" aria-expanded={remarks} aria-controls="visit-remarks" onClick={()=>setRemarks(!remarks)}>{t("Bemerkungen")}</button>
 <div id="visit-remarks" hidden={!remarks}>{!findingStatus&&resultNoteField}{noteField}{appointmentField}{trailFields}</div></section>}
 {installerView&&me.canEditStatus&&<button type="button" className="job-entry-jump" onClick={()=>{const target=ref.current?.querySelector<HTMLElement>('#cable-measurements');target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'});}}>{t("Montagedaten eintragen")}</button>}
 {r.project!=='Belm-Vehrte'&&!isLocal()&&allowedArea(me,'projectFiles')&&<SpliceAllocation showSource={!installerView} key={r.id} record={r.id} offline={offlineMode} cached={offlinePlans}/>}<ConnectionDetails record={updatedRecord??r} navigation={installerView}/>{installerView&&!hasPlanProject(r.project)&&<section><h3>{t("NVT-Standort")}</h3><CabinetRoute location={distributorLocation(r)} project={r.project}/></section>}
 {installerView&&<StatusReportButton installerView key={JSON.stringify([r.id,r.version,status,steps,note,activeRemark,cable])} disabled={busy||!!(updatedRecord&&updatedRecord.version>r.version)} date={new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'})} records={()=>{
  if(resultChanged&&reasonRequired&&!activeRemark.trim())throw Error('Bitte zuerst die Ergebnisbemerkung eintragen.');
  const currentNote=currentResultNote();
  return [{...r,overrides:{...r.overrides,...cablePatch(cable,r.overrides),status,steps,note:currentNote}}];
 }}/>}
 {resultDate(r)&&<p>{t(classify(r).status)} · {t("Gemeldet am")} {resultDate(r).split('-').reverse().join('.')}</p>}
 <div className="ops-detail-grid">{[['Ort / PLZ',[r.postcode,r.city].filter(Boolean).join(' ')],...(me.role==='admin'?[]:contactFields.map(([key,label])=>[label,r[key]])),...(hasPlanProject(r.project)?[]:[['NVT / GVS',r.nvt]]),...(installerView&&r.project==='Belm-Vehrte'&&matchingConnectionPlan(r)?.belm?[]:[[installerView?'Pipe laut Quelle':'Rohrfarbe',installerView?pipeValue(r.pipe||''):r.pipe],[installerView?'Wohneinheiten':'Wohneinheiten laut Quelle',r.units]]),[installerView?'NE4':'NE4 laut Quelle',r.ne4]].map(([label,value])=><div key={label}><small>{t(label)}</small><strong>{value||t("Nicht hinterlegt")}</strong></div>)}</div>
 {me.role==='admin'&&<fieldset className="ops-edit-grid"><legend>{t("Kontaktdaten bearbeiten")}</legend>{contactFields.map(([key,label])=><label key={key}>{t(label)}<input type={key==='email'?'email':key==='customer'?'text':'tel'} maxLength={1000} value={contacts[key]} onChange={e=>setContacts({...contacts,[key]:e.target.value})}/></label>)}</fieldset>}
 {!!r.conflicts.length&&<details className="ops-conflicts"><summary>{r.conflicts.length}{t(" Abweichungen zwischen Quellen – prüfen")}</summary>{r.conflicts.map((c,i)=><p key={i}><strong>{c.field}</strong><br/>{c.values.join(' / ')}</p>)}</details>}
 <CableMeasurements installerView={installerView} values={cable} change={(key,value)=>setCable(old=>({...old,[key]:value}))} units={r.units} pipe={r.pipe} editable={me.canEditStatus}/>
 <section className="ops-work-result"><h3>{t("Arbeitsergebnis")}</h3><div className="ops-result-buttons">{([['Fertiggestellt','Erledigt'],['Fehlerstelle','Fehlerstelle'],['Offen','Offen'],['Klärung','Klärungsbedarf'],['Storniert','Storniert']] as const).map(([value,label])=><button key={value} disabled={!me.canEditStatus} className={status===value?'selected':''} onClick={()=>chooseResult(value)}>{t(label)}</button>)}</div>
 {findingStatus&&<label className="finding-reason">
  {t(findingStatus==='Fehlerstelle'?'Was ist die Fehlerursache?':'Was muss geklärt werden?')}
  <textarea ref={reasonInput} rows={3} disabled={!me.canEditStatus} value={reasons[findingStatus]}
   aria-required={reasonRequired&&resultChanged} aria-invalid={Boolean(error&&reasonRequired&&!activeRemark.trim())}
   onChange={event=>{const value=event.target.value;setReasons(previous=>({...previous,[findingStatus]:value}));setResultChanged(true);setError('');}}/>
 </label>}
 <div className="ops-steps">{['Hausbegehung','Hauseinführung','Eingeblasen','Gespleißt','Dokumentiert'].map((label,i)=><label key={label}><input type="checkbox" disabled={!me.canEditStatus} checked={steps[i]} onChange={e=>changeStep(i,e.target.checked)}/>{t(label)}</label>)}</div><p>{t("Zuordnung: ")}<strong>{t(overviewStatus({...r,overrides:{...r.overrides,status}}))}</strong>{status==='Teilleistung'?t(" · Arbeit begonnen"):''}</p><small>{t("Eingeblasen + gespleißt + dokumentiert → fertiggestellt. Einzelne Schritte bleiben offen. Ein gemeldeter Fehler bleibt bestehen, bis du ihn als behoben bestätigst.")}</small>{status==='Fehlerstelle'&&me.canEditStatus&&<button onClick={()=>chooseResult(statusAfterSteps('Offen',steps))}>{t("Fehler behoben")}</button>}{!installerView&&resultNoteField}</section>

 <div className="ops-edit-grid"><label>{t("Termindatum")}<input disabled={!me.canEdit} type="date" value={date} onChange={e=>{setDate(e.target.value);setScheduleChanged(true);}}/></label><label>{t("Beginn")}<input disabled={!me.canEdit} type="time" value={start} onChange={e=>{setStart(e.target.value);setScheduleChanged(true);}}/></label><label>{t("Ende")}<input disabled={!me.canEdit} type="time" value={end} onChange={e=>{setEnd(e.target.value);setScheduleChanged(true);}}/></label><label>{t("Zuweisung (E-Mail)")}<input disabled={me.role!=='admin'} value={assignee} onChange={e=>setAssignee(e.target.value)}/></label></div>{!installerView&&appointmentField}{me.canEdit&&<div><button type="button" disabled={busy||(!date&&!appointment&&status!=='Terminiert')} onClick={clearAppointment}>{t("Termin entfernen")}</button><small>{t("Entfernt Datum und Zeitfenster. Anschließend „Änderung speichern“ klicken.")}</small></div>}{!installerView&&noteField}

 <section><h3>{t("Fotos & Messprotokolle")}</h3>{me.canEditStatus&&<input aria-label={installerView?t("Messprotokoll hochladen"):t("Foto oder Messprotokoll hochladen")} type="file" accept={installerView?"application/pdf":"image/jpeg,image/png,application/pdf"} disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f){setBusy(true);void (offlinePdf?offlinePdf(f):api('upload?id='+r.id,{method:'POST',headers:{'Content-Type':f.type,'X-File-Name':encodeURIComponent(f.name)},body:f})).then(()=>saved(Boolean(offlinePdf))).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}}/>}{!installerView&&<small>{t("Im Quellblatt erwähnte Fotos und Protokolle sind Quellenhinweise; Dateien sind nur hier verfügbar, wenn sie tatsächlich hochgeladen wurden.")}</small>}{(updatedRecord??r).attachments?.filter(f=>allowedArea(me,f.mime.startsWith('image/')?'photos':'documents',isLocal())).filter(f=>!installerView||!me.canEditStatus||!f.mime.startsWith('image/')).map(f=><p key={f.id}><button onClick={()=>{if(isLocal())window.open('/api/file?id='+f.id,'_blank','noopener');else void (offlineMode&&offlineFile?offlineFile(f.id):readPrivateFile('operations-files',f.id)).then(bytes=>saveBlob(bytes,f.name)).catch(e=>setError(e.message));}}>{f.name}</button></p>)}</section>
 {!installerView&&<details><summary>{t("Alle Quellwerte (")}{r.sources.length}{t(" Zeilen)")}</summary>{r.sources.map((s,i)=><section className="ops-source-detail" key={i}><h3>{s.sheet}{t(" · Zeile ")}{s.row}</h3><dl>{Object.entries(s.fields).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>)}</details>}{!installerView&&trailFields}<footer>{error&&<div ref={saveError} className="error" role="alert">{t(error)}</div>}<button onClick={close}>{t("Schließen")}</button>{(me.canEdit||me.canEditStatus)&&<button className="primary" disabled={busy} onClick={()=>void save()}>{busy?t("Wird gespeichert …"):t("Änderung speichern")}</button>}</footer></dialog>;
}