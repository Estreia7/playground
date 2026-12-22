import { ImageResponse } from "next/og";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { readClub } from "../../store.ts";
import { requireOrganiser, unauthorized } from "../../auth.ts";
import { readPhoto } from "../../photos.ts";
import { ACCENT, Details, INK, Logo, loadAssets } from "../../imageParts.tsx";
import { IMAGE_WIDTH, PAD, SIZE, hasDetails } from "../../../../padel/share/paginate.ts";
import { translate, type Key, type Lang } from "../../../../padel/ui/i18n.ts";

export const dynamic = "force-dynamic";

/* A poster for the group chat: the tournament, when and where, and who has
   said yes.

   GET /api/padel/poster/<tournament>?lang=pt

   The photo is a real padel court (see padel/share/court.txt). Nothing is ever
   written straight on its busy parts: the title sits on the darkened ceiling,
   and everything else on solid cards or on the darkened court. The rackets are
   left in the clear between the two. */

const NAVY = "#071033";
const COURT = "#0a2a9c";
const BALL = "#d6f24a";
const GOOD = "#1f7a45";

const PHOTO_H = 1620;
/** How far the photo is pulled up: less ceiling, same rackets. */
const LIFT = 190;
const LIST_TOP = 1020;
const COUNT_H = 124;
const FOOT_H = 116;
const COL = (IMAGE_WIDTH - PAD * 2 - 16) / 2;

let court: Promise<string> | null = null;
function loadCourt() {
  court ??= fs
    .readFile(path.join(process.cwd(), "src", "app", "padel", "share", "court.jpg"))
    .then((b) => "data:image/jpeg;base64," + b.toString("base64"))
    .catch((error) => {
      court = null;
      throw error;
    });
  return court;
}

/** A player's photo in a format the image renderer reads. */
async function face(id: string | undefined): Promise<string | null> {
  const webp = id ? await readPhoto(id) : null;
  if (!webp) return null;
  const png = await sharp(webp).resize(160, 160).png().toBuffer();
  return "data:image/png;base64," + png.toString("base64");
}

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  if (!(await requireOrganiser(request))) return unauthorized();
  const { id } = await ctx.params;
  const lang: Lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "pt";
  const club = await readClub();
  const x = club.tournaments.find((t) => t.id === id);
  if (!x?.invites) return Response.json({ error: "notFound" }, { status: 404 });

  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const [assets, photo] = await Promise.all([loadAssets(), loadCourt()]);
  const players = await Promise.all(
    x.playerIds.map(async (pid) => {
      const p = club.players.find((q) => q.id === pid);
      return { id: pid, name: p?.name ?? "?", yes: !!x.invites?.[pid]?.acceptedAt, face: await face(p?.photo) };
    }),
  );
  const yes = players.filter((p) => p.yes);
  const list = [...yes, ...players.filter((p) => !p.yes)];

  // A big field gets slimmer rows, so the poster stays a poster.
  const rowH = list.length <= 12 ? 116 : list.length <= 24 ? 92 : 76;
  const height = LIST_TOP + COUNT_H + Math.ceil(list.length / 2) * (rowH + 14) + FOOT_H;
  const titleSize = x.name.length <= 15 ? 104 : x.name.length <= 22 ? 80 : 60;

  return new ImageResponse(
    <div style={{ width: IMAGE_WIDTH, height, display: "flex", position: "relative", background: COURT, color: "#ffffff", fontFamily: "Geist" }}>
      <img src={photo} width={IMAGE_WIDTH} height={PHOTO_H} style={{ position: "absolute", left: 0, top: -LIFT }} alt="" />
      {/* Dark at the top for the title, clear over the rackets, and the court's
          own blue, deepened, from the list down. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: IMAGE_WIDTH,
          height: 700,
          background: "linear-gradient(180deg, rgba(7,16,51,0.94) 0%, rgba(7,16,51,0.88) 45%, rgba(7,16,51,0) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: LIST_TOP - 90,
          width: IMAGE_WIDTH,
          height: PHOTO_H - LIFT - LIST_TOP + 90,
          background: "linear-gradient(180deg, rgba(10,42,156,0) 0%, rgba(10,42,156,0.9) 22%, rgba(10,42,156,1) 100%)",
        }}
      />

      <div
        style={{ position: "absolute", left: 0, top: 0, width: IMAGE_WIDTH, height, display: "flex", flexDirection: "column", padding: `0 ${PAD}px` }}
      >
        <div style={{ height: 300, display: "flex", alignItems: "center", gap: 30 }}>
          <Logo src={assets.logo} size={124} />
          <div
            style={{
              width: 814,
              display: "block",
              lineClamp: 2,
              fontSize: titleSize,
              fontWeight: 800,
              lineHeight: 1.04,
              letterSpacing: titleSize > 90 ? -3 : -1.5,
            }}
          >
            {x.name}
          </div>
        </div>
        <div style={{ height: SIZE.details, display: "flex", color: INK }}>{hasDetails(x) && <Details tournament={x} t={t} lang={lang} />}</div>

        <div style={{ height: LIST_TOP - 300 - SIZE.details, display: "flex" }} />

        <div style={{ height: COUNT_H, display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ fontSize: 80, fontWeight: 800, letterSpacing: -2, color: BALL }}>
            {t("poster.count", { n: yes.length, total: list.length })}
          </div>
          <div style={{ fontSize: 40, fontWeight: 800, paddingTop: 18 }}>{t(yes.length === 1 ? "poster.countLabelOne" : "poster.countLabel")}</div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", columnGap: 16, rowGap: 14 }}>
          {list.map((p) => (
            <div
              key={p.id}
              style={{
                width: COL,
                height: rowH,
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: "0 18px",
                borderRadius: 26,
                background: p.yes ? "#ffffff" : NAVY,
                color: p.yes ? INK : "#ffffff",
              }}
            >
              <Face src={p.face} name={p.name} size={rowH - 36} yes={p.yes} />
              <div style={{ display: "flex", flexDirection: "column", width: COL - 36 - (rowH - 36) - 16 - 60 }}>
                <div
                  style={{
                    fontSize: rowH > 80 ? 34 : 30,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {p.name}
                </div>
                <div style={{ fontSize: rowH > 80 ? 25 : 22, fontWeight: 600, lineHeight: 1.2, color: p.yes ? GOOD : "#c3cdf5" }}>
                  {t(p.yes ? "poster.yes" : "poster.no")}
                </div>
              </div>
              <Mark yes={p.yes} />
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: "auto",
            height: FOOT_H,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 32,
            fontWeight: 800,
          }}
        >
          <div>{t(yes.length === list.length ? "poster.full" : "poster.call")}</div>
          <div style={{ fontSize: 28, fontWeight: 600 }}>Bora Padel</div>
        </div>
      </div>
    </div>,
    {
      width: IMAGE_WIDTH,
      height,
      fonts: [
        { name: "Geist", data: assets.semiBold, weight: 600, style: "normal" },
        { name: "Geist", data: assets.extraBold, weight: 800, style: "normal" },
      ],
      // Confirmations come in all the time; never an old one.
      headers: { "Cache-Control": "no-store", "Content-Disposition": 'inline; filename="padel-confirmados.png"' },
    },
  );
}

function Face({ src, name, size, yes }: { src: string | null; name: string; size: number; yes: boolean }) {
  if (src) return <img src={src} width={size} height={size} style={{ borderRadius: size / 2 }} alt="" />;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.46,
        fontWeight: 800,
        background: yes ? "#e8eefd" : "#1d2c6b",
        color: yes ? ACCENT : "#ffffff",
      }}
    >
      {name.trim().slice(0, 1).toUpperCase()}
    </div>
  );
}

/** A tick, or a clock while they haven't answered. */
function Mark({ yes }: { yes: boolean }) {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10.5" fill={yes ? GOOD : "none"} stroke={yes ? GOOD : "#8fa0e6"} strokeWidth={yes ? 0 : 2} />
      <path d={yes ? "m7.5 12.4 3.1 3.1 6-6.5" : "M12 7.2V12l3 2"} stroke={yes ? "#ffffff" : "#c3cdf5"} />
    </svg>
  );
}
