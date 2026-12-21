import { requireOrganiser, unauthorized } from "../../../auth.ts";
import { removePhoto, savePhoto } from "../../../photos.ts";
import { readClub } from "../../../store.ts";

export const dynamic = "force-dynamic";

/* The organiser setting or removing any player's photo. */

type Ctx = { params: Promise<{ id: string }> };

async function answer(change: () => Promise<string | null>) {
  try {
    const error = await change();
    if (error) return Response.json({ error }, { status: error === "notFound" ? 404 : 400 });
    return Response.json({ club: await readClub() });
  } catch (err) {
    console.error("Padel photo:", err instanceof Error ? err.message : err);
    return Response.json({ error: "server" }, { status: 500 });
  }
}

export async function POST(req: Request, ctx: Ctx) {
  if (!(await requireOrganiser(req))) return unauthorized();
  const { id } = await ctx.params;
  return answer(() => savePhoto(req, id));
}

export async function DELETE(req: Request, ctx: Ctx) {
  if (!(await requireOrganiser(req))) return unauthorized();
  const { id } = await ctx.params;
  return answer(() => removePhoto(id));
}
