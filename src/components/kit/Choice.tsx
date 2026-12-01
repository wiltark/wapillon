"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { cx } from "./cx";

/**
 * Pick one option from a short list, shown as rows. Native radios underneath,
 * so arrow keys, form semantics and screen readers work without extra code.
 */
export function ChoiceList({
  name,
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  name?: string;
  /** Accessible name of the group (often the question being answered). */
  label: string;
  options: { value: string; label: React.ReactNode; meta?: React.ReactNode }[];
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const autoName = useId();
  return (
    <fieldset
      disabled={disabled}
      className="overflow-hidden rounded-(--radius) border border-border bg-surface shadow-(--shadow-sm)"
    >
      <legend className="sr-only">{label}</legend>
      {/* Own wrapper: `divide-y` on the fieldset would draw a line above the
          first option, since the hidden legend counts as the first child. */}
      <div className="divide-y divide-separator">
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cx(
                "flex cursor-pointer items-center gap-2.5 px-3 py-2 text-[13px] transition-colors duration-150",
                checked ? "bg-accent-soft" : "hover:bg-surface-2",
                disabled && "cursor-default opacity-60"
              )}
            >
              <input
                type="radio"
                name={name ?? autoName}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cx(
                  "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-1",
                  checked
                    ? "border-accent bg-accent"
                    : "border-[color-mix(in_oklch,var(--border),var(--foreground)_20%)] bg-surface"
                )}
              >
                {checked && <span className="sc-pop h-1.5 w-1.5 rounded-full bg-(--accent-foreground)" />}
              </span>
              <span className={cx("min-w-0 flex-1", checked && "font-medium")}>{o.label}</span>
              {o.meta && <span className="shrink-0 text-[12px] text-muted">{o.meta}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Segmented control: two to four mutually exclusive views of the same thing.
 * The white "thumb" slides to the chosen option instead of jumping.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  block,
  size = "md",
}: {
  label: string;
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  block?: boolean;
  size?: "sm" | "md";
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  // Measured rather than computed: option labels have different widths.
  useLayoutEffect(() => {
    const list = listRef.current;
    const measure = () => {
      const el = list?.querySelector<HTMLElement>(`[data-value="${CSS.escape(value)}"]`);
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (list) ro.observe(list);
    return () => ro.disconnect();
  }, [value, options.length]);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className={cx("relative inline-flex rounded-(--radius) bg-surface-2 p-0.5", block && "flex w-full")}
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const i = options.findIndex((o) => o.value === value);
        const next = options[(i + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length];
        onChange(next.value);
        listRef.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus();
      }}
    >
      {thumb && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0.5 rounded-[calc(var(--radius)-2px)] bg-surface shadow-(--shadow-sm) transition-[left,width] duration-200 ease-(--ease-out)"
          style={{ left: thumb.left, width: thumb.width }}
        />
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            data-value={o.value}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cx(
              "relative z-10 rounded-[calc(var(--radius)-2px)] font-medium whitespace-nowrap transition-colors duration-150",
              size === "sm" ? "h-6 px-2 text-[11.5px]" : "h-7 px-2.5 text-[12px]",
              block && "flex-1",
              active ? "text-foreground" : "text-muted hover:text-foreground",
              // Until the thumb is measured, the active option paints its own
              // background so the first frame is never ambiguous.
              active && !thumb && "bg-surface shadow-(--shadow-sm)"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
