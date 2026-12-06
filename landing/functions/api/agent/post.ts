import { handlePost } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handlePost(request, env);
}
