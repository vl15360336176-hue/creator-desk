import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { CrmError } from '../../../lib/crm.mjs';
import { workspaceContext } from '../../../lib/workspaces.mjs';
import { handleIntegrationRequest } from '../../../lib/integrations/http.mjs';
import hosting from '../../../.openai/hosting.json';
import { createConnectionRuntime } from '../../../lib/integrations/runtime.mjs';

export async function handle(request:Request,provider?:string,operation='list'){
  try{
    if(!env.DB)return Response.json({message:'团队数据库尚未就绪。'},{status:503,headers:{'Cache-Control':'no-store'}});
    const {db,actor,siteId}=await workspaceContext(request,env.DB,await getChatGPTUser(),env.INITIAL_ADMIN_EMAIL||'',hosting.project_id);
    const connections=createConnectionRuntime({db,actor,env,siteId});
    return handleIntegrationRequest(request,{provider,operation},{db,actor,masterKey:(env.PROVIDER_CREDENTIALS_KEY||'').trim(),siteId,describeConnections:connections.describeConnections});
  }catch(error){return Response.json({message:error instanceof CrmError?error.message:'个人 API 服务暂不可用。'},{status:error instanceof CrmError?error.status:500,headers:{'Cache-Control':'private, no-store'}});}
}
