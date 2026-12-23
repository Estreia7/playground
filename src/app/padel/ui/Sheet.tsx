"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { usePadel } from "./PadelProvider";

/* A bottom sheet: rises from the thumb's end of the screen, closes on Escape
   or a tap on the dimmed page behind it, and holds the page still while open.
   Clicks inside stop here, so a sheet opened from a tappable row does not also
   toggle that row. Focus moves into the sheet when it opens (unless something
   inside already took it) and goes back to where it was when it closes.

   It is drawn at the top of the app, not where it is written: inside a sticky
   card it would be stuck in that card's layer, under whatever comes later. */

/** Open sheets, the one on top last: only that one answers Escape. */
const open: object[] = [];

export function Sheet({
  title,
  onClose,
  children,
  tall = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Scrolls within 94% of the screen instead of sizing to its content. */
  tall?: boolean;
}) {
  const { t } = usePadel();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Read while rendering, before an autoFocus inside the sheet moves focus.
  const opener = useRef(typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));

  useEffect(() => {
    const back = opener.current;
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    return () => back?.focus?.();
  }, []);

  const self = useRef({});
  useEffect(() => {
    const me = self.current;
    open.push(me);
    return () => void open.splice(open.indexOf(me), 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && open.at(-1) === self.current && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center lg:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" aria-label={t("score.close")} onClick={onClose} className="absolute inset-0 bg-pd-ink/40" />
      <div
        ref={panel}
        tabIndex={-1}
        className={`pd-sheet relative outline-none w-full max-w-xl rounded-t-3xl border-t border-pd-line bg-pd-page px-4 lg:rounded-3xl lg:px-6 lg:pb-6 lg:pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 ${
          tall ? "max-h-[94dvh] overflow-y-auto" : ""
        }`}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-pd-line-strong lg:hidden" aria-hidden />
        <h2 id={titleId} className="mb-1 text-xl font-bold tracking-tight">
          {title}
        </h2>
        {children}
      </div>
    </div>,
    // The colours are set on .pd, so it stays within it.
    document.querySelector(".pd") ?? document.body,
  );
}
