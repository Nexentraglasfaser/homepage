import {renderHeif} from './heif-preview';

import {signatureType} from './image-signature';

async function decodes(blob:Blob){
 const url=URL.createObjectURL(blob);
 try{const img=new Image();img.src=url;await img.decode();return img.naturalWidth>0 && img.naturalHeight>0;}
 catch{return false;}
 finally{URL.revokeObjectURL(url);}
}

export async function readablePhoto(source:Blob){
 const bytes=await source.arrayBuffer();
 const mime=signatureType(new Uint8Array(bytes,0,Math.min(48,bytes.byteLength)));
 if(!mime||bytes.byteLength!==source.size)throw Error('Keine vollständigen Bilddaten');
 // A fresh in-memory Blob avoids stale WebKit file handles after a cold start.
 const original=new Blob([bytes],{type:mime});
 if(await decodes(original))return {original,display:original};
 if(mime==='image/heif'||mime==='image/heic'){
  const display=await renderHeif(original);
  if(await decodes(display))return {original,display};
 }
 throw Error('Bilddaten lassen sich nicht dekodieren');
}
