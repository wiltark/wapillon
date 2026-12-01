"use client";

import { IconButton } from "./kit";
import { useSidebar } from "./Sidebar";

interface HeaderProps {
  title: string;
  subtitle?: string;
  /** Page-level controls on the right: a period picker, a refresh button… */
  actions?: React.ReactNode;
}

/** Top bar of every page: where you are, and what you can do here. */
export default function Header({ title, subtitle, actions }: HeaderProps) {
  const { toggle } = useSidebar();

  return (
    <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:px-5">
      <IconButton icon="Menu" label="Ouvrir le menu" size="sm" onClick={toggle} className="-ml-1 md:hidden" />
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <h1 className="truncate text-[13.5px] font-semibold">{title}</h1>
        {subtitle && <p className="hidden truncate text-[12.5px] text-muted sm:block">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </header>
  );
}
