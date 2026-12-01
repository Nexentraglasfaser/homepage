import {recordNote,type OperationRecord} from './operations-model';
export function distributorLocation(r:OperationRecord){
 const label=/(?:^|[\s;])(?:NVT|MVT|GVS)[-\s]+Standort\s*:\s*([^\n\r;]+)/i;
 for(const value of [recordNote(r),r.overrides.appointment,r.appointment,r.note]){
  const match=value?.match(label);
  if(match){
   const location=match[1].split(/\s+(?:Quelle|Bisheriger Verlauf|Bemerkung|Hinweis|Kassette)\s*:|\.\s+(?=[A-ZÄÖÜ][a-zäöü]+:)|\s+\d{1,2}\.\d{1,2}\.\d{4}:/i)[0].replace(/\.$/,'').trim();
   if(location)return location;
  }
 }
 // Some imports store the distributor identifier and street together.
 return r.nvt?.match(/\s[-–—]\s(.+\d[\da-z]*(?:,.*)?)$/i)?.[1]||'Adresse nicht hinterlegt';
}
