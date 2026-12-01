"use client";

import { useState } from "react";
import Icon from "../Icon";
import { cx } from "./cx";

/** Square checkbox whose tick draws itself in. A real `role="checkbox"` button. */
export function Checkbox({
  checked,
  onChange,
  label,
  busy,
  tone = "success",
}: {
  checked: boolean;
  onChange: () => void;
  /** Accessible name: what is being checked. */
  label: string;
  busy?: boolean;
  tone?: "success" | "accent";
}) {
  const on = tone === "success" ? "border-success bg-success" : "border-accent bg-accent";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-busy={busy || undefined}
      aria-label={label}
      onClick={onChange}
      disabled={busy}
      className={cx(
        "sc-press relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border text-white",
        "transition-[background-color,border-color,transform] duration-150",
        checked
          ? on
          : cx(
              "border-[color-mix(in_oklch,var(--border),var(--foreground)_24%)] bg-surface",
              tone === "success" ? "hover:border-success" : "hover:border-accent"
            ),
        busy && "opacity-60"
      )}
    >
      {checked && (
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path
            d="M3.5 8.5l3 3 6-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1}
            style={{ animation: "sc-draw 0.25s var(--ease-out) forwards" }}
          />
        </svg>
      )}
    </button>
  );
}

/** A line drawn through the text from left to right, instead of popping in. */
export function Strike({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span
      className="bg-[linear-gradient(currentColor,currentColor)] bg-no-repeat transition-[background-size] duration-300 ease-(--ease-out)"
      style={{ backgroundPosition: "0 58%", backgroundSize: on ? "100% 1px" : "0% 1px" }}
    >
      {children}
    </span>
  );
}

/**
 * Height animation without measuring: a grid row going from 0fr to 1fr.
 * Content is only mounted while open; closed content is inert.
 */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cx(
        "grid transition-[grid-template-rows] duration-250 ease-(--ease-out)",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      )}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{open && children}</div>
    </div>
  );
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Plain text shown as rich text: escaped, line breaks kept. Never injects markup. */
export const textToHtml = (text: string) => escapeHtml(text).replace(/\n/g, "<br>");

/**
 * HTML written by the school or a teacher. It MUST already be sanitized
 * server-side (see `sanitizeMessageHtml`); plain text goes through
 * `textToHtml` first. Long content can fold behind "Lire la suite".
 */
export function RichText({
  html,
  collapsedHeight,
  className,
}: {
  html: string;
  /** Fold the content beyond this height (px) behind a toggle. */
  collapsedHeight?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const body = (
    <div
      className={cx(
        "wap-mail text-[13px] [&_img]:my-2 [&_img]:rounded-[6px]",
        collapsedHeight ? "overflow-hidden transition-[max-height] duration-300 ease-(--ease-out)" : undefined,
        className
      )}
      style={collapsedHeight ? { maxHeight: open ? 4000 : collapsedHeight } : undefined}
      // Sanitized server-side: scripts, event handlers and javascript: URLs removed.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
  if (!collapsedHeight) return body;
  return (
    <div>
      <div className="relative">
        {body}
        {!open && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-surface to-transparent" />
        )}
      </div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="mt-1.5 flex items-center gap-1 text-[12px] font-medium text-accent transition-opacity hover:opacity-75"
      >
        {open ? "Réduire" : "Lire la suite"}
        <Icon name="ChevronDown" size={12} className={cx("transition-transform duration-200", open && "rotate-180")} />
      </button>
    </div>
  );
}

/** On/off switch whose thumb slides across. A real `role="switch"` button. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name: what the switch turns on. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-[background-color,border-color] duration-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "border-accent bg-accent" : "border-border bg-surface-3"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute left-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-(--shadow-sm) transition-transform duration-200 ease-(--ease-spring)",
          checked ? "translate-x-4" : "translate-x-0"
        )}
      />
    </button>
  );
}
