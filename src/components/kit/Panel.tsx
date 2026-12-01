"use client";

import Link from "next/link";
import Icon, { type IconName } from "../Icon";
import { cx } from "./cx";

/**
 * The one bordered surface. Content inside stays flat: rows are split by
 * hairlines, never wrapped in another box.
 */
export function Panel({
  title,
  meta,
  actions,
  href,
  hrefLabel = "Tout voir",
  flush,
  className,
  children,
}: {
  title?: React.ReactNode;
  /** Secondary text next to the title: a count, a date, a period. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  href?: string;
  hrefLabel?: string;
  /** Drop the inner padding, for row lists and tables. */
  flush?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const hasHeader = title || actions || href;
  return (
    <section
      className={cx(
        "overflow-hidden rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)",
        className
      )}
    >
      {hasHeader && (
        <header className="flex h-10 items-center gap-3 border-b border-separator px-3.5">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            {title && <h2 className="truncate text-[12.5px] font-semibold">{title}</h2>}
            {meta && <span className="truncate text-[12px] tabular-nums text-muted">{meta}</span>}
          </div>
          {actions}
          {href && (
            <Link
              href={href}
              className="flex shrink-0 items-center gap-0.5 text-[12px] font-medium text-muted transition-colors hover:text-foreground"
            >
              {hrefLabel}
              <Icon name="ChevronRight" size={12} />
            </Link>
          )}
        </header>
      )}
      <div className={flush ? "" : "p-3.5"}>{children}</div>
    </section>
  );
}

/** Hairline-separated list; use inside a `flush` panel. */
export function List({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("divide-y divide-separator", className)}>{children}</div>;
}

/**
 * One dense row: optional colour rule or icon on the left, content, trailing
 * slot. Pass `href` or `onClick` to make it interactive.
 */
export function Row({
  href,
  onClick,
  accent,
  icon,
  title,
  description,
  trailing,
  chevron,
  selected,
  dim,
  disabled,
  className,
}: {
  href?: string;
  onClick?: () => void;
  /** Left colour rule, e.g. a subject hue. */
  accent?: string;
  icon?: IconName | React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  /** Trailing chevron that nudges right on hover — for rows that open something. */
  chevron?: boolean;
  selected?: boolean;
  dim?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {accent && <span className="w-[3px] self-stretch rounded-full" style={{ background: accent }} />}
      {icon &&
        (typeof icon === "string" ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
            <Icon name={icon as IconName} size={15} />
          </span>
        ) : (
          icon
        ))}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{title}</span>
        {description && <span className="block truncate text-[12px] text-muted">{description}</span>}
      </span>
      {trailing}
      {chevron && (
        <Icon
          name="ChevronRight"
          size={13}
          className="text-subtle transition-transform duration-150 ease-(--ease-out) group-hover:translate-x-0.5"
        />
      )}
    </>
  );

  const cls = cx(
    "group flex w-full items-center gap-2.5 px-3.5 py-2 text-left",
    (href || onClick) && "transition-colors duration-100 hover:bg-surface-2",
    selected && "bg-accent-soft",
    dim && "opacity-45",
    disabled && "pointer-events-none",
    className
  );

  if (href) {
    return (
      <Link href={href} className={cls} aria-current={selected ? "page" : undefined}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} disabled={disabled} className={cls}>
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

/** Small status label. Colour is meaning, not decoration. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  const color = tone === "neutral" ? "var(--muted)" : `var(--${tone})`;
  return (
    <span
      className="inline-flex h-5 shrink-0 items-center gap-1 rounded-[4px] px-1.5 text-[11px] font-medium tabular-nums"
      style={{
        color,
        background: tone === "neutral" ? "var(--surface-secondary)" : `color-mix(in oklch, ${color} 12%, transparent)`,
      }}
    >
      {children}
    </span>
  );
}

/** Initials in a circle — people and children, never decoration. */
export function Avatar({
  name,
  size = 24,
  active,
}: {
  name: string;
  size?: number;
  active?: boolean;
}) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "?";
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.38)),
        background: active ? "var(--accent)" : "var(--surface-tertiary)",
        color: active ? "var(--accent-foreground)" : "var(--muted)",
      }}
    >
      {initials}
    </span>
  );
}
