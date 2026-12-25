"use client";

import { useState } from "react";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { IconImage, IconPeople, IconShuffle } from "../../ui/art";
import { PairsEditor, shuffled } from "../../ui/PairsEditor";
import { Sheet } from "../../ui/Sheet";
import { PosterSheet } from "../../share/PosterSheet";
import { hasScores } from "../../core/standings.ts";
import { isPairFormat, type Tournament } from "../../core/types.ts";

/* The fixed pairs: an image of them for the group, and changing them for as
   long as nobody has played. */

export function PairsBar({ tournament: x, className = "" }: { tournament: Tournament; className?: string }) {
  const { t } = usePadel();
  const [open, setOpen] = useState<"image" | "shuffle" | "edit" | null>(null);
  if (!isPairFormat(x.format) || !x.teams) return null;
  const button =
    "flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-pd-line bg-pd-card px-2 text-sm font-semibold active:bg-pd-sunken";
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <button type="button" onClick={() => setOpen("image")} className={`${button} basis-full sm:basis-0`}>
        <IconImage size={20} className="text-pd-accent" />
        {t("pairs.image")}
      </button>
      {!hasScores(x) && x.status !== "finished" && (
        <>
          <button type="button" onClick={() => setOpen("shuffle")} className={button}>
            <IconShuffle size={20} className="text-pd-accent" />
            {t("new.shuffleTeams")}
          </button>
          <button type="button" onClick={() => setOpen("edit")} className={button}>
            <IconPeople size={20} className="text-pd-accent" />
            {t("pairs.edit")}
          </button>
        </>
      )}
      {open === "image" && <PosterSheet kind="pairs" tournament={x} onClose={() => setOpen(null)} />}
      {(open === "edit" || open === "shuffle") && <PairsSheet tournament={x} shuffle={open === "shuffle"} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PairsSheet({ tournament: x, shuffle, onClose }: { tournament: Tournament; shuffle: boolean; onClose: () => void }) {
  const { t, act } = usePadel();
  const [order, setOrder] = useState(() => (shuffle ? shuffled((x.teams ?? []).flat()) : (x.teams ?? []).flat()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const drawn = x.status !== "pending";
  const changed = order.join() !== (x.teams ?? []).flat().join();

  async function save() {
    if (drawn && !window.confirm(t(x.invites ? "pairs.askWait" : "pairs.askDraw"))) return;
    setSaving(true);
    setError("");
    const r = await act({ type: "setPairs", tournamentId: x.id, order });
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  return (
    <Sheet title={t(shuffle ? "new.shuffleTeams" : "pairs.edit")} onClose={onClose} tall>
      {drawn && <p className="mb-3 text-sm leading-snug text-pd-muted">{t(x.invites ? "pairs.drawnWait" : "pairs.drawnDraw")}</p>}
      <div className="mt-3">
        <PairsEditor order={order} onOrder={setOrder} />
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
          {error}
        </p>
      )}
      {/* In reach however long the list is. */}
      <div className="sticky bottom-0 -mx-4 mt-4 bg-pd-page px-4 pb-1 pt-3">
        <button
          type="button"
          onClick={save}
          disabled={!changed || saving}
          className="min-h-14 w-full rounded-2xl bg-pd-ink text-lg font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
        >
          {saving ? t("players.saving") : t("pairs.save")}
        </button>
      </div>
    </Sheet>
  );
}
