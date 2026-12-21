"use client";

import { useId, type ReactNode, type Ref } from "react";
import { IconCheck, IconChevron } from "../ui/art";

/* One step of a form that opens and closes. Closed, it still says what was
   chosen, so the whole tournament can be read at a glance. */

export function Step({
  title,
  value,
  done,
  open,
  onToggle,
  headRef,
  children,
}: {
  title: string;
  /** What was chosen, or what is still missing. */
  value: string;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  headRef: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`rounded-2xl border bg-pd-card ${open ? "border-pd-line-strong" : "border-pd-line"}`}>
      <h2>
        <button
          ref={headRef}
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-h-18 w-full scroll-mt-20 items-center gap-4 rounded-2xl px-4 py-3 text-left lg:scroll-mt-24 lg:px-5"
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
              done ? "border-pd-good bg-pd-good text-white" : "border-pd-line-strong"
            }`}
            aria-hidden
          >
            {done && <IconCheck size={15} className="pd-pop" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold leading-snug">{title}</span>
            <span className={`line-clamp-2 text-sm font-normal leading-snug ${done ? "text-pd-ink2" : "text-pd-muted"}`}>{value}</span>
          </span>
          <IconChevron size={20} className={`pd-step-chevron shrink-0 text-pd-muted ${open ? "rotate-180" : ""}`} />
        </button>
      </h2>
      <div id={id} inert={!open} className="pd-step-body grid" style={{ gridTemplateRows: open ? "1fr" : "0fr" }}>
        <div className="min-h-0 overflow-hidden">
          <div className="px-4 pb-5 pt-2 lg:px-5">{children}</div>
        </div>
      </div>
    </section>
  );
}
