import { esc } from './shared/html.mjs';
import { evaluate } from './shared/evaluator-math.mjs';
import { evaluateCreatorTier } from './shared/nox-tiering.mjs?v=fixes2-5-20261126';
// Display-only helpers. These views never request a provider or infer audience from channel country.
const paths = {
  arrow:'M4 12h16m-6-6 6 6-6 6', right:'m9 6 6 6-6 6', back:'M20 12H4m6-6-6 6 6 6',
  down:'m6 9 6 6 6-6', plus:'M12 5v14M5 12h14',
  date:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M9 15l2 2 4-4',
  overdue:'M22 12A10 10 0 1 0 12 22M12 6v6l4 2m4 1v3m0 3h.01',
  message:'M5 4h14q2 0 2 2v10q0 2-2 2H8l-5 3V6q0-2 2-2M7 9h10M7 13h6',
  folder:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z',
  warn:'M10.3 4q1.7-3 3.4 0l8.4 15q.5 2-2 2H3.9q-2.5 0-2-2ZM12 9v5m0 3h.01',
  star:'m10 3 2.3 6.6L19 12l-6.7 2.3L10 21l-2.2-6.7L1 12l6.8-2.4ZM19 2v6m-3-3h6',
  check:'M22 12a10 10 0 1 1-5-8.7M8 12l4 4 9-11',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v5m0-9h.01',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0m-2 6 6 6',
  edit:'m5 15 12-12 4 4L9 19l-6 2ZM14 6l4 4',
  note:'M6 3h13v18H6zM3 8h4m-4 8h4m4-7h4m-4 4h4',
  mail:'M3 6h18v13H3ZM3 7l9 6 9-6',
  panel:'M3 4h18v16H3ZM9 4v16',
  filter:'M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7Zm6 12h4v4h-4Z',
};
function icon(key,size=16) {
  return `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
function yt() {
  return '<svg width="15" height="12" viewBox="0 0 20 15" aria-hidden="true"><rect y="1" width="20" height="13" rx="4" fill="#ee2435"/><path d="M8 4.5v6l5-3Z" fill="white"/></svg>';
}
const textButton = (text, attrs, arrow='arrow') => `<button type="button" class="link" ${attrs}>${text}${arrow?icon(arrow,15):''}</button>`;
const chip = (text, color='neutral', symbol='') => `<span class="chip ${color}">${symbol?icon(symbol,13):''}${esc(text)}</span>`;
const colors=['apricot','rose','lilac','sea','blue'];
function initial(name, big=false) {
  const letter=Array.from(name||'?')[0];
  return `<span class="avatar ${colors[letter.codePointAt(0)%colors.length]}${big?' big':''}" aria-hidden="true">${esc(letter.toUpperCase())}</span>`;
}
function compact(value) {
  if (value==null||value===''||!Number.isFinite(Number(value))) return '—';
  return value>=10000?`${Number((value/10000).toFixed(2))} 万`:Number(value).toLocaleString('zh-CN');
}
const owner=(id,data)=>data.members.find(m=>m.id===id)?.name||'未知成员';
const project=(id,data)=>data.projects.find(p=>p.id===id)?.name||'未关联项目';
const myName=(id,data)=>id===data.me.id?'我':owner(id,data);
const square=i=>`<i class="cube p${i%2}">${icon('folder',18)}</i>`;
function conflict(data,cid) {
  const links=data.links.filter(l=>l.creator_id===cid && l.status!=='未合作' && !l.archived_at);
  if(links.length<2) return null;
  // A second project alone is not evidence of a schedule clash.
  const scheduled=links.find(l=>l.schedule_overlap);
  return {confirmed:Boolean(scheduled), link:scheduled||links.find(l=>l.owner_id!==data.me.id)||links[1]};
}
function distribution(items,form){
  const counts={T1:0,T2:0,pending:0,excluded:0};
  for(const item of items) counts[evaluateCreatorTier(item,form).tier]++;
  return Object.values(counts);
}
function navigation(data,active,names,glyph,due){
  const group=(title,keys)=>`<div class="navsection"><div class="navlabel">${title}</div>`+
    keys.map(k=>`<button type="button" data-nav="${k}" class="nav-item ${active===k?'active':''}" ${active===k?'aria-current="page"':''}>${glyph(k)}<span>${k==='discovery'?'AI 寻源':names[k]}</span>${k==='followups'&&due?`<span class="navcount" aria-label="${due} 条到期待办">${due}</span>`:''}</button>`).join('')+'</div>';
  const projects=data.projects.filter(p=>p.status==='进行中').slice(0,4);
  return group('工作台',['overview','followups',...(data.demo?[]:['mail'])])+
    group('达人合作',['discovery','evaluator','creators','projects'])+
    (projects.length?`<div class="navsection running"><div class="navlabel">进行中的项目${data.me.role==='viewer'?'':textButton(icon('plus'),'data-new-project="1" aria-label="新建项目"','')}</div>
      ${projects.map((p,i)=>`<button type="button" class="short-project" data-open-project="${esc(p.id)}"><i class="sq p${i%2}"></i><span>${esc(p.name)}</span></button>`).join('')}</div>`:'')+
    (data.demo?'':group('设置',['integrations','settings']));
}
function overview({data,today,ownerId,projectId,tasks,summary,canRecord}) {
  const byOwner=row=>!ownerId||row.owner_id===ownerId;
  const mine=tasks.filter(byOwner);
  const due=mine.filter(l=>l.next_followup<=today).sort((a,b)=>a.next_followup.localeCompare(b.next_followup));
  const overdue=due.filter(l=>l.next_followup<today).length;
  const replies=data.links.filter(l=>l.status==='待处理'&&byOwner(l)&&!data.creators.find(c=>c.id===l.creator_id)?.do_not_contact).length;
  const active=data.projects.filter(p=>p.status==='进行中'&&byOwner(p));
  const chosen=active.find(p=>p.id===projectId)||active[0];
  const stats=[['overdue','逾期待办',overdue,'urg'],['date','今日跟进',due.length-overdue,'day'],['message','待处理回复',replies,'reply'],['folder','进行中项目',active.length,'proj']];
  const date=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'short',timeZone:'Asia/Shanghai'}).format(new Date(today));
  const tasksHtml=due.slice(0,5).map((l,i)=>{
    const c=data.creators.find(v=>v.id===l.creator_id);
    const risk=conflict(data,c.id),late=Math.round((Date.parse(today)-Date.parse(l.next_followup))/86400000);
    const permitted=canRecord(l,c);
    const dest=risk?.confirmed||!permitted?`data-detail="${esc(c.id)}"`:`data-record="${esc(c.id)}" data-project="${esc(l.project_id)}"`;
    const next=l.next_action||l.note||`跟进${l.status}的合作`;
    return `<div class="todo-columns task">
      <button type="button" class="ident plain" data-detail="${esc(c.id)}">${initial(c.name)}<span><strong>${esc(c.name)}</strong>
        <span class="handle">${c.platform==='YouTube'?yt():esc(c.platform)} ${c.handle?'@'+esc(c.handle.replace(/^@/,'')):esc(c.platform)}</span></span></button>
      <div class="action-text"><div class="tight"><b title="${esc(next)}">${esc(next)}</b>${risk?chip(risk.confirmed?'同档期合作':'多项目合作','amber','warn'):''}</div>
      <small>${esc(project(l.project_id,data))}</small></div>
      <span class="owner"><i class="mini-circle ${l.owner_id===data.me.id?'':'colleague'}">${esc(owner(l.owner_id,data)[0])}</i>${esc(myName(l.owner_id,data))}</span>
      <div class="time">${late>0?chip(`逾期 ${late} 天`,'red','overdue'):'今天'}</div>
      <button type="button" class="sm ${i===0?'primary':''}" ${dest}>${risk?.confirmed?'核对档期':permitted?'记录跟进':'查看档案'}</button>
    </div>`;
  }).join('');
  const projects=active.slice(0,4).map((p,i)=>{
    const links=data.links.filter(l=>l.project_id===p.id);
    const waiting=links.filter(l=>l.status==='待处理'&&!data.creators.find(c=>c.id===l.creator_id)?.do_not_contact).length;
    return `<button type="button" class="active-project plain" data-open-project="${esc(p.id)}">
      ${square(i)}<span class="project-intro"><b>${esc(p.name)}</b><span class="subtle">${esc(myName(p.owner_id,data))}负责 · ${links.length} 位达人</span></span>
      <span class="project-stat">${waiting?`${waiting} 条回复待处理`:`${links.filter(l=>l.status==='已合作').length} 位已合作`}</span>${icon('right')}</button>`;
  }).join('');
  const counts=chosen&&summary(chosen.id);
  const total=counts?.reduce((sum,n)=>sum+n,0)||0;
  const options=(rows,id)=>rows.map(r=>`<option value="${esc(r.id)}" ${id===r.id?'selected':''}>${esc(r.name)}</option>`).join('');
  return `<div class="desk overview">
   <div class="page-top"><div class="flx"><h1>工作概览</h1><i class="divider"></i><span class="tight subtle today">${icon('date')}${esc(date)}</span></div>
   <select aria-label="概览负责人" class="who" id="overviewOwner"><option value="">全部负责人</option>${options(data.members.filter(m=>m.active),ownerId)}</select></div>
   <div class="panel stats">${stats.map(([symbol,label,value,key])=>`<button type="button" class="stat plain ${key}" data-summary="${key}"><i>${icon(symbol,21)}</i><span>${label}<strong class="num">${value}</strong></span>${icon('right')}</button>`).join('')}</div>
   <section class="panel todo"><div class="sectionheading"><div class="flx"><h2>优先跟进</h2><span>${due.length}</span></div>${textButton(`全部待办（${mine.length}）`,'data-summary="all"')}</div>
     ${tasksHtml?`<div class="todo-columns thead"><span>达人</span><span>下一步</span><span>负责人</span><span>跟进日期</span><span>操作</span></div>${tasksHtml}`:'<p class="desk-empty">暂无到期跟进</p>'}
   </section>
   <div class="lower"><section class="panel">
    <div class="sectionheading"><h2>进行中的项目</h2>${textButton('项目管理','data-nav="projects"')}</div>
    ${projects||`<div class="desk-empty">暂无进行中的项目 ${data.me.role!=='viewer'?textButton('新建项目','id="addProject"'):''}</div>`}
   </section>
   <section class="panel sourcing-report"><div class="sectionheading"><div class="flx"><div class="spark">${icon('star',18)}</div><h2>AI 寻源进度</h2></div>
    ${chosen?`<select aria-label="寻源项目" id="overviewProject">${options(active,chosen.id)}</select>`:''}</div>
    ${total?`<div class="report-intro"><b>${counts[0]}</b><span> / ${total} 位达人符合条件</span></div>
     <div class="dist">${counts.map((n,i)=>n?`<i class="dist${i}" style="flex:${n}"></i>`:'').join('')}</div>
     <div class="legend">${['符合条件','接近要求','待核实','已排除'].map((t,i)=>`<span><i class="dist${i}"></i>${t} ${counts[i]}</span>`).join('')}</div>`:
     '<p class="desk-empty">在 AI 寻源中搜索后，这里会显示本次的候选分布。</p>'}
    <div class="goto">${textButton(counts?.[0]?'查看符合条件的达人':'前往 AI 寻源',`data-source-project="${esc(chosen?.id)}"`)}</div>
   </section></div></div>`;
}

export { icon, initial, compact, conflict, chip, navigation, overview, distribution, detail };
function chart(report){
  const samples=report?.samples.filter(v=>v.included).reverse();
  if(!samples?.length) return '<p class="desk-empty">暂无有效视频样本。可以在合作测算中读取样本。</p>';
  const max=Math.max(1,...samples.map(v=>v.views));
  const step=314/samples.length;
  const date=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',timeZone:'Asia/Shanghai'});
  const bars=samples.map((v,i)=>{
    const height=Math.max(1,Math.round(v.views/max*86));
    return `<rect x="${i*step+step*.22}" y="${112-height}" width="${step*.56}" height="${height}" rx="3" fill="${v.outlier?'#6353e8':'#aaa3f9'}"><title>${esc(v.title)} · ${v.views.toLocaleString()} 次</title></rect>`;
  }).join('');
  const y=112-86*report.medianViews/max;
  return `<div class="chmetrics">${[['平均播放',report.meanViews],['中位播放',report.medianViews]].map(([key,n])=>`<div>${key}<strong>${compact(n)}</strong></div>`).join('')}</div>
  <svg class="views" viewBox="0 0 314 140" role="img" aria-label="按时间排列的视频播放量，中位数 ${report.medianViews}">
   <path d="M0 35H314M0 73H314M0 112H314" stroke="#ebedf5"/>${bars}
   <path d="M0 ${y}H314" stroke="#7667dc" stroke-dasharray="4 3"/>
   <g font-size="12" fill="#70798d"><text y="135">${date.format(new Date(samples[0].publishedAt))}</text>
    <text x="314" y="135" text-anchor="end">${date.format(new Date(samples.at(-1).publishedAt))}</text>
    <text y="15" fill="#5543ce">最高 ${compact(Math.max(...samples.map(v=>v.views)))}</text>
    <text x="313" y="15" text-anchor="end" fill="#6251d2">虚线为中位数</text></g>
  </svg><div class="chartnote">${icon('info',14)}${samples.some(v=>v.outlier)?'存在高播放样本，':''}按中位播放估算 CPM。</div>`;
}
function amount(n,currency) {
  if(n==null||n===''||!Number.isFinite(+n)) return '—';
  return (currency==='USD'?'$':esc(currency||'')+' ')+Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
}
function cost(link,sample,button){
  const hasTarget=link.currency===sample.currency && sample.targetCpm>0;
  const {estimatedCpm,maxQuote,quotePremium}=evaluate(sample.snapshot,{
    ...sample,quoteAmount:link.quote==null||link.quote===''?null:Number(link.quote),targetCpm:hasTarget?sample.targetCpm:null
  });
  const metrics=[['当前报价',link.quote],['预估 CPM',estimatedCpm],['报价上限',maxQuote]];
  return `<div class="cost">
    ${metrics.map(([label,value])=>`<div class="costmetric">${label}<strong>${amount(value,link.currency)}</strong></div>`).join('')}
    <div class="acceptable"><div class="target-cpm">${hasTarget?'目标 CPM '+amount(sample.targetCpm,link.currency):'未设同币种目标'}</div>
    ${quotePremium!=null?chip(quotePremium===0?'等于上限':`${quotePremium>0?'高于':'低于'}上限 ${Math.abs(quotePremium*100).toFixed(1)}%`,quotePremium>0?'amber':'green',quotePremium>0?'warn':'check'):''}</div>${button}</div>`;
}
function detail({data,c,links,today,back,canRecord,canEdit,canAdd,canManage,admin,mail,activities,activityError,activityLoading,more,filter,sample,dateTime}){
  const id=esc(c.id),risk=conflict(data,c.id);
  const info=(k,v)=>`<div class="inforow"><div>${k}</div><div>${v||'—'}</div></div>`;
  const report=sample?evaluate(sample.snapshot,sample):null;
  const reference=c.platform==='YouTube'&&(c.handle?'@'+c.handle.replace(/^@/,''):c.profile_url);
  const calc=(l={})=>reference?textButton('查看测算',`data-calculate="${esc(reference)}" data-link="${esc(l.id)}"`):'';
  const warning=c.do_not_contact?`<div class="notice error"><b>不再联系</b> ${esc(c.refusal_reason)}<br>已清除跟进安排，并禁止新增外联记录。${admin?textButton('申请解除标记',`data-unblock="${id}"`):''}</div>`:
    risk?`<div class="collision"><div class="warnico">${icon('warn',21)}</div>
      <div><strong>${risk.confirmed?'同档期已有合作':'该达人关联多个项目'}</strong>
      <p>${esc(owner(risk.link.owner_id,data))}负责的「${esc(project(risk.link.project_id,data))}」${risk.confirmed?'已安排本月植入':'也在此档案中'}。请先核对档期和排他条款，再联系达人。</p></div>
      <button class="sm" type="button" data-history="${esc(risk.link.project_id)}">查看关联记录 ${icon('arrow')}</button></div>`:'';
  const deals=links.map((l,i)=>{
    const due=l.next_followup;
    return `<div class="deal link-card">
      <div class="between">
       <div class="flx dealname"><button class="projectname plain" type="button" data-open-project="${esc(l.project_id)}">${square(data.projects.findIndex(p=>p.id===l.project_id))}${esc(project(l.project_id,data))}</button>
         ${chip(l.status,l.status==='已合作'?'green':l.status==='洽谈中'?'purple':'neutral')}</div>
       <div class="tight">${due?`<span class="tight duetoday">${icon('date',15)}${due===today?'今天跟进':esc(due)+(due<today?' 逾期':' 跟进')}</span>`:''}
       ${canManage(l)?textButton('编辑',`data-edit-link="${esc(l.id)}"`,''):''}</div></div>
      <div class="dealdesc">负责人　${esc(myName(l.owner_id,data))}${i===0&&report?'':`<i></i>报价 ${amount(l.quote,l.currency)}`}${l.note?`<i></i>${esc(l.note)}`:''}</div>
      ${i===0&&report?cost(l,sample,calc(l)):''}
    </div>`;
  }).join('');
  const records=activities.filter(a=>!filter||a.project_id===filter).map(a=>{
    const type={note:'内部备注',outbound:'发出邮件',inbound:'收到回复'}[a.kind]||'沟通记录';
    return `<div class="event"><div class="eventico ${a.kind==='note'?'comment':''}">${icon(a.kind==='note'?'note':'mail',15)}</div>
      <div><div class="between"><b>${esc(a.subject||type)}</b><time>${esc(dateTime(a.occurred_at))}</time></div><p>${esc(a.body)}</p>
      <div class="byline">${esc(myName(a.actor_id,data))}<i></i>${a.project_id?esc(project(a.project_id,data)):'通用记录'}<i></i>${type} · ${a.source==='manual'?'手工记录':'邮箱同步'}</div></div></div>`;
  }).join('');
  return `<div class="desk profile-page">
   ${back}
   <div class="personhead between">
    <div class="flx">${initial(c.name,true)}
     <div class="ptitle"><div class="flx"><h1>${esc(c.name)}</h1>${chip('团队共享')}</div>
     <div class="subline flx"><span class="tight">${c.platform==='YouTube'?yt():''}${esc(c.platform)}</span>
     ${c.handle?'@'+esc(c.handle.replace(/^@/,'')):''}${c.country?`<i></i>${esc(c.country)}`:''}${c.followers?`<i></i>${esc(compact(c.followers)==='—'?c.followers:compact(c.followers))} 粉丝`:''}</div></div>
    </div>
    <div class="flx headact">
     <details class="desk-menu"><summary aria-label="更多档案操作">•••</summary><div>
       ${/^https?:\/\//i.test(c.profile_url)&&!data.demo?`<a class="record-link" href="${esc(c.profile_url)}" target="_blank" rel="noopener noreferrer">打开达人主页</a>`:''}
       ${canEdit&&!c.do_not_contact?textButton('标记不再联系',`data-block="${id}"`,''):''}
       ${admin?`<button class="danger-button" type="button" data-delete="${id}">删除全局档案</button>`:''}
       <small>来源 ${esc(c.source||'未记录')}<br>创建于 ${esc(dateTime(c.created_at))}<br>更新于 ${esc(dateTime(c.updated_at))}</small>
     </div></details>
     ${canEdit?`<button type="button" data-edit-creator="${id}">${icon('edit')}编辑档案</button>`:''}
     ${canRecord?`<button type="button" class="primary" data-record="${id}">${icon('plus')}记录沟通</button>`:''}
    </div>
   </div>
   ${warning}
   <div class="profilecols">
    <div class="profileleft">
     <section class="panel basic"><div class="sectionheading"><h2>共享资料</h2></div>
      ${info('负责人',`<span class="owner"><i class="mini-circle">${esc(owner(c.owner_id,data)[0])}</i>${esc(owner(c.owner_id,data))}</span>`)}
      ${info('邮箱',esc(c.email))}
      ${info('内容领域',`<span class="tags">${(c.niche||'未分类').split(/ · |、/).map(v=>chip(v)).join('')}</span>`)}
      ${info('备注',esc(c.note))}
     </section>
     ${reference?`<section class="panel performance"><div class="sectionheading"><h2>视频表现</h2>${report?`<span class="subtle">${report.sampleCount} 条有效视频</span>`:calc(links[0])}</div>${chart(report)}</section>`:''}
    </div>
    <div class="profileright">
     <section class="panel deals"><div class="sectionheading"><div class="flx"><h2>项目合作</h2><span>${links.length}</span></div>
       ${canAdd?textButton(icon('plus')+'关联项目',`data-add-link="${id}"`,''):''}</div>${deals||'<p class="desk-empty">暂无项目合作记录</p>'}</section>
     <section class="panel timeline" id="desk-history"><div class="sectionheading"><h2>沟通记录</h2>
       <select id="historyProject" aria-label="按项目查看沟通记录"><option value="">全部项目</option>${links.map(l=>`<option value="${esc(l.project_id)}" ${filter===l.project_id?'selected':''}>${esc(project(l.project_id,data))}</option>`).join('')}</select>
     </div>
     ${activityError?`<div role="alert" class="notice error">${esc(activityError)} ${textButton('重新加载','id="retryActivities"')}</div>`:''}
     ${records||`<p class="desk-empty">${activityLoading?'正在读取沟通记录…':'没有对应的沟通记录'}</p>`}
     ${more?textButton(activityLoading?'加载中…':'加载更早记录','id="moreActivities"'):''}</section>
     ${mail}
    </div>
   </div></div>`;
}
