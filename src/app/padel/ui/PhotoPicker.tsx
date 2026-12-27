"use client";

import { useEffect, useRef, useState } from "react";
import { usePadel } from "./PadelProvider";
import { Avatar } from "./Avatar";
import { IconCamera, IconImage } from "./art";

/* Choosing a player's photo: take one or pick a file, slide it until the face
   sits in the circle, done.

   On a phone "take a photo" opens the camera app. On a computer the same
   button would only open a file window, so there it uses the webcam instead.
   The picture is cropped here, so what is uploaded is small and a photo of a
   whole court never leaves the phone. */

const FACE_FRAME = 256;
const FACE_OUTPUT = 640;
/** Enough for a page of A4. */
const PICTURE_OUTPUT = 1400;
/** The server in front of the app turns away anything over 1 MB. */
const UPLOAD_LIMIT = 950_000;
const MAX_ZOOM = 4;

type Stage = { at: "idle" } | { at: "camera" } | { at: "crop"; url: string };

export function PhotoPicker({
  name,
  photo,
  selfie = false,
  picture = false,
  onSave,
  onRemove,
}: {
  name: string;
  photo?: string;
  /** Opens the front camera: the player taking their own. */
  selfie?: boolean;
  /** A whole square picture to print big, instead of a face in a circle. */
  picture?: boolean;
  /** Resolves to an error message, or null when it was saved. */
  onSave: (image: Blob) => Promise<string | null>;
  onRemove?: () => Promise<string | null>;
}) {
  const { t } = usePadel();
  const [stage, setStage] = useState<Stage>({ at: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  const url = stage.at === "crop" ? stage.url : null;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  function use(file: Blob | undefined | null) {
    setError("");
    if (file) setStage({ at: "crop", url: URL.createObjectURL(file) });
  }

  async function run(work: () => Promise<string | null>) {
    setBusy(true);
    setError("");
    const problem = await work();
    setBusy(false);
    if (problem) setError(problem);
    else setStage({ at: "idle" });
  }

  function take() {
    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (!phone && "mediaDevices" in navigator) {
      setError("");
      setStage({ at: "camera" });
    } else {
      camera.current?.click();
    }
  }

  const button =
    "flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-pd-line-strong bg-pd-card px-3 text-sm font-semibold active:bg-pd-sunken disabled:opacity-60";
  const input = (ref: React.RefObject<HTMLInputElement | null>, capture?: "user" | "environment") => (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      capture={capture}
      hidden
      onChange={(e) => {
        use(e.target.files?.[0]);
        // Lets the same file be picked again after cancelling.
        e.target.value = "";
      }}
    />
  );

  return (
    <div>
      {input(camera, selfie ? "user" : "environment")}
      {input(library)}
      {stage.at === "camera" ? (
        <Webcam
          onShot={use}
          onCancel={() => setStage({ at: "idle" })}
          onError={() => {
            setStage({ at: "idle" });
            setError(t("photo.noCamera"));
          }}
        />
      ) : stage.at === "crop" ? (
        <Crop
          key={stage.url}
          url={stage.url}
          picture={picture}
          busy={busy}
          onCancel={() => setStage({ at: "idle" })}
          onDone={(image) => run(() => onSave(image))}
          onError={() => {
            setStage({ at: "idle" });
            setError(t("err.badPhoto"));
          }}
        />
      ) : (
        <div className="flex items-center gap-4">
          {!picture && <Avatar name={name || "?"} photo={photo} size={88} />}
          <div className="flex min-w-0 flex-1 flex-col gap-2 min-[430px]:flex-row min-[430px]:flex-wrap">
            <button type="button" onClick={take} disabled={busy} className={button}>
              <IconCamera size={19} className="text-pd-accent" />
              {t("photo.take")}
            </button>
            <button type="button" onClick={() => library.current?.click()} disabled={busy} className={button}>
              <IconImage size={19} className="text-pd-accent" />
              {t("photo.choose")}
            </button>
            {photo && onRemove && (
              <button
                type="button"
                onClick={() => run(onRemove)}
                disabled={busy}
                className="min-h-11 rounded-xl px-3 text-sm font-semibold text-pd-muted active:bg-pd-sunken disabled:opacity-60"
              >
                {t("photo.remove")}
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-pd-danger/10 px-4 py-3 text-sm text-pd-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Drag to move, slider (or arrow keys) to adjust; the circle is the result. */
function Crop({
  url,
  picture,
  busy,
  onCancel,
  onDone,
  onError,
}: {
  url: string;
  picture: boolean;
  busy: boolean;
  onCancel: () => void;
  onDone: (image: Blob) => void;
  onError: () => void;
}) {
  const { t } = usePadel();
  const img = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const FRAME = picture ? 304 : FACE_FRAME;
  const OUTPUT = picture ? PICTURE_OUTPUT : FACE_OUTPUT;
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  const scale = size ? (FRAME / Math.min(size.w, size.h)) * zoom : 1;
  const w = (size?.w ?? 0) * scale;
  const h = (size?.h ?? 0) * scale;
  // The picture always covers the circle, whatever the zoom.
  const keep = (v: number, length: number) => Math.min((length - FRAME) / 2, Math.max(-(length - FRAME) / 2, v));
  const x = keep(at.x, w);
  const y = keep(at.y, h);
  const move = (dx: number, dy: number) => setAt({ x: keep(x + dx, w), y: keep(y + dy, h) });

  function finish() {
    if (!img.current || !size) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = OUTPUT;
    const k = OUTPUT / FRAME;
    const c = canvas.getContext("2d");
    if (!c) return onError();
    // A see-through picture would turn black as a JPEG.
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, OUTPUT, OUTPUT);
    c.drawImage(img.current, ((FRAME - w) / 2 + x) * k, ((FRAME - h) / 2 + y) * k, w * k, h * k);
    const make = (quality: number) =>
      canvas.toBlob((b) => (!b ? onError() : b.size > UPLOAD_LIMIT && quality > 0.4 ? make(quality - 0.12) : onDone(b)), "image/jpeg", quality);
    make(0.9);
  }

  const step: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] };

  return (
    <div className="flex flex-col items-center">
      <div
        role="group"
        aria-label={t(picture ? "win.move" : "photo.move")}
        tabIndex={0}
        className="relative cursor-grab touch-none select-none overflow-hidden rounded-3xl bg-pd-sunken outline-offset-2 active:cursor-grabbing"
        style={{ width: FRAME, height: FRAME }}
        onKeyDown={(e) => {
          const s = step[e.key];
          if (!s) return;
          e.preventDefault();
          move(...s);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          move(e.clientX - d.x, e.clientY - d.y);
          drag.current = { id: d.id, x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a file from this device */}
        <img
          ref={img}
          src={url}
          alt=""
          draggable={false}
          onLoad={(e) => {
            const { naturalWidth, naturalHeight } = e.currentTarget;
            if (naturalWidth && naturalHeight) setSize({ w: naturalWidth, h: naturalHeight });
            else onError();
          }}
          onError={onError}
          className="absolute left-1/2 top-1/2 max-w-none"
          style={{
            width: w || undefined,
            height: h || undefined,
            transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
            opacity: size ? 1 : 0,
          }}
        />
        {picture ? (
          // Where the names go on the poster.
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-pd-navy/85 to-pd-navy/0" aria-hidden="true" />
        ) : (
          <div
            className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_120px_rgba(243,244,248,0.72)] ring-2 ring-white"
            aria-hidden="true"
          />
        )}
      </div>
      <p className="mt-3 text-center text-sm text-pd-muted">{t(picture ? "win.move" : "photo.move")}</p>
      <label className="mt-2 flex w-64 items-center gap-3 text-sm font-semibold text-pd-ink2">
        {t("photo.zoom")}
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="h-11 min-w-0 flex-1 accent-pd-accent"
        />
      </label>
      <div className="mt-2 flex w-full gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="min-h-12 flex-1 rounded-xl bg-pd-sunken font-semibold active:bg-pd-line-strong"
        >
          {t("photo.cancel")}
        </button>
        <button
          type="button"
          onClick={finish}
          disabled={busy || !size}
          className="min-h-12 flex-[2] rounded-xl bg-pd-accent font-bold text-white active:brightness-95 disabled:opacity-60"
        >
          {busy ? t("players.saving") : t("photo.use")}
        </button>
      </div>
    </div>
  );
}

function Webcam({ onShot, onCancel, onError }: { onShot: (b: Blob | null) => void; onCancel: () => void; onError: () => void }) {
  const { t } = usePadel();
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const failed = useRef(onError);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1280 }, facingMode: "user" } })
      .then((s) => {
        // Closed while the browser was still asking for permission.
        if (gone) return s.getTracks().forEach((track) => track.stop());
        stream = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => {
        if (!gone) failed.current();
      });
    return () => {
      gone = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function shoot() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const c = canvas.getContext("2d");
    if (!c) return onError();
    // Mirrored, like the preview: people expect to look as in a mirror.
    c.translate(canvas.width, 0);
    c.scale(-1, 1);
    c.drawImage(v, 0, 0);
    canvas.toBlob(onShot, "image/jpeg", 0.92);
  }

  return (
    <div className="flex flex-col items-center">
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        onLoadedData={() => setReady(true)}
        className="aspect-square w-64 -scale-x-100 rounded-3xl bg-pd-sunken object-cover"
      />
      <div className="mt-4 flex w-full gap-2">
        <button type="button" onClick={onCancel} className="min-h-12 flex-1 rounded-xl bg-pd-sunken font-semibold active:bg-pd-line-strong">
          {t("photo.cancel")}
        </button>
        <button
          type="button"
          onClick={shoot}
          disabled={!ready}
          className="min-h-12 flex-[2] rounded-xl bg-pd-accent font-bold text-white active:brightness-95 disabled:opacity-60"
        >
          {t("photo.shoot")}
        </button>
      </div>
    </div>
  );
}
