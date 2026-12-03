import {useMemo,useState} from 'react';
import {saveBlob} from './save-blob';

export function OriginalActions({original,name}:{original:Blob;name:string}){
 const [feedback,setFeedback]=useState('');
 const file=useMemo(()=>original instanceof File&&original.name===name?original:new File([original],name,{type:original.type}),[original,name]);
 let shareable=false;
 try{shareable=typeof navigator.share==='function'&&Boolean(navigator.canShare?.({files:[file]}));}catch{/* File download remains available. */}
 async function share(){
  setFeedback('');
  try{await navigator.share({files:[file]});}
  catch(error){if((error as Error).name!=='AbortError')setFeedback('Teilen ist auf diesem Gerät gerade nicht möglich. Über „Original sichern“ kannst du die Datei herunterladen.');}
 }
 return <div className="original-actions">
 {shareable&&<button type="button" onClick={()=>void share()}>Original teilen</button>}
 <button type="button" onClick={()=>{saveBlob(original,name);setFeedback('Download gestartet. Den Speicherort wählt dein Gerät.');}}>Original sichern</button>
 {shareable&&<small>Im Teilen-Menü auf dem iPhone „Bild sichern“ wählen, sofern angeboten.</small>}
 {feedback&&<small role="status">{feedback}</small>}
 </div>;
}
