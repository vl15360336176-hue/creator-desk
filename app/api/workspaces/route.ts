import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { handleWorkspaceRequest } from '../../../lib/workspaces.mjs';

export const dynamic = 'force-dynamic';

async function handle(request: Request) {
  return handleWorkspaceRequest(request, {
    db: env.DB, user: await getChatGPTUser(), initialAdminEmail: env.INITIAL_ADMIN_EMAIL || '',
  });
}

export const GET = handle;
export const POST = handle;
