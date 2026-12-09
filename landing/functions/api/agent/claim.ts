import { handleClaim } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleClaim(request, env);
}
