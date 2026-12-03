import {useInstallerText} from './installer-language';
type Project={id:string;name:string};
export function ProjectPicker({projects,id,onChange}:{projects:Project[];id:string;onChange:(id:string)=>void}){
 const t=useInstallerText();
 return <label>{t("Projekt / Ort")}<select value={id} onChange={e=>onChange(e.target.value)}>
  <option value="">{t("Projekt auswählen")}</option>{[...projects].sort((a,b)=>a.name.localeCompare(b.name,'de',{numeric:true})).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
 </select></label>;
}
