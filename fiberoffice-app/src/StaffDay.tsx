import {InstallerCable} from './InstallerCable';
import {pipeValue} from './installer-pipe';
import {matchingConnectionPlan} from './matching-connection-plan';
import {useInstallerText} from './installer-language';
import {HouseRoute,CabinetRoute} from './JobRoutes';
import {ConnectionDetails,hasPlanProject} from './ConnectionPlan';
import {spontaneousJobs} from './installer-search';
import {StatusReportButton} from './StatusReportButton';
import {useEffect,useState,type ReactNode} from 'react';
import {berlinToday,isScheduled,appointmentDate,recordNote,type OperationRecord} from './operations-model';
import {appointmentTimeLabel,compareAppointments} from './operations-appointments';
import {makeAppointmentPdf} from './operations-export';
import {overviewStatus} from './operations-overview';
export {berlinToday} from './operations-model';
export function dayJobs(records:OperationRecord[],date:string,project:string){return records.filter(r=>!!date&&appointmentDate(r)===date&&(!project||r.project===project)).sort(compareAppointments);}
import {distributorLocation} from './distributor-location';
export {distributorLocation} from './distributor-location';
import {readNavigation,saveNavigation} from './dashboard-navigation';
export function StaffDay({records,open,loadRecords,compact=false,storageKey,initialDate,savedRevisions}:{savedRevisions?:Readonly<Record<string,number>>;initialDate?:string;storageKey?:string;compact?:boolean;records:OperationRecord[];open:(r:OperationRecord)=>void;loadRecords:(ids:string[])=>Promise<OperationRecord[]>}){
 const t=useInstallerText();
 const [snapshot]=useState(()=>storageKey?readNavigation(storageKey):{});
 const [today,setToday]=useState(berlinToday),[chosenDate,setChosenDate]=useState<string|null>(typeof snapshot.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(snapshot.date)?snapshot.date:initialDate??null);
 const [selection,setProject]=useState(typeof snapshot.project==='string'?snapshot.project:'');
 const project=records.some(r=>r.project===selection)?selection:'';
 useEffect(()=>{if(storageKey)saveNavigation(storageKey,{date:chosenDate,project});},[storageKey,chosenDate,project]);
 const [exporting,setExporting]=useState(false),[exportError,setExportError]=useState('');
 const date=chosenDate??today;
 const downloadDay=async()=>{setExporting(true);setExportError('');try{const fresh=dayJobs(await loadRecords(jobs.map(r=>r.id)),date,project);if(!fresh.length)throw Error('Keine freigegebenen Einsätze für diesen Tag.');const pdf=await makeAppointmentPdf(fresh,compact);pdf.save(`Nexentra-Tagesliste-${date}.pdf`);}catch(e){setExportError(e instanceof Error?e.message:'PDF konnte nicht erstellt werden. Bitte erneut versuchen.');}finally{setExporting(false);}};
 useEffect(()=>{const update=()=>setToday(berlinToday());const timer=setInterval(update,30000);document.addEventListener('visibilitychange',update);window.addEventListener('focus',update);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);};},[]);
 const [spontaneous,setSpontaneous]=useState(false);
 const jobs=dayJobs(records,date,project);
 const reportProjects=[...new Set(jobs.map(job=>job.project))].sort((a,b)=>a.localeCompare(b,'de'));
 const reportProject=project || (reportProjects.length===1 ? reportProjects[0] : '');
 const [choosingProject,setChoosingProject]=useState(false);
 return <section className="ops-staff"><div className="ops-day-filter"><label>{t("Einsätze am")}<input type="date" value={date} onChange={e=>setChosenDate(e.target.value)}/></label><button onClick={()=>{setToday(berlinToday());setChosenDate(null);}}>{t("Heute")}</button><label>{t("Freigegebene Liste")}<select value={project} onChange={e=>setProject(e.target.value)}><option value="">{t("Alle Listen")}</option>{[...new Set(records.map(r=>r.project))].sort().map(p=><option key={p}>{p}</option>)}</select></label>{compact&&<button type="button" aria-pressed={spontaneous} onClick={()=>setSpontaneous(!spontaneous)}>{spontaneous?t("Zurück zu den Terminen"):t("Spontanmontage")}</button>}{!spontaneous&&<button disabled={exporting||!jobs.length} onClick={()=>void downloadDay()}>{exporting?t("PDF wird erstellt …"):t("Tagesliste als PDF")}</button>}</div>{spontaneous?<section><h2>{t("Spontanmontage")}</h2>{project?<><p>{t("Offene Adressen ohne Termin · ")}{project}</p><SpontaneousList records={records} project={project} open={open}/></>:<p>{t("Bitte oben eine freigegebene Projektliste auswählen.")}</p>}</section>:<>{compact&&(reportProject || !jobs.length ?
  <StatusReportButton installerView={compact} key={date+reportProject+jobs.map(r=>r.id+':'+r.version).join(',')} date={date} disabled={!jobs.length} records={async()=>dayJobs(await loadRecords(jobs.filter(r=>r.project===reportProject).map(r=>r.id)),date,reportProject)}/>
  : <section><button type="button" className="primary" aria-expanded={choosingProject} onClick={()=>setChoosingProject(!choosingProject)}>{t("Statusmeldung für Auftraggeber")}</button>
   {choosingProject&&<label>{t("Projekt für die Statusmeldung")}<select value="" onChange={e=>{setProject(e.target.value);setChoosingProject(false);}}>
    <option value="">{t("Projekt auswählen")}</option>{reportProjects.map(name=><option key={name}>{name}</option>)}</select></label>}</section>)}{exportError&&<p role="alert">{t(exportError)}</p>}<p>{t("Aktive Termine")} · {jobs.filter(isScheduled).length} / {jobs.length} {t("Einsätze insgesamt")}</p><div className="ops-job-grid">{jobs.map(r=><DayCard key={compact ? JSON.stringify([r.id,overviewStatus(r),savedRevisions?.[r.id]??0]) : r.id} record={r} installer={compact}><header><strong>{t(appointmentTimeLabel(r))}</strong><span>{t(overviewStatus(r))}</span></header><small>{r.project}{t(" · ID ")}{r.reference||t("offen")}</small>{compact?<HouseRoute record={r} showContact/>:<><h2>{r.street} {r.number}</h2><p>{[r.postcode,r.city].filter(Boolean).join(' ')}<br/>{r.customer||t("Kontakt nicht hinterlegt")}</p></>}<div className="ops-job-contact">{[r.phone,r.phone2].filter(Boolean).map((phone,i)=><span key={i}>{/^[+\d\s()/.-]+$/.test(phone)&&!phone.includes('/')?<a href={'tel:'+phone.replace(/[^+\d]/g,'')}>{phone}</a>:phone}</span>)}</div>{compact&&<InstallerCable record={r}/>}<ConnectionDetails record={r} compact navigation={compact}/><dl>{[...(hasPlanProject(r.project)?[]:[['NVT / GVS',r.nvt]]),...(r.project==='Belm-Vehrte'&&matchingConnectionPlan(r)?.belm?[]:[[compact?'Pipe laut Quelle':'Rohrfarbe',compact?pipeValue(r.pipe||''):r.pipe],['Wohneinheiten',r.units]]),['NE4',r.ne4],...(compact&&!hasPlanProject(r.project)?[['NVT-Standort',distributorLocation(r)]]:[])].map(([label,value])=><div key={label} style={label==='NVT-Standort'?{gridColumn:'1 / -1'}:undefined}><dt>{t(label)}</dt><dd>{compact && label==='NVT-Standort' && value ? <CabinetRoute location={value} project={r.project}/> : value||t("Nicht hinterlegt")}</dd></div>)}</dl>{!compact&&<><p className="ops-job-note">{r.overrides.appointment??r.appointment}</p><p className="ops-job-note">{recordNote(r)||t("Keine Bemerkung hinterlegt.")}</p>{r.conflicts.length>0&&<p className="ops-warning">{t("Quellabweichungen: Details vor Ausführung prüfen.")}</p>}</>}<button className="primary" onClick={()=>open(r)}>{t("Einsatz öffnen · Technik & Dokumentation")}</button></DayCard>)}</div>{!jobs.length&&<div className="empty">{t("Keine Termine für diesen Tag in den ausgewählten Listen.")}</div>}</>}</section>;
}

function DayCard({record,installer,children}:{record:OperationRecord;installer:boolean;children:ReactNode}){
 const t=useInstallerText();
 const status=overviewStatus(record);
 if(installer && !isScheduled(record) && (status==='Fertiggestellt' || status==='Fehlerstelle' || status==='Klärungsbedarf')){
  const address=[record.street,record.number].filter(Boolean).join(' ');
  return <article className="ops-job ops-job-processed">
   <details>
    <summary><strong>{address || record.reference}</strong><span>{t(status==='Fertiggestellt'?'Erledigt':status)}</span></summary>
    <div className="ops-job-expanded">{children}</div>
   </details>
  </article>;
 }
 return <article className="ops-job">{children}</article>;
}

function SpontaneousList({records,project,open}:{records:OperationRecord[];project:string;open:(r:OperationRecord)=>void}){
 const t=useInstallerText();
 const jobs=spontaneousJobs(records,project);
 return jobs.length ? <>{jobs.map(r=><button key={r.id} className="installer-address" onClick={()=>open(r)}><strong>{r.street} {r.number}</strong><span>{r.customer}</span><InstallerCable record={r}/></button>)}</> : <p>{t("Keine offenen Adressen ohne Termin.")}</p>;
}
