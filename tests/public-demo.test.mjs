import assert from 'node:assert/strict';
import test from 'node:test';
import { createMockApi } from '../demo/mock-api.mjs';
import { projectId, secondProjectId, sharedCreatorId } from '../demo/data.mjs';
import { evaluate } from '../public/shared/evaluator-math.mjs';

const origin = 'https://creator-demo.test';
const fixed = new Date('2026-12-15T01:00:00Z');
const body = value => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
const readState = async api => (await api('/api/crm?action=state')).json();

test('unexpected demo failures do not send raw request errors to the console',async t=>{
  const log=t.mock.method(console,'error',()=>{});
  const res=await createMockApi(origin,fixed)({toString(){throw new Error('demo-sensitive-input');}});
  assert.equal(res.status,500);
  assert.ok(!(await res.text()).includes('demo-sensitive-input'));
  assert.ok(log.mock.calls.every(call=>call.arguments.every(arg=>!String(arg).includes('demo-sensitive-input'))));
});

test('public workspace uses isolated state and returns simulated CRM guards', async () => {
  const api = createMockApi(origin, fixed);
  const initial = await readState(api);
  const shared = initial.creators.find(row => row.id === sharedCreatorId);
  assert.equal(initial.links.filter(row => row.creator_id === shared.id).length, 2);
  assert.equal(initial.links.find(row => row.creator_id === shared.id && row.project_id === projectId).next_followup, '2026-12-15');
  const duplicate = await api('/api/crm', body({ action: 'creator.save', input: { name: '重复导入', platform: 'YouTube', handle: '@' + shared.handle } }));
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).duplicates[0].id, sharedCreatorId);
  const blocked = await api('/api/crm', body({ action: 'link.save', input: { creator_id: 'demo-matte', project_id: secondProjectId } }));
  assert.equal((await blocked.json()).code, 'DO_NOT_CONTACT');
  assert.equal((await api('/api/crm', body({ action: 'demo.complete_followup', input: { creator_id: sharedCreatorId, project_id: projectId } }))).status, 200);
  assert.equal((await readState(api)).links.find(row => row.creator_id === shared.id && row.project_id === projectId).next_followup, '');
  assert.equal((await readState(createMockApi(origin, fixed))).links.find(row => row.creator_id === shared.id && row.project_id === projectId).next_followup, '2026-12-15');
  for (const request of ['/api/backup', '/api/integrations', '/api/workspaces', 'https://outside.test/api/crm', '/api/nox/not-supported']) {
    const response = await api(request);
    assert.ok([403, 404].includes(response.status));
  }
});

test('the preset workbench serves a plan, citable results and a sample the existing evaluator can recalculate', async () => {
  const api = createMockApi(origin, fixed);
  const plan = await (await api('/api/nox/plan', body({ projectId, platform: 'YouTube' }))).json();
  assert.ok(plan.plan.lanes.length >= 2);
  const results = await (await api('/api/nox/search', body({ projectId, platform: 'YouTube', count: 10 }))).json();
  assert.ok(results.items.every(item => !item.profileUrl || item.profileUrl.startsWith('https://example.com/')));
  assert.ok(results.items.some(item => item.crmMatch?.inProject));
  assert.ok(results.items.some(item => item.crmMatch?.doNotContact));
  const unlocked = await (await api('/api/nox/profile', body({ projectId, platform: 'YouTube', id: 'demo-veil' }))).json();
  assert.equal(unlocked.profile.handle, 'cd-demo-veil');
  const { items } = await (await api('/api/crm?action=screening.list&project_id=' + projectId)).json();
  const run = await (await api('/api/crm?action=screening.get&run_id=' + items[0].id)).json();
  assert.equal(run.mode, 'demo');
  assert.equal(run.status, 'complete');
  assert.ok(run.candidates.length >= 4);
  const first = run.candidates[0];
  assert.ok(first.body.assessment.evidence.every(citation =>
    first.body.evidence.docs.some(row => row.id === citation.source_id && row.text.includes(citation.quote))));

  const { snapshot } = await (await api('/api/evaluator', body({ source: 'mock', input: '@creatordesk-demo' }))).json();
  assert.equal(snapshot.source, 'mock');
  const report = evaluate(snapshot, { quoteAmount: 680, targetCpm: 32 });
  const edited = evaluate(snapshot, { quoteAmount: 460, targetCpm: 32, excludedVideoIds: [report.samples[0].id] });
  assert.notEqual(edited.estimatedCpm, report.estimatedCpm);
  assert.equal(edited.sampleCount, report.sampleCount - 1);
});
