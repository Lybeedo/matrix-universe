import { handleOwnerMe } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleOwnerMe(request, env);
}
