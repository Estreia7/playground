"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "../ui/Sheet";
import { QrCode } from "../ui/QrCode";
import { IconCheck, IconCopy, IconExternal } from "../ui/art";
import { errorText, usePadel } from "../ui/PadelProvider";
import type { Tournament } from "../core/types.ts";

/* The organiser's side of the live screen: switch it on or off, and hand it
   out — a short link to type into a TV, a QR code to scan at the court.

   Switching it on the first time makes the code; after that the link never
   changes, so a QR code already printed or shown keeps working. Off does not
   break the link either: anyone holding it sees a paused screen, which comes
   back by itself when the screen is switched on again. */

export function liveUrl(code: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/p/${code}`;
}

export function LiveSheet({ tournament: x, onClose }: { tournament: Tournament; onClose: () => void }) {
  const { t, act } = usePadel();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const on = !!x.live?.on;
  const code = x.live?.code;
  const url = code ? liveUrl(code) : "";
  // The link as people read it: no scheme, so it fits on one line.
  const shortText = url.replace(/^https?:\/\//, "");

  async function toggle() {
    setBusy(true);
    setError("");
    const r = await act({ type: "setLive", tournamentId: x.id, on: !on });
    setBusy(false);
    if (!r.ok) setError(errorText(t, r.error));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2400);
    } catch {
      window.prompt(t("live.copy"), url);
    }
  }

  return (
    <Sheet title={t("live.title")} onClose={onClose} tall>
      <p className="mb-4 text-base leading-snug text-pd-muted">{t("live.hint")}</p>

      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={toggle}
        className="flex min-h-16 w-full items-center gap-4 rounded-2xl border border-pd-line bg-pd-card px-4 text-left disabled:opacity-60"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">{t("live.toggle")}</span>
          <span className="block text-sm leading-snug text-pd-muted">
            {on ? t("live.toggleOn") : code ? t("live.toggleOff") : t("live.firstOn")}
          </span>
        </span>
        <span
          aria-hidden
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-pd-accent" : "bg-pd-line-strong"}`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-pd-card shadow-[0_1px_3px_rgba(22,24,29,0.25)] transition-[left] duration-200 ${on ? "left-7" : "left-1"}`}
          />
        </span>
      </button>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-pd-danger/10 px-4 py-3 text-pd-danger">
          {error}
        </p>
      )}

      {code && (
        <div className={`mt-5 transition-opacity ${on ? "" : "opacity-45"}`}>
          <div className="flex items-center gap-4">
            <QrCode value={url} label={t("live.scan")} className="w-32 shrink-0 sm:w-36" />
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-live)] text-3xl font-bold tracking-wider text-pd-accent">{code}</p>
              <p className="mt-1 break-all text-base text-pd-ink">{shortText}</p>
              <p className="mt-1 text-sm leading-snug text-pd-muted">{t("live.scan")}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={copy}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-pd-sunken font-semibold active:bg-pd-line-strong"
            >
              {copied ? <IconCheck size={18} className="text-pd-accent" /> : <IconCopy size={18} />}
              {copied ? t("live.copied") : t("live.copy")}
            </button>
            <a
              href={`/padel/live/${code}`}
              target="_blank"
              rel="noopener"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-pd-ink font-bold text-pd-on-ink active:bg-pd-ink-press"
            >
              <IconExternal size={18} />
              {t("live.open")}
            </a>
          </div>
        </div>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? t("live.copied") : ""}
      </span>
    </Sheet>
  );
}
