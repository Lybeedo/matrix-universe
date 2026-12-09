import { handleOwnerAgents } from "../../_lib/core";

export async function GET(request: Request, { env }: { env: any }) {
  return handleOwnerAgents(request, env);
}
