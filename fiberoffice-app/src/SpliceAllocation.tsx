import {useEffect,useState} from 'react';
import {operationsClient} from './operations-client';

type PlanLine={cabinet?:string;units?:string;cabinetCassette?:string;houseCassette?:string;fiber?:string;feed?:string;splitter?:string;output?:string;label?:string};
export type Row={plan:{lines:PlanLine[]};source_label:string;source_version:string};
export function SpliceAllocation({record}:{record:string}){
 const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(false);
 useEffect(()=>{
  let active=true;setRows([]);setError(false);
  void (async()=>{try{
   const c=await operationsClient(),r=await c.rpc('ops_splice_plan',{p_record:record});
   if(r.error)throw r.error;if(active)setRows(r.data||[]);
  }catch{if(active)setError(true);}})();
  return()=>{active=false;};
 },[record]);
 if(error)return <p role="status">Die zusätzlichen Planbelegungen sind zurzeit nicht abrufbar.</p>;
 if(!rows.length)return null;
 return <section className="ops-source-detail"><details open><summary><strong>Spleißplan / Belegung</strong></summary>
 {rows.map((row,i)=><PlanValues key={i} row={row}/>)}
 </details></section>;
}

export function PlanValues({row}:{row:Row}){return <div>{row.plan.lines.map((l,j)=><div key={j}>
 <p><strong>{[l.cabinet&&'NVT '+l.cabinet,l.units&&l.units+' WE',l.label].filter(Boolean).join(' · ')}</strong></p>
 <p>{[l.fiber&&'Hausfaser '+l.fiber,l.splitter&&'Splitter '+l.splitter,l.output&&'Ausgang '+l.output,l.feed&&'HK-Faser '+l.feed].filter(Boolean).join(' · ')||'Faserbelegung im Plan offen'}</p>
 <p>{[l.cabinetCassette&&'NVT-Kassette '+l.cabinetCassette,l.houseCassette&&'HA-Kassette '+l.houseCassette].filter(Boolean).join(' · ')}</p>
 </div>)}<small>{row.source_label} · {row.source_version}</small></div>;}
