import {it,expect} from 'vitest';
import {requiresLogin,singleFlightFactory,authIdentityChanged} from '../src/session-recovery';
it('keeps sessions through offline, server and concurrent sync failures',()=>{
 for(const message of ['Failed to fetch','NetworkError','503 Service Unavailable','Anmeldung wurde geändert. Bitte erneut laden.'])expect(requiresLogin(new Error(message))).toBe(false);
 expect(requiresLogin(new Error('Zugang gesperrt oder Anmeldung abgelaufen. Bitte erneut anmelden.'))).toBe(true);
 expect(requiresLogin({code:'refresh_token_not_found'})).toBe(true);
});
it('uses one auth client for simultaneous startup calls',async()=>{
 let count=0;const get=singleFlightFactory(async()=>({id:++count}));const results=await Promise.all([get(),get(),get()]);expect(count).toBe(1);expect(results[0]).toBe(results[2]);
});
it('can recover from failed client initialization',async()=>{
 let count=0;const get=singleFlightFactory(async()=>{if(++count===1)throw Error('offline');return 'ready';});await expect(get()).rejects.toThrow();expect(await get()).toBe('ready');
});
it('does not discard a snapshot when returning to an already signed-in tab',()=>{
 expect(authIdentityChanged('SIGNED_IN','same','same')).toBe(false);
 expect(authIdentityChanged('TOKEN_REFRESHED','same','same')).toBe(false);
 expect(authIdentityChanged('SIGNED_IN','other','same')).toBe(true);
 expect(authIdentityChanged('SIGNED_OUT',undefined,'same')).toBe(true);
});
it('recognizes WebKit transport failures and keeps authorization failures distinct',async()=>{
 const {temporaryConnectionFailure}=await import('../src/session-recovery');
 for(const e of [new TypeError('Load failed'),{message:'TypeError: Failed to fetch'},{name:'AuthRetryableFetchError'}, {status:503},{code:'57014'}])expect(temporaryConnectionFailure(e)).toBe(true);
 for(const e of [{code:'42501',message:'permission denied'}, {code:'refresh_token_not_found'}, new Error('Zugang gesperrt oder Anmeldung abgelaufen')])expect(temporaryConnectionFailure(e)).toBe(false);
 expect(authIdentityChanged('TOKEN_REFRESHED','new','old')).toBe(true);
});
it('times out a stranded read and allows a subsequent attempt',async()=>{
 const {boundedRead,temporaryConnectionFailure}=await import('../src/session-recovery');
 const failure=await boundedRead(new Promise<never>(()=>{}),5).catch(e=>e);
 expect(temporaryConnectionFailure(failure)).toBe(true);
 expect(await boundedRead(Promise.resolve('ready'),50)).toBe('ready');
});

it('renews an expired access token without asking for the password or retrying mutations',async()=>{
 const {readWithSession}=await import('../src/session-recovery');
 const initial={user:{id:'a'},access_token:'old'},next={...initial,access_token:'new'};
 let reads=0,renew=0;
 const auth={getSession:async()=>({data:{session:initial},error:null}),refreshSession:async()=>{renew++;return {data:{session:next},error:null};}};
 expect(await readWithSession(auth,async()=>{if(!reads++)throw Error('JWT expired');return 'route';})).toBe('route');
 expect(renew).toBe(1);expect(reads).toBe(2);
 const denied=async()=>{throw Object.assign(Error('Kein Zugriff'),{code:'42501'});};
 await expect(readWithSession(auth,denied)).rejects.toThrow('Kein Zugriff');expect(renew).toBe(1);
});
it('propagates temporary session read errors and rejects an account change during renewal',async()=>{
 const {readWithSession}=await import('../src/session-recovery');
 const failure=new TypeError('Load failed');let count=0;
 const auth={getSession:async()=>({data:{session:null},error:failure}),refreshSession:async()=>{throw Error('unexpected');}};
 await expect(readWithSession(auth,async()=>true)).rejects.toBe(failure);
 await expect(readWithSession({...auth,getSession:async()=>({data:{session:{user:{id:count++?'new':'old'},access_token:'a'}},error:null})},async()=>{throw Error('JWT expired');})).rejects.toThrow('Anmeldung wurde geändert');
});
