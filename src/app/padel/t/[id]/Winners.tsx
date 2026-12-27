"use client";

import { useState } from "react";
import { errorText, usePadel } from "../../ui/PadelProvider";
import { PhotoPicker } from "../../ui/PhotoPicker";
import { Sheet } from "../../ui/Sheet";
import { WinnersCard } from "../../ui/WinnersCard";
import { IconCamera, IconImage } from "../../ui/art";
import { PosterSheet } from "../../share/PosterSheet";
import type { Tournament } from "../../core/types.ts";

/** The end of a tournament: the winners, their photo, and the two pictures made of it. */
export function Winners({ tournament: x, ids }: { tournament: Tournament; ids: string[] }) {
  const { t, nameOf, setWinnersPhoto } = usePadel();
  const [open, setOpen] = useState<"photo" | "poster" | "final" | null>(null);

  async function send(image: Blob | null): Promise<string | null> {
    const r = await setWinnersPhoto(x.id, image);
    if (!r.ok) return errorText(t, r.error);
    setOpen(null);
    return null;
  }

  const button =
    "flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-pd-line-strong bg-pd-card px-3 text-sm font-semibold active:bg-pd-sunken";
  return (
    <>
      <WinnersCard
        names={ids.map(nameOf)}
        photo={x.winnersPhoto}
        className="mb-6"
        empty={
          <button
            type="button"
            onClick={() => setOpen("photo")}
            className="flex min-h-36 w-full flex-col items-center justify-center gap-2 bg-pd-accent/10 px-4 py-6 text-base font-bold text-pd-accent active:bg-pd-accent/15"
          >
            <IconCamera size={30} />
            {t("win.add")}
          </button>
        }
      >
        <div className="mt-4 flex flex-col gap-2 min-[400px]:flex-row min-[400px]:flex-wrap">
          <button type="button" onClick={() => setOpen("poster")} className={button}>
            <IconImage size={18} className="text-pd-accent" />
            {t("win.poster")}
          </button>
          <button type="button" onClick={() => setOpen("final")} className={button}>
            <IconImage size={18} className="text-pd-accent" />
            {t("win.final")}
          </button>
        </div>
        {x.winnersPhoto && (
          <button
            type="button"
            onClick={() => setOpen("photo")}
            className="-mb-2 mt-1 flex min-h-11 items-center gap-2 self-start rounded-xl px-1 text-sm font-semibold text-pd-accent active:bg-pd-sunken"
          >
            <IconCamera size={17} />
            {t("win.change")}
          </button>
        )}
      </WinnersCard>
      {open === "photo" && (
        <Sheet title={t("win.title")} onClose={() => setOpen(null)}>
          <p className="mb-4 text-sm leading-snug text-pd-muted">{t("win.where")}</p>
          <PhotoPicker picture name="" photo={x.winnersPhoto} onSave={send} onRemove={() => send(null)} />
        </Sheet>
      )}
      {(open === "poster" || open === "final") && <PosterSheet kind={open} tournament={x} onClose={() => setOpen(null)} />}
    </>
  );
}
