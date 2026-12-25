import { ImageResponse } from "next/og";
import { promises as fs } from "fs";
import path from "path";
import { readClub } from "../../store.ts";
import { requireOrganiser, unauthorized } from "../../auth.ts";
import { ACCENT, INK, Logo, face, loadAssets } from "../../imageParts.tsx";
import { IMAGE_WIDTH, PAD } from "../../../../padel/share/paginate.ts";
import { venueName } from "../../../../padel/core/types.ts";
import { longDate } from "../../../../padel/core/when.ts";
import { translate, type Key, type Lang } from "../../../../padel/ui/i18n.ts";

export const dynamic = "force-dynamic";

/* The pairs, presented: who plays with whom, for the group chat.

   GET /api/padel/pairs/<tournament>?lang=pt

   The photo is a real one, rackets meeting over the net (padel/share/pairs.txt),
   and it melts into the colour of its own court, which carries the rest. Each
   pair is a row with the two of them facing each other across a ball that
   holds their number. No words sit on the busy part of the photo. */

const COURT = "#0b2c9f";
const DEEP = "#071d70";
const BALL = "#d6f24a";
const NAVY = "#071033";

const PHOTO_H = 900;
const HERO = 610;
const FOOT_H = 118;
const W = IMAGE_WIDTH - PAD * 2;

let photo: Promise<string> | null = null;
function loadPhoto() {
  photo ??= fs
    .readFile(path.join(process.cwd(), "src", "app", "padel", "share", "pairs.jpg"))
    .then((b) => "data:image/jpeg;base64," + b.toString("base64"))
    .catch((error) => {
      photo = null;
      throw error;
    });
  return photo;
}

type Ctx = { params: Promise<{ id: string }> };
interface Person {
  name: string;
  face: string | null;
}

export async function GET(request: Request, ctx: Ctx) {
  if (!(await requireOrganiser(request))) return unauthorized();
  const { id } = await ctx.params;
  const lang: Lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "pt";
  const club = await readClub();
  const x = club.tournaments.find((t) => t.id === id);
  if (!x?.teams?.length) return Response.json({ error: "notFound" }, { status: 404 });

  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const person = async (pid: string): Promise<Person> => {
    const p = club.players.find((q) => q.id === pid);
    return { name: p?.name ?? "?", face: await face(p?.photo) };
  };
  const [assets, hero, pairs] = await Promise.all([loadAssets(), loadPhoto(), Promise.all(x.teams.map((p) => Promise.all(p.map(person))))]);

  // A bigger field gets slimmer rows, never smaller than reads well in a chat.
  const rowH = pairs.length <= 6 ? 156 : pairs.length <= 10 ? 132 : 108;
  const gap = pairs.length <= 10 ? 16 : 12;
  const nameSize = x.name.length <= 24 ? 46 : 36;
  const when = [x.date && longDate(x.date, lang), x.time].filter(Boolean).join(", ");
  const venue = venueName(x.venue);
  const HEAD = 262 + (when ? 50 : 0) + (venue ? 50 : 0);
  const height = HERO + HEAD + pairs.length * (rowH + gap) + FOOT_H;

  return new ImageResponse(
    <div
      style={{
        width: IMAGE_WIDTH,
        height,
        display: "flex",
        position: "relative",
        background: `linear-gradient(180deg, ${COURT} 0%, ${COURT} 45%, ${DEEP} 100%)`,
        color: "#ffffff",
        fontFamily: "Geist",
      }}
    >
      <img src={hero} width={IMAGE_WIDTH} height={PHOTO_H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: HERO - 210,
          width: IMAGE_WIDTH,
          height: PHOTO_H - HERO + 212,
          background: "linear-gradient(180deg, rgba(11,44,159,0) 0%, rgba(11,44,159,0.85) 38%, #0b2c9f 56%, #0b2c9f 100%)",
        }}
      />
      <div style={{ position: "absolute", left: PAD, top: PAD, display: "flex" }}>
        <Logo src={assets.logo} size={112} />
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          top: HERO,
          width: IMAGE_WIDTH,
          height: height - HERO,
          display: "flex",
          flexDirection: "column",
          padding: `0 ${PAD}px`,
        }}
      >
        <div style={{ height: HEAD, display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 156, fontWeight: 800, lineHeight: 1, letterSpacing: -7 }}>{t("pairs.title")}</div>
          <div
            style={{
              width: W,
              marginTop: 12,
              fontSize: nameSize,
              fontWeight: 800,
              letterSpacing: -0.5,
              color: BALL,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {x.name}
          </div>
          {when && <div style={{ marginTop: 6, fontSize: 34, fontWeight: 600 }}>{when}</div>}
          {venue && <div style={{ marginTop: 6, fontSize: 34, fontWeight: 600 }}>{venue}</div>}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap }}>
          {pairs.map(([a, b], i) => (
            <div
              key={i}
              style={{ width: W, height: rowH, display: "flex", alignItems: "center", borderRadius: rowH / 2, background: "#ffffff", color: INK }}
            >
              <Half p={a} rowH={rowH} />
              <div
                style={{
                  width: rowH * 0.5,
                  height: rowH * 0.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: rowH,
                  background: BALL,
                  color: NAVY,
                  fontSize: rowH * 0.27,
                  fontWeight: 800,
                }}
              >
                {String(i + 1)}
              </div>
              <Half p={b} rowH={rowH} right />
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
            fontSize: 30,
            fontWeight: 800,
          }}
        >
          <div>{t("pairs.count", { n: pairs.length })}</div>
          <div style={{ fontWeight: 600 }}>Bora Padel</div>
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
      headers: { "Cache-Control": "no-store", "Content-Disposition": 'inline; filename="padel-duplas.png"' },
    },
  );
}

/** One of the two, face on the outside and name towards the partner's side. */
function Half({ p, rowH, right = false }: { p: Person; rowH: number; right?: boolean }) {
  const size = rowH - 20;
  const width = (W - rowH * 0.5) / 2;
  const room = width - size - 10 - 18 - 12;
  const [first, ...rest] = p.name.trim().split(/\s+/);
  const small = Math.max(28, rowH * 0.21);
  // Many surnames: the final one says it whole, where all of them would be cut.
  const all = rest.join(" ");
  const last = all.length * small * 0.56 > room ? (rest.at(-1) ?? "") : all;
  // The first name carries the row; a very long one gives way rather than cut.
  const big = Math.min(rowH * 0.35, room / (first.length * 0.58));
  const line = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: room } as const;
  return (
    <div
      style={{ width, height: rowH, display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 18, padding: "0 10px" }}
    >
      {p.face ? (
        <img src={p.face} width={size} height={size} style={{ borderRadius: size }} alt="" />
      ) : (
        <div
          style={{
            width: size,
            height: size,
            borderRadius: size,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#e3eafd",
            color: ACCENT,
            fontSize: size * 0.44,
            fontWeight: 800,
          }}
        >
          {first.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div style={{ width: room, display: "flex", flexDirection: "column", alignItems: right ? "flex-end" : "flex-start" }}>
        <div style={{ ...line, fontSize: big, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1 }}>{first}</div>
        {last && <div style={{ ...line, fontSize: small, fontWeight: 600, lineHeight: 1.2, color: "#4b5161" }}>{last}</div>}
      </div>
    </div>
  );
}
