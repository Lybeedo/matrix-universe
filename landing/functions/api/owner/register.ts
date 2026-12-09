import { handleOwnerRegister } from "../../_lib/core";

export async function POST(request: Request, { env }: { env: any }) {
  return handleOwnerRegister(request, env);
}
