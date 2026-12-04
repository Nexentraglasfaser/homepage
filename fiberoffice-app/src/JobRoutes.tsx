import {useInstallerText} from './installer-language';
import {MapPin} from 'lucide-react';
import type {OperationRecord} from './operations-model';
import type {ConnectionPlan} from './ConnectionPlan';
import {jobAddress} from './job-address';
import {cabinetRoute} from './cabinet-route';

export function HouseRoute({record,id,showContact}: {record:OperationRecord; id?:string; showContact?:boolean}) {
 const t=useInstallerText();
  const {address,locality,href}=jobAddress(record);
  return <>
    <h2 id={id} aria-label={address}>{href
      ? <a className="job-map-link" href={href} target="_blank" rel="noopener noreferrer"
          aria-label={t("Fahrtroute zum Haus: ")+address+', '+locality}>{address} <MapPin size={18} aria-hidden="true"/></a>
      : address}</h2>
    <p>{locality || t("Ortsangabe fehlt")}{showContact && <><br/>{record.customer || t("Kontakt nicht hinterlegt")}</>}</p>
  </>;
}

export function CabinetRoute({location,project,network}: {location:string; project:string; network?:ConnectionPlan['network']}) {
 const t=useInstallerText();
  const route=cabinetRoute(location,project,network);
  const label=location.replace(/\s*\((?:vorläufiger (?:Listen|Tageslisten)hinweis|Standort laut Lageplan)\)\s*$/i,'');
  const removedProvisional=label!==location&&/vorläufig/i.test(location);
  if(!route)return <>{label}{removedProvisional&&<small>{t("Standorthinweis vorläufig")}</small>}</>;
  return <><a className="job-map-link" href={route.href} target="_blank" rel="noopener noreferrer"
    aria-label={t("Fahrtroute zum NVT")+(route.approximate?t(" bis zum Orientierungspunkt"):'')+': '+route.anchor}>
    {label} <MapPin size={16} aria-hidden="true"/></a>
    {route.approximate && <small>{t("Fahrtroute bis ")}{route.anchor}{t(". Lagehinweis vor Ort beachten.")}</small>}
    {(route.provisional || removedProvisional) && !/vorläufig/i.test(label) && <small>{t("Standorthinweis vorläufig")}</small>}
  </>;
}
