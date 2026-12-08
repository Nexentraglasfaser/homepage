import {BelmSpliceNotice} from './BelmPlan';
import {useInstallerText} from './installer-language';
import {PlanValues,type Row} from './SpliceAllocation';
import {ProjectPicker} from './ProjectPicker';
import {useEffect,useState} from 'react';
import {operationsClient,readPrivateFile} from './operations-client';
import {installerFolders,type InstallerFolder} from './project-files';
import {saveBlob} from './PhotoCapture';

type FileRow={id:string;name:string;mime:string;path:string;installer_folder:InstallerFolder};
function FileActions({file}:{file:FileRow}){
 const t=useInstallerText();
 const [open,setOpen]=useState(false),[error,setError]=useState('');
 const [blob,setBlob]=useState<Blob|null>(null),[url,setUrl]=useState(''),[grid,setGrid]=useState<string[][]>([]);
 const [busy,setBusy]=useState(false);
 const sheet=file.mime.includes('spreadsheetml');
 useEffect(()=>{
  if(!open||!blob)return;
  const objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
  return()=>URL.revokeObjectURL(objectUrl);
 },[open,blob]);
 async function get(preview:boolean){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const bytes=await readPrivateFile('project-files',file.id);
   if(!preview){saveBlob(bytes,file.name);return;}
   if(sheet){
    const {Workbook}=await import('exceljs'),book=new Workbook();
    await book.xlsx.load(await bytes.arrayBuffer());
    const page=book.worksheets.find(s=>s.state==='visible');if(!page)throw Error();
    setGrid(Array.from({length:Math.min(page.rowCount,50)},(_,i)=>Array.from({length:Math.min(page.columnCount,16)},(_,j)=>page.getCell(i+1,j+1).text)));
   }
   setBlob(bytes);setOpen(true);
  }catch{setError('Datei konnte nicht geöffnet werden. Bitte Projektfreigabe und Verbindung prüfen.');}
  finally{setBusy(false);}
 }
 return <article><strong>{file.name}</strong><div><button disabled={busy} onClick={()=>open?(setOpen(false),setBlob(null),setUrl('')):void get(true)}>{open?t("Vorschau schließen"):t("Ansehen")}</button>
 <button disabled={busy} onClick={()=>void get(false)}>{t("Herunterladen")}</button></div>{error&&<p role="alert">{t(error)}</p>}
 {open&&(sheet?<><small>{t("Auszug aus dem ersten sichtbaren Tabellenblatt")}</small><div className="installer-sheet"><table><tbody>{grid.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>:url&&(file.mime.startsWith('image/')?<img src={url} alt={file.name}/>:<iframe src={url} title={file.name}/>))}</article>;
}
function PlanSearch({project,files,belm}:{project:string;belm:boolean;files:FileRow[]}){
 const t=useInstallerText();
 const [query,setQuery]=useState(''),[page,setPage]=useState(0),[term,setTerm]=useState('');
 const [rows,setRows]=useState<(Row&{source_file:string;plan_address?:string})[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  if(!term)return;
  let active=true;setBusy(true);setError('');setRows([]);
  void (async()=>{try{
   const client=await operationsClient();
   const result=await client.rpc('ops_find_plan_rows',{p_project:project,p_query:term,p_page:page});
   if(result.error)throw result.error;if(active)setRows(result.data||[]);
  }catch{if(active)setError('Planbelegungen konnten nicht abgerufen werden.');}
  finally{if(active)setBusy(false);}})();
  return()=>{active=false;};
 },[project,page,term]);
 return <details><summary>{t(belm?"Frühere Spleißpläne durchsuchen":"Planbelegung suchen")}</summary><form onSubmit={e=>{e.preventDefault();setPage(0);setTerm(query.trim());}}>
 <label>{t("Adresse oder Planposition")}<input value={query} minLength={2} maxLength={120} required onChange={e=>setQuery(e.target.value)}/></label>
 <button>{t("Suchen")}</button></form>{busy?<p>{t("Suche läuft …")}</p>:error?<p role="alert">{t(error)}</p>:term&&<>{rows.length===0&&<p>{t("Keine passende Planposition gefunden.")}</p>}
 {rows.map(r=><article key={r.source_file+r.source_label}><strong>{r.plan_address||t("Planposition ohne Adresse")}</strong>{belm?<small>{t("Archivstand")} · {r.source_label}</small>:<PlanValues row={r}/>}</article>)}
 {files.filter(f=>rows.some(r=>r.source_file===f.id)).map(f=><FileActions key={f.id} file={f}/>)}
 {page>0&&<button onClick={()=>setPage(page-1)}>{t("Zurück")}</button>}{rows.length===25&&<button onClick={()=>setPage(page+1)}>{t("Weitere Planpositionen")}</button>}</>}</details>;
}
function FolderList({project,belm}:{project:string;belm:boolean}){
 const t=useInstallerText();
 const [files,setFiles]=useState<FileRow[]|null>(null),[error,setError]=useState(false);
 useEffect(()=>{
  let active=true;void (async()=>{
   try{const c=await operationsClient(),r=await c.from('ops_project_files').select('id,name,mime,path,installer_folder').eq('project_id',project).not('installer_folder','is',null).order('name');
    if(r.error)throw r.error;if(active)setFiles(r.data as FileRow[]);}
   catch{if(active)setError(true);}
  })();return()=>{active=false;};
 },[project]);
 if(error)return <p role="alert">{t("Projektunterlagen konnten nicht geladen werden.")}</p>;
 if(!files)return <p role="status">{t("Unterlagen werden geladen …")}</p>;
 if(!files.length)return <p>{t("Für dieses Projekt sind noch keine Montageunterlagen freigegeben.")}</p>;
 return <>{files.some(f=>f.installer_folder==='plans')&&<PlanSearch belm={belm} project={project} files={files}/>} {Object.entries(installerFolders).map(([id,label])=>{
  const items=files.filter(f=>f.installer_folder===id);
  return items.length>0&&<details key={id}><summary>{t(belm&&id==='plans'?"Frühere Spleißpläne (Archiv)":label)} ({items.length})</summary>{items.map(file=><FileActions key={file.id} file={file}/>)}</details>;
 })}</>;
}
export function InstallerDocuments({projects}:{projects:{id:string;name:string}[]}){
 const [chosen,setChosen]=useState('');
 const id=projects.length===1?projects[0].id:projects.some(p=>p.id===chosen)?chosen:'';
 return <section className="installer-docs"><ProjectPicker projects={projects} id={id} onChange={setChosen}/>
 {projects.some(p=>p.id===id&&p.name==='Belm-Vehrte')&&<BelmSpliceNotice/>}
 {id&&<FolderList belm={projects.some(p=>p.id===id&&p.name==='Belm-Vehrte')} key={id} project={id}/>}</section>;
}
