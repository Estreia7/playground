import { Avatar } from "../ui/Avatar";

/** One match on a court seen from above, the player's side nearest. `us[0]` is
    whoever the page belongs to, unless it is nobody's in particular. */
export function Court({
  us,
  them,
  name,
  photos = {},
  neutral = false,
  className = "",
}: {
  us: readonly string[];
  them: readonly string[];
  name: (id: string) => string;
  photos?: Record<string, string>;
  /** The organiser is looking: nobody stands out. */
  neutral?: boolean;
  className?: string;
}) {
  const player = (id: string, me: boolean) => (
    <div key={id} className="flex min-w-0 flex-col items-center justify-center gap-1 px-2 text-center">
      {photos[id] && <Avatar name={name(id)} photo={photos[id]} size={44} className="ring-2 ring-white" />}
      <span
        className={`max-w-full rounded-xl px-2.5 py-1.5 font-bold leading-tight ${
          me ? "bg-white text-lg text-pd-accent" : "text-base text-white"
        }`}
      >
        <span className="line-clamp-2 break-words">{name(id)}</span>
      </span>
    </div>
  );

  return (
    <div className={`pd-reveal-court relative grid w-full grid-rows-2 overflow-hidden rounded-2xl ${className}`}>
      <svg viewBox="0 0 100 135" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2">
          <path d="M0 21H100M0 114H100M50 21V114" vectorEffect="non-scaling-stroke" />
        </g>
        <path d="M0 67.5H100" stroke="#ffffff" strokeWidth="5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative grid grid-cols-2">{them.map((id) => player(id, false))}</div>
      <div className="relative grid grid-cols-2">{us.map((id, i) => player(id, !neutral && i === 0))}</div>
      <span className="pd-reveal-rally absolute left-1/2 top-1/2" aria-hidden="true">
        <span className="pd-reveal-ball block" />
      </span>
    </div>
  );
}
