"use client";

import { useId, useState } from "react";
import { errorText, usePadel } from "./PadelProvider";
import { Sheet } from "./Sheet";
import { When, WhenFields } from "./When";
import { LIMITS, VENUES, type Tournament } from "../core/types.ts";

/* Changing a tournament that already exists: its name, club, day and hour.
   Players with a link are told on their page what changed. */

function EditSheet({ tournament: x, onClose }: { tournament: Tournament; onClose: () => void }) {
  const { t, act } = usePadel();
  const [name, setName] = useState(x.name);
  const [venue, setVenue] = useState<string>(x.venue ?? "");
  const [date, setDate] = useState(x.date ?? "");
  const [time, setTime] = useState(x.time ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const ids = { name: useId(), venue: useId() };

  // Sends only what was touched, so an older tournament without a date can
  // still be renamed.
  const edits = {
    ...(name.trim() !== x.name && { name }),
    ...(venue !== (x.venue ?? "") && { venue: venue as Tournament["venue"] }),
    ...(date !== (x.date ?? "") && { date }),
    ...(time !== (x.time ?? "") && { time }),
  };
  const changed = Object.keys(edits).length > 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const r = await act({ type: "editTournament", tournamentId: x.id, ...edits });
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  const label = "mb-1.5 block text-sm font-semibold text-pd-ink2";
  const field =
    "block min-h-12 w-full min-w-0 rounded-xl border border-pd-line bg-pd-card px-3 text-base text-pd-ink focus:border-pd-accent focus:outline-none";
  return (
    <Sheet title={t("edit.title")} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor={ids.name} className={label}>
            {t("edit.name")}
          </label>
          <input id={ids.name} value={name} maxLength={LIMITS.maxNameLength} onChange={(e) => setName(e.target.value)} autoComplete="off" className={field} />
        </div>
        <div>
          <label htmlFor={ids.venue} className={label}>
            {t("new.venue")}
          </label>
          <select id={ids.venue} value={venue} onChange={(e) => setVenue(e.target.value)} className={field}>
            {!x.venue && <option value="">–</option>}
            {VENUES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <WhenFields date={date} time={time} onDate={setDate} onTime={setTime} />
        {x.invites && x.status !== "finished" && <p className="text-sm leading-snug text-pd-muted">{t("edit.note")}</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !changed || !name.trim()}
          className="min-h-12 w-full rounded-xl bg-pd-ink text-base font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
        >
          {saving ? t("players.saving") : t("players.save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The day and hour, with a button to edit the tournament. */
export function EditableDetails({ tournament: x }: { tournament: Tournament }) {
  const { t } = usePadel();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        {x.date || x.time ? <When date={x.date} time={x.time} /> : <p className="text-pd-muted">{t("when.unset")}</p>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="-mx-2 min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
        >
          {t("edit.title")}
        </button>
      </div>
      {open && <EditSheet tournament={x} onClose={() => setOpen(false)} />}
    </>
  );
}
