"use client";

import { useId } from "react";
import { usePadel } from "./PadelProvider";
import { IconPin } from "./art";
import { VENUES, type VenueId } from "../core/types.ts";

/* Where to play: every club in view, one tap to choose. Real radio buttons
   underneath, so the arrow keys work. */

export function VenuePicker({
  value,
  onChange,
  onPicked,
}: {
  value: VenueId | undefined;
  onChange: (v: VenueId) => void;
  /** Chosen with a tap, for moving on. Not called for the arrow keys, which
      select every option they pass over. */
  onPicked?: (v: VenueId) => void;
}) {
  const { t } = usePadel();
  const name = useId();
  return (
    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2" role="radiogroup" aria-label={t("new.venue")}>
      {VENUES.map((v) => {
        const on = value === v.id;
        return (
          <label
            key={v.id}
            // A tap lands on the label; the arrow keys click the input itself.
            onClick={(e) => !(e.target instanceof HTMLInputElement) && onPicked?.(v.id)}
            className={`relative flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pd-accent ${
              on ? "border-pd-accent bg-pd-accent/10" : "border-pd-line bg-pd-card"
            }`}
          >
            <input type="radio" name={name} value={v.id} checked={on} onChange={() => onChange(v.id)} className="sr-only" />
            <IconPin size={20} className={`shrink-0 ${on ? "text-pd-accent" : "text-pd-muted"}`} />
            <span className={`text-base font-bold leading-tight ${on ? "text-pd-accent" : ""}`}>{v.name}</span>
          </label>
        );
      })}
    </div>
  );
}
