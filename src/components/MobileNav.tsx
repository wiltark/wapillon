"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";
import { cx } from "./kit";
import { useSidebar } from "./Sidebar";

const TABS: { name: string; href: string; icon: IconName }[] = [
  { name: "Accueil", href: "/", icon: "Home" },
  { name: "Emploi du temps", href: "/timetable", icon: "Calendar" },
  { name: "Notes", href: "/grades", icon: "Grades" },
  { name: "Devoirs", href: "/homework", icon: "Tasks" },
];

/** Phones: the four daily pages one tap away, everything else behind "Plus". */
export default function MobileNav() {
  const pathname = usePathname();
  const { toggle } = useSidebar();
  const inTabs = TABS.some((t) => (t.href === "/" ? pathname === "/" : pathname.startsWith(t.href)));

  const item =
    "sc-press relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-[color,transform] duration-150";
  // Small bar above the active tab; it pops in as you switch.
  const marker = <span aria-hidden="true" className="sc-pop absolute top-0 h-0.5 w-6 rounded-b-full bg-accent" />;

  return (
    <nav
      aria-label="Navigation rapide"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="flex">
        {TABS.map((tab) => {
          const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cx(item, active ? "text-foreground" : "text-subtle")}
            >
              {active && marker}
              <Icon name={tab.icon} size={20} className={active ? "text-accent" : ""} />
              <span className="max-w-full truncate px-1">{tab.name === "Emploi du temps" ? "EDT" : tab.name}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={toggle}
          className={cx(item, !inTabs ? "text-foreground" : "text-subtle")}
        >
          {!inTabs && marker}
          <Icon name="Menu" size={20} className={!inTabs ? "text-accent" : ""} />
          <span>Plus</span>
        </button>
      </div>
    </nav>
  );
}
