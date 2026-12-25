"use client";

import { useState } from "react";
import { usePadel } from "./PadelProvider";

/* The pairs, two names a row: shuffled all at once, or put right by tapping
   two players to swap them. */

export function shuffled(ids: readonly string[]) {
  const out = ids.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function PairsEditor({ order, onOrder }: { order: string[]; onOrder: (ids: string[]) => void }) {
  const { t, nameOf } = usePadel();
  const [held, setHeld] = useState<number | null>(null);

  function shuffle() {
    onOrder(shuffled(order));
    setHeld(null);
  }

  function tap(i: number) {
    if (held === null) return setHeld(i);
    const out = order.slice();
    [out[held], out[i]] = [out[i], out[held]];
    onOrder(out);
    setHeld(null);
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm leading-snug text-pd-muted" role="status">
          {held === null ? t("format.swap") : t("pairs.held", { name: nameOf(order[held]) })}
        </p>
        <button
          type="button"
          onClick={shuffle}
          className="min-h-11 shrink-0 rounded-xl bg-pd-sunken px-3 text-sm font-semibold active:bg-pd-line-strong"
        >
          {t("new.shuffleTeams")}
        </button>
      </div>
      <ol className="space-y-2">
        {Array.from({ length: order.length / 2 }, (_, p) => (
          <li key={p} className="grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2" aria-label={t("new.team", { n: p + 1 })}>
            <span className="text-sm font-semibold tabular-nums text-pd-muted" aria-hidden>
              {p + 1}
            </span>
            {[p * 2, p * 2 + 1].map((i) => (
              <button
                key={i}
                type="button"
                aria-pressed={held === i}
                onClick={() => tap(i)}
                className={`min-h-12 truncate rounded-xl border px-3 text-left font-semibold ${held === i ? "border-pd-accent bg-pd-accent/10 text-pd-accent" : "border-pd-line bg-pd-card"}`}
              >
                {nameOf(order[i])}
              </button>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}
