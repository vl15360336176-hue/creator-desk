import assert from 'node:assert/strict';
import test from 'node:test';
import { createMockApi } from '../demo/mock-api.mjs';
import { projectId, secondProjectId, sharedCreatorId } from '../demo/data.mjs';
import { conflict, detail, distribution, overview } from '../public/desk-ui.mjs';
import { createNoxSearchUI } from '../public/nox-search.mjs';

async function fixture() {
  const api = createMockApi('https://test.invalid', new Date('2026-12-15T01:00:00Z'));
  const data = await (await api('/api/crm?action=state')).json();
  const c = data.creators.find(row => row.id === sharedCreatorId);
  const links = data.links.filter(link => link.creator_id === sharedCreatorId);
  return { api, data, c, links, today:'2026-12-15', sample:data.demo.samples[c.id] };
}

test('overview filters tasks, project shortcuts and reply counts by owner', async () => {
  const { data, today } = await fixture();
  const tasks = data.links.filter(link => link.next_followup);
  const render = ownerId => overview({ data, tasks, today, ownerId, canRecord:()=>true, summary:id=>{
    const pool = data.demo.pools[id];
    return distribution(pool.items, pool.form);
  } });
  const all = render('');
  assert.equal(all.match(/class="todo-columns task"/g).length, 3);
  assert.match(all, /全部待办（4）/);
  assert.match(all, /同档期合作/);
  assert.match(all, /<b>5<\/b><span> \/ 8 位达人符合条件/);
  const other = render(data.members.find(m => m.id !== data.me.id).id);
  assert.equal(other.match(/class="todo-columns task"/g).length, 1);
  assert.match(other, /雾棕眼线簿/);
  assert.doesNotMatch(other, /杏色试色台/);
  assert.match(other, new RegExp('data-source-project="' + secondProjectId + '"'));
  assert.match(other, /待处理回复<strong class="num">0/);
});

test('multiple links alone do not prove a conflict, and inactive links do not count', async () => {
  const { data, c, links } = await fixture();
  assert.equal(conflict(data,c.id).confirmed, true);
  const link = links.find(row => row.schedule_overlap);
  link.schedule_overlap = false;
  assert.equal(conflict(data,c.id).confirmed, false);
  link.archived_at = '2026-12-01';
  assert.equal(conflict(data,c.id), null);
  link.archived_at = null;
  link.status = '未合作';
  assert.equal(conflict(data,c.id), null);
});

test('profile uses the project quote, separates currencies and filters communication history', async () => {
  const ctx = await fixture();
  const show = () => detail({ ...ctx, back:'', mail:'', dateTime:v=>v, filter:projectId, canManage:()=>false,
    activities:[{project_id:projectId, body:'<i>note</i>'}, {project_id:secondProjectId, body:'hidden note'}] });
  const html = show();
  assert.match(html, /预估 CPM<strong>\$30\.49/);
  assert.match(html, /低于上限 4\.7%/);
  assert.match(html, /&lt;i&gt;note&lt;\/i&gt;/);
  assert.doesNotMatch(html, /hidden note|data-edit-link|data-record=/);
  ctx.links[0].quote = '540';
  ctx.links[0].currency = 'EUR';
  assert.match(show(), /预估 CPM<strong>EUR 24\.22/);
  assert.match(show(), /未设同币种目标/);
  ctx.links[0].quote = '';
  assert.match(show(), /预估 CPM<strong>—/);
});

test('tiers reflect updated CRM blocks without making a second provider search', async () => {
  const { data, c, api } = await fixture();
  const project = data.projects.find(p => p.id === projectId);
  const { form } = data.demo.pools[project.id];
  let searches = 0;
  const ui = createNoxSearchUI({
    api, getData:()=>data, onRepaint(){}, toast(){}, refreshCRM:async()=>{},
    fetcher:(url, options) => { if (url.endsWith('/search')) searches++; return api(url, options); }
  });
  await ui.refreshStatus();
  const elements = Object.fromEntries(Object.entries(form).map(([k,value])=>[k,{value,checked:!!value}]));
  await ui.handleSubmit({target:{dataset:{noxForm:'search'},elements},preventDefault(){}},project);
  const before = ui.summary(project.id);
  assert.ok(before[0] > 0);
  c.do_not_contact = 1;
  ui.syncCRM(data);
  const after = ui.summary(project.id);
  assert.equal(after[0], before[0]-1);
  assert.equal(after[3], before[3]+1);
  assert.doesNotMatch(ui.render({project,writable:true}), /data-nox-creator="demo-apricot"/);
  assert.equal(searches,1);
});
