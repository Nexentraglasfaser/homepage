import {useEffect,useState} from 'react';
import {operationsClient} from './operations-client';
import {installerFolders,type InstallerFolder} from './project-files';
import {saveBlob} from './PhotoCapture';

type FileRow={id:string;name:string;mime:string;path:string;installer_folder:InstallerFolder};
function FileActions({file}:{file:FileRow}){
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
   const client=await operationsClient();
   const result=await client.storage.from('project-files').download(file.path);
   if(result.error||!result.data)throw Error();
   if(!preview){saveBlob(result.data,file.name);return;}
   if(sheet){
    const {Workbook}=await import('exceljs'),book=new Workbook();
    await book.xlsx.load(await result.data.arrayBuffer());
    const page=book.worksheets.find(s=>s.state==='visible');if(!page)throw Error();
    setGrid(Array.from({length:Math.min(page.rowCount,50)},(_,i)=>Array.from({length:Math.min(page.columnCount,16)},(_,j)=>page.getCell(i+1,j+1).text)));
   }
   setBlob(result.data);setOpen(true);
  }catch{setError('Datei konnte nicht geöffnet werden. Bitte Projektfreigabe und Verbindung prüfen.');}
  finally{setBusy(false);}
 }
 return <article><strong>{file.name}</strong><div><button disabled={busy} onClick={()=>open?(setOpen(false),setBlob(null),setUrl('')):void get(true)}>{open?'Vorschau schließen':'Ansehen'}</button>
 <button disabled={busy} onClick={()=>void get(false)}>Herunterladen</button></div>{error&&<p role="alert">{error}</p>}
 {open&&(sheet?<><small>Auszug aus dem ersten sichtbaren Tabellenblatt</small><div className="installer-sheet"><table><tbody>{grid.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>:url&&(file.mime.startsWith('image/')?<img src={url} alt={file.name}/>:<iframe src={url} title={file.name}/>))}</article>;
}
function FolderList({project}:{project:string}){
 const [files,setFiles]=useState<FileRow[]|null>(null),[error,setError]=useState(false);
 useEffect(()=>{
  let active=true;void (async()=>{
   try{const c=await operationsClient(),r=await c.from('ops_project_files').select('id,name,mime,path,installer_folder').eq('project_id',project).not('installer_folder','is',null).order('name');
    if(r.error)throw r.error;if(active)setFiles(r.data as FileRow[]);}
   catch{if(active)setError(true);}
  })();return()=>{active=false;};
 },[project]);
 if(error)return <p role="alert">Projektunterlagen konnten nicht geladen werden.</p>;
 if(!files)return <p role="status">Unterlagen werden geladen …</p>;
 if(!files.length)return <p>Für dieses Projekt sind noch keine Montageunterlagen freigegeben.</p>;
 return <>{Object.entries(installerFolders).map(([id,label])=>{
  const items=files.filter(f=>f.installer_folder===id);
  return items.length>0&&<details key={id}><summary>{label} ({items.length})</summary>{items.map(file=><FileActions key={file.id} file={file}/>)}</details>;
 })}</>;
}
export function InstallerDocuments(){
 const [projects,setProjects]=useState<{id:string;name:string}[]>([]),[id,setId]=useState(''),[error,setError]=useState(false);
 useEffect(()=>{
  let active=true;void (async()=>{
   try{const c=await operationsClient(),r=await c.from('ops_projects').select('id,name').order('name');if(r.error)throw r.error;
    if(active){setProjects(r.data);if(r.data.length===1)setId(r.data[0].id);}}
   catch{if(active)setError(true);}
  })();return()=>{active=false;};
 },[]);
 return <section className="installer-docs"><label>Projekt auswählen<select value={id} onChange={e=>setId(e.target.value)}><option value="">Projekt wählen</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 {error&&<p role="alert">Projekte konnten nicht geladen werden.</p>}{id&&<FolderList key={id} project={id}/>}</section>;
}
