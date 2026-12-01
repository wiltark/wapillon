"use client";

import { forwardRef, useId, useState } from "react";
import Icon, { type IconName } from "../Icon";
import { cx } from "./cx";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> & {
  label?: string;
  /** Short help under the field; replaced by `error` when there is one. */
  hint?: React.ReactNode;
  error?: string | null;
  icon?: IconName;
  /** Content inside the field on the right, e.g. a reveal button. */
  suffix?: React.ReactNode;
};

/**
 * Text field with its label, help and error wired to the input for assistive
 * tech. Height matches `Button size="lg"` so they line up in a row.
 */
export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField(
  { label, hint, error, icon, suffix, id, className, ...input },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const noteId = `${inputId}-note`;
  const note = error || hint;

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={inputId} className="text-[12px] font-medium text-foreground">
          {label}
        </label>
      )}
      <div
        className={cx(
          "flex h-9 items-center gap-2 rounded-(--field-radius) border bg-(--field-background) px-2.5",
          "shadow-(--shadow-sm) transition-[border-color,box-shadow] duration-100",
          "focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--accent-soft)]",
          error ? "border-danger" : "border-border hover:border-[color-mix(in_oklch,var(--border),var(--foreground)_15%)]"
        )}
      >
        {icon && <Icon name={icon} size={15} className="text-subtle" />}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-(--field-foreground) outline-none placeholder:text-(--field-placeholder) focus-visible:outline-none"
          {...input}
        />
        {suffix}
      </div>
      {note && (
        <p
          id={noteId}
          // Keyed so switching between help and error re-plays the fade.
          key={error ? "error" : "hint"}
          className={cx("sc-fade text-[11.5px] leading-snug", error ? "text-danger" : "text-muted")}
        >
          {note}
        </p>
      )}
    </div>
  );
});

/** Password field with a show/hide toggle that keeps the caret in the input. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<InputProps, "type" | "suffix">>(
  function PasswordField(props, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <TextField
        ref={ref}
        type={visible ? "text" : "password"}
        suffix={
          <button
            type="button"
            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            aria-pressed={visible}
            // mousedown would blur the input before the click lands
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setVisible((v) => !v)}
            className="-mr-1 flex h-7 w-7 items-center justify-center rounded text-subtle transition-colors hover:text-foreground"
          >
            <Icon name={visible ? "EyeOff" : "Eye"} size={15} />
          </button>
        }
        {...props}
      />
    );
  }
);
