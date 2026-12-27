"use client";

import { useEffect, useState } from "react";
import { usePadel } from "../ui/PadelProvider";
import { Sheet } from "../ui/Sheet";
import { ImageViewer } from "./ImageViewer";
import { IconCopy, IconDownload, IconShare } from "../ui/art";
import { longDate } from "../core/when.ts";
import { finalPlaces, winnersOf } from "../core/standings.ts";
import { venueName, type Tournament } from "../core/types.ts";

/* A picture for the group chat: who has confirmed, the pairs, or how it ended
   (the winners' poster, and the whole tournament on one A4). It is ready to copy into the group chat, and the
   same list as plain text. The picture is fetched when the sheet opens, and
   again if someone confirms meanwhile, so a tap on "Copy" is instant. */

type Kind = "confirmed" | "pairs" | "poster" | "final";

const FILES: Record<Kind, string> = {
  confirmed: "padel-confirmados.png",
  pairs: "padel-duplas.png",
  poster: "padel-vencedores.png",
  final: "padel-final.png",
};

export function PosterSheet({ tournament: x, kind = "confirmed", onClose }: { tournament: Tournament; kind?: Kind; onClose: () => void }) {
  const pairs = kind === "pairs";
  const over = kind === "poster" || kind === "final";
  const name = FILES[kind];
  const { t, lang, nameOf, photoOf } = usePadel();
  const [image, setImage] = useState<{ url: string; blob: Blob } | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [viewing, setViewing] = useState(false);

  const said = x.playerIds.map((id) => ({ id, yes: !!x.invites?.[id]?.acceptedAt }));
  const yes = said.filter((p) => p.yes).length;
  // Anything the poster shows; a change fetches it again.
  const version = JSON.stringify([
    x.name,
    x.date,
    x.time,
    x.venue,
    over ? [x.winnersPhoto, x.rounds, x.playerIds.map((id) => [nameOf(id), photoOf(id)])] : pairs ? x.teams : said,
  ]);
  const url = over ? `/api/padel/winners/${x.id}?kind=${kind}&lang=${lang}` : `/api/padel/${pairs ? "pairs" : "poster"}/${x.id}?lang=${lang}`;

  useEffect(() => {
    const ctl = new AbortController();
    let blobUrl = "";
    setFailed(false);
    fetch(url, { cache: "no-store", signal: ctl.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        if (ctl.signal.aborted) return;
        blobUrl = URL.createObjectURL(blob);
        setImage({ url: blobUrl, blob });
      })
      .catch(() => !ctl.signal.aborted && setFailed(true));
    return () => {
      ctl.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [url, version]);

  const file = image && new File([image.blob], name, { type: "image/png" });
  const canShare = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  function save() {
    if (!image) return;
    const a = document.createElement("a");
    a.href = image.url;
    a.download = name;
    a.click();
  }

  async function copy() {
    if (!image) return;
    try {
      if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
        save();
        setNotice(t("share.saved"));
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
      setNotice(t("share.copied"));
    } catch {
      setNotice(t("share.failed"));
    }
  }

  async function copyText() {
    const when = [x.date && longDate(x.date, lang), x.time, venueName(x.venue)].filter(Boolean).join(", ");
    const lines = [...said].sort((a, b) => Number(b.yes) - Number(a.yes)).map((p) => `${p.yes ? "✅" : "⏳"} ${nameOf(p.id)}`);
    const together = (x.teams ?? []).map((p, i) => `${i + 1}. ${p.map(nameOf).join(" + ")}`);
    const medal = (place: number) => ["🥇", "🥈", "🥉"][place - 1] ?? `${place}.`;
    const ended = over ? finalPlaces(x, nameOf).placed.map((p) => `${medal(p.place)} ${p.line.ids.map(nameOf).join(" + ")}`) : [];
    const text = [`*${x.name}*`, when, "", ...(over ? ended : pairs ? [`${t("pairs.title")}:`, ...together] : [])];
    const answers = [
      `${t("poster.count", { n: yes, total: said.length })} ${t(yes === 1 ? "poster.countLabelOne" : "poster.countLabel")}:`,
      ...lines,
    ];
    try {
      await navigator.clipboard.writeText((pairs || over ? text : [...text, ...answers]).filter((l, i) => l || i === 2).join("\n"));
      setNotice(t("poster.textCopied"));
    } catch {
      setNotice(t("err.server"));
    }
  }

  async function share() {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: x.name });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setNotice(t("share.failed"));
    }
  }

  const title = t(over ? `win.${kind}` : pairs ? "pairs.title" : "poster.title");
  const hint = over ? t(`win.${kind}Hint`) + (x.winnersPhoto ? "" : " " + t("win.noPhoto")) : t(pairs ? "pairs.hint" : "poster.hint");
  const alt = over
    ? `${title}: ${(winnersOf(x) ?? []).map(nameOf).join(", ")}`
    : pairs
      ? t("pairs.alt", { n: x.teams?.length ?? 0 })
      : t("poster.alt", { n: yes, total: said.length });
  const secondary =
    "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-pd-line bg-pd-card px-3 text-sm font-semibold text-pd-ink active:bg-pd-sunken disabled:opacity-50";
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="text-sm leading-snug text-pd-muted">{hint}</p>
      <div className="my-4 flex h-[min(52dvh,32rem)] items-center justify-center rounded-2xl bg-pd-sunken p-3">
        {image ? (
          <button
            type="button"
            onClick={() => setViewing(true)}
            aria-label={t("view.open", { name: title })}
            className="flex h-full max-w-full cursor-zoom-in items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a blob, already fetched */}
            <img src={image.url} alt={alt} className="max-h-full max-w-full rounded-lg shadow-[0_12px_28px_-14px_rgba(22,24,29,0.5)]" />
          </button>
        ) : (
          <p className="text-sm text-pd-muted">{failed ? t("error.load") : t("loading")}</p>
        )}
      </div>
      <button
        type="button"
        onClick={copy}
        disabled={!image}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:opacity-50"
      >
        <IconCopy size={20} />
        {t("share.copy")}
      </button>
      <div className="mt-2 flex gap-2">
        {canShare && (
          <button type="button" onClick={share} className={secondary}>
            <IconShare size={17} />
            {t("share.shareOne")}
          </button>
        )}
        <button type="button" onClick={save} disabled={!image} className={secondary}>
          <IconDownload size={17} />
          {t("share.save")}
        </button>
        <button type="button" onClick={copyText} className={secondary}>
          {t("poster.copyText")}
        </button>
      </div>
      <p role="status" className="mt-3 min-h-5 text-center text-sm font-semibold text-pd-accent">
        {notice}
      </p>
      {viewing && image && <ImageViewer src={image.url} alt={alt} title={title} onClose={() => setViewing(false)} />}
    </Sheet>
  );
}
