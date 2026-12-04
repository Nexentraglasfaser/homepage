/** Network and server failures never imply that saved credentials were revoked. */
export function accessTokenExpired(error:unknown){
 const e=error as {message?:string;details?:string};
 return /JWT (?:has )?expired|token (?:has )?expired|expired JWT/i.test([e?.message,e?.details].join(' '))&&!/refresh token/i.test(e?.message||'');
}
export function requiresLogin(error:unknown){
 const e=error as {code?:string;message?:string};
 return ['refresh_token_not_found','refresh_token_already_used','session_not_found','bad_jwt'].includes(e?.code||'') || /Zugang gesperrt oder Anmeldung abgelaufen|Invalid Refresh Token/i.test(e?.message||'');
}
export function singleFlightFactory<T>(create:()=>Promise<T>){
 let pending:Promise<T>|undefined;
 return ()=>pending??(pending=create().catch(error=>{pending=undefined;throw error;}));
}
export function authIdentityChanged(event:string,userId:string|undefined,previous:string|undefined){
 return event==='SIGNED_OUT'||event==='USER_UPDATED'||(!!userId&&userId!==previous);
}

export function temporaryConnectionFailure(error: unknown) {
 const e = error as {name?: string; status?: number; code?: string; message?: string};
 if (!e || requiresLogin(e)) return false;
 return e.name === 'AuthRetryableFetchError' || e.name === 'TimeoutError' || e.name === 'AbortError' ||
   ([408,429].includes(e.status ?? 0) || (Number(e.status)>=500 && Number(e.status)<600)) || e.code === '57014' ||
   /load failed|failed to fetch|fetch failed|networkerror|network request failed|network connection was lost|internet connection appears to be offline|statement timeout|request timed out|service unavailable|gateway timeout|bad gateway/i.test(e.message ?? '');
}

// WebKit can suspend an in-flight read when the device locks. Bound the wait
// without replaying a mutation or cancelling a token refresh owned by the SDK.
export async function boundedRead<T>(read: PromiseLike<T>, milliseconds = 30000): Promise<T> {
 let timer: ReturnType<typeof setTimeout> | undefined;
 try {
  return await Promise.race([read, new Promise<never>((_, reject) => {
   timer = setTimeout(() => reject(new DOMException('Request timed out', 'TimeoutError')), milliseconds);
  })]);
 } finally {clearTimeout(timer);}
}

type SessionIdentity={access_token:string;user:{id:string}};
type SessionResult={data:{session:SessionIdentity|null};error:unknown};
type ReadAuth={getSession:()=>Promise<SessionResult>;refreshSession:()=>Promise<SessionResult>};

/** Only for idempotent reads. The SDK manages rotating refresh tokens and the cross-tab auth lock. */
export async function readWithSession<T>(auth:ReadAuth,read:()=>Promise<T>):Promise<T>{
 const checked=async(pending:Promise<SessionResult>)=>{
  const result=await boundedRead(pending);
  if(result.error)throw result.error;
  if(!result.data.session)throw Object.assign(Error('Bitte erneut anmelden.'),{code:'session_not_found'});
  return result.data.session;
 };
 const before=await checked(auth.getSession());
 try{return await read();}catch(e){if(!accessTokenExpired(e))throw e;}
 const current=await checked(auth.getSession());
 if(current.user.id!==before.user.id)throw Error('Anmeldung wurde geändert. Bitte erneut laden.');
 if(current.access_token===before.access_token){
  const next=await checked(auth.refreshSession());
  if(next.user.id!==before.user.id)throw Error('Anmeldung wurde geändert. Bitte erneut laden.');
 }
 return read();
}
