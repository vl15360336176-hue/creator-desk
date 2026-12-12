export const projectId = 'demo-us-base';
export const secondProjectId = 'demo-na-eye';
export const sharedCreatorId = 'demo-apricot';
export const evaluatorHandle = '@creatordesk-demo';

export const briefs = {
  [projectId]: '为开架粉底的美国首发寻找 YouTube 创作者。优先日常全脸妆容、持妆实测和真人试色。频道自设地区为美国，订阅 10–50 万，最近 10 条有效上传均播至少 1 万。受众、报价、授权与档期待核实。',
  [secondProjectId]: '为北美日常眼妆合作寻找专注开架试色与新手教程的创作者。优先中性眼影、通勤妆和不同肤色对照，交付一条 YouTube 植入及三张授权素材。',
};

export const hardFilters = {
  declared_countries: ['US'], min_subscribers: 100000, max_subscribers: 500000, min_average_views: 10000,
};

export const channels = [
  {
    id: sharedCreatorId, name: '杏色试色台', handle: 'creatordesk-demo', subscribers: 186000, country: 'US', engagementRate: 0.038,
    topic: '开架彩妆 · 日常全脸妆容 · 持妆实测', title: 'Drugstore foundation wear test — 8 hours, no touch-ups',
    description: '日光对比底妆薄涂与叠涂，记录上脸后 2、5、8 小时的脱妆情况。',
    views: [17600, 18100, 19200, 20500, 21600, 23000, 25800, 28200, 31000, 96200],
  },
  {
    id: 'demo-rose', name: '雾玫妆台', handle: 'cd-demo-rose', subscribers: 128000, country: 'US', engagementRate: 0.041,
    topic: '彩妆测评 · GRWM · 混合肤质', title: 'Everyday makeup routine for combination skin',
    description: '以通勤妆为主，近期有开架底妆与眼影，新品独立实测样本较少。',
    views: [6800, 9000, 11200, 12600, 13900, 15000, 17800, 19600, 21400, 43600],
  },
  {
    id: 'demo-blush', name: '浅绯妆记', handle: 'cd-demo-blush', subscribers: 241000, country: 'US', engagementRate: 0.032,
    topic: '美妆测评 · 试色 · 新品速览', title: 'New drugstore makeup: five shades at first glance',
    description: '描述只说到试色，未提供完整上妆过程或付费合作口播样例。',
    views: [12600, 15600, 17800, 18500, 19800, 21300, 21700, 22100, 23900, 27100],
  },
  {
    id: 'demo-shelf', name: '粉盒收纳课', handle: 'cd-demo-shelf', subscribers: 159000, country: 'US', engagementRate: 0.018,
    topic: '梳妆台收纳 · 彩妆空瓶', title: 'Desk organization and a makeup drawer reset',
    description: '主要展示抽屉整理和空瓶盘点，近期样本无连续上脸妆效。',
    views: [18000, 18600, 20000, 21100, 22400, 24000, 27000, 29600, 31000, 35000],
  },
  {
    id: 'demo-matte', name: '哑光手账', handle: 'cd-demo-matte', subscribers: 114000, country: 'US', engagementRate: 0.024,
    topic: '开架彩妆 · 哑光唇妆', title: 'Affordable matte makeup without a ring light',
    description: '试色方向符合。共享档案已标记不再联系。',
    views: [12000, 13200, 14500, 15000, 18500, 21000, 21500, 24900, 25500, 27100],
  },
  {
    id: 'demo-veil', name: '薄雾遮瑕课', handle: 'cd-demo-veil', subscribers: 173000, country: 'US', engagementRate: 0.046,
    topic: '开架彩妆 · 遮瑕教程 · 真人试色', title: 'Drugstore concealer comparison in daylight',
    description: '可见上脸对比，频道偏遮瑕和肤色适配，适合拓展第二批合作。',
    views: [11500, 16500, 17500, 19000, 20700, 22000, 23400, 23700, 24500, 30100],
  },
  {
    id: 'demo-pencil', name: '雾棕眼线簿', handle: 'cd-demo-pencil', subscribers: 103000, country: 'US', engagementRate: 0.027,
    topic: '开架彩妆 · 新手化妆教程', title: 'Brown liner and everyday makeup on a budget',
    description: '选题适配，近期更新有波动；第一轮均播略低于筛选线。',
    views: [6400, 6900, 7900, 8100, 8600, 9100, 10500, 11700, 14200, 16590],
  },
  {
    id: 'demo-light', name: '小灯台上妆录', handle: 'cd-demo-light', subscribers: 155000, country: null, engagementRate: 0.035,
    topic: '彩妆教程 · 日常妆容', title: 'Get ready with me: a ten-minute makeup look',
    description: '自设国家未公开，只取得九条有效播放记录。',
    views: [12200, 13000, 16000, 16600, 18000, 19200, 20500, 22000, 24600],
  },
];

export function channelIdentity(row) {
  return 'UC' + String(channels.indexOf(row) + 1).padStart(22, '0');
}

export const sampleProfile = row => 'https://example.com/creator/' + row.handle;
const day = 86400000;
const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
export const relativeTime = (now, days) => new Date(now.getTime() + days * day).toISOString();
const relativeDate = (now, days) => localDate.format(new Date(now.getTime() + days * day));

export function makeVideos(channel, now) {
  const alternate = [
    '三款开架底妆分区试色', '通勤全脸妆 · 窗边自然光', '敏感期如何轻薄叠涂遮瑕',
    '午后补妆：开架粉饼对照', '冷调与暖调底妆实拍', '新手试色与卸妆全过程',
    '一周合集：镜头前后的底妆', '干皮的晚间底妆记录', '换季底妆实测：超常播放样本',
  ];
  return channel.views.map((views, index) => ({
    id: 'demo' + String((channels.indexOf(channel) + 1) * 100 + index).padStart(7, '0'),
    title: index === 0 ? channel.title : channel.id === 'demo-shelf' ? '化妆工具收纳 ' + index : alternate[index - 1],
    description: index === 0 ? channel.description : '合成视频记录 · 彩妆合作样例',
    views, likes: Math.round(views * channel.engagementRate * 0.94), comments: Math.round(views * channel.engagementRate * 0.06),
    duration: 'PT' + (6 + index) + 'M15S', publishedAt: relativeTime(now, -(index * 3 + 1)), available: true,
  }));
}

export function createState(now = new Date()) {
  const date = offset => relativeTime(now, offset);
  const me = { id: 'demo-visitor', name: '演示访客', role: 'admin', email: 'visitor@example.com', active: 1 };
  const colleague = { id: 'demo-partner', name: '周宁', role: 'member', email: 'partner@example.com', active: 1 };
  const projects = [
    { id: projectId, name: '美国开架底妆首发', client: '杏桃研究所（虚构）', brief: briefs[projectId], owner_id: me.id },
    { id: secondProjectId, name: '北美柔雾眼妆合作', client: '微光调色室（虚构）', brief: briefs[secondProjectId], owner_id: colleague.id },
  ].map(row => ({ ...row, status: '进行中', created_at: date(-14), updated_at: date(-1), version: 1 }));
  const creators = channels.filter(row => !['demo-veil', 'demo-light'].includes(row.id)).map((row, index) => ({
    id: row.id, name: row.name, platform: 'YouTube', handle: row.handle, profile_url: sampleProfile(row),
    country: row.country === 'US' ? '美国' : '', niche: row.topic, followers: String(row.subscribers),
    owner_id: index % 3 === 2 ? colleague.id : me.id, email: row.handle + '@example.com',
    source: '合成达人档案', note: row.description, created_at: date(-13), updated_at: date(-index), version: 1,
    do_not_contact: row.id === 'demo-matte' ? 1 : 0,
    refusal_reason: row.id === 'demo-matte' ? '已明确拒绝后续商业邀约（模拟记录）' : '',
  }));
  const links = [
    [sharedCreatorId, projectId, me.id, '洽谈中', '680', 0, '确认 60 秒口播报价，另议 30 天素材授权。'],
    [sharedCreatorId, secondProjectId, colleague.id, '已合作', '520', null, '已有同档期合作记录。联系前先与该项目负责人对齐。'],
    ['demo-rose', projectId, me.id, '待处理', '360', -2, '达人回复可排期，需补充光线要求与上脸测试样片。'],
    ['demo-blush', secondProjectId, colleague.id, '待回复', '590', 2, '等待补充北美受众占比以及自然光试色样片。'],
    ['demo-pencil', secondProjectId, colleague.id, '待联系', '320', 0, '先确认均播波动原因，再沟通眼影教程交付。'],
    ['demo-matte', projectId, me.id, '未合作', '', null, '已记录拒绝邀约，不安排跟进。'],
  ].map(([creator_id, project_id, owner_id, status, quote, due, note], index) => ({
    id: 'demo-link-' + (index + 1), creator_id, project_id, owner_id, status, quote, note,
    schedule_overlap: creator_id === sharedCreatorId && project_id === secondProjectId,
    next_action: [ '确认口播报价与素材授权', '', '明确拍摄光线要求，索取试色样片', '', '核实播放量波动原因，沟通眼妆教程' ][index],
    currency: 'USD', next_followup: due === null ? '' : relativeDate(now, due), archived_at: null,
    created_at: date(-12), updated_at: date(-index), version: 1,
  }));
  const activities = [
    [sharedCreatorId, projectId, me.id, 'inbound', '试用样品与报价回执', '模拟回执：愿意测试浅中性色号。报价 USD 680，素材授权单独确认。', -1],
    [sharedCreatorId, secondProjectId, colleague.id, 'note', '确认档期撞单', '模拟跟进：本月已有眼妆植入。追加底妆项目前，请与已有项目负责人沟通排期。', -2],
    ['demo-rose', projectId, me.id, 'inbound', '回复可提供试色样片', '模拟回执：需要团队确认冷暖光下的拍摄要求，再发样片。', -3],
    ['demo-matte', projectId, me.id, 'note', '记录不再联系', '模拟记录：对方明确拒绝本季度及后续商业邀约，已移除跟进。', -5],
  ].map(([creator_id, project_id, actor_id, kind, subject, body, offset], index) => ({
    id: 'demo-activity-' + (index + 1), creator_id, project_id, actor_id, kind, subject, body,
    source: 'manual', occurred_at: date(offset), created_at: date(offset),
  }));
  return { me, members: [me, colleague], projects, creators, links, activities };
}

export function createPlan(input = {}) {
  const eye = input.projectId === secondProjectId;
  const lanes = [
    {
      label: eye ? '日常眼妆与开架试色' : '平价底妆实测与试色', keywordMatch: 'any',
      keywords: eye ? ['drugstore eyeshadow', 'everyday eye makeup', 'eyeshadow swatches'] : ['drugstore makeup', 'foundation wear test', 'makeup swatches'],
      rationale: '围绕真实上脸与色号对照，优先能展示妆效的内容。',
    },
    {
      label: '通勤妆容 / GRWM', keywordMatch: 'any',
      keywords: ['grwm makeup', 'everyday makeup routine', 'full face makeup'],
      rationale: '用高意图关键词召回日常全脸妆容。',
    },
    {
      label: '开架新品测评', keywordMatch: 'any', keywords: ['makeup review', 'affordable makeup', 'makeup first impressions'],
      rationale: '区分有实测证据的测评和纯开箱。',
    },
  ];
  return {
    platform: input.platform || 'YouTube', lanes,
    excludeKeywords: ['cosplay', 'sfx', 'nail art', 'wig'],
    filters: {
      country: '美国', followerLanguage: '不限', followerMin: '100000', followerMax: '500000', avgViewMin: '10000',
      publishedWithinDays: '90', excludeOfficial: true, excludeDisputed: true,
    },
    criteriaTiers: {
      probeBudget: 15,
      l0Redlines: ['真人上脸展示，排除特效妆与美甲', '排除品牌官号与已拒绝商业邀约的账号'],
      l1FallbackSteps: [
        { title: '订阅下限放宽至 8 万', changeSummary: '10 万 → 8 万，保留其他条件', patch: { followerMin: '80000' } },
        { title: '均播下限放宽至 8,000', changeSummary: '1 万 → 8,000，保留内容方向', patch: { avgViewMin: '8000' } },
      ],
      l2BonusSignals: ['样片展示前后妆效和色号对照', '播放中位数稳定，且近 90 天持续更新'],
    },
    manualCheckNotes: ['浏览样片核对真人试色。报价、档期与受众仅有合成示例。'],
    calibrationSummary: input.rejectedSamples?.length ? '保留真人试色与持妆实测方向，降低纯开箱和收纳题材的优先级。' : '',
  };
}
