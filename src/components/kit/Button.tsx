"use client";

import Link from "next/link";
import { forwardRef } from "react";
import Icon, { type IconName } from "../Icon";
import { Spinner } from "./Feedback";
import { cx } from "./cx";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-accent text-(--accent-foreground) shadow-(--shadow-sm) hover:brightness-[1.08] active:brightness-95",
  secondary:
    "bg-surface text-foreground border border-border shadow-(--shadow-sm) hover:bg-surface-2 active:bg-surface-3",
  ghost: "text-muted hover:text-foreground hover:bg-surface-2 active:bg-surface-3",
  danger: "text-danger hover:bg-[color-mix(in_oklch,var(--danger)_10%,transparent)]",
};

const SIZES: Record<Size, string> = {
  sm: "h-7 px-2 gap-1.5 text-[12px]",
  md: "h-8 px-3 gap-2 text-[13px]",
  lg: "h-9 px-3.5 gap-2 text-[13px]",
};

const ICON_SIZES: Record<Size, number> = { sm: 14, md: 15, lg: 16 };

interface CommonProps {
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  /** Trailing icon, e.g. a chevron on a navigation button. */
  iconEnd?: IconName;
  loading?: boolean;
  block?: boolean;
  className?: string;
  children?: React.ReactNode;
}

type ButtonProps = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps> & { href?: undefined };
type LinkProps = CommonProps & { href: string; onClick?: () => void };

function classes({ variant = "secondary", size = "md", block, className }: CommonProps, disabled?: boolean) {
  return cx(
    "sc-press inline-flex items-center justify-center rounded-(--radius) font-medium whitespace-nowrap select-none",
    "transition-[background-color,color,filter,border-color,transform] duration-100",
    VARIANTS[variant],
    SIZES[size],
    block && "w-full",
    disabled && "pointer-events-none opacity-50",
    className
  );
}

/** One button for every action. Pass `href` to get a link that looks the same. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps | LinkProps>(function Button(
  props,
  ref
) {
  const { variant, size = "md", icon, iconEnd, loading, block, className, children, ...rest } = props;
  const iconSize = ICON_SIZES[size];
  const content = (
    <>
      {loading ? <Spinner size={iconSize} /> : icon && <Icon name={icon} size={iconSize} />}
      {children}
      {iconEnd && !loading && <Icon name={iconEnd} size={iconSize - 2} className="-mr-0.5 opacity-70" />}
    </>
  );

  if ("href" in rest && rest.href !== undefined) {
    const { href, onClick } = rest as LinkProps;
    return (
      <Link href={href} onClick={onClick} className={classes({ variant, size, block, className })}>
        {content}
      </Link>
    );
  }

  const { type = "button", disabled, ...buttonRest } = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  const isDisabled = disabled || loading;
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={classes({ variant, size, block, className }, isDisabled)}
      {...buttonRest}
    >
      {content}
    </button>
  );
});

/** Square icon-only button. `label` is required: it is the only accessible name. */
export function IconButton({
  icon,
  label,
  size = "md",
  className,
  ...rest
}: {
  icon: IconName;
  label: string;
  size?: Size;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const box = size === "sm" ? "h-7 w-7" : size === "lg" ? "h-9 w-9" : "h-8 w-8";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "sc-press inline-flex items-center justify-center rounded-(--radius) text-muted",
        "transition-[background-color,color,transform] duration-100 hover:bg-surface-2 hover:text-foreground active:bg-surface-3",
        "disabled:pointer-events-none disabled:opacity-50",
        box,
        className
      )}
      {...rest}
    >
      <Icon name={icon} size={ICON_SIZES[size]} />
    </button>
  );
}
