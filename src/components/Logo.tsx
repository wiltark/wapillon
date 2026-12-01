/**
 * Scoly's mark: a bookmark with a tick — the place you keep in the school year,
 * and the thing that is done. Drawn on a 32-unit grid so it stays crisp from the
 * 16px favicon up; `src/app/icon.svg` and `public/logo.svg` are copies of it.
 */

export function LogoMark({
  size = 24,
  className = "",
  animated = false,
}: {
  size?: number;
  className?: string;
  /** Pops the mark in and draws the tick — for the loading screen. */
  animated?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={`shrink-0 ${animated ? "sc-pop" : ""} ${className}`}
    >
      <rect width="32" height="32" rx="7" fill="var(--accent)" />
      <path
        d="M10.5 7h11A1.5 1.5 0 0 1 23 8.5V25l-7-4.4L9 25V8.5A1.5 1.5 0 0 1 10.5 7z"
        fill="var(--accent-foreground)"
      />
      <path
        d="M12.7 13.3l2.4 2.4 4.3-4.5"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        {...(animated && {
          pathLength: 1,
          strokeDasharray: 1,
          strokeDashoffset: 1,
          style: { animation: "sc-draw 0.45s var(--ease-out) 0.2s forwards" },
        })}
      />
    </svg>
  );
}

/** Mark + name. The name is set in the UI face so it always matches the app. */
export function Logo({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label="Scoly">
      <LogoMark size={size} />
      <span
        aria-hidden="true"
        className="font-semibold tracking-[-0.03em] text-(--foreground)"
        style={{ fontSize: Math.round(size * 0.74) }}
      >
        Scoly
      </span>
    </span>
  );
}
