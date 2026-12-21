import { findInvite } from "../../../../../padel/core/actions.ts";
import { inviteSnapshot } from "../../../../../padel/core/invite.ts";
import { removePhoto, savePhoto } from "../../../photos.ts";
import { readClub } from "../../../store.ts";

export const dynamic = "force-dynamic";

/* A player setting or removing their own photo. The link says who they are, so
   it can only ever be their own. */

type Ctx = { params: Promise<{ token: string }> };
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

async function answer(ctx: Ctx, change: (playerId: string) => Promise<string | null>) {
  const { token } = await ctx.params;
  try {
    const found = findInvite(await readClub(), token);
    if (!found) return Response.json({ error: "notFound" }, { status: 404, headers });
    const error = await change(found.playerId);
    if (error) return Response.json({ error }, { status: 400, headers });
    return Response.json(inviteSnapshot(await readClub(), token), { headers });
  } catch (err) {
    console.error("Padel photo:", err instanceof Error ? err.message : err);
    return Response.json({ error: "server" }, { status: 500, headers });
  }
}

export const POST = (req: Request, ctx: Ctx) => answer(ctx, (id) => savePhoto(req, id));
export const DELETE = (_req: Request, ctx: Ctx) => answer(ctx, removePhoto);
