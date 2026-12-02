import type {ConnectionPlan} from './ConnectionPlan';
import {drivingRoute} from './job-address';

type Network = NonNullable<ConnectionPlan['network']>;
const coordinates = /^(?:Koordinaten\s*:\s*)?(-?\d{1,2}\.\d+)\s*[,;]\s*(-?\d{1,3}\.\d+)$/i;
const street = "[\\p{L}][\\p{L} .’'\\-]*";
const number = '\\d+[a-zA-Z]?';
const address = new RegExp('^('+street+')\\s+('+number+')$','u');
const between = new RegExp('^('+street+')\\s+(?:zw\\.|zwischen)\\s+('+number+')\\s+(?:u\\.|und)\\s+('+number+')$','iu');
const intersection = new RegExp('^('+street+')\\s*(?:/| Ecke )\\s*('+street+')$','u');
const towns:Record<string,string> = {Dortmund:'Dortmund',Münster:'Münster',Warburg:'Warburg','Recklinghausen-Süd':'Recklinghausen'};

function coordDestination(lat:number,lng:number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180
    ? lat+','+lng : '';
}

export function cabinetRoute(location:string, project:string, network?:Network) {
  const geo=network?.coordinates;
  const raw=location.trim().replace(/\s*\((?:vorläufiger (?:Listen|Tageslisten)hinweis|Standort laut Lageplan)\)\s*$/i,'').trim();
  const match=raw.match(coordinates);
  const coords=geo && (network?.locationSource || network?.source) ? coordDestination(geo.lat,geo.lng)
    : match ? coordDestination(Number(match[1]),Number(match[2])) : '';
  const provisional=network?.locationStatus!=='verified' && (network?.locationStatus==='provisional' || network?.status!=='verified' || /vorläufig/i.test(location));
  if(coords)return {href:drivingRoute(coords),anchor:coords,approximate:false,provisional};

  // A plan sheet or cabinet identifier alone gives no driving destination.
  if(!raw || /Schrankmarkierung|Schranklabel|Netzschema|Standort offen|nicht hinterlegt/i.test(raw))return;
  const branch=raw.match(/^Markierter Straßenabzweig östlich von Haus (\d+[a-z]?), ([\p{L} .’-]+), (.+)$/iu);
  const parts=(branch ? branch[2]+' '+branch[1]+', '+branch[3] : raw).split(',').map(p=>p.trim());
  let target=parts.shift() || '';
  // A municipality named in the cabinet register is a provisional search area.
  // Never take the municipality from the customer's house to complete a cabinet address.
  const source=network?.locationSource || network?.source || '';
  const listArea=project==='Bad Sassendorf' && /MVT_Standorte_Bad_Sassendorf\.pdf/i.test(source) && /vorläufiger .*hinweis/i.test(location) ? 'Bad Sassendorf' : '';
  const city=parts.find(p=>/^(?:\d{5} )?[\p{Lu}][\p{L}\- ]*$/u.test(p) && !/^(?:Ecke|Straßenseite|Quelle|Blatt)\b/i.test(p)) || towns[project] || listArea;
  if(!city)return;
  const near=/^(?:(?:Straßenseite|Straßenkreuzung|Direkt) bei |Bei |Gegenüber |ggü\.\s*)/i;
  let approximate=Boolean(branch)||near.test(target);
  target=target.replace(near,'').replace(/ laut Plankopf$/i,'');
  const range=target.match(between);
  if(range){
    target=range[1].trim()+' '+range[2];
    approximate=true;
  }
  const corner=target.match(intersection);
  if(corner)target=corner[1].trim()+' / '+corner[2].trim();
  else if(!address.test(target))return;
  const anchor=target+', '+city;
  return {href:drivingRoute(anchor+', Deutschland'),anchor,approximate,provisional};
}
