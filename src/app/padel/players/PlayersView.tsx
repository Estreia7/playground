"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { errorText, usePadel } from "../ui/PadelProvider";
import { BottomNav, Loading, Page, TopBar } from "../ui/parts";
import { Sheet } from "../ui/Sheet";
import { EmptyArt, IconMail, IconPhone, IconPlus } from "../ui/art";
import { Avatar } from "../ui/Avatar";
import { PhotoPicker } from "../ui/PhotoPicker";
import { showPhone } from "../ui/contact";
import { LIMITS, type Player } from "../core/types.ts";

/* Everyone who has played, with the phone and email the invites go to.
   Contacts are optional: a player without them can still be invited by
   copying their link. */

const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function PlayersView() {
  const { club, t, signOut } = usePadel();
  const [query, setQuery] = useState("");
  // null: closed; "new": adding one; otherwise the player being edited.
  const [editing, setEditing] = useState<Player | "new" | null>(null);

  const players = useMemo(() => {
    const all = (club?.players ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
    const q = fold(query);
    return q ? all.filter((p) => fold(p.name).includes(q) || (p.email ?? "").includes(q) || (p.phone ?? "").includes(q)) : all;
  }, [club, query]);
  const missing = (club?.players ?? []).filter((p) => !p.phone && !p.email).length;

  return (
    <>
      <TopBar
        title={t("players.title")}
        right={
          <button type="button" onClick={signOut} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-pd-muted active:bg-pd-sunken">
            {t("login.signOut")}
          </button>
        }
      />
      <Page>
        {!club ? (
          <Loading />
        ) : (
          <>
            <div className="mb-4 flex gap-2 lg:max-w-2xl">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("players.search")}
                aria-label={t("players.search")}
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-pd-line bg-pd-card px-4 text-base placeholder:text-pd-faint focus:border-pd-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setEditing("new")}
                className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-pd-ink px-4 font-bold text-pd-on-ink active:bg-pd-ink-press"
              >
                <IconPlus size={18} />
                {t("players.add")}
              </button>
            </div>

            {club.players.length > 0 && missing > 0 && (
              <p className="mb-3 text-sm text-pd-muted">{t("players.missing", { n: missing })}</p>
            )}

            {club.players.length === 0 ? (
              <div className="flex flex-col items-center py-8 text-center">
                <EmptyArt kind="court" />
                <p className="mt-2 max-w-xs text-pd-muted">{t("players.empty")}</p>
              </div>
            ) : players.length === 0 ? (
              <p className="py-8 text-center text-pd-muted">{t("players.noMatch")}</p>
            ) : (
              <ul className="divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card lg:grid lg:grid-cols-2 lg:gap-3 lg:divide-y-0 lg:overflow-visible lg:border-0 lg:!bg-transparent lg:!shadow-none xl:grid-cols-3">
                {players.map((p) => (
                  <li key={p.id} className="lg:overflow-hidden lg:rounded-2xl lg:border lg:border-pd-line lg:bg-pd-card">
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-pd-accent-soft/40 active:bg-pd-sunken"
                    >
                      <Avatar name={p.name} photo={p.photo} size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold">{p.name}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-pd-muted">
                          {p.phone && (
                            <span className="flex items-center gap-1">
                              <IconPhone size={14} />
                              {showPhone(p.phone)}
                            </span>
                          )}
                          {p.email && (
                            <span className="flex min-w-0 items-center gap-1">
                              <IconMail size={14} className="shrink-0" />
                              <span className="truncate">{p.email}</span>
                            </span>
                          )}
                          {!p.phone && !p.email && <span className="text-pd-faint">{t("players.noContacts")}</span>}
                        </span>
                      </span>
                      <span className="text-xl text-pd-faint" aria-hidden>
                        ›
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Page>
      {editing && <PlayerSheet player={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <BottomNav />
    </>
  );
}

/** Adds a player or changes one's name and contacts. */
export function PlayerSheet({ player, onClose }: { player: Player | null; onClose: () => void }) {
  const { t, act, photoOf, setPhoto } = usePadel();
  // A new player has nowhere to keep a photo until they are saved.
  const [held, setHeld] = useState<{ image: Blob; url: string } | null>(null);
  useEffect(() => () => void (held && URL.revokeObjectURL(held.url)), [held]);
  const [name, setName] = useState(player?.name ?? "");
  const [phone, setPhone] = useState(player?.phone ? showPhone(player.phone) : "");
  const [email, setEmail] = useState(player?.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const ids = { name: useId(), phone: useId(), email: useId() };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    const r = await act({ type: "savePlayer", playerId: player?.id, name, phone, email });
    if (r.ok && held && r.id) await setPhoto(r.id, held.image);
    setSaving(false);
    if (r.ok) onClose();
    else setError(errorText(t, r.error));
  }

  async function changePhoto(image: Blob | null): Promise<string | null> {
    if (!player) {
      setHeld(image && { image, url: URL.createObjectURL(image) });
      return null;
    }
    const r = await setPhoto(player.id, image);
    return r.ok ? null : errorText(t, r.error);
  }

  const field =
    "min-h-12 w-full rounded-xl border border-pd-line bg-pd-card px-4 text-base placeholder:text-pd-faint focus:border-pd-accent focus:outline-none";
  const label = "mb-1.5 block text-sm font-semibold text-pd-ink2";

  return (
    <Sheet title={player ? player.name : t("players.add")} onClose={onClose} tall>
      <div className="mb-5 mt-3">
        <PhotoPicker
          name={name}
          photo={player ? photoOf(player.id) : held?.url}
          onSave={changePhoto}
          onRemove={() => changePhoto(null)}
        />
      </div>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor={ids.name} className={label}>
            {t("players.name")}
          </label>
          <input
            id={ids.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.maxNameLength}
            autoCapitalize="words"
            autoComplete="off"
            autoFocus={!player}
            className={field}
          />
          {player && <p className="mt-1.5 text-xs text-pd-muted">{t("players.renameNote")}</p>}
        </div>
        <div>
          <label htmlFor={ids.phone} className={label}>
            {t("players.phone")}
          </label>
          <input
            id={ids.phone}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="912 345 678"
            maxLength={LIMITS.maxPhoneLength}
            autoComplete="off"
            className={field}
          />
        </div>
        <div>
          <label htmlFor={ids.email} className={label}>
            {t("players.email")}
          </label>
          <input
            id={ids.email}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@email.com"
            maxLength={LIMITS.maxEmailLength}
            autoComplete="off"
            autoCapitalize="none"
            className={field}
          />
        </div>
        <p className="text-xs leading-snug text-pd-muted">{t("players.privacy")}</p>
        {error && (
          <p role="alert" className="rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="min-h-12 w-full rounded-xl bg-pd-ink text-base font-bold text-pd-on-ink active:bg-pd-ink-press disabled:bg-pd-sunken disabled:text-pd-muted"
        >
          {saving ? t("players.saving") : t("players.save")}
        </button>
      </form>
    </Sheet>
  );
}
