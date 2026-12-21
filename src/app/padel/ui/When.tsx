"use client";

import { useId, useState } from "react";
import { errorText, usePadel } from "./PadelProvider";
import { Sheet } from "./Sheet";
import { IconCalendar, IconClock } from "./art";
import { arrivalTime, longDate, today } from "../core/when.ts";
import type { Tournament } from "../core/types.ts";

/* The tournament's day and hour: reading them, picking them, changing them. */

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

/** Changes the day and hour of a tournament that already exists. */
export function WhenSheet({ tournament: x, onClose }: { tournament: Tournament; onClose: () => void }) {
  const { t, act } = usePadel();
  const [date, setDate] = useState(x.date ?? "");
  const [time, setTime] = useState(x.time ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const r = await act({ type: "setWhen", tournamentId: x.id, date, time });
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  return (
    <Sheet title={t("when.title")} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <WhenFields date={date} time={time} onDate={setDate} onTime={setTime} />
        {x.invites && <p className="text-sm leading-snug text-pd-muted">{t("when.changeNote")}</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !date || !time}
          className="min-h-12 w-full rounded-xl bg-pd-ink text-base font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
        >
          {saving ? t("players.saving") : t("players.save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The day and hour with a button to change them (or set them, if missing). */
export function WhenEditable({ tournament: x }: { tournament: Tournament }) {
  const { t } = usePadel();
  const [open, setOpen] = useState(false);
  const set = !!(x.date && x.time);
  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        <When date={x.date} time={x.time} />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="-mx-2 min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
        >
          {t(set ? "when.change" : "when.set")}
        </button>
      </div>
      {open && <WhenSheet tournament={x} onClose={() => setOpen(false)} />}
    </>
  );
}
