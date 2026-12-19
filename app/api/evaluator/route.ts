import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { CrmError } from '../../../lib/crm.mjs';
import { workspaceContext } from '../../../lib/workspaces.mjs';
import { handleEvaluatorRequest } from '../../../lib/evaluator/http.mjs';
import { createConnectionRuntime } from '../../../lib/integrations/runtime.mjs';
import hosting from '../../../.openai/hosting.json';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    if (!env.DB) throw new CrmError('团队数据库尚未就绪。',503);
    const {db,actor,siteId}=await workspaceContext(request,env.DB,await getChatGPTUser(),env.INITIAL_ADMIN_EMAIL||'',hosting.project_id);
    return handleEvaluatorRequest(request, {
      db,
      authenticate: async () => actor,
      runtime: createConnectionRuntime({ db, actor, env, siteId }),
    });
  } catch (error) {
    return Response.json({message: error instanceof CrmError ? error.message : '暂时无法完成测算。'},
      {status: error instanceof CrmError ? error.status : 500,headers:{'Cache-Control':'private, no-store'}});
  }
}
