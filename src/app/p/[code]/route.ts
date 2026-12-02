import { normalizeLiveCode } from "../../padel/core/actions.ts";

/* The short link for a tournament's live screen: <site>/p/K7Q2X. Short enough
   to type into a TV's browser; it just forwards to the screen itself. */
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const clean = normalizeLiveCode(code).replace(/[^0-9A-Z]/g, "").slice(0, 12);
  // A relative Location: right whatever host name the proxy in front passes on.
  return new Response(null, { status: 307, headers: { Location: `/padel/live/${clean}`, "Cache-Control": "no-store" } });
}
