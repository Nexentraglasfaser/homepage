import {useState} from 'react';
import {operationsClient} from './operations-client';

type ArchivedPhoto={fileId:string;recordId:string;project:string;address:string;name:string;taken:string;verified:string|null;error:string|null;removed:boolean;restoring:boolean;lastRun:string|null;connected:boolean};
export function PhotoArchive(){
 const [rows,setRows]=useState<ArchivedPhoto[]|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function load(restore?:ArchivedPhoto){
  setBusy(true);setMessage('');
  try{
   const client=await operationsClient();
   if(restore){
    const result=await client.rpc('ops_archive_restore',{p_id:restore.fileId});
    if(result.error)throw result.error;
    setMessage('Rücksicherung angefordert. Der nächste Sicherungslauf ordnet das Original wieder diesem Anschluss zu.');
   }
   const result=await client.rpc('ops_archive_status');
   if(result.error)throw result.error;
   setRows(result.data||[]);
  }catch{setMessage('Fotosicherung konnte nicht abgerufen werden. Bitte aktualisieren.');}
  finally{setBusy(false);}
 }
 return <section className="panel"><h2>Fotosicherung</h2>
  <button disabled={busy} onClick={()=>void load()}>{rows?'Sicherungsstand aktualisieren':'Sicherungsstand anzeigen'}</button>
  {message&&<p role="status">{message}</p>}
  {rows&&<><p>{rows.filter(r=>r.verified).length} von {rows.length} Originalen in OneDrive bestätigt.</p>
   {Array.from(new Set(rows.map(r=>r.error).filter(Boolean))).map(error=><p role="status" key={error}>{error}</p>)}
   {rows[0]?.lastRun&&<p>Letzter Lauf am {new Date(rows[0].lastRun).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})} Uhr</p>}
   {rows.some(r=>r.removed)&&<h3>Gelöschte Fotos</h3>}
   {rows.filter(r=>r.removed).map(r=><article key={r.fileId} className="ops-source-detail"><strong>{r.project} · {r.address}</strong><p>{r.name} · {new Date(r.taken).toLocaleDateString('de-DE',{timeZone:'Europe/Berlin'})}</p>
    <button disabled={busy||r.restoring} onClick={()=>void load(r)}>{r.restoring?'Rücksicherung ausstehend':'Am Anschluss wiederherstellen'}</button></article>)}
  </>}
 </section>;
}
