import { liveSnapshot } from "../snapshot.ts";

export const dynamic = "force-dynamic";

/** GET /api/padel/live/<code> — the live screen's data, once. The page uses the
    stream next door; this is for a reload after the stream drops. */
export async function GET(_req: Request, ctx: RouteContext<"/api/padel/live/[code]">) {
  const { code } = await ctx.params;
  return Response.json(await liveSnapshot(code), { headers: { "Cache-Control": "no-store" } });
}
