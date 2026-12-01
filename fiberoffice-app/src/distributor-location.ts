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

// Use an earlier location only when the hint itself identifies this distributor.
export function locationForDistributor(record: OperationRecord, code?: string) {
 if (!code) return '';
 const keys = (value: string) => Array.from(value.toUpperCase().matchAll(/\b(NVT|GVS|K)[ -]*(\d+)\b/g),
   match => match[1] + match[2]);
 const expected = new Set(keys(code));
 const hint = distributorLocation(record);
 const hintKeys = keys(hint);
 if (hintKeys.length && hintKeys.every(key => expected.has(key))) return hint;
 const stored = record.nvt?.split(/\s[-–—]\s/);
 if (stored?.length === 2 && stored[1] === hint && keys(stored[0]).some(key => expected.has(key))) return hint;
 return '';
}
