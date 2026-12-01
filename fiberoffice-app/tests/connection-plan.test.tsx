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
