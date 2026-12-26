"use client";

import { useState } from "react";
import { errorText, usePadel } from "../ui/PadelProvider";
import { Avatar } from "../ui/Avatar";
import { PhotoPicker } from "../ui/PhotoPicker";
import { Sheet } from "../ui/Sheet";
import { IconCamera } from "../ui/art";
import type { InviteSnapshot } from "../core/invite.ts";
import type { Ok } from "./PlayerCards";

/** The player's own face at the top of their page; tapping it changes it. */
export function MyPhoto({ snap, token, onSnap }: { snap: Ok; token: string; onSnap: (s: InviteSnapshot) => void }) {
  const { t } = usePadel();
  const [open, setOpen] = useState(false);
  const photo = snap.photos[snap.me];
  const name = snap.names[snap.me] ?? "?";

  async function send(image: Blob | null): Promise<string | null> {
    try {
      const res = await fetch(`/api/padel/invite/${encodeURIComponent(token)}/photo`, image ? { method: "POST", body: image } : { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) return errorText(t, json.error ?? "server");
      onSnap(json as InviteSnapshot);
      return null;
    } catch {
      return t("err.network");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group shrink-0 text-center"
        aria-label={photo ? t("photo.change") : t("photo.add")}
      >
        <span className="relative mx-auto block w-fit">
          <Avatar name={name} photo={photo} size={60} className="ring-4 ring-white" />
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-pd-ink text-white ring-2 ring-white group-active:bg-pd-ink-press">
            <IconCamera size={17} />
          </span>
        </span>
        {!photo && <span className="mt-1.5 block text-xs font-semibold text-pd-accent">{t("photo.add")}</span>}
      </button>
      {open && (
        <Sheet title={t("photo.title")} onClose={() => setOpen(false)}>
          <p className="mb-4 text-sm leading-snug text-pd-muted">{t("photo.who")}</p>
          <PhotoPicker
            name={name}
            photo={photo}
            selfie
            onSave={async (image) => {
              const error = await send(image);
              if (!error) setOpen(false);
              return error;
            }}
            onRemove={() => send(null)}
          />
        </Sheet>
      )}
    </>
  );
}
