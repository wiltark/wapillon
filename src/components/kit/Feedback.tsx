"use client";

import { useEffect, useRef } from "react";
import Icon, { type IconName } from "../Icon";
import { cx } from "./cx";

export function Spinner({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={cx("sc-spin shrink-0", className)}
    >
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="1.75" />
      <path d="M8 1.75A6.25 6.25 0 0 1 14.25 8" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

type Tone = "danger" | "warning" | "success" | "info";

const TONE_ICON: Record<Tone, IconName> = {
  danger: "Cross",
  warning: "Info",
  success: "Check",
  info: "Info",
};

/**
 * Inline message. Danger alerts take focus when they mount so keyboard and
 * screen-reader users land on the reason their action failed; give the alert a
 * `key` of its message to re-announce a different error.
 */
export function Alert({
  tone = "danger",
  title,
  children,
  className,
}: {
  tone?: Tone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const color = tone === "info" ? "var(--accent)" : `var(--${tone})`;

  useEffect(() => {
    if (tone === "danger") ref.current?.focus();
    // Mount only: refocusing on every render would pull focus out of a field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={tone === "danger" ? "alert" : "status"}
      className={cx(
        "flex gap-2.5 rounded-(--radius) border px-3 py-2.5 text-[12.5px] leading-snug outline-none",
                tone === "danger" ? "sc-error" : "sc-fade",
        className
      )}
      style={{
        borderColor: `color-mix(in oklch, ${color} 40%, var(--border))`,
        background: `color-mix(in oklch, ${color} 7%, var(--surface))`,
      }}
    >
      <span
        className="sc-pop mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
        style={{ background: color, color: "var(--accent-foreground)" }}
      >
        <Icon name={TONE_ICON[tone]} size={10} />
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "text-muted" : ""}>{children}</div>
      </div>
    </div>
  );
}

/** Grey block that stands in for content while it loads. */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden="true" className={cx("sc-shimmer block rounded", className)} style={style} />;
}

/** Nothing to show: say so plainly, with an optional way forward. */
export function Empty({
  icon = "Info",
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-10 text-center">
      <span className="mb-1 flex h-8 w-8 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
        <Icon name={icon} size={16} />
      </span>
      <p className="text-[13px] font-medium">{title}</p>
      {children && <p className="max-w-[320px] text-[12px] text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Placeholder rows for a list that is loading. */
export function ListSkeleton({ rows = 4, leading = true }: { rows?: number; leading?: boolean }) {
  return (
    <div className="divide-y divide-separator" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-3">
          {leading && <Skeleton className="h-[18px] w-[18px]" />}
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3" style={{ width: `${60 - (i % 3) * 12}%` }} />
            <Skeleton className="h-2.5 w-1/4" />
          </div>
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  );
}
