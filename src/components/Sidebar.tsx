"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useTheme } from "next-themes";
import { useAuth } from "@/lib/auth-context";
import type { AccountRole } from "@/lib/services/types";
import Icon, { type IconName } from "./Icon";
import { Logo } from "./Logo";
import { Avatar, IconButton, Spinner, cx } from "./kit";

interface NavItem {
  name: string;
  href: string;
  icon: IconName;
  /** Omit to show for every role. */
  roles?: AccountRole[];
  /**
   * École Directe module code gating this entry. Schools enable their own set,
   * so an entry with a code only appears when that school actually runs it.
   */
  module?: string;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Scolarité",
    items: [
      { name: "Accueil", href: "/", icon: "Home" },
      { name: "Emploi du temps", href: "/timetable", icon: "Calendar", module: "EDT" },
      { name: "Notes", href: "/grades", icon: "Grades", roles: ["student", "parent"], module: "NOTES" },
      {
        name: "Cahier de textes",
        href: "/homework",
        icon: "Tasks",
        roles: ["student", "parent"],
        module: "CAHIER_DE_TEXTES",
      },
      {
        name: "Vie scolaire",
        href: "/attendance",
        icon: "Clock",
        roles: ["student", "parent"],
        module: "VIE_SCOLAIRE",
      },
    ],
  },
  {
    label: "Établissement",
    items: [
      { name: "Messagerie", href: "/messages", icon: "Envelope", module: "MESSAGERIE" },
      { name: "Actualités", href: "/news", icon: "Newspaper" },
      { name: "Vie de la classe", href: "/school", icon: "Info", module: "VIE_DE_LA_CLASSE" },
      { name: "Documents", href: "/documents", icon: "Document", module: "DOCUMENTS_ELEVE" },
      { name: "Cloud", href: "/cloud", icon: "Folder", module: "CLOUD" },
      { name: "Menus", href: "/menu", icon: "Cutlery", module: "CANTINE_BARCODE" },
      {
        name: "Facturation",
        href: "/invoices",
        icon: "PiggyBank",
        roles: ["parent"],
        module: "SITUATION_FINANCIERE",
      },
    ],
  },
];

/* ── Drawer state (phones) ────────────────────────────────────────────────── */

interface SidebarContextValue {
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  isOpen: false,
  toggle: () => {},
  close: () => {},
});

export function useSidebar() {
  return useContext(SidebarContext);
}

/** `isOpen` only drives the phone drawer; from md up the sidebar is pinned. */
export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // Stable callbacks: consumers use them in effect dependencies.
  const toggle = useCallback(() => setIsOpen((o) => !o), []);
  const close = useCallback(() => setIsOpen(false), []);
  const value = useMemo(() => ({ isOpen, toggle, close }), [isOpen, toggle, close]);
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

/* ── Sidebar ──────────────────────────────────────────────────────────────── */

export default function Sidebar() {
  const pathname = usePathname();
  const { session, logout } = useAuth();
  const { isOpen, close } = useSidebar();

  const role = session?.role ?? "student";

  /**
   * Codes this school actually runs. An empty list (Pronote, or an older ED
   * response) shows everything: hiding the whole app because a field is missing
   * would be worse than one page that turns out empty.
   */
  const enabled = new Set((session?.modules ?? []).filter((m) => m.enabled).map((m) => m.code));
  const visible = (item: NavItem) =>
    (!item.roles || item.roles.includes(role)) &&
    (!item.module || enabled.size === 0 || enabled.has(item.module));

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  const student = session?.student;
  const fullName = student ? `${student.firstName} ${student.lastName}`.trim() : "Non connecté";

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Fermer le menu"
          onClick={close}
          className="sc-fade-in fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      <aside
        data-open={isOpen || undefined}
        aria-label="Navigation principale"
        className="sc-sidebar fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-surface transition-transform duration-250 ease-(--ease-out) md:bg-background"
      >
        <div className="flex h-12 shrink-0 items-center gap-2 px-3.5">
          <Link href="/" onClick={close} className="rounded-(--radius)">
            <Logo size={22} />
          </Link>
          <IconButton icon="Cross" label="Fermer le menu" size="sm" onClick={close} className="ml-auto md:hidden" />
        </div>

        {role === "parent" && (session?.children?.length ?? 0) > 1 && <ChildSwitcher />}

        <nav className="flex-1 overflow-y-auto px-2 pb-4 pt-1">
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter(visible);
            if (items.length === 0) return null;
            return (
              <div key={group.label} className="mt-3 first:mt-1">
                <p className="mb-0.5 px-2 text-[11.5px] font-medium text-subtle">{group.label}</p>
                <ul className="flex flex-col gap-px">
                  {items.map((item) => {
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={close}
                          aria-current={active ? "page" : undefined}
                          className={cx(
                            "group relative flex h-7 items-center gap-2.5 rounded-(--radius) px-2 text-[13px] transition-colors duration-100",
                            active
                              ? "bg-surface-3 font-medium text-foreground"
                              : "text-muted hover:bg-surface-2 hover:text-foreground"
                          )}
                        >
                          {/* Accent tick on the active entry, grows in when you arrive. */}
                          {active && (
                            <span
                              aria-hidden="true"
                              className="sc-grow-y absolute -left-2 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-accent"
                            />
                          )}
                          <Icon
                            name={item.icon}
                            size={15}
                            className={cx(
                              "transition-[color,transform] duration-150 ease-(--ease-out)",
                              active ? "text-accent" : "text-subtle group-hover:-translate-y-px group-hover:text-muted"
                            )}
                          />
                          <span className="truncate">{item.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1 border-t border-border p-2">
          <Link
            href="/settings"
            onClick={close}
            aria-current={pathname === "/settings" ? "page" : undefined}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-(--radius) px-1.5 py-1 transition-colors hover:bg-surface-2"
          >
            <Avatar name={fullName} size={26} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[12.5px] font-medium">{fullName}</span>
              <span className="block truncate text-[11.5px] text-muted">
                {student?.className || (session?.service === "pronote" ? "Pronote" : "École Directe")}
              </span>
            </span>
          </Link>
          <ThemeButton />
          <IconButton
            icon="Logout"
            label="Se déconnecter"
            size="sm"
            onClick={() => {
              close();
              logout();
            }}
          />
        </div>
      </aside>
    </>
  );
}

/* ── Parent accounts: whose data is on screen ─────────────────────────────── */

function ChildSwitcher() {
  const { session, switchChild } = useAuth();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const children = session?.children ?? [];
  const active = children.find((c) => c.id === session?.activeChildId) ?? children[0];

  // A menu closes when you click elsewhere or press Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = async (id: string) => {
    if (id === active?.id) return setOpen(false);
    setPending(id);
    try {
      await switchChild(id);
      setOpen(false);
    } catch {
      /* the list stays open so another child can be tried */
    } finally {
      setPending(null);
    }
  };

  return (
    <div ref={rootRef} className="relative shrink-0 px-2 pb-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="sc-press flex w-full items-center gap-2 rounded-(--radius) border border-border bg-surface px-2 py-1.5 text-left shadow-(--shadow-sm) transition-[background-color,transform] duration-100 hover:bg-surface-2"
      >
        <Avatar name={`${active?.firstName ?? ""} ${active?.lastName ?? ""}`} size={22} active />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[12.5px] font-medium">{active?.firstName}</span>
          <span className="block truncate text-[11px] text-muted">{active?.className}</span>
        </span>
        <Icon
          name="ChevronDown"
          size={13}
          className={cx("text-subtle transition-transform duration-200 ease-(--ease-out)", open && "rotate-180")}
        />
      </button>

      {open && (
        <ul className="sc-menu absolute inset-x-2 top-full z-10 mt-1 overflow-hidden rounded-(--radius) border border-border bg-surface py-1 shadow-(--shadow-md)">
          {children.map((child) => {
            const isActive = child.id === active?.id;
            return (
              <li key={child.id}>
                <button
                  type="button"
                  onClick={() => pick(child.id)}
                  disabled={pending !== null}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[12.5px] transition-colors hover:bg-surface-2"
                >
                  <Avatar name={`${child.firstName} ${child.lastName}`} size={20} active={isActive} />
                  <span className="min-w-0 flex-1 truncate">
                    {child.firstName} <span className="text-muted">· {child.className}</span>
                  </span>
                  {pending === child.id ? (
                    <Spinner size={12} className="text-muted" />
                  ) : (
                    isActive && <Icon name="Check" size={13} className="text-accent" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ── Theme ────────────────────────────────────────────────────────────────── */

const THEMES = [
  { value: "system", icon: "Desktop", label: "Thème : automatique" },
  { value: "light", icon: "Sun", label: "Thème : clair" },
  { value: "dark", icon: "Moon", label: "Thème : sombre" },
] as const;

const subscribeNoop = () => () => {};

/** Cycles automatique → clair → sombre. */
function ThemeButton() {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser; render a neutral icon on the
  // server so hydration matches.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const i = Math.max(0, THEMES.findIndex((t) => t.value === (mounted ? theme : "system")));
  const current = THEMES[i];
  const next = THEMES[(i + 1) % THEMES.length];
  return (
    // Keyed on the theme so the new icon pops in when it changes.
    <IconButton
      key={current.value}
      icon={current.icon}
      label={`${current.label} (changer)`}
      size="sm"
      onClick={() => setTheme(next.value)}
      className={mounted ? "[&>svg]:animate-[sc-pop_0.25s_var(--ease-spring)]" : ""}
    />
  );
}
