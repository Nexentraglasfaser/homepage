import decoderUrl from 'libheif-js/libheif-wasm/libheif-bundle.mjs?url';
import noticeUrl from 'libheif-js/libheif-wasm/LICENSE?url';
export const decoderLicense=noticeUrl;
type Frame={get_width():number;get_height():number;display:(image:ImageData,done:(result:ImageData|null)=>void)=>void;free():void};
type Library={HeifDecoder:new()=>{decode:(input:Uint8Array)=>Frame[]}};
let decoder:Promise<Library>|undefined;
export async function renderHeif(blob:Blob):Promise<Blob>{
 // The standalone upstream module includes its WASM and is cached by the PWA.
 decoder??=import(/* @vite-ignore */ decoderUrl).then(m=>m.default()).catch(e=>{decoder=undefined;throw e;});
 const lib=await decoder,frames=new lib.HeifDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
 try{
  const frame=frames[0],w=frame?.get_width(),h=frame?.get_height();
  if(!w||!h||w*h>64000000)throw Error('Bildgröße nicht unterstützt');
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Kein Bildspeicher');
  const pixels=ctx.createImageData(w,h);
  const decoded=await new Promise<ImageData>((resolve,reject)=>frame.display(pixels,data=>data?resolve(data):reject(Error('Dekodierung fehlgeschlagen'))));
  ctx.putImageData(decoded,0,0);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Kein Bildspeicher')),'image/png'));
 }finally{frames.forEach(f=>f.free());}
}
