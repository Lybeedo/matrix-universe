import { handleOwnerLogout } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleOwnerLogout(request, env);
}
