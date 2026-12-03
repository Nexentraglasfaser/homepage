import {describe,expect,it} from 'vitest';
import {signatureType} from '../src/image-signature';

describe('Dateisignatur für die Fotovorschau',()=>{
 it('erkennt JPEG ohne Dateinamen',()=>expect(signatureType(Uint8Array.of(255,216,255,224))).toBe('image/jpeg'));
 it('erkennt HEIF auch mit generischer Marke und HEIC-Kompatibilität',()=>{
  expect(signatureType(new TextEncoder().encode('0000ftypisom0000mif1heic'))).toBe('image/heic');
 });
 it('behandelt eine Fehlerseite nicht als Foto',()=>expect(signatureType(new TextEncoder().encode('<html>'))).toBeUndefined());
});
