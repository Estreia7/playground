"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Example } from "./Example";
import { usePadel } from "./PadelProvider";
import { Sheet } from "./Sheet";
import type { Setup } from "../core/example.ts";
import type { Format } from "../core/types.ts";

/* The "?" in the corner of a choice. Resting the mouse on it shows the example
   beside it; a tap, a click or the keyboard opens the same example as a sheet.
   It sits over the choice, never inside it: a button can't hold another. */

export function FormatHelp({ format, title, setup }: { format: Format; title: string; setup?: Setup }) {
  const { t } = usePadel();
  const button = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState<"no" | "hover" | "sheet">("no");
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={t("help.aria", { name: title })}
        aria-haspopup="dialog"
        onPointerEnter={(e) => e.pointerType === "mouse" && setShown("hover")}
        onPointerLeave={() => setShown((s) => (s === "hover" ? "no" : s))}
        onClick={() => setShown("sheet")}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full"
      >
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full border border-pd-line-strong bg-pd-card text-sm font-bold text-pd-accent"
          aria-hidden
        >
          ?
        </span>
      </button>
      {shown === "hover" && (
        <Beside anchor={button}>
          <p className="mb-1 text-base font-bold">{title}</p>
          <Example format={format} setup={setup} />
        </Beside>
      )}
      {shown === "sheet" && (
        <Sheet title={title} onClose={() => setShown("no")} tall>
          <Example format={format} setup={setup} />
          <button
            type="button"
            onClick={() => setShown("no")}
            className="mt-6 min-h-12 w-full rounded-xl bg-pd-ink font-bold text-pd-on-ink active:bg-pd-ink-press"
          >
            {t("help.close")}
          </button>
        </Sheet>
      )}
    </>
  );
}

const GAP = 12;

/** A card next to the button, on whichever side has room, all of it on screen. */
function Beside({ anchor, children }: { anchor: React.RefObject<HTMLButtonElement | null>; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [a, b] = [anchor.current?.getBoundingClientRect(), box.current];
    if (!a || !b) return;
    const [w, h] = [b.offsetWidth, b.offsetHeight];
    const right = a.right + GAP;
    const left = right + w + GAP <= window.innerWidth ? right : Math.max(GAP, a.left - GAP - w);
    b.style.left = `${left}px`;
    b.style.top = `${Math.max(GAP, Math.min(a.top - 24, window.innerHeight - h - GAP))}px`;
  }, [anchor]);
  return createPortal(
    <div
      ref={box}
      className="pointer-events-none fixed z-[60] w-[27rem] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-pd-line-strong bg-pd-page p-4 text-pd-ink shadow-[0_18px_50px_rgba(16,24,40,0.22)]"
      aria-hidden
    >
      {children}
    </div>,
    document.querySelector(".pd") ?? document.body,
  );
}
