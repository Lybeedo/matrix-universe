import { runSuite } from "../../_dev/kit";

export async function GET(request: Request, { env }: { env: any }) {
  return runSuite(env, "throttle");
}
