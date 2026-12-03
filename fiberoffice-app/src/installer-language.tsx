import {createContext,useContext,useLayoutEffect,useState} from 'react';
import messages from './installer-tr.json';

type Language='de'|'tr';
const setting='fiber.installer.language';
const LanguageContext=createContext<{language:Language;choose:(lang:Language)=>void}|null>(null);
const turkish:Record<string,string>=messages;
export function installerText(language:Language,text:string){
 if(language==='de')return text;
 const progress=/^Übertragung (\d+) %$/.exec(text);
 if(progress)return 'Aktarım %'+progress[1];
 if(/^\d{2}:\d{2}(–\d{2}:\d{2})? Uhr$/.test(text))return text.slice(0,-4);
 const key=text.trim();
 return Object.hasOwn(turkish,key)?text.replace(key,()=>turkish[key]):text;
}
export function useInstallerText(){
 const language=useContext(LanguageContext)?.language??'de';
 return (text:string)=>installerText(language,text);
}
export function InstallerLanguage({children}:{children:React.ReactNode}){
 const [language,setLanguage]=useState<Language>(()=>{try{return localStorage.getItem(setting)==='tr'?'tr':'de';}catch{return 'de';}});
 useLayoutEffect(()=>{document.documentElement.lang=language;},[language]);
 function choose(value:Language){
  setLanguage(value);
  try{localStorage.setItem(setting,value);}catch{/* The choice still works for this session. */}
 }
 return <LanguageContext.Provider value={{language,choose}}><LanguageSwitch/>{children}</LanguageContext.Provider>;
}
export function LanguageSwitch(){
 const context=useContext(LanguageContext);if(!context)return null;
 return <div className="installer-language" role="group" aria-label="Sprache / Dil">
 {(['de','tr'] as const).map(code=><button type="button" key={code} lang={code} aria-pressed={context.language===code} onClick={()=>context.choose(code)}>{code==='de'?'Deutsch':'Türkçe'}</button>)}
 </div>;
}
