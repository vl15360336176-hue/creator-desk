import { evaluateHardFilters } from '../lib/screening/criteria.mjs';
import { assertCitations, makeEvidence } from '../lib/screening/facts.mjs';
import { briefs, channels, channelIdentity, hardFilters, makeVideos, relativeTime } from './data.mjs';

export const screeningConnection = {
  youtubeConfigured: true, modelConfigured: true, modelName: 'CreatorDesk 合成演示', batchSize: 20,
  discovery: {
    maxSearchCalls: 5, maxCandidates: 30, defaultTargetCount: 5,
    queryLimits: { maxChars: 120, minDays: 30, maxDays: 365, defaultDays: 90 },
    languageCodes: ['en'], regionCodes: ['US', 'CA'],
  },
};

const suggestions = [
  ['priority', '通过订阅、地区和均播硬条件。8 小时持妆对比贴近这次底妆首发，可优先复核原片及授权范围。', '受众分布、档期、授权和排他范围待确认。'],
  ['consider', '日常全脸妆容方向相近。分布受一条高播放样本拉动，先看中位数和独立底妆测试。', '需要一条可核对的独立底妆实测。'],
  ['insufficient', '通过数字条件。标题只支持新品快速试色，无法确认有完整上脸过程。', '补充连续上脸、试色光线与合作口播样片。'],
  ['not_fit', '硬条件有足够数据，近期内容主要是收纳和空瓶盘点，与完整上脸测评不符。', '本轮没有可用于核对上脸妆效的视频。'],
  ['consider', '开架唇妆方向相近，共享档案记录了明确拒绝邀约。', '不再联系，保留模拟历史记录。'],
  ['consider', '日光遮瑕对照有相关性，可作为后续备选。', '待核对全脸上妆场景和商业条件。'],
];

const rubricSample = () => ({
  product: '美国平价彩妆合作',
  content_goal: '真人上脸，展示试色、妆效与持妆',
  target_markets: ['美国'], target_languages: ['英语'],
  explicit_requirements: ['开架彩妆测评、真人试色或日常上妆'],
  unknowns: ['受众分布', '报价', '排期与授权'],
  hard_filters: { ...hardFilters },
});

const searchPlan = {
  queries: [
    { q: 'drugstore foundation wear test', publishedDays: 90, relevanceLanguage: 'en', regionCode: 'US' },
    { q: 'everyday makeup routine', publishedDays: 90, relevanceLanguage: 'en', regionCode: 'US' },
    { q: 'makeup swatches', publishedDays: 90, relevanceLanguage: 'en', regionCode: 'US' },
  ],
  rationale: '按持妆实测、日常 GRWM 和上脸试色分开召回，再核验各频道硬条件。',
};

export function createScreeningStore(state, now, fail) {
  const runs = [];
  const date = now.toISOString();
  const expiresAt = relativeTime(now, 365);
  const activity = (run, candidate, kind, stage, index, reason) => ({
    id: candidate.id + '-' + index, run_id: run.id, candidate_id: candidate.id,
    kind, role: stage, stage, created_at: date, summary: { action: stage, reason }, reason,
  });
  const defaultUsage = { model_events: 0, unknown_model_events: 0, unreturned_calls: 0, complete: true };

  function makeRun(project, sourceType, status, callId = '') {
    return {
      id: 'demo-screen-run-' + (runs.length + 1), owner_id: state.me.id, project_id: project.id,
      mode: 'demo', sourceType, status, version: 1, rubric_version: 1, created_at: date, updated_at: date,
      request_id: callId, brief: briefs[project.id] || project.brief,
      rubric: rubricSample(), planner_calls: 0,
      settings: { sourceType, model_name: screeningConnection.modelName, rubric_confirmed: status === 'complete', searchPlan },
      usage: defaultUsage, simulatedCalls: true, hasActiveStep: false, reserved_calls: 0, batch_calls: 0, input_errors: [],
      discovery: { phase: 'draft', targetCount: 5, searchPlan, searchCalls: { reserved: 0, remaining: 5, limit: 5 } },
      candidates: [], events: [],
    };
  }

  function populate(run, plan = run.settings.searchPlan) {
    const filters = run.rubric.hard_filters || {};
    const decisions = channels.map(row => {
      const channel = {
        id: channelIdentity(row), title: row.name, description: row.description,
        subscribers: row.subscribers, declaredCountry: row.country,
      };
      const videos = makeVideos(row, now);
      return { row, channel, videos, ...evaluateHardFilters(filters, channel, videos) };
    });
    const chosen = decisions.filter(item => item.status === 'pass' && item.row.id !== 'demo-matte').slice(0, 5);
    run.candidates = chosen.map(({ row, channel, videos }, index) => {
      const [verdict, reason, missing] = suggestions[channels.indexOf(row)] || suggestions[1];
      const evidence = makeEvidence(channel, videos);
      const quotes = [{ source_id: 'v:' + videos[0].id, quote: videos[0].title }];
      assertCitations(quotes, evidence.docs);
      return {
        id: run.id + '-candidate-' + (index + 1), channel_id: channel.id, input_key: '@' + row.handle,
        position: index, version: 1, stage: 'human',
        body: {
          channel, videos, evidence, fetchedAt: date, expiresAt,
          initialSnapshot: { channel, videos, expiresAt },
          discovery: { crm: state.creators.some(creator => creator.id === row.id) ? { alreadyInCrm: true, creatorIds: [row.id] } : {} },
          research: { notes: [row.description], missing: [missing] },
          assessment: { verdict, reason, evidence: quotes, missing: [missing] },
          review: { action: 'ready_for_human', reason: '已核对样本引用，保留商业信息缺口交给人工。', requests: [], evidence: quotes },
        },
      };
    });
    const rows = decisions.map(({ channel, status, checks }) => ({ channelId: channel.id, status, checks }));
    const queries = plan.queries || searchPlan.queries;
    run.discovery = {
      phase: 'completed', targetCount: chosen.length, planRevision: 1,
      searchCalls: { reserved: queries.length, completed: queries.length, remaining: Math.max(0, 5 - queries.length), limit: 5 },
      queries: queries.map((spec, index) => ({ id: 'demo-query-' + index, spec, status: 'complete' })),
      statistics: { uniqueChannels: rows.length, admitted: chosen.length },
      filtering: {
        rules: filters, decisions: rows,
        passed: rows.filter(v => v.status === 'pass').length, failed: rows.filter(v => v.status === 'fail').length,
        unknown: rows.filter(v => v.status === 'unknown').length, pending: 0,
      },
    };
    run.events = run.candidates.flatMap(candidate => [
      activity(run, candidate, 'workflow', 'collect', 1, '载入模拟频道与视频样本。'),
      activity(run, candidate, 'workflow', 'researcher', 2, '提取样本表现与资料缺口。'),
      activity(run, candidate, 'workflow', 'analyst', 3, candidate.body.assessment.reason),
      activity(run, candidate, 'workflow', 'reviewer', 4, candidate.body.review.reason),
    ]);
    run.status = 'complete';
    run.settings.rubric_confirmed = true;
  }

  for (const project of state.projects) {
    const run = makeRun(project, 'discover', 'complete');
    populate(run);
    runs.push(run);
  }

  function view(run, input = {}) {
    const total = run.candidates.length;
    const counts = Object.fromEntries(['priority', 'consider', 'insufficient', 'not_fit'].map(verdict => [
      verdict, run.candidates.filter(row => row.body.assessment.verdict === verdict).length,
    ]));
    const order = ['priority', 'consider', 'insufficient', 'not_fit'];
    const candidates = input.sort === 'position' ? run.candidates
      : [...run.candidates].sort((a, b) => order.indexOf(a.body.assessment.verdict) - order.indexOf(b.body.assessment.verdict));
    return {
      ...run, candidates, sort: input.sort || 'recommendation', offset: 0, nextOffset: null,
      total, input_count: total, active_until: total, resultCounts: counts,
      counts: { human: total, unprocessed: 0, verdicts: counts }, activeCounts: { human: total },
      ...(input.candidate_id ? {
        candidate: candidates.find(c => c.id === input.candidate_id) || null,
        candidateEvents: run.events.filter(event => event.candidate_id === input.candidate_id),
      } : {}),
    };
  }

  return (action, input) => {
    if (action === 'status') return screeningConnection;
    if (action === 'list') return { items: runs.filter(run => run.project_id === input.project_id).map(run => ({
      id: run.id, mode: run.mode, status: run.status, created_at: run.created_at,
    })).reverse() };

    if (action === 'create') {
      const project = state.projects.find(row => row.id === input.project_id);
      if (!project) fail('合作项目不存在。', 404);
      const existing = input.request_id && runs.find(run => run.request_id === input.request_id);
      if (existing) return view(existing);
      const run = makeRun(project, input.sourceType === 'discover' ? 'discover' : 'manual', 'needs_confirmation', input.request_id);
      if (input.mode !== 'demo' && input.brief_override) run.brief = String(input.brief_override).slice(0, 5000);
      runs.push(run);
      return view(run);
    }

    const run = runs.find(row => row.id === input.run_id);
    if (!run) fail('未找到这个模拟筛选任务。', 404);
    if (action === 'get') return view(run, input);
    if (input.version != null && Number(input.version) !== run.version) fail('模拟任务已有更新，请刷新。', 409, 'STALE_VERSION');

    if (action === 'plan') {
      run.planner_calls += 1;
    } else if (action === 'confirm_discovery' || action === 'confirm_brief') {
      run.rubric = { ...run.rubric, ...input.rubric };
      populate(run, input.searchPlan);
    } else if (action === 'decide') {
      const row = run.candidates.find(candidate => candidate.id === input.candidate_id);
      if (!row) fail('未找到这位模拟候选。', 404);
      row.body.humanDecision = { action: input.decision, note: input.note, actor_id: state.me.id };
      row.version++;
    } else if (action === 'pause') {
      if (run.status !== 'complete') run.status = 'paused';
    } else if (action === 'advance' || action === 'resume' || action === 'next_batch') {
      if (run.settings.rubric_confirmed && run.status !== 'complete') populate(run);
      else if (run.status === 'paused') run.status = 'needs_confirmation';
    } else {
      fail('此操作在公开样例中不可用。', 403, 'DEMO_ONLY');
    }
    run.version++;
    return view(run, input);
  };
}
