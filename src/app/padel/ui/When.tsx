"use client";

import { useId } from "react";
import { usePadel } from "./PadelProvider";
import { IconCalendar, IconClock } from "./art";
import { arrivalTime, longDate, today } from "../core/when.ts";

/* The tournament's day and hour: reading them and picking them. */

/** The full date, the start, and when to arrive. */
export function When({ date, time, arrive = false }: { date?: string; time?: string; arrive?: boolean }) {
  const { t, lang } = usePadel();
  if (!date && !time) return null;
  return (
    <div className="space-y-1">
      {date && (
        <p className="flex items-center gap-1.5 font-semibold">
          <IconCalendar size={18} className="shrink-0 text-pd-accent" />
          {longDate(date, lang)}
        </p>
      )}
      {time && (
        <p className="flex items-center gap-1.5 font-semibold tabular-nums">
          <IconClock size={18} className="shrink-0 text-pd-accent" />
          {t("when.starts", { time })}
        </p>
      )}
      {time && arrive && (
        <p className="!mt-3 rounded-xl bg-pd-accent-soft px-4 py-3 text-sm leading-snug text-pd-ink">
          {t("when.arrive", { time: arrivalTime(time) })}
        </p>
      )}
    </div>
  );
}

export function WhenFields({
  date,
  time,
  onDate,
  onTime,
}: {
  date: string;
  time: string;
  onDate: (s: string) => void;
  onTime: (s: string) => void;
}) {
  const { t, lang } = usePadel();
  const ids = { date: useId(), time: useId() };
  const field =
    "block min-h-12 w-full min-w-0 appearance-none rounded-xl border border-pd-line bg-pd-card px-3 text-left text-base tabular-nums text-pd-ink focus:border-pd-accent focus:outline-none";
  const label = "mb-1.5 block text-sm font-semibold text-pd-ink2";
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
        <div>
          <label htmlFor={ids.date} className={label}>
            {t("when.date")}
          </label>
          <input id={ids.date} type="date" value={date} min={today()} onChange={(e) => onDate(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor={ids.time} className={label}>
            {t("when.time")}
          </label>
          <input id={ids.time} type="time" value={time} onChange={(e) => onTime(e.target.value)} className={field} />
        </div>
      </div>
      {(date || time) && (
        <p className="mt-2 text-sm leading-snug text-pd-muted">
          {[date && longDate(date, lang), time && t("when.arriveShort", { time: arrivalTime(time) })].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}
