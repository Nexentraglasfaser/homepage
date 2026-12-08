import {assignment,listPipeValue} from './installer-pipe';
import {CabinetRoute} from './JobRoutes';
import {useInstallerText} from './installer-language';
import type {ConnectionPlan} from './ConnectionPlan';

export type BelmPlan = {
  planNvt:string; listNvt:string; planSite:string; listSite:string;
  listUnits:string; planUnits:string; strand:string; pipe:string; color:string;
  listStrand:string; listPipe:string; issue:string; capacity:string; fibers:number[];
  feed:string; splitter:string; outputs:number[]; a:string; b:string; re:string;
  listSource:string; planSource:string;
};

export function BelmSpliceNotice() {
  const t=useInstallerText();
  return <div className="ops-warning">
    <strong>{t('Spleißarbeiten in Belm-Vehrte')}</strong>
    <p>{t('Laut Zeynel wurde hier der Reihe nach gespleißt. Die bisherigen Spleißpläne entfallen für die Ausführung.')}</p>
    <p>{t('MUX / Splitter, Ausgang, Fasern und Kassetten am Verteiler prüfen. Aus der Reihenfolge allein ergibt sich keine Belegung.')}</p>
  </div>;
}

export function BelmDetails({data,network,navigation,compact}:{
  data:BelmPlan; network:ConnectionPlan['network']; navigation:boolean; compact:boolean;
}) {
  const t=useInstallerText();
  const units=data.listUnits===data.planUnits ? data.planUnits :
    t('Hausliste')+' '+(data.listUnits||t('offen'))+' · '+t('Plan')+' '+data.planUnits;
  return <section aria-label={t('Anschlusstechnik')} className="connection-plan">
    <BelmSpliceNotice/>
    <div><h3>{t('Netzverteiler')}</h3>
      {data.planNvt!==data.listNvt && <p><strong>{t('Abweichende NVT-Zuordnung')}</strong><br/>
        {t('Hausliste')} · NVT {data.listNvt} · {data.listSite}<br/>
        {t('Plan')} · NVT {data.planNvt} · {data.planSite}</p>}
      {network?.location ? <p><strong>{data.issue==='handover' ? t('Bau-NVT laut Telefonübergabe')+' · ' : ''}{network.code}</strong><br/>
        {navigation ? <CabinetRoute location={network.location} project="Belm-Vehrte" network={network}/> : network.location}</p>
        : <p>{t('Schrank und Spleißziel vor Anfahrt klären.')}</p>}
    </div>
    <div><h3>{t('Pipe-Belegung')}</h3>
      <p>{t('Plan')} · {assignment(data.strand,[data.pipe,t(data.color)].filter(Boolean).join(' '))}</p>
      {data.issue && <p><strong>{t('Angabe von Cem')}</strong> · {assignment(data.listStrand,listPipeValue(data.listPipe))}<br/>{t('Pipe vor Ort prüfen.')}</p>}
    </div>
    <div><h3>{t('Wohneinheiten')} · {units}</h3>
      <p>{t('Hauskabel laut Plan')} · {data.capacity}</p>
    </div>
    {!compact && !navigation && <div><small>{data.planSource} · {data.listSource}</small></div>}
  </section>;
}
