import { handleComment } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleComment(request, env);
}
