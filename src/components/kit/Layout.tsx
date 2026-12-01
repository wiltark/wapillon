"use client";

import { cx } from "./cx";

/**
 * The content area of every page under the header: centred, padded, and its
 * direct children rise in one after another.
 */
export function Page({
  children,
  wide,
  className,
}: {
  children: React.ReactNode;
  /** Wider cap for grids and tables (the timetable's week). */
  wide?: boolean;
  className?: string;
}) {
  return (
    <main
      className={cx(
        "sc-stagger mx-auto flex flex-col gap-4 p-4 sm:p-5",
        wide ? "max-w-[1400px]" : "max-w-[1240px]",
        className
      )}
    >
      {children}
    </main>
  );
}

/**
 * Main column plus a side column from `lg` (or `xl`) up, stacked below.
 * Both columns are themselves staggered stacks.
 */
export function Columns({
  main,
  side,
  sideWidth = 340,
  breakpoint = "lg",
}: {
  main: React.ReactNode;
  side: React.ReactNode;
  sideWidth?: number;
  breakpoint?: "lg" | "xl";
}) {
  return (
    <div
      className={cx(
        "grid items-start gap-4",
        breakpoint === "lg" ? "lg:grid-cols-[minmax(0,1fr)_var(--side)]" : "xl:grid-cols-[minmax(0,1fr)_var(--side)]"
      )}
      style={{ "--side": `${sideWidth}px` } as React.CSSProperties}
    >
      <div className="sc-stagger flex min-w-0 flex-col gap-4">{main}</div>
      <div className="sc-stagger flex min-w-0 flex-col gap-4">{side}</div>
    </div>
  );
}

/**
 * A row of key figures in one bordered strip, split by hairlines: two per
 * line on phones, all in one line from `lg` up. Pass `Stat`s as children.
 */
export function StatStrip({ children }: { children: React.ReactNode[] }) {
  const cells = children.filter(Boolean);
  const n = cells.length;
  return (
    <section
      className={cx(
        "grid grid-cols-2 overflow-hidden rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)",
        n === 3 ? "lg:grid-cols-3" : n >= 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"
      )}
    >
      {cells.map((cell, i) => (
        <div
          key={i}
          className={cx(
            "min-w-0 px-4 py-3.5",
            // Hairlines: between the pair on phones, between every cell on lg.
            i % 2 === 1 && "border-l border-separator",
            i >= 2 && "border-t border-separator lg:border-t-0",
            i > 0 && "lg:border-l",
            // An odd last cell spans the phone row instead of leaving a hole.
            i === n - 1 && n % 2 === 1 && "col-span-2 lg:col-span-1"
          )}
        >
          {cell}
        </div>
      ))}
    </section>
  );
}

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  /** Colour dot before the label (a subject hue). */
  color?: string;
  count?: number;
}

/**
 * Pill filters. One scrolling line on phones, wrapped where there is room.
 * Clicking the active chip again goes back to `allValue` when given.
 */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
  allValue,
}: {
  label: string;
  options: ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  allValue?: T;
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label={label}>
      <div className="flex w-max gap-1.5 pb-0.5 md:w-auto md:flex-wrap">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on && allValue !== undefined ? allValue : o.value)}
              className={cx(
                "sc-press flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium",
                "transition-[background-color,border-color,color,transform] duration-150",
                on
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-surface text-muted hover:border-[color-mix(in_oklch,var(--border),var(--foreground)_20%)] hover:text-foreground"
              )}
            >
              {o.color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: o.color }} />}
              <span className="max-w-[180px] truncate">{o.label}</span>
              {o.count !== undefined && o.count > 0 && (
                <span className={cx("tabular-nums", on ? "opacity-70" : "text-subtle")}>{o.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
