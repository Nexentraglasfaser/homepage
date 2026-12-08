import {matchingConnectionPlan} from './matching-connection-plan';
import type {OperationRecord} from './operations-model';

// Apply this only to dedicated pipe fields; notes and source documents retain their wording.
export function pipeValue(value:string) {
  return value.trim().replace(/\bStrang(?=\s+\d)/gi,'Verband').replace(/\bRohr(?=\s+\d)/gi,'Pipe');
}

export function assignment(verband:string,pipe:string) {
  return [verband && 'Verband '+verband,pipe && 'Pipe '+pipe].filter(Boolean).join(' ');
}

// Cem's list can give a bilingual colour followed by the pipe number in parentheses.
export function listPipeValue(raw:string) {
  const match=raw.match(/^([^()]+?)\s*\((\d+)\)$/);
  return match ? match[2]+' '+match[1].trim() : raw;
}

export function installerPipes(record:OperationRecord) {
  const values:{label:string;value:string}[]=[];
  const data=matchingConnectionPlan(record)?.belm;
  if(record.project==='Belm-Vehrte' && data) {
    values.push({label:'Plan',value:assignment(data.strand,[data.pipe,data.color].filter(Boolean).join(' '))});
    if(data.issue) values.push({label:'Angabe von Cem',value:assignment(data.listStrand,listPipeValue(data.listPipe))});
  } else if(record.pipe) values.push({label:'Pipe laut Quelle',value:pipeValue(record.pipe)});
  if(record.overrides.actualPipe) values.push({label:'Pipe vor Ort',value:pipeValue(record.overrides.actualPipe)});
  return values;
}

export function pipeReport(record:OperationRecord) {
  return installerPipes(record).map(p=>p.label+': '+p.value).join(' | ');
}
