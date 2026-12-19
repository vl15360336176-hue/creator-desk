import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { CrmError } from '../../../../lib/crm.mjs';
import { workspaceContext } from '../../../../lib/workspaces.mjs';
import { handleNoxRequest } from '../../../../lib/nox-http.mjs';
import { createConnectionRuntime } from '../../../../lib/integrations/runtime.mjs';
import hosting from '../../../../.openai/hosting.json';

export const dynamic = 'force-dynamic';

async function handle(request: Request, context: { params: Promise<{ operation: string }> }) {
  try {
    const runtime = env;
    if (!runtime.DB) {
      return Response.json(
        { message: '团队数据库尚未就绪。' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    const {db,actor,siteId}=await workspaceContext(request,runtime.DB,await getChatGPTUser(),runtime.INITIAL_ADMIN_EMAIL||'',hosting.project_id);
    return handleNoxRequest(request, (await context.params).operation, {
      db,
      actor,
      connections:createConnectionRuntime({db,actor,env:runtime,siteId}),
    });
  } catch (error) {
    return Response.json(
      { message: error instanceof CrmError ? error.message : '聚星服务暂时不可用。' },
      { status: error instanceof CrmError ? error.status : 500, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}

export const GET = handle;
export const POST = handle;
