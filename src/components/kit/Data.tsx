"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "./cx";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A number that counts up to its value when it first appears (and eases to a
 * new value when it changes). Formatting is French: comma decimals.
 */
export function CountUp({
  value,
  decimals = 0,
  duration = 600,
  className,
}: {
  value: number;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const from = useRef(shown);

  useEffect(() => {
    // Without motion (or with a bad value) the first frame lands on the target.
    const span = prefersReducedMotion() || !Number.isFinite(value) ? 0 : duration;
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (t: number) => {
      const p = span === 0 ? 1 : Math.min(1, (t - start) / span);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = origin + (value - origin) * eased;
      from.current = v;
      setShown(v);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  const text = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(shown);

  return (
    <span className={cx("tabular-nums", className)}>
      {/* Screen readers get the final value at once, not every frame. */}
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">
        {new Intl.NumberFormat("fr-FR", { maximumFractionDigits: decimals }).format(value)}
      </span>
    </span>
  );
}

/** Thin horizontal bar that fills from the left when it appears. */
export function Meter({
  value,
  max = 1,
  color = "var(--accent)",
  label,
  className,
}: {
  value: number;
  max?: number;
  color?: string;
  label: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cx("h-1 w-full overflow-hidden rounded-full bg-surface-3", className)}
    >
      <div className="sc-grow-x h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

/** A figure with its label underneath — the dashboard's unit of information. */
export function Stat({
  label,
  value,
  unit,
  hint,
  color,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  /** One line of context under the label: "dans 25 min", "dont 2 pour demain". */
  hint?: React.ReactNode;
  color?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-[12px] text-muted">{label}</span>
      <span className="flex items-baseline gap-1">
        <span className="text-[22px] font-semibold leading-none tracking-[-0.02em]" style={{ color }}>
          {value}
        </span>
        {unit && <span className="text-[12px] text-subtle">{unit}</span>}
      </span>
      {hint && <span className="truncate text-[11.5px] text-subtle">{hint}</span>}
    </div>
  );
}

/** 0–20 scale colour: the usual French bands (red below 8, amber below 12). */
export function scoreColor(out20: number): string {
  if (out20 < 8) return "var(--danger)";
  if (out20 < 12) return "var(--warning)";
  return "var(--success)";
}

/** "15,5" — French decimal comma, no trailing zeros. */
export function formatNumber(value: number, decimals = 2): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: decimals }).format(value);
}
