import { runLimits } from "../../_dev/kit2";

export async function GET(request: Request, { env }: { env: any }) {
  return runLimits(env, "hourly");
}
