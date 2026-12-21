import { readClub } from "../../../store.ts";
import { findInvite } from "../../../../../padel/core/actions.ts";
import { calendarFile } from "../../../../../padel/core/calendar.ts";

export const dynamic = "force-dynamic";

/* GET /api/padel/invite/<token>/calendar — the tournament as an .ics file.
   A real address rather than a file made in the page, because iPhones only
   offer "add to calendar" for the former. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const found = findInvite(await readClub(), token);
  const file = found && calendarFile(found.t);
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (!file) return new Response(null, { status: 404, headers });
  return new Response(file, {
    headers: { ...headers, "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="padel.ics"' },
  });
}
