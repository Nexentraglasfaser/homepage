import {installerPipes} from './installer-pipe';
import {appointmentDate,classify,isScheduled, type OperationRecord} from './operations-model';
import {overviewStatus} from './operations-overview';
import {matchesOperationSearch,normalizeSearch} from './operations-search';

export const installerStatuses = ['Alle Status', 'Offen', 'Offen · terminiert', 'Offen · ohne Termin', 'Terminiert', 'Fehlerstelle', 'Abgeschlossen', 'Storniert', 'Klärungsbedarf'] as const;
export type InstallerStatus = typeof installerStatuses[number];

export function matchesInstallerFilters(record: OperationRecord, project: string, filter: InstallerStatus, query: string) {
 if (project && record.project !== project) return false;
 const status = overviewStatus(record);
 let match: boolean;
 switch (filter) {
  case 'Alle Status': match = true; break;
  case 'Terminiert': match = isScheduled(record); break;
  case 'Offen · terminiert': match = status === 'Offen' && isScheduled(record); break;
  case 'Offen · ohne Termin': match = status === 'Offen' && !isScheduled(record); break;
  case 'Abgeschlossen': match = status === 'Fertiggestellt'; break;
  default: match = status === filter;
 }
 if(!match)return false;
 if(!query.trim())return true;
 const normalized=normalizeSearch(query).replace(/\bstrang\b/g,'verband').replace(/\brohr\b/g,'pipe');
 const requested=[...normalized.matchAll(/\b(verband|pipe) (\d+)\b/g)].map(m=>m[0]);
 const values=installerPipes(record).map(p=>normalizeSearch(p.label+' '+(/^\d/.test(p.value)?'Pipe ':'')+p.value));
 if(requested.length && !values.some(value=>requested.every(term=>(' '+value+' ').includes(' '+term+' '))))return false;
 return matchesOperationSearch(record,normalized,values)||matchesOperationSearch(record,query);
}

export function spontaneousJobs(records:OperationRecord[], project:string) {
 if (!project) return [];
 return records.filter(r => matchesInstallerFilters(r,project,'Offen · ohne Termin','') && !appointmentDate(r) && classify(r).status!=='Terminiert')
  .sort((a,b)=>(a.street+' '+a.number).localeCompare(b.street+' '+b.number,'de',{numeric:true}));
}
