import {matchingConnectionPlan} from './matching-connection-plan';
import type {OperationRecord} from './operations-model';

type Count = 6 | 12;
type Recommendation = {count?:Count; source:string; warning?:string};
const review = (source:string):Recommendation => ({source,warning:'Prüfen'});

// The entire value must describe cable capacity, not a port, a length or a range.
function capacity(value:string):Count|undefined {
  const match=/^(?:gf\s*[-–]?\s*)?(?:(?:1\s*[x×]\s*)?(6|12)|(6|12)\s*[x×]\s*1)\s*(?:gf|f|fasern?|micro|mc(?:\s*2[,.]5)?)?$/i.exec(value.trim());
  return match ? Number(match[1]||match[2]) as Count : undefined;
}

export function installerCable(record:OperationRecord):Recommendation {
  const plan=matchingConnectionPlan(record);
  const house=plan?.documentedHouse;
  if (record.connectionPlan && (!plan || (plan.recordId && plan.recordId!==record.id) ||
      (house && (['street','number','postcode','city'] as const).some(k=>!house[k]||house[k]!==record[k]))))
    return review('Anschlusszuordnung prüfen');

  const sizes=new Map<Count,string>();
  let unclear=false;
  function add(value:string,source:string) {
    const n=capacity(value);
    if(!n) unclear=true;
    else {
      const current=sizes.get(n);
      if(!current || (current.startsWith('Vorgabe') && !source.startsWith('Vorgabe'))) sizes.set(n,source);
    }
  }
  const target=plan?.splice?.target??'';
  const release=/Baufreigabe (?:vor Ausführung klären|offen|ausstehend)/i.test(target);
  if(record.project==='Belm-Vehrte' && plan?.belm?.capacity)
    add(plan.belm.capacity,'Hauskabel laut Plan');
  for(const segment of target.split(/[·;\n]/)) {
    const spec=/^\s*(?:Einblasen laut Plan|Hauskabel|Kabel laut Plan|Zu verwendendes Kabel|Kabeltyp)\s*:\s*(.+)$/i.exec(segment);
    if(spec) add(spec[1],'Hauskabel laut Plan');
  }
  for(const text of [plan?.network?.source,plan?.splice?.source]) {
    for(const segment of text?.split('·')??[]) {
      const field=segment.trim().split('|')[0].trim();
      if(/^GF[-–]\s*\d+\s*[x×]/i.test(field)) add(field,'Hauskabel laut Plan');
    }
  }

  for(const row of record.sources??[]) {
    const fields=row.fields??{};
    for(const [name,raw] of Object.entries(fields)) {
      const key=name.trim().toLowerCase(), value=String(raw??'').trim();
      if(!value) continue;
      const cable=/^(kabelfasern laut plan|hauskabel laut plan|kabeltyp laut plan|zu verwendendes kabel)$/.test(key);
      const kind=/^(förderadresse|förderung|adressart|ausbauart|fö \/ mv)$/.test(key);
      if(!cable&&!kind) continue;
      if(fields.ID && String(fields.ID).trim()!==record.reference) return review('Anschlusszuordnung prüfen');
      if(cable) add(value,'Kabelfasern laut Plan');
      else if(/^(förderadresse|gefördert|fö)$/.test(value.toLowerCase()) ||
          (/^(förderadresse|förderung)$/.test(key)&&/^ja$/i.test(value))) add('12','Vorgabe für Förderadressen');
      else if(/^(regulär|reguläre adresse|eigenwirtschaftlich)$/i.test(value)) add('6','Vorgabe für reguläre Adressen');
      else if(!/^mv$/i.test(value)) unclear=true;
    }
  }

  // Only current, affirmative technical statements. Never scan the history,
  // installed cable, individual fibre assignments, unit count or measurements.
  const current=(value?:string)=>(value??'').split(/(?:Bisheriger Verlauf|Historie|Altstand|Verlauf)\s*:/i,1)[0];
  const override=current(record.overrides?.note);
  const base=current(record.note);
  // A visit report is a separate actual result. The original technical note
  // remains relevant, but never mine the report's appended history.
  const report=/^\s*\d{1,2}\.\d{1,2}\.\d{4}:\s*Arbeitsergebnis:/i.test(override);
  const note=record.overrides?.note==null || report ? base : override;
  if(report && /(?:Förderadresse|Kabelvorgabe|Kabeltyp|Hauskabel|Faserzahl)/i.test(override)
    && /(?:abweich|falsch|statt|nicht|unklar|geändert|anderes)/i.test(override)) unclear=true;
  const clauses=note.replace(/\bca\.\s+(?=\d)/gi,'ca ').split(/(?:\.\s+(?!Call\b)|[\n;])/i);
  for(const clause of clauses) {
    const line=clause.trim();
    if(/^(?:Förderadresse|Reguläre Adresse|(?:1\s*[x×]\s*\d+|\d+\s*[x×]\s*1)\s+Fasern)\b/i.test(line)
      && /(?:\?|unklar|offen|ungeklärt|oder|widersprüchlich|prüfen|alternativ)/i.test(line)) unclear=true;
    if(/^(?:1\s*[x×]\s*\d+|\d+\s*[x×]\s*1)\s+oder\s+/i.test(line)) unclear=true;
    const cable=/^((?:1\s*[x×]\s*\d+|\d+\s*[x×]\s*1)\s+Fasern)(?:,\s*(?:Förderung \d+\. Call|Förderadresse)(?:,\s*(?:laut [\p{L} -]+ )?ca\.? \d+ m vom NVT)?)?(?: Erstversuch(?:, ohne festen Termin)?)?\.?$/iu.exec(line);
    if(cable) {
      add(cable[1],'Technischer Hinweis');
      if(/Förder(?:ung|adresse)/i.test(line)) add('12','Vorgabe für Förderadressen');
    }
    if(/^Förderadresse(?: \d+\. Call)?(?:, Inbetriebnahme bis Jahresende erbeten)?\.?$/i.test(line))
      add('12','Vorgabe für Förderadressen');
    if(/^Reguläre Adresse\.?$/i.test(line)) add('6','Vorgabe für reguläre Adressen');
  }
  if(unclear || sizes.size>1) return review(release?'Baufreigabe offen':'Kabelangaben nicht eindeutig');
  const first=[...sizes][0];
  if(!first) return review(release?'Baufreigabe offen':'Keine eindeutige Kabelvorgabe');
  const [count,source]=first;
  const provisional=!!plan?.belm?.issue||plan?.network?.status==='provisional'||plan?.splice?.status==='provisional';
  const warning=release?'Baufreigabe offen':provisional?'Vor Ausführung prüfen':undefined;
  return {count,source,warning};
}
