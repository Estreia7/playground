"use client";

import { useId, useState } from "react";
import { errorText, usePadel } from "./PadelProvider";
import { Sheet } from "./Sheet";
import { When, WhenFields } from "./When";
import { VenuePicker } from "./VenuePicker";
import { RulesSheet } from "./RulesSheet";
import { useRuleRows } from "./Rules";
import { FormatSheet } from "./FormatSheet";
import { hasScores } from "../core/standings.ts";
import { LIMITS, type Tournament } from "../core/types.ts";

/* Changing a tournament that already exists: its name, club, day and hour.
   Players with a link are told on their page what changed. */

function EditSheet({
  tournament: x,
  onClose,
  onFormat,
  onRules,
}: {
  tournament: Tournament;
  onClose: () => void;
  onFormat: () => void;
  onRules: () => void;
}) {
  const { t, act } = usePadel();
  const [name, setName] = useState(x.name);
  const [venue, setVenue] = useState(x.venue);
  const [date, setDate] = useState(x.date ?? "");
  const [time, setTime] = useState(x.time ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const nameId = useId();
  const rows = useRuleRows()(x);

  // Sends only what was touched, so an older tournament without a date can
  // still be renamed.
  const edits = {
    ...(name.trim() !== x.name && { name }),
    ...(venue !== x.venue && { venue }),
    ...(date !== (x.date ?? "") && { date }),
    ...(time !== (x.time ?? "") && { time }),
  };
  const locked = x.status === "finished" || hasScores(x);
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
      <form onSubmit={save} className="mt-3 space-y-4">
        <div>
          <label htmlFor={nameId} className={label}>
            {t("edit.name")}
          </label>
          <input
            id={nameId}
            value={name}
            maxLength={LIMITS.maxNameLength}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            className={field}
          />
        </div>
        <div>
          <p className={label} aria-hidden>
            {t("new.venue")}
          </p>
          <VenuePicker value={venue} onChange={setVenue} />
        </div>
        <WhenFields date={date} time={time} onDate={setDate} onTime={setTime} />
        <div className="flex items-center gap-3 rounded-2xl border border-pd-line bg-pd-card p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-pd-ink2">{t("new.format")}</p>
            <p className="font-bold">{t(`format.${x.format}`)}</p>
            {locked && <p className="mt-0.5 text-sm leading-snug text-pd-muted">{t("format.locked")}</p>}
          </div>
          {!locked && (
            <button
              type="button"
              onClick={onFormat}
              className="min-h-11 shrink-0 rounded-xl border border-pd-accent/40 bg-pd-accent-soft px-4 text-sm font-semibold text-pd-accent active:brightness-95"
            >
              {t("format.change")}
            </button>
          )}
        </div>
        {x.status !== "finished" && (
          <div className="flex items-center gap-3 rounded-2xl border border-pd-line bg-pd-card p-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-pd-ink2">{t("rules.title")}</p>
              <p className="font-bold">{rows[0].value}</p>
            </div>
            <button
              type="button"
              onClick={onRules}
              className="min-h-11 shrink-0 rounded-xl border border-pd-accent/40 bg-pd-accent-soft px-4 text-sm font-semibold text-pd-accent active:brightness-95"
            >
              {t("rules.change")}
            </button>
          </div>
        )}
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
  const [open, setOpen] = useState<"details" | "format" | "rules" | null>(null);
  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        {x.date || x.time ? <When date={x.date} time={x.time} /> : <p className="text-pd-muted">{t("when.unset")}</p>}
        <button
          type="button"
          onClick={() => setOpen("details")}
          className="-mx-2 min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
        >
          {t("edit.title")}
        </button>
      </div>
      {open === "details" && (
        <EditSheet tournament={x} onClose={() => setOpen(null)} onFormat={() => setOpen("format")} onRules={() => setOpen("rules")} />
      )}
      {open === "rules" && <RulesSheet tournament={x} onClose={() => setOpen(null)} />}
      {open === "format" && <FormatSheet tournament={x} onClose={() => setOpen(null)} />}
    </>
  );
}
