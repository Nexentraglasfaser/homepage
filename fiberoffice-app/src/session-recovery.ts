/** Network and server failures never imply that saved credentials were revoked. */
export function requiresLogin(error:unknown){
 const e=error as {code?:string;message?:string};
 return ['refresh_token_not_found','refresh_token_already_used','session_not_found','bad_jwt'].includes(e?.code||'') || /Zugang gesperrt oder Anmeldung abgelaufen|Invalid Refresh Token|JWT expired/i.test(e?.message||'');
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
