import {classify,recordNote,type OperationRecord} from './operations-model';

export const faultTypes = ['Keine Luft','Kabelstopp','Pipe fehlt','Kabel sitzt fest','Rohrverbindung / Tiefbau','Kein Rotlicht','Sonstige / unklar'] as const;
export type FaultType = typeof faultTypes[number];
const other = faultTypes[6];
const rules: [FaultType, RegExp][] = [
 ['Keine Luft', /\b(?:kein(?:e|en)? (?:luft(?:durchgang|druck)?|druck(?:aufbau)?)|luft (?:kommt nicht|fehlt)|ohne luftdurchgang|drucktest negativ)\b/i],
 ['Kabelstopp', /\b(?:kabel|(?:ein)?blas)[ -]?s?top{1,2}\b|\bkabel (?:stoppt|blieb stecken)\b/i],
 ['Pipe fehlt', /\b(?:kein(?:e)? (?:pipe|mikro(?:leer)?rohr|leerrohr)|(?:pipe|leerrohr|mikro(?:leer)?rohr)s? (?:fehlt|fehlen|nicht vorhanden|draußen, keine im haus)|fehlt (?:die |das )?(?:pipe|leerrohr)|fehlende pipe|zwei geplante förderanschlüsse .*nur eine pipe)\b/i],
 ['Kabel sitzt fest', /\bkabel (?:steckt|sitzt|klemmt|fest|lässt sich.{0,30}nicht.{0,20}zurückziehen)|ausblasen nicht möglich/i],
 ['Rohrverbindung / Tiefbau', /\b(?:rohrverband verlegen|fehl(?:t|en) (?:die )?querung|(?:querung|konnektierung|rohrverbindung) (?:unvollständig|fehlt|fehlen)|keine rohrverbindung|rohrbruch|rohrschaden|fehlverbindung|tiefbaufehler|leerrohr sei zu eng|tiefbau nötig)\b/i],
 ['Kein Rotlicht', /\b(?:kein rotlicht|rotlicht (?:fehlt|kommt nicht))\b/i],
];

// Newest notes come first. Contact-only updates can precede a finding.
// Never carry an old fault across a repair, a new result or an uncertain source.
export function faultReasons(r:OperationRecord): FaultType[] {
 if(classify(r).status!=='Fehlerstelle')return [];
 const blocks=(recordNote(r)||'').split(/Bisheriger Verlauf:/i);
 for(const raw of blocks){
  let block=raw.split(/Bisherige Kontaktvermerke:|Bisheriger Terminvermerk:|Vorheriger Termineintrag:/i)[0];
  // Keep a current instruction above a separately marked unverified legacy finding.
  if(/kein eigener statusbeleg/i.test(block))block=block.split('\n').filter(line=>!/kein eigener statusbeleg/i.test(line)).join('\n');
  if(!block.trim())return [other];
  if(/(?:nur (?:kunden-\/)?listenhinweis|kein statusbeleg|kein eigener statusbeleg|altvermerk:|technisch noch nicht (?:bestätigt|geprüft|verifiziert))/i.test(block))return [other];
  const found=new Set<FaultType>();
  for(const sentence of block.split(/(?:[.!?;]\s+|\n+)/)){
   if(/\b(?:früher(?:e|er|en)?|ehemals|ursprünglich|damals)\b/i.test(sentence)&&!/kabel steckt/i.test(sentence))continue;
   if(/(?:behoben|repariert|beseitigt|wieder luft|luft (?:ist )?vorhanden|durchgang (?:jetzt )?vorhanden|drucktest positiv)/i.test(sentence)
       && !/(?:weiterhin|erneut|immer noch|wieder) kein|nicht behoben|keine (?:spätere )?(?:behebung|reparatur)/i.test(sentence)){
    found.clear();continue;
   }
   const current=sentence.replace(/\bkein(?:e|en)? (?:kabelstopp|blasstopp|rohrschaden|tiefbaufehler)\b/gi,'');
   for(const [kind,pattern] of rules)if(pattern.test(current))found.add(kind);
  }
  if(found.size)return [...found];
  if(/Arbeitsergebnis:|behoben|repariert|beseitigt|wieder luft|drucktest positiv|abgeschlossen|fertiggestellt/i.test(block))return [other];
 }
 return [other];
}

export function faultCounts(rows:OperationRecord[]){
 const counts=Object.fromEntries(faultTypes.map(type=>[type,0])) as Record<FaultType,number>;
 for(const r of rows)for(const type of faultReasons(r))counts[type]++;
 return counts;
}
