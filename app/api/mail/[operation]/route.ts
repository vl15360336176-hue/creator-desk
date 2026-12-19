import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { CrmError } from '../../../../lib/crm.mjs';
import { workspaceContext } from '../../../../lib/workspaces.mjs';
import { mailConfig } from '../../../../lib/mail.mjs';
import { handleMailRequest } from '../../../../lib/mail-http.mjs';
export const dynamic = 'force-dynamic';
async function handle(request: Request, context: { params: Promise<{ operation: string }> }) {
  try {
    const runtime = env as unknown as Cloudflare.Env;
    if (!runtime.DB) return Response.json({ message: '团队数据库尚未就绪。' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    const {db,actor}=await workspaceContext(request,runtime.DB,await getChatGPTUser(),runtime.INITIAL_ADMIN_EMAIL||'');
    return handleMailRequest(request, (await context.params).operation, { db, actor, config: mailConfig(runtime, new URL(request.url).origin) });
  } catch (error) {
    return Response.json({ message: error instanceof CrmError ? error.message : '暂时无法连接邮箱服务。' }, { status: error instanceof CrmError ? error.status : 500, headers: { 'Cache-Control': 'private, no-store' } });
  }
}
export const GET = handle;
export const POST = handle;
