/** Read only the active report. Appointment removal can wrap it without changing its status. */
export function readFindingReason(note:string,status:'Fehlerstelle'|'Klärung'):string {
 const sections=note.split('\n\nBisheriger Verlauf:\n');
 const current=sections.find(section=>!/^\d{1,2}\.\d{1,2}\.\d{4}: Termin entfernt\. Frühere Terminangabe:/u.test(section));
 const report=current?.match(/^\d{1,2}\.\d{1,2}\.\d{4}: Arbeitsergebnis: (Fehlerstelle|Klärung)\. Bestätigte Schritte: [^.\n]+\.\s*([\s\S]*)$/u);
 return report?.[1]===status?report[2]:'';
}
