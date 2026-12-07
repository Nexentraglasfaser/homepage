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

export function BelmDetails({data,network,navigation,compact}:{
  data:BelmPlan; network:ConnectionPlan['network']; navigation:boolean; compact:boolean;
}) {
  const t=useInstallerText();
  const units=data.listUnits===data.planUnits ? data.planUnits :
    t('Hausliste')+' '+(data.listUnits||t('offen'))+' · '+t('Plan')+' '+data.planUnits;
  return <section aria-label={t('Anschlusstechnik')} className="connection-plan">
    <div><h3>{t('Netzverteiler')}</h3>
      {data.planNvt!==data.listNvt && <p><strong>{t('Abweichende NVT-Zuordnung')}</strong><br/>
        {t('Hausliste')} · NVT {data.listNvt} · {data.listSite}<br/>
        {t('Plan')} · NVT {data.planNvt} · {data.planSite}</p>}
      {network?.location ? <p><strong>{data.issue==='handover' ? t('Bau-NVT laut Telefonübergabe')+' · ' : ''}{network.code}</strong><br/>
        {navigation ? <CabinetRoute location={network.location} project="Belm-Vehrte" network={network}/> : network.location}</p>
        : <p>{t('Schrank und Spleißziel vor Anfahrt klären.')}</p>}
    </div>
    <div><h3>{t('Rohr und Strang')}</h3>
      <p>{t('Plan')} · {t('Strang')} {data.strand} · {t('Rohr')} {data.pipe} · {t(data.color)}</p>
      {data.issue && <p><strong>{t('Angabe von Cem')}</strong> · {t('Strang')} {data.listStrand} · {data.listPipe}<br/>{t('Rohr vor Ort prüfen.')}</p>}
    </div>
    <div><h3>{t('Wohneinheiten')} · {units}</h3>
      <p>{t('Hauskabel laut Plan')} · {data.capacity}<br/>
      {t('Belegte HA-Fasern')} · {data.fibers.length} ({data.fibers.join(', ')})</p>
    </div>
    <div><h3>{t('Spleißplan')} · NVT {data.planNvt}</h3>
      {data.issue==='cabinet' && <p><strong>{t('Planreferenz · Spleißziel offen')}</strong></p>}
      <p>{t('Splitter')} 2:32 Nr. {data.splitter} · {t('Ausgänge')} {data.outputs.join(', ')}<br/>
        {t('HK-Faser')} {data.feed} · {t('MUX im Plan nicht angegeben')}</p>
      <p>{t('Kassetten laut Plan')} · A {data.a} / {data.b} · RE {data.re}</p>
    </div>
    {!compact && !navigation && <div><small>{data.planSource} · {data.listSource}</small></div>}
  </section>;
}
