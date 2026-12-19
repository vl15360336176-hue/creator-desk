import assert from 'node:assert/strict';
import test from 'node:test';
import { withScreeningDb } from './helpers/d1.mjs';
import { TEST_MASTER_KEY, fakeProviders } from './helpers/integrations.mjs';
import { handleWorkspaceRequest, workspaceContext, requestWorkspaceId } from '../lib/workspaces.mjs';
import { operate } from '../lib/crm.mjs';
import { exportFullBackup } from '../lib/backup.mjs';
import { createConnectionRuntime } from '../lib/integrations/runtime.mjs';
import { integrationOperation } from '../lib/integrations/service.mjs';
import { handleNoxRequest } from '../lib/nox-http.mjs';
import { getEvaluatorSample } from '../lib/evaluator/service.mjs';
import { mailConfig } from '../lib/mail.mjs';
import { READ_SCOPE, randomSecret } from '../lib/gmail.mjs';
import { handleMailRequest } from '../lib/mail-http.mjs';
import { workspaceClient,selectWorkspace } from '../public/workspaces.mjs';

const origin = 'https://desk.example';
const owner = {userId:'admin',email:'boss@example.com'};
const partner = {userId:'partner',email:'partner@example.org'};
const member = {userId:'alice',email:'alice@example.com'};
const request = (id,body,path='/api/workspaces') => new Request(origin+path,{
  method:body?'POST':'GET',headers:{'x-creatordesk-workspace':id,origin,'content-type':'application/json'},
  ...(body?{body:JSON.stringify(body)}:{}),
});
const call = (db,user=owner,body,id='main') => handleWorkspaceRequest(request(id,body),{db,user,initialAdminEmail:owner.email});
const resolve = (db,id,user=owner) => workspaceContext(request(id),db,user,owner.email,'site');
const op = (ctx,action,input) => operate(ctx.db,ctx.actor,action,input);
async function company(db,admin=owner,name='Company B') {
  const res=await call(db,owner,{action:'create',name,adminEmail:admin.email});
  assert.equal(res.status,201);
  return res.json();
}

test('the directory only exposes active invitations and never enrolls an operator in a client company',()=>withScreeningDb(async ({db})=>{
  assert.equal((await call(db,null)).status,401);
  assert.equal((await call(db,member,{action:'create',name:'A',adminEmail:member.email})).status,403);
  const other=await company(db,partner);
  assert.equal(other.joined,false);
  const listing = async user => (await (await call(db,user)).json()).items.map(i=>i.id);
  assert.deepEqual(await listing(owner),['main']);
  assert.deepEqual(await listing(partner),[other.id]);
  await assert.rejects(resolve(db,other.id,owner),{status:403});
  await assert.rejects(resolve(db,'main',partner),{status:403});
  const ctx=await resolve(db,other.id,partner);
  assert.equal(ctx.actor.role,'admin');
  assert.equal((await call(db,partner,{action:'rename',name:'Brand B'},other.id)).status,200);
  assert.equal((await call(db,partner,{action:'create',name:'C',adminEmail:partner.email},other.id)).status,403);
  await op(ctx,'member.save',{...member,name:'Alice',role:'viewer'});
  assert.deepEqual(await listing(member),['main',other.id]);
  const view=await resolve(db,other.id,member);
  assert.equal(view.actor.role,'viewer');
  await assert.rejects(op(view,'project.save',{name:'Wrong'}),{status:403});
  await assert.rejects(resolve(db,other.id,{...member,userId:'unrelated-id'}),{status:403});
  await op(ctx,'member.save',{...member,name:'Alice',role:'viewer',active:false});
  assert.deepEqual(await listing(member),['main']);
  await assert.rejects(resolve(db,other.id,member),{status:403});
  assert.equal((await resolve(db,'main',member)).actor.role,'member');
}));

test('a new workspace is empty and separate even for the same admin, channel and email',()=>withScreeningDb(async ({db,sqlite,project})=>{
  const other=await company(db);
  const a=await resolve(db,'main'), b=await resolve(db,other.id);
  assert.notEqual(a.actor.id,b.actor.id);
  assert.equal(a.siteId,'site');
  assert.notEqual(b.siteId,a.siteId);
  assert.deepEqual((await op(b,'state')).projects,[]);
  const newProject=await op(b,'project.save',{name:'Private launch B'});
  const person={name:'Test channel',handle:'same',email:'contact@example.org',platform:'YouTube'};
  const ca=await op(a,'creator.save',{...person,note:'private A'});
  const cb=await op(b,'creator.save',{...person,note:'private B'});
  await assert.rejects(op(b,'creator.save',person),{status:409});
  await op(b,'link.save',{creator_id:cb.id,project_id:newProject.id,quote:'997'});
  await assert.rejects(op(a,'activities',{creator_id:cb.id}),{status:404});
  await assert.rejects(op(b,'creator.block',{id:ca.id,version:1,do_not_contact:true}),{status:404});
  await assert.rejects(op(b,'project.save',{id:project.id,version:1,name:'changed'}),{status:404});
  await assert.rejects(op(a,'link.save',{creator_id:ca.id,project_id:newProject.id}),{status:404});
  assert.equal((await op(a,'state')).projects[0].name,'Speakers');
  assert.doesNotMatch(JSON.stringify(await op(a,'export')),/private B|Private launch B/);
  assert.doesNotMatch(JSON.stringify(await op(b,'export')),/private A|Speakers/);
  const readers = {...db, batch:stmts=>Promise.all(stmts.map(s=>s.all()))};
  const restored=await resolve(readers,other.id);
  const backup=await exportFullBackup(restored.db,restored.actor,restored);
  assert.equal(backup.workspace_id,other.id);
  assert.equal(backup.tables.crm_links[0].creator_id,cb.id);
  assert.doesNotMatch(JSON.stringify(backup),/private A|Speakers|workspace_directory/);
  const tables=sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name);
  const business=tables.filter(name=>name!=='workspace_directory'&&!name.startsWith(other.id+'_'));
  assert.deepEqual(tables.filter(n=>n.startsWith(other.id+'_')).sort(),business.map(n=>other.id+'_'+n).sort());
  for(const table of business) {
    const foreignKeys=sqlite.prepare('PRAGMA foreign_key_list('+other.id+'_'+table+')').all();
    assert.ok(foreignKeys.every(row=>row.table.startsWith(other.id+'_')));
  }
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
}));

test('screening jobs, task advances, searches and evaluator cache stay in their originating company',()=>withScreeningDb(async ({db,project})=>{
  const other=await company(db);
  const a=await resolve(db,'main'), b=await resolve(db,other.id);
  const p=await op(b,'project.save',{name:'Beta'});
  const args={request_id:'same-request',mode:'demo'};
  const ra=await op(a,'screening.create',{...args,project_id:project.id});
  const rb=await op(b,'screening.create',{...args,project_id:p.id});
  assert.notEqual(ra.id,rb.id);
  for (const action of ['screening.get','screening.plan','screening.advance']) {
    await assert.rejects(op(a,action,{run_id:rb.id,...(action==='screening.get'?{}:{version:rb.version})}),e=>e.status===404);
  }
  const planned=await op(b,'screening.plan',{run_id:rb.id,version:rb.version});
  assert.equal(planned.status,'needs_confirmation');
  assert.equal((await op(a,'screening.get',{run_id:ra.id})).version,ra.version);
  let attempted=0;
  const rejected=await handleNoxRequest(request(other.id,{projectId:project.id},'/api/nox/search'),'search',
    {...b,connections:{resolveActorCredentials(){attempted++;}}});
  assert.equal(rejected.status,404);
  assert.equal(attempted,0);
  const sample=ctx=>getEvaluatorSample({...ctx,rawInput:{source:'mock',input:'@creatordesk-demo'},runtime:{}});
  assert.equal((await sample(a)).cache,'fresh');
  assert.equal((await sample(b)).cache,'fresh');
  assert.equal((await sample(a)).cache,'cached');
}));

test('workspace selection never transfers the operator preset or personal credentials',()=>withScreeningDb(async ({db})=>{
  const other=await company(db);
  const a=await resolve(db,'main'), b=await resolve(db,other.id);
  const env={INITIAL_ADMIN_EMAIL:owner.email,PROVIDER_CREDENTIALS_KEY:TEST_MASTER_KEY,YOUTUBE_API_KEY:'demo-main-preset'};
  const runtime=ctx=>createConnectionRuntime({...ctx,env,fetcher:fakeProviders().fetcher});
  assert.equal((await runtime(a).getConnectionStatus()).youtubeConfigured,true);
  assert.equal((await runtime(b).getConnectionStatus()).youtubeConfigured,false);
  await integrationOperation({...b,masterKey:TEST_MASTER_KEY,operation:'save',provider:'youtube',
    input:{expectedVersion:0,apiKey:'demo-beta-only'},fetcher:fakeProviders().fetcher});
  assert.equal((await runtime(a).resolveActorCredentials(['youtube'])).youtubeKey,'demo-main-preset');
  assert.equal((await runtime(b).resolveActorCredentials(['youtube'])).youtubeKey,'demo-beta-only');
  await assert.rejects(runtime({...b,siteId:a.siteId}).resolveActorCredentials(['youtube']),{code:'CREDENTIAL_UNREADABLE'});
  assert.equal((await a.db.prepare('SELECT COUNT(*) AS n FROM crm_provider_connections').first()).n,0);
}));

test('mail OAuth keeps the workspace with its state, cookie, callback and mailbox',()=>withScreeningDb(async ({db})=>{
  const other=await company(db);
  const b=await resolve(db,other.id);
  const config=mailConfig({GMAIL_CLIENT_ID:'demo',GMAIL_CLIENT_SECRET:'example',MAIL_ENCRYPTION_KEY:randomSecret()},origin);
  const gmail={token:async()=>({access_token:'fake',refresh_token:'fake',expires_in:3600,scope:READ_SCOPE}),profile:async()=>({emailAddress:'box@example.org'})};
  const start=await handleMailRequest(request(other.id,{},'/api/mail/connect'),'connect',{...b,config,gmail});
  const state=new URL((await start.json()).url).searchParams.get('state');
  const cookie=start.headers.get('set-cookie').split(';')[0];
  const req=new Request(origin+'/api/mail/callback?code=demo&state='+encodeURIComponent(state),{headers:{cookie}});
  const ctx=await workspaceContext(req,db,owner,owner.email);
  assert.equal(ctx.workspaceId,other.id);
  const done=await handleMailRequest(req,'callback',{...ctx,config,gmail});
  assert.equal(done.headers.get('location'),'/workspace.html?workspace='+other.id+'&gmail=connected#mail');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM crm_mailboxes').first()).n,0);
  assert.equal((await b.db.prepare('SELECT COUNT(*) AS n FROM crm_mailboxes').first()).n,1);
}));

test('browser pins each request including downloads to the selected tab and rejects stale workspaces',async()=>{
  const id='w_'+'1'.repeat(32);
  const calls=[];
  const client=workspaceClient(id,async(path,opts)=>calls.push({path,opts}));
  await client.fetch('/api/crm',{method:'POST',headers:{'content-type':'application/json'}});
  assert.equal(calls[0].opts.headers.get('x-creatordesk-workspace'),id);
  assert.equal(calls[0].opts.headers.get('content-type'),'application/json');
  for(const link of ['/api/backup','/api/mail/attachment?messageId=example']){
    assert.equal(requestWorkspaceId(new Request(origin+client.link(link))),id);
  }
  assert.throws(()=>requestWorkspaceId(request('main',null,'/api/backup?workspace='+id)),{status:403});
  assert.throws(()=>requestWorkspaceId(request('invalid')),{status:403});
  assert.throws(()=>selectWorkspace([{id:'main'}],id));
  assert.equal(selectWorkspace([{id}],null).id,id);
});

test('invalid or cross-site provisioning fails before creating any business tables',()=>withScreeningDb(async ({db,sqlite})=>{
  const schema = () => sqlite.prepare("SELECT name FROM sqlite_master ORDER BY name").all();
  const original = schema();
  const body = {action:'create',name:'Client',adminEmail:partner.email};
  const wrongOrigin = request('main',body);
  wrongOrigin.headers.set('origin','https://another.example');
  assert.equal((await handleWorkspaceRequest(wrongOrigin,{db,user:owner,initialAdminEmail:owner.email})).status,403);
  for(const invalid of [{name:' '},{name:'x'.repeat(61)},{adminEmail:'not an email'}]){
    assert.equal((await call(db,owner,{...body,...invalid})).status,422);
  }
  await operate(db,(await resolve(db,'main')).actor,'member.save',{...member,role:'admin',name:'Alice'});
  assert.equal((await call(db,member,body)).status,403);
  assert.deepEqual(schema(),original);
}));

test('a failed workspace registration rolls its schema back and never logs the submitted email', t=>withScreeningDb(async ({db,sqlite})=>{
  sqlite.exec("CREATE TRIGGER stop_workspace BEFORE INSERT ON workspace_directory BEGIN SELECT RAISE(ABORT,'partner@example.org'); END;");
  const log=t.mock.method(console,'error',()=>{});
  const res=await call(db,owner,{action:'create',name:'Company B',adminEmail:partner.email});
  assert.equal(res.status,500);
  assert.ok(!(await res.text()).includes(partner.email));
  assert.equal(log.mock.calls.length,1);
  assert.deepEqual(log.mock.calls[0].arguments[1],{scope:'workspaces_http',operation:'create',status:500,errorName:'Error'});
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name GLOB 'w_*'").get().n,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM workspace_directory').get().n,1);
}));

test('workspace data operations accept only classified tables and preserve bound user text',()=>withScreeningDb(async ({db})=>{
  const b=await resolve(db,(await company(db)).id);
  const name="A campaign about crm_projects and 'crm_members'";
  await op(b,'project.save',{name});
  assert.equal((await op(b,'state')).projects[0].name,name);
  for (const table of ['workspace_directory','sqlite_master','crm_unregistered',b.workspaceId+'_crm_members']) {
    assert.throws(()=>b.db.prepare('SELECT * FROM '+table),/Unclassified/);
  }
}));
