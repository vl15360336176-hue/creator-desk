import { estimateActionCredits } from '../public/shared/nox-tiering.mjs';
import { channels, projectId, secondProjectId, sharedCreatorId, channelIdentity, createPlan, createState, evaluatorHandle, makeVideos, relativeTime, sampleProfile } from './data.mjs';
import { createScreeningStore } from './screening.mjs';

const blocked = '公开体验仅使用内置模拟数据。';
const price = { searchPrice: 0.6, profilePrice: 0.4, audiencePrice: 0.6, lookalikesPrice: 0.15 };
const lower = value => String(value ?? '').trim().toLowerCase();
const handleKey = value => lower(value).replace(/^@/, '');
const profileKey = value => lower(value).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
const respond = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

class DemoError extends Error {
  constructor(message, status, code, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function fail(message, status = 400, code = 'DEMO_INPUT', extra = {}) {
  throw new DemoError(message, status, code, extra);
}

function pick(input, keys) {
  return Object.fromEntries(keys.filter(key => Object.hasOwn(input, key)).map(key => [key, input[key]]));
}

export function createMockApi(origin, now = new Date()) {
  const state = createState(now);
  const screening = createScreeningStore(state, now, fail);
  let sequence = 0;
  let remaining = 45;
  const time = () => new Date().toISOString();
  const key = kind => 'demo-' + kind + '-' + (++sequence);
  const creator = id => required(state.creators, id, '达人');
  const project = id => required(state.projects, id, '项目');
  const owner = id => id ? required(state.members, id, '负责人').id : state.me.id;
  const matchLink = (cid, pid) => state.links.find(link => link.creator_id === cid && link.project_id === pid);

  function required(rows, id, label) {
    const row = rows.find(record => record.id === id);
    if (!row) fail(label + '不存在。', 404);
    return row;
  }

  function update(row, fields, version = row.version) {
    if (Number(version) !== row.version) fail('模拟档案已经更新，请刷新后重试。', 409, 'STALE_VERSION');
    Object.assign(row, fields, { version: row.version + 1, updated_at: time() });
    return row;
  }

  function insert(table, kind, fields) {
    const row = { id: key(kind), version: 1, created_at: time(), updated_at: time(), ...fields };
    table.push(row);
    return row;
  }

  function duplicateCreator(fields, except = '') {
    return state.creators.filter(row => row.id !== except && (
      (fields.email && lower(row.email) === lower(fields.email)) ||
      (fields.platform === row.platform && fields.handle && handleKey(fields.handle) === handleKey(row.handle)) ||
      (fields.profile_url && profileKey(fields.profile_url) === profileKey(row.profile_url))
    ));
  }

  function canContact(row) {
    if (row.do_not_contact) fail('此达人已标记不再联系，不能添加外联或安排跟进。', 400, 'DO_NOT_CONTACT');
  }

  function saveLink(input) {
    const row = input.id ? required(state.links, input.id, '合作记录') : null;
    const person = creator(row?.creator_id ?? input.creator_id);
    const work = project(row?.project_id ?? input.project_id);
    const fields = pick(input, ['status', 'quote', 'currency', 'next_followup', 'note']);
    fields.owner_id = owner(input.owner_id || row?.owner_id);
    if (row?.archived_at) fail('请先从项目的「已移出」名单恢复这条记录。', 409);
    if (fields.quote != null && fields.quote !== '' && !/^\d+(\.\d{1,2})?$/.test(String(fields.quote))) fail('报价应为有效金额。');
    if (!row || fields.next_followup) canContact(person);
    if (row) return update(row, fields, input.version);
    const existing = matchLink(person.id, work.id);
    if (existing) fail(existing.archived_at ? '请从「已移出」名单恢复达人。' : '达人已关联这个项目。', 409);
    return insert(state.links, 'link', {
      creator_id: person.id, project_id: work.id, status: '待联系', quote: '', currency: 'USD',
      note: '', next_followup: '', archived_at: null, ...fields,
    });
  }

  function saveCreator(input) {
    const row = input.id ? creator(input.id) : null;
    const fields = {
      ...pick(input, ['name', 'platform', 'country', 'niche', 'followers', 'note', 'source', 'email', 'profile_url']),
      ...(input.handle == null ? {} : { handle: handleKey(input.handle) }),
      owner_id: owner(input.owner_id || row?.owner_id),
    };
    if (!String(fields.name ?? row?.name ?? '').trim()) fail('请填写达人名称。');
    const duplicates = duplicateCreator({ ...row, ...fields }, row?.id);
    if (duplicates.length) fail('发现已有共享达人，请打开现有档案。', 409, 'DUPLICATE_CREATOR', { duplicates });
    if (row) return update(row, fields, input.version);
    if (input.project_id) project(input.project_id);
    const created = insert(state.creators, 'creator', {
      name: '', platform: 'YouTube', handle: '', country: '', email: '', niche: '', followers: '', profile_url: '',
      source: '演示访客录入', note: '', do_not_contact: 0, refusal_reason: '', ...fields,
    });
    if (input.project_id) saveLink({ creator_id: created.id, project_id: input.project_id });
    return created;
  }

  function listActivity(input, field) {
    const offset = Math.max(0, Number(input.offset) || 0);
    const items = state.activities.filter(row => row[field] === input[field])
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    return { items: items.slice(offset, offset + 50), nextOffset: items.length > offset + 50 ? offset + 50 : null };
  }

  function demoData() {
    const pools=Object.fromEntries(state.projects.filter(p=>p.id===projectId||p.id===secondProjectId).map(p=>{
      const plan=createPlan({projectId:p.id});
      return [p.id,{form:{...plan.filters,keywords:plan.lanes[0].keywords.join(', ')},items:channels.map(c=>noxItem(c,p.id,'YouTube'))}];
    }));
    const samples=Object.fromEntries(channels.map(c=>[c.id,{
      snapshot:evaluator({input:c.handle}).snapshot, targetCpm:32, currency:'USD'
    }]));
    return {pools,samples,targetCpm:32,handle:evaluatorHandle,primaryLink:matchLink(sharedCreatorId,projectId)?.id};
  }
  const crm = {
    state: () => ({
      demo: demoData(), me: state.me, members: state.members, projects: state.projects, creators: state.creators,
      links: state.links.filter(row => !row.archived_at), archivedLinks: state.links.filter(row => row.archived_at),
      serverTime: time(),
    }),
    activities: input => listActivity(input, 'creator_id'),
    'project.activities': input => listActivity(input, 'project_id'),
    'project.save': input => {
      const row = input.id ? project(input.id) : null;
      if (!String(input.name ?? row?.name ?? '').trim()) fail('请填写项目名称。');
      const fields = { ...pick(input, ['name', 'client', 'brief', 'status']), owner_id: owner(input.owner_id || row?.owner_id) };
      return row ? update(row, fields, input.version)
        : insert(state.projects, 'project', { client: '', brief: '', status: '进行中', ...fields });
    },
    'creator.save': saveCreator,
    'creator.block': input => {
      const row = creator(input.id);
      const block = input.block !== false;
      const reason = String(input.reason ?? '').trim();
      if (block && !reason) fail('请填写不再联系的原因。');
      update(row, { do_not_contact: Number(block), refusal_reason: reason }, input.version);
      if (block) state.links.filter(link => link.creator_id === row.id).forEach(link => update(link, { next_followup: '' }));
      return row;
    },
    'creator.delete': input => {
      const row = creator(input.id);
      if (input.version != null && Number(input.version) !== row.version) fail('请刷新后重试。', 409);
      state.creators = state.creators.filter(item => item !== row);
      state.links = state.links.filter(link => link.creator_id !== row.id);
      state.activities = state.activities.filter(activity => activity.creator_id !== row.id);
      return { id: row.id };
    },
    'link.save': saveLink,
    'link.archive': input => update(required(state.links, input.id, '合作记录'), { archived_at: time() }, input.version),
    'link.restore': input => update(required(state.links, input.id, '合作记录'), { archived_at: null, next_followup: '' }, input.version),
    'activity.create': input => {
      const row = creator(input.creator_id);
      const link = input.project_id ? matchLink(row.id, input.project_id) : null;
      if (input.project_id && (!link || link.archived_at)) fail('请先关联项目再记录跟进。');
      if (input.kind === 'outbound') canContact(row);
      if (!String(input.body ?? '').trim()) fail('请填写沟通内容。');
      if (link && ['待联系', '待回复', '待处理'].includes(link.status) && input.kind !== 'note') {
        update(link, { status: input.kind === 'inbound' ? '待处理' : '待回复' });
      }
      return insert(state.activities, 'activity', {
        creator_id: row.id, project_id: link?.project_id ?? null, actor_id: state.me.id, source: 'manual',
        subject: '', kind: 'note', occurred_at: time(), ...pick(input, ['subject', 'kind', 'occurred_at', 'body']),
      });
    },
    'demo.complete_followup': input => {
      const row = matchLink(input.creator_id, input.project_id);
      if (!row || row.archived_at) fail('未找到这条模拟跟进。', 404);
      return update(row, { next_followup: '' });
    },
  };

  function noxItem(row, pid, platform, includeProfile = false) {
    const match = platform === 'YouTube' && state.creators.find(person => person.platform === platform && handleKey(person.handle) === row.handle);
    const locked = !includeProfile && ['demo-veil', 'demo-light'].includes(row.id);
    const channelViews = row.views;
    return {
      noxId: row.id, platform, name: row.name, handle: locked ? '' : row.handle, profileUrl: locked ? '' : sampleProfile(row),
      followers: row.subscribers, avgViews: Math.round(channelViews.reduce((a, b) => a + b, 0) / channelViews.length),
      engagementRate: row.engagementRate, country: row.country === 'US' ? '美国' : '', countryCode: row.country,
      niche: row.topic, bio: row.title + ' · ' + row.description, publishedAt: relativeTime(now, -3), email: '',
      profileLoaded: includeProfile, demoReason: row.description, publishedWithinDays: 3,
      crmMatch: match ? { id: match.id, name: match.name, ownerId: match.owner_id, doNotContact: !!match.do_not_contact,
        inProject: Boolean(matchLink(match.id, pid) && !matchLink(match.id, pid).archived_at) } : null,
    };
  }

  function nox(operation, input) {
    if (operation === 'status') return {
      connected: true, canSearch: true, canPlan: true, modelConfigured: true, remaining, ...price,
    };
    project(input.projectId);
    if (operation === 'plan') return { plan: createPlan(input), model: '模拟策划' };
    const platform = input.targetPlatform || input.platform || 'YouTube';
    const operations = ['search', 'lookalikes', 'profile', 'audience'];
    if (!operations.includes(operation)) fail(blocked, 403, 'DEMO_ONLY');
    const used = estimateActionCredits(operation, { count: Number(input.count) || 10, status: price });
    if (used > remaining) fail('本轮模拟积分已用完，可重置演示数据再体验。', 400, 'DEMO_BUDGET');
    const charge = () => {
      remaining = Math.round((remaining - used) * 100) / 100;
      return { used, remaining };
    };
    if (operation === 'profile' || operation === 'audience') {
      const row = channels.find(channel => channel.id === input.id || channel.handle === handleKey(input.handle));
      if (!row) fail('这个模拟候选不可用。', 404);
      const profile = noxItem(row, input.projectId, platform, true);
      if (operation === 'profile') return { profile, credits: charge() };
      const audience = { regions: [{ code: 'US', label: '美国', pct: 62.4 }, { code: 'CA', label: '加拿大', pct: 13.2 }],
        topCountryCode: 'US', topPct: 62.4, femalePct: 74.5, malePct: 25.5 };
      return { profile: { ...profile, audience }, audience, credits: charge() };
    }
    const pageNum = Number(input.pageNum) || 1;
    const rows = (operation === 'lookalikes' ? channels.filter(row => row.id !== input.noxId).slice(0, 4) : channels);
    const items = pageNum === 1 ? rows.map(row => noxItem(row, input.projectId, platform)) : [];
    return { items, pageNum, total: rows.length, searchAfter: null, sourceLabel: '美国美妆合成样本', credits: charge() };
  }

  function evaluator(input) {
    const ref = lower(input.input || evaluatorHandle);
    const row = channels.find(channel => [channel.handle, '@' + channel.handle, lower(channelIdentity(channel)), sampleProfile(channel)].includes(ref));
    if (!row) fail('请选择内置模拟频道，例如 @creatordesk-demo，或点击「加载模拟样本」。', 404, 'DEMO_REFERENCE');
    const person = state.creators.find(c => c.id === row.id);
    const videos = [
      ...makeVideos(row, now),
      { id: 'democpm0001', title: '60 秒开架粉底试色', views: 157000, duration: 'PT59S', publishedAt: relativeTime(now, -15), available: true },
      { id: 'democpm0002', title: '直播回放 · 试色问答', views: 31800, duration: 'PT46M', publishedAt: relativeTime(now, -18), live: true, available: true },
      { id: 'democpm0003', title: '开架粉底合作说明', views: null, duration: 'PT7M39S', publishedAt: relativeTime(now, -21), available: true },
    ];
    return {
      cache: 'fresh', crm: { status: person?.do_not_contact ? 'do_not_contact' : person ? 'matched' : 'demo', creatorId: person?.id ?? null },
      snapshot: { source: 'mock', channel: { id: channelIdentity(row), title: row.name, handle: '@' + row.handle, subscribers: row.subscribers },
        videos, fetchedAt: now.toISOString() },
    };
  }

  return async (input, options) => {
    try {
      const href = input instanceof Request ? input : new URL(input, origin);
      const request = new Request(href, options);
      const url = new URL(request.url);
      if (url.origin !== origin || !url.pathname.startsWith('/api/')) return respond({ message: blocked, code: 'DEMO_ONLY' }, 403);
      const payload = request.method === 'GET' ? Object.fromEntries(url.searchParams) : await request.json();
      if (url.pathname === '/api/crm') {
        const action = payload.action || 'state';
        const args = request.method === 'GET' ? payload : payload.input ?? {};
        if (typeof action === 'string' && action.startsWith('screening.')) return respond(screening(action.slice(10), args));
        if (Object.hasOwn(crm, action)) return respond(crm[action](args));
      }
      if (url.pathname.startsWith('/api/nox/')) return respond(nox(url.pathname.slice(9), payload));
      if (url.pathname === '/api/evaluator' && request.method === 'POST') return respond(evaluator(payload));
      if (url.pathname === '/api/mail/status' && request.method === 'GET') return respond({ canConnect: false, providers: [], mailbox: null });
      return respond({ message: blocked, code: 'DEMO_ONLY' }, 403);
    } catch (error) {
      if (error instanceof DemoError) return respond({ message: error.message, code: error.code, ...error.extra }, error.status);
      if (error instanceof SyntaxError) return respond({ message: '模拟请求的 JSON 无效。', code: 'DEMO_INPUT' }, 400);
      console.error('CreatorDesk demo API', { code: 'DEMO_ERROR', status: 500 });
      return respond({ message: '模拟操作未完成，请刷新重试。', code: 'DEMO_ERROR' }, 500);
    }
  };
}
