import {expect,it} from 'vitest';
import {cabinetRoute} from '../src/cabinet-route';

it('routes to the documented reference address and preserves relative placement',()=>{
 const across=cabinetRoute('Gegenüber Wolbecker Straße 270d, Münster','Münster');
 const between=cabinetRoute('Stadtgärtnerei zw. 31 u. 35, Dortmund','Dortmund');
 expect(across).toMatchObject({approximate:true,anchor:'Wolbecker Straße 270d, Münster'});
 expect(between).toMatchObject({approximate:true,anchor:'Stadtgärtnerei 31, Dortmund'});
 expect(new URL(between!.href).searchParams.get('travelmode')).toBe('driving');
});
it('requires a routable site, keeps coordinates and marks provisional sources',()=>{
 expect(cabinetRoute('Schrankmarkierung NVt-781 im Originalplan','Bad Sassendorf')).toBeUndefined();
 expect(cabinetRoute('Eichenweg 5','Bad Sassendorf')).toBeUndefined();
 expect(cabinetRoute('51.345, 8.456','Bad Sassendorf')).toMatchObject({anchor:'51.345,8.456'});
 expect(cabinetRoute('Markierter Straßenabzweig östlich von Haus 12, Zum Birkengrund, Erwitte-Böckum','Bad Sassendorf')).toMatchObject({anchor:'Zum Birkengrund 12, Erwitte-Böckum',approximate:true});
 expect(cabinetRoute('Bei An den Eichen 5, 59597 Erwitte-Norddorf','Bad Sassendorf',{status:'verified',locationStatus:'provisional'})).toMatchObject({anchor:'An den Eichen 5, 59597 Erwitte-Norddorf',approximate:true,provisional:true});
});
