// Tab-local navigation only. Authentication, drafts and record contents remain outside this store.
export function readNavigation(key:string):Record<string,unknown>{
 try{
  const saved=JSON.parse(sessionStorage.getItem('fiber-navigation.v1:'+key)||'{}');
  return saved && typeof saved==='object' && !Array.isArray(saved)?saved:{};
 }catch{return {};}
}
export function saveNavigation(key:string,selection:Record<string,unknown>){
 try{sessionStorage.setItem('fiber-navigation.v1:'+key,JSON.stringify(selection));}catch{/* Storage can be disabled. */}
}
export function navigationKey(...ids:string[]){return JSON.stringify(ids);}
