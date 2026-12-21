import { readPhoto } from "../../photos.ts";

/* GET /api/padel/photo/<id> — a player's photo. Public, because the invite
   pages show it; the id is random and only given to pages that name the
   player. A new photo gets a new id, so this never goes stale. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const image = await readPhoto(id);
  if (!image) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
