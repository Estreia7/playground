import { applyAction, readClub } from "../../store.ts";
import { inviteSnapshot } from "../../../../padel/core/invite.ts";

export const dynamic = "force-dynamic";

/* A player's invite link. Public: the token in the address is the player's
   secret, and the answer holds names and confirmations only.

   GET only reads. Confirming takes a POST from the button on the page, since
   WhatsApp and mail apps open links to draw a preview, and a GET that confirmed
   would say yes for a player the moment the message was sent. */

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  return Response.json(inviteSnapshot(await readClub(), token), { headers });
}

export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  try {
    const result = await applyAction({ type: "acceptInvite", token });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.error === "notFound" ? 404 : 400, headers });
    return Response.json(inviteSnapshot(result.club, token), { headers });
  } catch (err) {
    console.error("Padel invite:", err instanceof Error ? err.message : err);
    return Response.json({ error: "server" }, { status: 500, headers });
  }
}
