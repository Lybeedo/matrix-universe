import { handleRegister } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleRegister(request, env);
}
