export function signatureType(bytes:Uint8Array):string|undefined {
 if(bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff)return 'image/jpeg';
 if(bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10')return 'image/png';
 const brands=String.fromCharCode(...bytes.slice(4,48));
 if(brands.startsWith('ftyp')){
  if(/heic|heix|hevc|hevx/.test(brands))return 'image/heic';
  if(/mif1|msf1/.test(brands))return 'image/heif';
 }
}
