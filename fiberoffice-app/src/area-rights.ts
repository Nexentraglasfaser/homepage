export const areaLabels={documents:'Dokumentation',photos:'Fotos',projectFiles:'Projektdateien'};
export type Area=keyof typeof areaLabels;
export type Areas=Record<Area,boolean>;
export function allowedArea(me:{role:string;areas?:Areas}|null,area:Area,local=false){
 return Boolean(me&&(me.role==='admin'||(me.areas?me.areas[area]:local)));
}
