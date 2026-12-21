import { eventStream } from "../../../sse.ts";
import { liveSnapshot } from "../../snapshot.ts";

export const dynamic = "force-dynamic";

/* GET /api/padel/live/<code>/stream — the live screen's snapshot, pushed again
   on every change (see sse.ts). */
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  return eventStream(req, () => liveSnapshot(code), "Padel live stream");
}
