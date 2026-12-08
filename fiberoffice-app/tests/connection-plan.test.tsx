import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it} from 'vitest';
import {ConnectionDetails, type ConnectionPlan} from '../src/ConnectionPlan';
import type {OperationRecord} from '../src/operations-model';

const verified = {status: 'verified', source: 'Testplan'} as const;
const plan: ConnectionPlan = {
  project: 'Dortmund', reference: 'test',
  network: {...verified, code: 'NVT-Test', location: 'Prüfweg 5'},
  cassette: {status: 'provisional', source: 'Testplan', planSide: 'A', planPosition: '14'},
  splice: {...verified, rows: [{splitter: 'S1', port: '13', customerFiber: '1'}]},
};
const job = {project: plan.project, reference: plan.reference, overrides: {}, note: '', connectionPlan: plan} as OperationRecord;
const html = (r = job) => renderToStaticMarkup(<ConnectionDetails record={r}/>);

it('displays the plan position separately from the physical cassette and preserves fibre roles', () => {
  const view = html();
  for (const text of ['Prüfweg 5', 'Planseite A', 'Planposition 14', 'Physische Kassette offen', 'Splitter S1', 'Port/Ausgang 13', 'Kundenfaser 1']) expect(view).toContain(text);
});
it('withholds splice instructions for a candidate network or a different address', () => {
  const candidate: ConnectionPlan = {...plan, network: {...plan.network, status: 'provisional'}};
  expect(html({...job, connectionPlan: candidate})).not.toContain('Splitter S1');
  expect(html({...job, reference: 'other'})).not.toContain('NVT-Test');
  expect(html({...job, project: 'Warburg'})).toBe('');
});
it('shows only the network on the tour card', () => {
  const view = renderToStaticMarkup(<ConnectionDetails record={job} compact/>);
  expect(view).toContain('NVT-Test');
  expect(view).not.toContain('Spleißen an');
});
it('displays an older location only if the hint explicitly identifies the same distributor', () => {
  const net = {...verified, code:'NVT 22'};
  const r = {...job, note:'NVT-Standort: NVT 22 – Prüfweg 5', connectionPlan:{...plan, network:net}};
  expect(html(r)).toContain('Standorthinweis aus Bestand · NVT 22 – Prüfweg 5');
  expect(html({...r,note:'NVT-Standort: NVT 23 – Prüfweg 5'})).not.toContain('Prüfweg 5');
});
it('shows verified cabinet location and source directly on tour cards for either house assignment', () => {
  for (const status of ['verified','provisional'] as const) {
    const network = {...plan.network, status, locationStatus:'verified' as const, locationSource:'Spleißplan Test · N5'};
    const record = {...job, connectionPlan:{...plan,network}};
    const card = renderToStaticMarkup(<ConnectionDetails record={record} compact/>);
    expect(card).toContain(status === 'verified' ? 'Hauszuordnung bestätigt' : 'Hauszuordnung vorläufig');
    expect(card).toContain('Schrankstandort laut Plan');
    expect(card).toContain('Prüfweg 5');
    expect(card).toContain('Quelle: Spleißplan Test · N5');
  }
});

it('links the verified Recklinghausen cabinet in both views using its own destination', () => {
  const rePlan = {project:'Recklinghausen-Süd', reference:'HA-test', network:{
    ...verified, code:'NVT 007', location:'Klinkerstraße 2, 45663 Recklinghausen',
    locationStatus:'verified' as const, locationSource:'Ausführungsplan Los 1'
  }};
  const record = {...job, project:rePlan.project, reference:rePlan.reference, connectionPlan:rePlan};
  for (const compact of [false,true]) {
    const view = renderToStaticMarkup(<ConnectionDetails record={record} compact={compact} navigation/>);
    expect(view).toContain('Klinkerstra%C3%9Fe+2%2C+45663+Recklinghausen');
    expect(view).toContain('NVT 007');
    expect(view).not.toContain('Spleißen an');
  }
  expect(html({...record, reference:'Andere-ID'})).not.toContain('Klinkerstraße');
});
it('binds a documented house without an operator ID to its record and full address', () => {
  const house = {street:'Testweg',number:'9',city:'Recklinghausen',postcode:'45663'};
  const r = {...job,...house,project:'Recklinghausen-Süd',id:'r-9',reference:''};
  const record = {...r,connectionPlan:{...plan,project:r.project,reference:'',recordId:r.id,documentedHouse:house}};
  expect(html(record)).toContain('NVT-Test');
  for(const changed of [{id:'r-2'},{number:'9a'},{postcode:'45665'},{reference:'HA-neu'}]){
    expect(html({...record,...changed})).not.toContain('NVT-Test');
  }
});

it('shows the Belm field instruction without presenting archived allocations as verified',()=>{
  const house={street:'Testweg',number:'9',city:'Belm',postcode:'49191'};
  const data={planNvt:'03',listNvt:'07',planSite:'Teststraße 3, 49191 Belm',listSite:'Teststraße 7, 49191 Belm',
    listUnits:'4',planUnits:'2',strand:'1',pipe:'9',color:'türkis',listStrand:'1',listPipe:'rot',issue:'cabinet',
    capacity:'6 GF',fibers:[1],feed:'2',splitter:'3',outputs:[8],a:'7-8',b:'B 7',re:'17',listSource:'Hausliste',planSource:'Plan'};
  const r={...job,...house,project:'Belm-Vehrte',reference:'',id:'belm-test',
    connectionPlan:{project:'Belm-Vehrte',reference:'',recordId:'belm-test',documentedHouse:house,belm:data}};
  for(const compact of [false,true]){
    const view=renderToStaticMarkup(<ConnectionDetails record={r} navigation compact={compact}/>);
    for(const text of ['Schrank und Spleißziel vor Anfahrt klären','NVT 03','NVT 07','Hausliste 4 · Plan 2',
      '6 GF','der Reihe nach gespleißt','am Verteiler prüfen'])expect(view).toContain(text);
    for(const text of ['Belegte HA-Fasern','MUX / Splitter Nr. 3','Ausgang 8','HK-Faser 2','Kassetten laut Plan'])expect(view).not.toContain(text);
    expect(view).not.toContain('google.com/maps');
  }
  expect(html({...r,number:'9a'})).not.toContain('Teststraße 3');
});
