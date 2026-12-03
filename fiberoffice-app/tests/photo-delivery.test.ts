import {describe,expect,it,vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import {sendOriginal} from '../src/photo-delivery';
import type {Capture} from '../src/photo-queue';

const photo:Capture={id:'capture',owner:'owner',tenant:'tenant',record:'address',taken:'2026-12-03T08:00:00Z',name:'Bild.png',mime:'',original:new Blob([Uint8Array.of(137,80,78,71,13,10,26,10)])};
const config={supabaseUrl:'https://example.invalid',supabaseKey:'test'};
describe('Bestehende Offlineaufnahmen',()=>{
 it('bewahrt Original, Aufnahme-ID und Anschluss auch bei fehlendem MIME-Typ',async()=>{
  const upload=vi.fn().mockResolvedValue({error:null}),rpc=vi.fn().mockResolvedValue({data:'receipt'});
  const client={storage:{from:()=>({upload})},rpc} as unknown as SupabaseClient;
  expect(await sendOriginal(photo,client,'test',config,()=>{})).toBe('receipt');
  expect(upload).toHaveBeenCalledWith('tenant/address/capture',await photo.original!.arrayBuffer(),{contentType:'image/png',cacheControl:'0',upsert:false});
  expect(rpc).toHaveBeenCalledWith('ops_confirm_photo',{p_owner:'owner',p_record:'address',p_capture:'capture',p_taken:photo.taken,p_name:'Bild.png'});
 });
 it('verwendet bei falsch bezeichnetem iPhone-Foto dessen Dateisignatur',async()=>{
  const upload=vi.fn().mockResolvedValue({error:null}),rpc=vi.fn().mockResolvedValue({data:'receipt'});
  const client={storage:{from:()=>({upload})},rpc} as unknown as SupabaseClient;
  const original=new Blob([Uint8Array.of(0,0,0,20),new TextEncoder().encode('ftypheic')],{type:'image/jpeg'});
  await sendOriginal({...photo,name:'image.jpg',mime:'image/jpeg',original},client,'test',config,()=>{});
  expect(upload).toHaveBeenCalledWith('tenant/address/capture',await original.arrayBuffer(),expect.objectContaining({contentType:'image/heic'}));
 });
 it('liest nach verlorener Quittung zuerst die bestehende Zuordnung zurück',async()=>{
  const upload=vi.fn(),rpc=vi.fn().mockResolvedValue({data:'receipt'}),client={storage:{from:()=>({upload})},rpc} as unknown as SupabaseClient;
  expect(await sendOriginal({...photo,error:'Verbindung unterbrochen'},client,'test',config,()=>{})).toBe('receipt');
  expect(upload).not.toHaveBeenCalled();
 });
});
