import {BelmDetails, BelmSpliceNotice, type BelmPlan} from './BelmPlan';
import {useInstallerText} from './installer-language';
import {CabinetRoute} from './JobRoutes';
import {distributorLocation, locationForDistributor} from './distributor-location';
import type {OperationRecord} from './operations-model';

type Evidence = {status?: 'verified' | 'provisional'; source?: string};
type Splice = Evidence & {
  mux?: string; splitter?: string; port?: string;
  inputFiber?: string; customerFiber?: string; target?: string;
};
type Cassette = Evidence & {side?: string; number?: string; planSide?: string; planPosition?: string};
export type ConnectionPlan = {
  project: string; reference: string; recordId?: string; officialReference?: string;
  belm?: BelmPlan;
  documentedHouse?: {street:string; number:string; postcode:string; city:string};
  network?: Evidence & {code?: string; location?: string; coordinates?: {lat:number;lng:number}; locationStatus?: Evidence['status']; locationSource?: string};
  cassette?: Cassette;
  splice?: Splice & {rows?: Splice[]};
};

export function hasPlanProject(project: string) {
  return ['Dortmund', 'Münster', 'Bad Sassendorf', 'Recklinghausen-Süd', 'Belm-Vehrte'].includes(project);
}

function verified(value?: Evidence) {
  return value?.status === 'verified' && Boolean(value.source?.trim());
}

function Source({value}: {value?: Evidence}) {
 const t=useInstallerText();
  if (!value?.source) return null;
  return <details><summary>{t("Quelle")}</summary><small>{value.source}</small></details>;
}

function CassetteDetails({box, candidate, showSource}: {box?: Cassette; candidate: boolean; showSource:boolean}) {
 const t=useInstallerText();
  return <div>
    <h3>{t("Kassette")}</h3>
    {(box?.planSide || box?.planPosition) && <p>{candidate && t("Vorläufig · ")}{t("Planseite ")}{box.planSide || t("offen")}{t(" · Planposition ")}{box.planPosition || t("offen")}
    </p>}
    <p>{verified(box) && box?.side && <>{t("Seite ")}{box.side} · </>}{t("Physische Kassette ")}{verified(box) && box?.number ? box.number : t("offen")}</p>
    {showSource&&<Source value={box}/>}
  </div>;
}

function SpliceDetails({splice, project, candidate, showSource}: {splice?: ConnectionPlan['splice']; project: string; candidate: boolean; showSource:boolean}) {
 const t=useInstallerText();
  const rows = splice?.rows?.length ? splice.rows : splice ? [splice] : [];
  return <div><h3>{t("Spleißen an")}</h3>
    {rows.length ? rows.map((row, i) => {
      const evidence = {status: row.status ?? splice?.status, source: row.source ?? splice?.source};
      const fields = [['MUX', row.mux], ['Splitter', row.splitter], ['Port/Ausgang', row.port],
        ['Eingangsfaser', row.inputFiber], ['Kundenfaser', row.customerFiber]];
      const planOnly = project !== 'Dortmund' && !candidate && evidence.status === 'provisional' && Boolean(evidence.source);
      const labels = fields.filter(([, value]) => value).map(([label, value]) => t(label!) + ' ' + value);
      return <div key={i}>
        {(verified(evidence) && !candidate) || planOnly
          ? <>{planOnly && <p><strong>{t("Planbelegung · Freigabe und Belegung vor Ort prüfen")}</strong></p>}{labels.length > 0 && <p>{labels.join(' · ')}</p>}
              {row.target && <p>{row.target}</p>}{!labels.length && !row.target && <p>{t("Spleißziel offen")}</p>}</>
          : <p>{t("Spleißziel offen · Zuordnung prüfen")}</p>}
        {showSource&&<Source value={evidence}/>}
      </div>;
    }) : <p>{project === 'Dortmund' ? t("Splitter / Faser offen") : t("MUX / Splitter offen")}</p>}
  </div>;
}

export function matchingConnectionPlan(record:OperationRecord) {
  const stored = record.connectionPlan;
  const house = stored?.documentedHouse;
  const matchesDocumentedHouse = house && ['street','number','postcode','city'].every(key => {
    const field = key as keyof typeof house;
    return Boolean(house[field]) && house[field] === record[field];
  });
  const sameAddress = record.reference ? stored?.reference === record.reference : Boolean(
    record.id && stored?.recordId === record.id && !stored.reference && (stored.officialReference || matchesDocumentedHouse)
  );
  return sameAddress && stored?.project === record.project ? stored : undefined;
}

export function ConnectionDetails({record, compact = false, navigation = false}: {record: OperationRecord; compact?: boolean; navigation?: boolean}) {
 const t=useInstallerText();
  if (!hasPlanProject(record.project)) return null;
  const plan = matchingConnectionPlan(record);
  const network = plan?.network;
  if (record.project === 'Belm-Vehrte' && plan?.belm) return <BelmDetails data={plan.belm} network={network} navigation={navigation} compact={compact}/>;
  const candidate = Boolean(network && !verified(network));
  const location = network ? (!network.location && locationForDistributor(record, network.code)) : distributorLocation(record);
  const documentedSite = network?.location && network.locationStatus === 'verified' && network.locationSource?.trim();
  return <section aria-label={t("Anschlusstechnik")} className="connection-plan">
    {record.project==='Belm-Vehrte' && <BelmSpliceNotice/>}
    <div><h3>{t("Netzverteiler")}</h3>
      {network ? <>
        <p>{candidate && !documentedSite && t("Vorläufig · ")}{network.code || t("Kennung offen")}</p>
        {documentedSite && <small>{candidate ? t("Hauszuordnung vorläufig") : t("Hauszuordnung bestätigt")}</small>}
        {plan?.officialReference && <p>{t("Anschluss ")}{plan.officialReference}</p>}
        <p>{documentedSite && <strong>{t("Schrankstandort laut Plan")}<br/></strong>}{network.location ? <>
          {network.locationStatus === 'provisional' && !/vorläufig/i.test(network.location) && t("Vorläufiger Standort · ")}
          {navigation ? <CabinetRoute location={network.location} network={network} project={record.project}/> : network.location}</> : navigation && network.coordinates ? <CabinetRoute location="Schrankkoordinaten" network={network} project={record.project}/> : location ? <>{t("Standorthinweis aus Bestand · ")}{navigation ? <CabinetRoute location={location} project={record.project}/> : location}</> : t("Standortadresse offen")}</p>
        {documentedSite && !navigation && <small>{t("Quelle: ")}{documentedSite}</small>}
        {!compact && !navigation && <Source value={network}/>}
      </> : <p>{record.nvt ? t("Listenangabe · ") + record.nvt : t("Kennung offen")}<br/>
        {location && location !== 'Adresse nicht hinterlegt' ? <>{t("Standorthinweis aus Bestand · ")}{navigation ? <CabinetRoute location={location} project={record.project}/> : location}</> : t("Standortadresse offen")}</p>}
    </div>
    {!compact && record.project!=='Belm-Vehrte' && (record.project !== 'Recklinghausen-Süd' || plan?.cassette || plan?.splice) && <><CassetteDetails box={plan?.cassette} candidate={candidate} showSource={!navigation}/>
      <SpliceDetails splice={plan?.splice} project={record.project} candidate={candidate} showSource={!navigation}/></>}
  </section>;
}
