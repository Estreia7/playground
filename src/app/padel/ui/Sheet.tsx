"use client";

import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { usePadel } from "./PadelProvider";
import { IconClose } from "./art";
import { useModal } from "./overlay.ts";

/* A bottom sheet: rises from the thumb's end of the screen, closes on its X,
   on Escape or on a tap on the dimmed page behind it, and holds the page still
   while open. Clicks inside stop here, so a sheet opened from a tappable row
   does not also toggle that row.

   However long the content, the sheet never outgrows the screen: the title and
   the X stay put, the middle scrolls, and `footer` stays under the thumb.

   It is drawn at the top of the app, not where it is written: inside a sticky
   card it would be stuck in that card's layer, under whatever comes later. */

export function Sheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Stays in view below the part that scrolls. */
  footer?: React.ReactNode;
}) {
  const { t } = usePadel();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useModal(panel, onClose);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center lg:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" tabIndex={-1} aria-hidden onClick={onClose} className="pd-scrim absolute inset-0 touch-none bg-pd-ink/40" />
      <div
        ref={panel}
        tabIndex={-1}
        className="pd-sheet relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border-t border-pd-line bg-pd-page outline-none lg:max-h-[90dvh] lg:rounded-3xl"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-pd-line py-2 pl-4 pr-2 lg:pl-6 lg:pr-4">
          <h2 id={titleId} className="min-w-0 flex-1 text-balance text-xl font-bold leading-tight tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("score.close")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pd-sunken text-pd-ink active:bg-pd-line-strong"
          >
            <IconClose size={20} />
          </button>
        </div>
        <div
          className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 lg:px-6 ${
            footer ? "pb-3" : "pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-6"
          }`}
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-pd-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:px-6">{footer}</div>
        )}
      </div>
    </div>,
    // The colours are set on .pd, so it stays within it.
    document.querySelector(".pd") ?? document.body,
  );
}
