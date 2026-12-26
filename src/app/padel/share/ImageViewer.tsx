"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePadel } from "../ui/PadelProvider";
import { IconClose } from "../ui/art";
import { useModal } from "../ui/overlay.ts";

/* The image filling the screen, to read it before sending it. It opens whole;
   a tap brings the tapped spot closer and the image is then moved with a
   finger, like any page. Pinching works too, that is the browser's own. */

const CLOSER = 2.5;

export function ImageViewer({ src, alt, title, onClose }: { src: string; alt: string; title: string; onClose: () => void }) {
  const { t } = usePadel();
  const panel = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  /** Width when close up, and the spot to look at, as fractions of the image. */
  const [zoom, setZoom] = useState<{ width: number; x: number; y: number } | null>(null);
  useModal(panel, onClose);

  function toggle(x = 0.5, y = 0) {
    const el = img.current;
    if (!el) return;
    setZoom(zoom ? null : { width: Math.round(el.clientWidth * CLOSER), x, y });
  }

  useLayoutEffect(() => {
    const [v, el] = [view.current, img.current];
    if (!zoom || !v || !el) return;
    v.scrollLeft = zoom.x * el.clientWidth - v.clientWidth / 2;
    v.scrollTop = zoom.y * el.clientHeight - v.clientHeight / 2;
  }, [zoom]);

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onClick={(e) => e.stopPropagation()}
      className="pd-scrim fixed inset-0 z-[60] flex flex-col bg-pd-ink pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] text-pd-on-ink outline-none"
    >
      <div className="flex shrink-0 items-center gap-2 py-2 pl-4 pr-2">
        <p className="min-w-0 flex-1 truncate font-semibold">{title}</p>
        <button type="button" onClick={() => toggle()} className="min-h-11 rounded-xl px-3 text-sm font-semibold active:bg-white/15">
          {t(zoom ? "view.whole" : "view.closer")}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("share.close")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
        >
          <IconClose size={22} />
        </button>
      </div>
      <div
        ref={view}
        // Around the image is "outside", like the dimmed page behind a sheet.
        onClick={(e) => e.target === e.currentTarget && onClose()}
        className={`min-h-0 flex-1 overscroll-contain ${zoom ? "overflow-auto" : "flex items-center justify-center overflow-hidden p-2"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a blob, already fetched */}
        <img
          ref={img}
          src={src}
          alt={alt}
          draggable={false}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            toggle((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
          }}
          style={zoom ? { width: zoom.width } : undefined}
          className={zoom ? "mx-auto block h-auto max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in rounded-md"}
        />
      </div>
    </div>,
    document.querySelector(".pd") ?? document.body,
  );
}
