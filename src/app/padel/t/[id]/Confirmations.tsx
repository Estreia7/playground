"use client";

import { useState } from "react";
import { usePadel } from "../../ui/PadelProvider";
import { IconCheck, IconImage, IconPeople } from "../../ui/art";
import { Sheet } from "../../ui/Sheet";
import { PosterSheet } from "../../share/PosterSheet";
import { PlayerSheet } from "../../players/PlayersView";
import { PairsBar } from "./PairsBar";
import { InviteList } from "./InviteList";
import { ReplaceSheet } from "./ReplaceSheet";
import { hasScores } from "../../core/standings.ts";
import type { Player, Tournament } from "../../core/types.ts";

/* A draw made without waiting for everyone doesn't end the asking: who is
   still to confirm, the list to chase them, and the image for the group. */

export function Confirmations({ tournament: x }: { tournament: Tournament }) {
  const { t, nameOf } = usePadel();
  const [open, setOpen] = useState<"list" | "poster" | null>(null);
  const [editing, setEditing] = useState<Player | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const total = x.playerIds.length;
  const missing = x.playerIds.filter((id) => !x.invites?.[id]?.acceptedAt);
  const button = "flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 font-semibold";

  return (
    <section className="mb-4 rounded-2xl border border-pd-line bg-pd-card p-4" aria-label={t("invite.title")}>
      {missing.length === 0 ? (
        <p className="flex items-center gap-2 font-bold text-pd-good">
          <IconCheck size={20} />
          {t("invite.allIn", { n: total })}
        </p>
      ) : (
        <>
          <h2 className="font-bold">{t("invite.countOf", { n: total - missing.length, total })}</h2>
          <p className="mt-0.5 leading-snug text-pd-ink2">{t("invite.missingNames", { names: missing.map(nameOf).join(", ") })}</p>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen("poster")} className={`${button} bg-pd-accent text-white active:brightness-95`}>
          <IconImage size={20} />
          {t("poster.open")}
        </button>
        <button type="button" onClick={() => setOpen("list")} className={`${button} border border-pd-line text-pd-ink active:bg-pd-sunken`}>
          <IconPeople size={20} />
          {t("invite.openList")}
        </button>
      </div>
      <PairsBar tournament={x} className="mt-2" />
      {open === "list" && !editing && !replacing && (
        <Sheet title={t("invite.title")} onClose={() => setOpen(null)} tall>
          <div className="mt-3">
            <PairsBar tournament={x} className="mb-3" />
            <InviteList tournament={x} onEdit={setEditing} onReplace={hasScores(x) ? undefined : setReplacing} />
          </div>
        </Sheet>
      )}
      {open === "poster" && <PosterSheet tournament={x} onClose={() => setOpen(null)} />}
      {replacing && <ReplaceSheet tournament={x} playerId={replacing} onClose={() => setReplacing(null)} />}
      {editing && <PlayerSheet player={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
