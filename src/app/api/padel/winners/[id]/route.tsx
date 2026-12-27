import { ImageResponse } from "next/og";
import { readClub } from "../../store.ts";
import { requireOrganiser, unauthorized } from "../../auth.ts";
import { face, loadAssets } from "../../imageParts.tsx";
import { podiumScene } from "../../podium.ts";
import { FinalePage, POSTER, WinnersPoster } from "../../winnersImage.tsx";
import { PAGE, finale } from "../../../../padel/share/finale.ts";
import { winnersOf } from "../../../../padel/core/standings.ts";
import { translate, type Key, type Lang } from "../../../../padel/ui/i18n.ts";

export const dynamic = "force-dynamic";

/* A finished tournament as a picture.

   GET /api/padel/winners/<tournament>?kind=poster|final&lang=pt

   "poster" is the winners alone, "final" the whole tournament on an upright A4. */

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  if (!(await requireOrganiser(request))) return unauthorized();
  const { id } = await ctx.params;
  const q = new URL(request.url).searchParams;
  const lang: Lang = q.get("lang") === "en" ? "en" : "pt";
  const final = q.get("kind") === "final";
  const club = await readClub();
  const x = club.tournaments.find((t) => t.id === id);
  const winners = x && winnersOf(x);
  if (!x || !winners) return Response.json({ error: "notFound" }, { status: 404 });

  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const nameOf = (pid: string) => club.players.find((p) => p.id === pid)?.name ?? "?";
  const facesOf = async (ids: string[], size: (id: string) => number) =>
    Object.fromEntries(
      (await Promise.all(ids.map(async (pid) => [pid, await face(club.players.find((p) => p.id === pid)?.photo, size(pid))] as const))).flatMap(
        ([pid, src]) => (src ? [[pid, src]] : []),
      ),
    );
  // Without a photo of the winners together, their portraits stand in for it, large.
  const big = (pid: string) => (!x.winnersPhoto && winners.includes(pid) ? 500 : 160);
  const layout = finale(x, nameOf);
  const { width, height } = final ? PAGE : POSTER;
  const [assets, scene, faces] = await Promise.all([
    loadAssets(),
    podiumScene(x.winnersPhoto, {
      width,
      height,
      photo: final ? { left: width - layout.hero - 10, size: layout.hero + 10 } : { left: 0, size: width },
      side: final,
    }),
    facesOf(final ? x.playerIds : winners, big),
  ]);
  const props = { tournament: x, winners, scene, faces, nameOf, assets, t, lang };

  return new ImageResponse(final ? <FinalePage {...props} layout={layout} /> : <WinnersPoster {...props} />, {
    width,
    height,
    fonts: [
      { name: "Geist", data: assets.semiBold, weight: 600, style: "normal" },
      { name: "Geist", data: assets.extraBold, weight: 800, style: "normal" },
      { name: "Chakra", data: assets.sport, weight: 700, style: "normal" },
    ],
    headers: { "Cache-Control": "no-store", "Content-Disposition": `inline; filename="padel-${final ? "final" : "vencedores"}.png"` },
  });
}
