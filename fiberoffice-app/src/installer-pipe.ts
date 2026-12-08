import {matchingConnectionPlan} from './matching-connection-plan';
import type {OperationRecord} from './operations-model';

// Apply this only to dedicated pipe fields; notes and source documents retain their wording.
export function pipeValue(value:string) {
  return value.replace(/\b(Strang|Rohr)\s*(?:Nr\.?\s*)?[:#-]?\s*(?=\d)/gi,
    (_,term:string)=>term.toLowerCase()==='strang'?'Verband ':'Pipe ')
    .replace(/(\bVerband \d+)\s*[,;/·]\s*(?=Pipe \d)/gi,'$1 ');
}

// History rows carry the column names of the source sheet.
const columns:Record<string,string>={strang:'Verband',strangfarbe:'Verband',strangnummer:'Verband',rohr:'Pipe',rohrnummer:'Pipe',rohrfarbe:'Pipe-Farbe',röhrchen:'Pipe',röhrchenfarbe:'Pipe-Farbe'};
export function pipeColumn(name:string) {
  const key=name.trim().toLocaleLowerCase('de');
  return Object.hasOwn(columns,key) ? columns[key] : undefined;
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
