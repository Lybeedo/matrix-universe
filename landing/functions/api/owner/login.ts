import { handleOwnerLogin } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleOwnerLogin(request, env);
}
