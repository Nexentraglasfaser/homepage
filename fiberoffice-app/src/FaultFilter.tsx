import {faultCounts,faultTypes,type FaultType} from './fault-types';
import {useInstallerText} from './installer-language';
import type {OperationRecord} from './operations-model';
export function FaultFilter({rows,value,change}:{rows:OperationRecord[];value:FaultType|'';change:(v:FaultType|'')=>void}){
 const t=useInstallerText();
 const counts=faultCounts(rows);
 return <label className="ops-fault-filter">{t("Fehlerart")}
  <select value={value} aria-label={t("Fehlerart")} onChange={e=>change(e.target.value as FaultType|'')}>
   <option value="">{t("Alle Fehlerarten")} ({rows.length})</option>
   {faultTypes.map(type=><option key={type} value={type}>{t(type)} ({counts[type]})</option>)}
  </select>
  {Object.values(counts).reduce((a,b)=>a+b,0)>rows.length&&<small>{t("Eine Adresse kann mehrere Fehlerarten haben.")}</small>}
 </label>;
}
