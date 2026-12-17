import {InstallerCable} from './InstallerCable';
import {FaultFilter} from './FaultFilter';
import {faultReasons,type FaultType} from './fault-types';
import {useBerlinToday} from './use-berlin-today';
import {appointmentDate,resultDate} from './operations-model';
import {installerPipes} from './installer-pipe';
import {useInstallerText} from './installer-language';
import {useState} from 'react';
import {Search} from 'lucide-react';
import {isScheduled, type OperationRecord} from './operations-model';
import {overviewStatus} from './operations-overview';
import {installerStatuses, matchesInstallerFilters, type InstallerStatus} from './installer-search';

export function InstallerAddressSearch({records, open}: {records: OperationRecord[]; open: (record: OperationRecord) => void}) {
 const t=useInstallerText();
 const [project, setProject] = useState('');
 const [status, setStatus] = useState<InstallerStatus>('Alle Status');
 const [query, setQuery] = useState('');
 useBerlinToday();
 const [fault,setFault]=useState<FaultType|''>('');
 const [limit, setLimit] = useState(100);
 const projects = [...new Set(records.map(record => record.project))].sort((a,b) => a.localeCompare(b,'de'));
 const candidates = records.filter(record => matchesInstallerFilters(record, project, status, query));
 const results = status==='Fehlerstelle'&&fault?candidates.filter(r=>faultReasons(r).includes(fault)):candidates;

 return <>
  <label className="installer-search"><Search size={20}/><input type="search" aria-label={t("Adresse, Name oder ID suchen")} placeholder={t("Adresse, Name, ID …")} value={query} onChange={e => {setQuery(e.target.value); setLimit(100);}}/></label>
  <div className="installer-filters">
   <label>{t("Projekt")}<select aria-label={t("Projekt")} value={project} onChange={e => {setProject(e.target.value); setLimit(100);}}>
    <option value="">{t("Alle Projekte")}</option>{projects.map(name => <option key={name}>{name}</option>)}
   </select></label>
   <label>{t("Status")}<select aria-label={t("Status")} value={status} onChange={e => {setStatus(e.target.value as InstallerStatus);setFault(''); setLimit(100);}}>
    {installerStatuses.map(value => <option key={value} value={value}>{t(value)}</option>)}
   </select></label>
  </div>
   {status==='Fehlerstelle'&&<FaultFilter rows={candidates} value={fault} change={v=>{setFault(v);setLimit(100);}}/>}
  <p role="status">{results.length === 0 ? t("Keine passenden Adressen gefunden.") : results.length === 1 ? t("1 Adresse") : results.length + t(" Adressen")}</p>
  {results.slice(0,limit).map(record => {
   const category = overviewStatus(record);
   return <button className="installer-address" key={record.id} onClick={() => open(record)}>
    <strong>{record.street} {record.number}</strong><span>{record.project} · {record.customer || t("Kontakt offen")}</span>
    <InstallerCable record={record}/>
    {installerPipes(record).map(p=><small key={p.label}>{t(p.label)} · {p.value}</small>)}
    <small>{category === 'Offen' ? (isScheduled(record) ? t("Offen · terminiert") : t("Offen · ohne Termin")) : t(category)}</small>
    {resultDate(record)&&<small>{t("Gemeldet am")} {resultDate(record).split('-').reverse().join('.')}</small>}
    {category!=='Offen'&&isScheduled(record)&&<small>{t('Folgetermin')} · {appointmentDate(record).split('-').reverse().join('.')}</small>}
    {category==='Fehlerstelle'&&<small>{faultReasons(record).map(t).join(' · ')}</small>}
   </button>;
  })}
  {results.length > limit && <button onClick={() => setLimit(limit + 100)}>{t("Weitere Adressen anzeigen")}</button>}
 </>;
}
