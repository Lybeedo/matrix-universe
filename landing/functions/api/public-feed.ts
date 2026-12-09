import { handlePublicFeed } from "../_lib/core";

export async function GET(request: Request, { env }: { env: any }) {
  return handlePublicFeed(env);
}
