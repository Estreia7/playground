/** A player's photo, or their first letter until they have one. Decorative:
    the name is always written beside it. */
export function Avatar({
  name,
  photo,
  size = 40,
  className = "",
}: {
  name: string;
  /** Photo id, or a ready address while choosing one. */
  photo?: string;
  size?: number;
  className?: string;
}) {
  const box = { width: size, height: size };
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- already the right size, and its address never changes
      <img
        src={photo.includes(":") ? photo : `/api/padel/photo/${photo}`}
        alt=""
        width={size}
        height={size}
        style={box}
        className={`shrink-0 rounded-full bg-pd-sunken object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...box, fontSize: Math.round(size * 0.42) }}
      className={`flex shrink-0 items-center justify-center rounded-full bg-pd-accent-soft font-bold text-pd-accent ${className}`}
    >
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}
