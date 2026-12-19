import { authenticate, CrmError } from './crm.mjs';
import { logOperationalError } from './error-log.mjs';
import { memberships, newWorkspaceSchema, validWorkspaceId, workspaceDatabase } from './workspace-db.mjs';

const deny = () => { throw new CrmError('你没有此工作区的访问权限，请重新选择。', 403); };
const json = (body, status = 200) => Response.json(body, {status,headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
}});
const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const signedIn = user => {
  if (!user?.userId || !normalize(user.email)) throw new CrmError('请先登录工作台。',401);
};

export function requestWorkspaceId(request) {
  const url = new URL(request.url);
  const choices = url.searchParams.getAll('workspace');
  const header = request.headers.get('x-creatordesk-workspace');
  if (header !== null) choices.push(header);
  // OAuth returns as a top-level navigation. The full state is subsequently
  // verified against the browser cookie and the member's one-time DB entry.
  if (url.pathname === '/api/mail/callback') {
    const state = url.searchParams.get('state') || '';
    choices.push(state.includes('.') ? state.split('.')[0] : 'main');
  }
  if (choices.some(id => !validWorkspaceId(id) || id !== choices[0])) deny();
  return choices[0] ?? 'main';
}

export async function workspaceContext(request, root, user, initialAdminEmail = '', siteId = 'creator-desk') {
  signedIn(user);
  const id = requestWorkspaceId(request);
  if (id !== 'main' && !await root.prepare('SELECT id FROM workspace_directory WHERE id=?').bind(id).first()) deny();
  const db = workspaceDatabase(root,id);
  const actor = await authenticate(db,user,id === 'main' ? initialAdminEmail : '');
  return {db,actor,workspaceId:id,siteId:id === 'main' ? siteId : siteId + '/' + id};
}

function workspaceName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 60 || /[\u0000-\u001f\u007f]/u.test(name)) throw new CrmError('工作区名称需为 1 至 60 个字符。',422);
  return name;
}

function canProvision(actor, initialAdminEmail) {
  return actor?.role === 'admin' && (!normalize(initialAdminEmail) || normalize(actor.email) === normalize(initialAdminEmail));
}

async function createWorkspace(root, user, initialAdminEmail, body) {
  const operator = await authenticate(workspaceDatabase(root,'main'),user,initialAdminEmail);
  if (!canProvision(operator,initialAdminEmail)) deny();
  const name = workspaceName(body.name);
  const adminEmail = normalize(body.adminEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) || adminEmail.length > 254) {
    throw new CrmError('请填写首位管理员的有效登录邮箱。',422);
  }
  const own = adminEmail === normalize(user.email);
  const id = 'w_' + crypto.randomUUID().replaceAll('-','');
  const now = new Date().toISOString();
  const db = workspaceDatabase(root,id);
  const actorId = crypto.randomUUID();
  const schema = await newWorkspaceSchema(root,id);
  // Provision schema, first member and directory entry in a single transaction.
  await root.batch([
    ...schema,
    db.prepare("INSERT INTO crm_members (id,email,user_id,name,role,active,created_at) VALUES (?,?,?,?,'admin',1,?)")
      .bind(actorId,adminEmail,own ? user.userId : null,own ? operator.name : adminEmail.split('@')[0].slice(0,160),now),
    root.prepare('INSERT INTO workspace_directory (id,name,created_at) VALUES (?,?,?)').bind(id,name,now),
    root.prepare("INSERT INTO crm_audit (id,actor_id,action,entity_type,entity_id,summary,created_at) VALUES (?,?,'provision','workspace',?,?,?)")
      .bind(crypto.randomUUID(),operator.id,id,'新建独立工作区',now),
  ]);
  return {id,name,joined:own};
}

export async function handleWorkspaceRequest(request, {db,user,initialAdminEmail = ''}) {
  let operation;
  try {
    if (!db) throw new CrmError('团队数据库尚未就绪。',503);
    signedIn(user);
    if (request.method === 'GET') {
      operation = 'list';
      if (normalize(user.email) === normalize(initialAdminEmail)) {
        try { await authenticate(workspaceDatabase(db,'main'),user,initialAdminEmail); }
        catch (error) { if (!(error instanceof CrmError && error.status === 403)) throw error; }
      }
      const items = await memberships(db,user);
      if (!items.length) deny();
      const main = items.find(item => item.id === 'main');
      return json({items,canCreate:!!main && canProvision({role:main.role,email:user.email},initialAdminEmail)});
    }
    if (request.method !== 'POST') throw new CrmError('请求方法不支持。',405);
    if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') deny();
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new CrmError('请使用 JSON 格式。',415);
    if (Number(request.headers.get('content-length')) > 4096) throw new CrmError('工作区信息过长。',413);
    const raw = await request.text();
    if (raw.length > 4096) throw new CrmError('工作区信息过长。',413);
    let input;
    try { input = JSON.parse(raw); } catch { throw new CrmError('工作区信息无效。',422); }
    operation = input?.action;
    if (operation === 'create') {
      if (requestWorkspaceId(request) !== 'main') deny();
      return json(await createWorkspace(db,user,initialAdminEmail,input),201);
    }
    if (operation === 'rename') {
      const current = await workspaceContext(request,db,user,initialAdminEmail);
      if (current.actor.role !== 'admin') deny();
      const name = workspaceName(input.name);
      await db.batch([
        db.prepare('UPDATE workspace_directory SET name=? WHERE id=?').bind(name,current.workspaceId),
        current.db.prepare("INSERT INTO crm_audit (id,actor_id,action,entity_type,entity_id,summary,created_at) VALUES (?,?,'rename','workspace',?,?,?)")
          .bind(crypto.randomUUID(),current.actor.id,current.workspaceId,'工作区更名为 ' + name,new Date().toISOString()),
      ]);
      return json({id:current.workspaceId,name});
    }
    throw new CrmError('工作区操作无效。',422);
  } catch (error) {
    if (error instanceof CrmError) return json({message:error.message},error.status);
    logOperationalError({scope:'workspaces_http',operation,status:500},error);
    return json({message:'工作区操作失败，请联系部署者确认工作区迁移已完成。'},500);
  }
}
