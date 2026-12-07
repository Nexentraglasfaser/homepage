import {BelmSplitter} from './BelmSplitter';
import {useInstallerText} from './installer-language';
import {useEffect,useState} from 'react';
import {operationsClient} from './operations-client';

type PlanLine={cabinet?:string;units?:string;cabinetCassette?:string;houseCassette?:string;fiber?:string;feed?:string;splitter?:string;output?:string;label?:string};
export type Row={plan:{lines:PlanLine[]};source_label:string;source_version:string};
export function SpliceAllocation({record,offline=false,cached,showSource=true,belm=false}:{record:string;belm?:boolean;offline?:boolean;cached?:Row[];showSource?:boolean}){
 const t=useInstallerText();
 const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(false);
 useEffect(()=>{
  let active=true;setRows(cached??[]);setError(false);if(offline){setError(!cached);return;}
  void (async()=>{try{
   const c=await operationsClient(),r=await c.rpc('ops_splice_plan',{p_record:record});
   if(r.error)throw r.error;if(active)setRows(r.data||[]);
  }catch{if(active)setError(true);}})();
  return()=>{active=false;};
 },[record,offline,cached]);
 if(error)return <p role="status">{t("Die zusätzlichen Planbelegungen sind zurzeit nicht abrufbar.")}</p>;
 if(!rows.length)return null;
 return <section className="ops-source-detail"><details open><summary><strong>{t("Spleißplan / Belegung")}</strong></summary>
 {rows.map((row,i)=><PlanValues key={i} row={row} belm={belm} showSource={showSource}/>)}
 </details></section>;
}

export function PlanValues({row,showSource=true,belm=false}:{row:Row;belm?:boolean;showSource?:boolean}){
 const t=useInstallerText();return <div>{row.plan.lines.map((l,j)=>{
 const match=belm && l.splitter?.match(/^(\d+:\d+)\s+Nr\.?\s*(\d+)$/i);
 const range=l.output?.match(/^(\d+)\s*[-–]\s*(\d+)$/);
 const outputs=range ? (range[1]===range[2]?range[1]:range[1]+'–'+range[2]) : l.output||'';
 return <div key={j}>
 {match && <BelmSplitter type={match[1]} number={match[2]} outputs={outputs}/>}
 <p><strong>{[l.cabinet&&'NVT '+l.cabinet,l.units&&l.units+' WE',l.label].filter(Boolean).join(' · ')}</strong></p>
 <p>{[l.fiber&&t('Hausfaser ')+l.fiber,!match&&l.splitter&&(belm?t('MUX / Splitter')+' ':'Splitter ')+l.splitter,!match&&l.output&&t('Ausgang ')+l.output,l.feed&&t('HK-Faser ')+l.feed].filter(Boolean).join(' · ')||t("Faserbelegung im Plan offen")}</p>
 <p>{[l.cabinetCassette&&t('NVT-Kassette ')+l.cabinetCassette,l.houseCassette&&t('HA-Kassette ')+l.houseCassette].filter(Boolean).join(' · ')}</p>
 </div>})}<small>{showSource?[row.source_label,row.source_version].filter(Boolean).join(" · "):row.source_version}</small></div>;}
