import {pipeValue} from './installer-pipe';
import {useInstallerText} from './installer-language';
import {useState} from 'react';
import {blownLength,type CableValues, type CableField} from './cable-measurement';

export function CableMeasurements({values,change,units,pipe,editable,installerView=false}:{
 values:CableValues; change:(key:CableField,value:string)=>void; units:string; pipe:string; editable:boolean; installerView?:boolean;
}) {
 const t=useInstallerText();
 const [differentUnits,setDifferentUnits]=useState(Boolean(values.actualUnits));
 const distance=blownLength(values.meterStart,values.meterEnd);
 return <fieldset id="cable-measurements" tabIndex={-1} className="ops-edit-grid cable-entry" disabled={!editable}>
  <legend>{t("Kabel und Einblasstrecke")}</legend>
  <label>{t("Startmarkierung am Kabel (m)")}<input inputMode="decimal" placeholder={t("Meter eingeben")} value={values.meterStart} onChange={e=>change('meterStart',e.target.value)}/></label>
  <label>{t("Endmarkierung am Kabel (m)")}<input inputMode="decimal" placeholder={t("Meter eingeben")} value={values.meterEnd} onChange={e=>change('meterEnd',e.target.value)}/></label>
  <div className="cable-distance"><span>{t("Eingeblasene Strecke")}</span><output aria-label={t("Eingeblasene Strecke")}>{distance===null?'—':distance.toLocaleString('de-DE')+t(" m")}</output></div>
  <label>{t("Faseranzahl im Kabel")}<input inputMode="numeric" placeholder={t("Anzahl eingeben")} value={values.fiberCount} onChange={e=>change('fiberCount',e.target.value)}/></label>
  <label>{t(installerView?"Pipe vor Ort":"Rohrfarbe vor Ort")}<input maxLength={1000} placeholder={t("Farbe eingeben")} value={installerView?pipeValue(values.actualPipe):values.actualPipe} onChange={e=>change('actualPipe',e.target.value)}/>{pipe && <small>{t("Laut Plan: ")}{installerView?pipeValue(pipe):pipe}</small>}</label>
  <div className="cable-units"><small>{t("Wohneinheiten laut Plan: ")}{units || t("nicht hinterlegt")}</small>
   <label className="cable-toggle"><input type="checkbox" checked={differentUnits} onChange={e=>{setDifferentUnits(e.target.checked); if(!e.target.checked) change('actualUnits','');}}/>{t(" Abweichende Wohneinheiten")}</label>
   {differentUnits && <label>{t("Tatsächliche Wohneinheiten")}<input inputMode="numeric" placeholder={t("Anzahl eingeben")} value={values.actualUnits} onChange={e=>change('actualUnits',e.target.value)}/></label>}
  </div>
 </fieldset>;
}
