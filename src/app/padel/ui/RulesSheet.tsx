"use client";

import { useState } from "react";
import { errorText, usePadel } from "./PadelProvider";
import { RulesFields } from "./Rules";
import { Sheet } from "./Sheet";
import { defaultPlay, rulesOf } from "../core/rules.ts";
import { hasScores, isScored } from "../core/standings.ts";
import { isKnockoutFormat, type Tournament } from "../core/types.ts";

/* The rules of a tournament that already exists. */

export function RulesSheet({ tournament: x, onClose }: { tournament: Tournament; onClose: () => void }) {
  const { t, act } = usePadel();
  const now = rulesOf(x);
  const [play, setPlay] = useState({ scoring: x.scoring, rules: now });
  const [placement, setPlacement] = useState(x.placement ?? "none");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const size = x.format === "knockout" ? (x.teams?.length ?? 0) : (x.groupCount ?? x.groups?.length ?? 0) * (x.qualifiers ?? 0);
  // Once a knockout match is played, who plays on is settled.
  const started = x.rounds.some((r) => r.ko && r.matches.some(isScored));

  async function save() {
    setSaving(true);
    setError("");
    const r = await act({ type: "setRules", tournamentId: x.id, ...play, ...(isKnockoutFormat(x.format) && { placement }) });
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  return (
    <Sheet title={t("rules.title")} onClose={onClose} tall>
      <p className="mb-5 text-sm leading-snug text-pd-muted">{t(hasScores(x) ? "rules.hintScores" : "rules.hint")}</p>
      <RulesFields
        format={x.format}
        // Free scoring from before the rules existed: nothing picked yet.
        play={now.play === "free" && play.rules.play === "free" ? { ...defaultPlay(x.format), rules: { play: "free" } } : play}
        onPlay={setPlay}
        placement={placement}
        onPlacement={isKnockoutFormat(x.format) && !started ? setPlacement : undefined}
        bracketSize={size}
      />
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="mt-6 min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
      >
        {saving ? t("players.saving") : t("rules.save")}
      </button>
    </Sheet>
  );
}
