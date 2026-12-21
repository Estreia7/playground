import { eventStream } from "../../../sse.ts";
import { readClub } from "../../../store.ts";
import { inviteSnapshot } from "../../../../../padel/core/invite.ts";

export const dynamic = "force-dynamic";

/* GET /api/padel/invite/<token>/stream — the invite page, pushed again on
   every change: someone confirming, the draw, a score. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  return eventStream(req, async () => inviteSnapshot(await readClub(), token), "Padel invite stream");
}
