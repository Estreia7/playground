"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePadel } from "../ui/PadelProvider";
import { Sheet } from "../ui/Sheet";
import { ImageViewer } from "./ImageViewer";
import { IconCheck, IconCopy, IconDownload, IconLink, IconShare } from "../ui/art";
import { paginate, revision, type SharePage } from "./paginate.ts";
import type { Tournament } from "../core/types.ts";
import { nextKnockout } from "../core/groups.ts";

/* The sheet that turns a tournament into pictures ready for WhatsApp.

   The usual path is one tap: copy an image, switch to the chat, paste. The
   images themselves are drawn on the server, one PNG per address, so every
   action here works on the same file — copy it, share it, save it, or copy its
   address.

   Each image is fetched once when the sheet opens and kept as a blob. The
   thumbnail, the clipboard, the share sheet and the download all use that one
   copy, so a tap on "Copy" is instant instead of waiting on a download, and it
   still happens inside the tap, which is what browsers require before they let a
   page touch the clipboard.

   A big tournament is several images, and the clipboard holds one image at a
   time. So the panel does not pretend otherwise: each image has its own button,
   marks itself done once copied, and where the phone allows it there is also a
   "share all" that hands every image to WhatsApp in one go. */

type Status = "idle" | "busy" | "copied" | "saved" | "failed";

interface Loaded {
  /** The pages it was drawn from. An older picture may stay on screen while the
      new one is made, but it is never the one that gets sent. */
  of: SharePage[];
  url: string;
  blob: Blob;
}

export function SharePanel({ tournament, onClose }: { tournament: Tournament; onClose: () => void }) {
  const { t, lang, club } = usePadel();
  // Everything an image shows. While it stays the same the images do too,
  // whatever else changes in the club meanwhile.
  const { invites: _invites, live: _live, changes: _changes, ...shows } = tournament;
  const version = JSON.stringify([shows, tournament.playerIds.map((id) => club?.players.find((p) => p.id === id)).map((p) => [p?.name, p?.photo])]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the version stands for the tournament
  const pages = useMemo(() => paginate(tournament), [version]);
  const rev = revision(tournament);
  const hasMatches = pages.some((p) => p.overview || p.bracket || p.blocks.length > 0);
  // Mexicano rounds and the knockout are drawn as the evening goes on, unless
  // an image already shows the matches still to come.
  const moreToCome =
    tournament.status === "active" &&
    (tournament.format === "mexicano" || (nextKnockout(tournament) !== null && !pages.some((p) => p.overview || p.bracket)));

  const [images, setImages] = useState<Record<number, Loaded | "error">>({});
  const [status, setStatus] = useState<Record<number, Status>>({});
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const urls = useRef(new Map<number, string>());

  const path = useCallback(
    (n: number, withRevision: boolean) =>
      `/api/padel/share/${tournament.id}/${n}.png?lang=${lang}` + (withRevision ? `&v=${rev}` : ""),
    [tournament.id, lang, rev],
  );

  // Fetch every image once, and again only if what it shows or the language changes.
  useEffect(() => {
    let cancelled = false;
    pages.forEach(async (page) => {
      try {
        const res = await fetch(path(page.number, true), { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (cancelled) return;
        const old = urls.current.get(page.number);
        const url = URL.createObjectURL(blob);
        urls.current.set(page.number, url);
        setImages((prev) => ({ ...prev, [page.number]: { url, blob, of: pages } }));
        if (old) window.setTimeout(() => URL.revokeObjectURL(old), 1000);
      } catch {
        if (!cancelled) setImages((prev) => ({ ...prev, [page.number]: "error" }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pages, path]);
  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  // Can this device hand files to another app? Phones can; most desktops cannot.
  useEffect(() => {
    try {
      const probe = new File([new Blob(["x"], { type: "image/png" })], "a.png", { type: "image/png" });
      setCanShareFiles(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    } catch {
      setCanShareFiles(false);
    }
  }, []);

  const say = useCallback((text: string, ok = true) => {
    setNotice({ text, ok });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(null), 4200);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const mark = (n: number, s: Status) => setStatus((prev) => ({ ...prev, [n]: s }));

  /** The image as a blob: the copy we already have, or a fresh fetch. */
  const blobFor = useCallback(
    (n: number): Promise<Blob> => {
      const have = images[n];
      if (have && have !== "error" && have.of === pages) return Promise.resolve(have.blob);
      return fetch(path(n, true), { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.blob();
      });
    },
    [images, pages, path],
  );

  const save = useCallback(
    async (n: number) => {
      const blob = await blobFor(n);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `padel-jogos-${n}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    },
    [blobFor],
  );

  const copyImage = useCallback(
    async (n: number) => {
      mark(n, "busy");
      try {
        if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
          // The blob goes in as a promise: the write starts inside the tap, and
          // the browser waits for the picture, which keeps Safari happy too.
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blobFor(n) })]);
          mark(n, "copied");
          say(t("share.copied"));
        } else {
          await save(n);
          mark(n, "saved");
          say(t("share.saved"));
        }
      } catch {
        mark(n, "failed");
        say(t("share.failed"), false);
      }
    },
    [blobFor, save, say, t],
  );

  const shareFiles = useCallback(
    async (numbers: number[]) => {
      try {
        const files = await Promise.all(
          numbers.map(async (n) => new File([await blobFor(n)], `padel-jogos-${n}.png`, { type: "image/png" })),
        );
        await navigator.share({ files, title: tournament.name });
      } catch (error) {
        // Closing the share sheet is not a failure.
        if ((error as Error)?.name !== "AbortError") say(t("share.failed"), false);
      }
    },
    [blobFor, say, t, tournament.name],
  );

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + path(1, false));
      say(t("share.linkCopied"));
    } catch {
      say(t("share.failed"), false);
    }
  }, [path, say, t]);

  const shown = viewing === null ? undefined : images[viewing];
  const ready = pages.every((p) => {
    const image = images[p.number];
    return image && image !== "error" && image.of === pages;
  });

  return (
    <Sheet
      title={t("share.title")}
      onClose={onClose}
      footer={
        notice && (
          <p aria-hidden className={`text-center text-sm font-semibold ${notice.ok ? "text-pd-accent" : "text-pd-danger"}`}>
            {notice.text}
          </p>
        )
      }
    >
      {/* What just happened, said aloud; the strip below shows it for a moment. */}
      <p role="status" className="sr-only">
        {notice?.text}
      </p>
      <p className="mb-4 text-sm leading-relaxed text-pd-muted">{t(pages.length > 1 ? "share.hint" : "share.hintOne")}</p>

      {!hasMatches ? (
        <p className="py-10 text-center text-pd-muted">{t("share.empty")}</p>
      ) : (
        <ul className="space-y-3">
          {pages.map((page) => (
            <ImageCard
              key={page.number}
              page={page}
              entry={images[page.number]}
              status={status[page.number] ?? "idle"}
              canShare={canShareFiles}
              onView={() => setViewing(page.number)}
              onCopy={() => copyImage(page.number)}
              onShare={() => shareFiles([page.number])}
              onSave={() => save(page.number).catch(() => say(t("share.failed"), false))}
              onLink={copyLink}
            />
          ))}
        </ul>
      )}

      {hasMatches && canShareFiles && pages.length > 1 && (
        <button
          type="button"
          disabled={!ready}
          onClick={() => shareFiles(pages.map((p) => p.number))}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-pd-accent/40 text-base font-semibold text-pd-accent active:bg-pd-accent/10 disabled:opacity-40"
        >
          <IconShare size={20} />
          {t("share.shareAll")}
        </button>
      )}

      {moreToCome && <p className="mt-4 text-center text-sm text-pd-muted">{t("share.more")}</p>}

      {shown && shown !== "error" && viewing !== null && (
        <ImageViewer
          src={shown.url}
          title={t("share.imageOf", { n: viewing, total: pages.length })}
          alt={tournament.name}
          onClose={() => setViewing(null)}
        />
      )}
    </Sheet>
  );
}

function ImageCard({
  page,
  entry,
  status,
  canShare,
  onView,
  onCopy,
  onShare,
  onSave,
  onLink,
}: {
  page: SharePage;
  entry: Loaded | "error" | undefined;
  status: Status;
  canShare: boolean;
  onView: () => void;
  onCopy: () => void;
  onShare: () => void;
  onSave: () => void;
  onLink: () => void;
}) {
  const { t } = usePadel();
  const done = status === "copied" || status === "saved";
  const label = page.overview
    ? t("share.overview")
    : page.bracket
      ? t("share.bracket")
      : page.fromRound === page.toRound
        ? t("share.round", { n: page.fromRound })
        : t("share.rounds", { from: page.fromRound, to: page.toRound });

  // A landscape page is too wide for the corner: it goes on top, full width.
  const wide = page.width > page.height;

  const secondary =
    "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-pd-sunken px-2 text-sm font-semibold text-pd-ink active:bg-pd-line-strong";

  return (
    <li className="rounded-2xl border border-pd-line bg-pd-page p-3">
      <div className={wide ? "space-y-3" : "flex gap-3"}>
        <button
          type="button"
          onClick={onView}
          disabled={!entry || entry === "error"}
          aria-label={t("view.open", { name: label })}
          className={`relative block shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-pd-line bg-pd-sunken disabled:cursor-default ${wide ? "w-full" : "w-[104px]"}`}
          style={{ aspectRatio: `${page.width} / ${page.height}` }}
        >
          {entry && entry !== "error" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={entry.url} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : entry === "error" ? (
            <span className="flex h-full items-center justify-center p-2 text-center text-xs text-pd-muted">
              {t("share.failed")}
            </span>
          ) : null}
        </button>

        <div className="flex min-w-0 flex-1 flex-col">
          <p className="font-bold leading-tight">{t("share.imageOf", { n: page.number, total: page.total })}</p>
          <p className="text-sm text-pd-muted">{label}</p>
          <button
            type="button"
            onClick={onCopy}
            disabled={status === "busy" || entry === "error"}
            className={`${wide ? "mt-3" : "mt-auto"} flex min-h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-bold transition-colors ${
              done ? "bg-pd-sunken text-pd-accent" : "bg-pd-ink text-pd-on-ink active:bg-pd-ink-press"
            } disabled:opacity-50`}
          >
            {done ? <IconCheck size={20} /> : <IconCopy size={20} />}
            {status === "busy" ? t("share.copying") : done ? t("share.done") : t("share.copy")}
          </button>
        </div>
      </div>

      <div className="mt-2 flex gap-2">
        {canShare && (
          <button type="button" onClick={onShare} className={secondary}>
            <IconShare size={17} />
            {t("share.shareOne")}
          </button>
        )}
        <button type="button" onClick={onSave} className={secondary}>
          <IconDownload size={17} />
          {t("share.save")}
        </button>
        <button type="button" onClick={onLink} className={secondary}>
          <IconLink size={17} />
          {t("share.copyLink")}
        </button>
      </div>
    </li>
  );
}
