import {LanguageSwitch,useInstallerText} from './installer-language';
import {OriginalActions} from './OriginalActions';
import {decoderLicense} from './heif-preview';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';

export function OriginalPhoto({blob,display,name,close,children}:{blob:Blob;display:Blob;name:string;close:()=>void;children?:React.ReactNode}){
 const t=useInstallerText();
 const dialog=useRef<HTMLDialogElement>(null),view=useRef<HTMLDivElement>(null);
 const [url,setUrl]=useState(''),[width,setWidth]=useState(0),[natural,setNatural]=useState(0),[failed,setFailed]=useState(false);
 const pointers=useRef(new Map<number,{x:number;y:number}>());
 const anchor=useRef<{x:number;y:number;left:number;top:number}|null>(null);
 useEffect(()=>{const u=URL.createObjectURL(display);setUrl(u);setFailed(false);dialog.current?.showModal();return()=>URL.revokeObjectURL(u);},[display]);
 function zoom(next:number,x?:number,y?:number){
  const v=view.current;if(!v||!width)return;
  const px=x??v.clientWidth/2,py=y??v.clientHeight/2;
  const w=Math.min(Math.max(v.clientWidth,natural*8),Math.max(1,next));
  anchor.current={x:px,y:py,left:(v.scrollLeft+px)*w/width,top:(v.scrollTop+py)*w/width};setWidth(w);
 }
 useLayoutEffect(()=>{const a=anchor.current;if(view.current&&a){view.current.scrollLeft=a.left-a.x;view.current.scrollTop=a.top-a.y;anchor.current=null;}},[width]);
 function move(e:React.PointerEvent<HTMLDivElement>){
  const v=e.currentTarget,pts=pointers.current,last=pts.get(e.pointerId);if(!last)return;
  const other=[...pts.entries()].find(([id])=>id!==e.pointerId)?.[1];
  if(other){const r=v.getBoundingClientRect(),before=Math.hypot(last.x-other.x,last.y-other.y);
   if(before>2)zoom(width*Math.hypot(e.clientX-other.x,e.clientY-other.y)/before,(e.clientX+other.x)/2-r.left,(e.clientY+other.y)/2-r.top);
  }else{v.scrollLeft+=last.x-e.clientX;v.scrollTop+=last.y-e.clientY;}
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
 }
 return <dialog ref={dialog} className="original-photo" aria-label={t("Originalfoto prüfen")} onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
 <header><LanguageSwitch/><strong>{name}</strong><button type="button" onClick={close}>{t("Schließen")}</button></header>
 <div role="group" aria-label={t("Bildgröße")}><button type="button" disabled={!natural} onClick={()=>zoom(width/1.5)}>−</button><button type="button" disabled={!natural} onClick={()=>zoom(natural)}>1:1</button><button type="button" disabled={!natural} onClick={()=>zoom(width*1.5)}>+</button><button type="button" disabled={!natural} onClick={()=>zoom(view.current!.clientWidth)}>{t("Einpassen")}</button></div>
 <div ref={view} className="original-viewport" tabIndex={0} aria-label={t("Verschiebbarer Bildausschnitt")} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});}} onPointerMove={move} onLostPointerCapture={e=>pointers.current.delete(e.pointerId)}>
 {url&&<img src={url} alt={name} draggable={false} style={{width:width||'100%'}} onLoad={e=>{setNatural(e.currentTarget.naturalWidth);setWidth(Math.min(e.currentTarget.naturalWidth,view.current!.clientWidth));}} onError={()=>setFailed(true)}/>}</div>
 {display!==blob&&<small>{t("HEIF-Decoder · ")}<a href={decoderLicense} download="libheif-Lizenz.txt">{t("Lizenz")}</a> · <a href="https://github.com/catdad-experiments/libheif-js" target="_blank" rel="noreferrer">{t("Quellcode")}</a></small>}
 {failed&&<p>{t("Dieses Bildformat lässt sich auf diesem Gerät nicht anzeigen.")}</p>}
 <OriginalActions original={blob} name={name}/>{children}
 </dialog>;
}
