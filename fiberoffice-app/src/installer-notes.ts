// Scheduling data includes both instructions for the visit and office audit notes.
// Remove explicit references for display only. Preserve unfamiliar free text.
const sourceLabel = /\b(?:Terminierungsquelle|Terminquelle|Quellenangabe|Quellen?|Herkunft)[ \t]*:[ \t]*/giu;
const referenceEnd = /[\n;|]|,(?![ \t]*(?:Planstand|Stand|Blatt|Zeile|Reiter|Tabellenblatt)\b)|\s+[·–]\s+|\.(?=\s+\p{Lu}|\s*$)/u;
const reference = /^(?:(?:Google )?Sheets?|Tages(?:reiter|meldung|blatt|liste)|Stammliste|NVT-Adressliste|Vor-Ort-Meldung|Kunden(?:mail|liste)|Outlook|E-?Mail|Spleißplan|Lageplan|Telefonvermerk|Terminliste|Masterliste|FDM|Arbeitsmappe)\b/iu;
const visitInstruction = /(?:Torcode|Türcode|Hintereingang|Seiteneingang|Baustelle|Zutritt|Zugang|Ankunft|Klingel|Kabelstopp|keine Luft|Schlüssel|bestätigt|abgesagt|erreichbar|wünscht|vereinbart|anrufen|prüfen|anfahren|offen|vorläufig|\bbitte\b|\bmuss\b|\bsoll\b|\bbis\b)/iu;

export function installerNote(text:string):string {
 let result='',cursor=0;
 for(const match of text.matchAll(sourceLabel)){
  if(match.index<cursor)continue;
  const after=match.index+match[0].length;
  const tail=text.slice(after);
  const boundary=referenceEnd.exec(tail);
  const citation=tail.slice(0,boundary?.index??tail.length);
  const known=reference.test(citation)||/^(?:https?:\/\/\S+|[^\s]+\.(?:xlsx?|pdf|csv))$/iu.test(citation.trim());
  result+=text.slice(cursor,match.index);
  cursor=after;
  if(known&&!visitInstruction.test(citation)){
   result=result.trimEnd();
   cursor+=citation.length+(boundary?.[0]==='.'?1:0);
  }
 }
 return (result+text.slice(cursor))
  .replace(/[ \t]+(?:im Originalverlauf |in Outlook )?von [^\s@]+@[^\s@]+ an [^\n;|]+? mit [^\s;|]+\.pdf(?= (?:versandt|versendet|geprüft))/giu,'')
  .replace(/(?:[ \t]+und)?[ \t]+in (?:Outlook\s+)?Gesendet (?:nach)?geprüft\b/giu,'')
  .replace(/^[ \t]*[;,|·][ \t]*/gmu,'').trim();
}

export function installerAppointmentNotes(raw:string){
 // Older imports keep a confirmed arrival window right after the time on the header line.
 return raw.replace(/^Geplanter Termin: \d{4}-\d{2}-\d{2} \| (?:\d{1,2}:\d{2}(?:\s*[-–—]\s*\d{1,2}:\d{2})? Uhr|Uhrzeit offen)(?:[ \t]*\|[ \t]*|\r?\n)?/u,'');
}
