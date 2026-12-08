import {pipeValue} from './installer-pipe';
import {useState} from 'react';
import {useInstallerText} from './installer-language';
import {discardEdit,type VisitEdit} from './visit-outbox';
import type {OperationRecord} from './operations-model';

export function VisitSyncStatus({edits,records}:{edits:VisitEdit[];records:OperationRecord[]}){
 const t=useInstallerText(),[error,setError]=useState('');
 if(!edits.length)return null;
 return <section aria-live="polite"><strong>{t('Lokal gespeichert · ausstehend')} ({edits.length})</strong>
 {edits.map(e=>{
  const r=records.find(r=>r.id===e.record);if(!r)return null;
  return <details key={e.id}><summary>{r.street} {r.number} · {e.file?.name||t('Montagedaten')}{e.error?' · '+t('Prüfung erforderlich'):''}</summary>
  {e.error&&<p>{t(e.error)}</p>}
  {e.patch&&<dl>{Object.entries(e.patch).map(([field,value])=><div key={field}><dt>{t(({status:'Arbeitsergebnis',note:'Bemerkungen',steps:'Arbeitsschritte',meterStart:'Startmarkierung am Kabel (m)',meterEnd:'Endmarkierung am Kabel (m)',fiberCount:'Faseranzahl',actualPipe:'Pipe vor Ort',actualUnits:'Wohneinheiten'} as Record<string,string>)[field]??field)}</dt><dd>{field==='actualPipe'?pipeValue(String(value)):String(value)}</dd>
  {e.error&&<dd>{t('Serverstand')}: {field==='actualPipe'?pipeValue(r.overrides.actualPipe??'—'):String(r.overrides[field as keyof typeof r.overrides]??'—')}</dd>}</div>)}</dl>}
  {e.error?.startsWith('Im Büro geändert.')&&<button onClick={()=>{if(window.confirm(t('Lokale Eingabe und darauf aufbauende Änderungen verwerfen?')))void discardEdit(e).catch(err=>setError(err.message));}}>{t('Lokale Eingabe verwerfen')}</button>}
  </details>;
 })}{error&&<p role="alert">{t(error)}</p>}</section>;
}
