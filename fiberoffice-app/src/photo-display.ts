import {renderHeif} from './heif-preview';

export function signatureType(bytes:Uint8Array):string|undefined {
 if(bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff)return 'image/jpeg';
 if(bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10')return 'image/png';
 const brands=String.fromCharCode(...bytes.slice(4,48));
 if(brands.startsWith('ftyp') && /heic|heix|hevc|hevx|mif1|msf1/.test(brands))return 'image/heif';
}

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
 if(mime==='image/heif'){
  const display=await renderHeif(original);
  if(await decodes(display))return {original,display};
 }
 throw Error('Bilddaten lassen sich nicht dekodieren');
}
