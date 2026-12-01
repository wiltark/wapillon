"use client";

import { useState } from "react";
import {
  Alert,
  Button,
  Empty,
  Page,
  Panel,
  Skeleton,
  cx,
} from "@/components/kit";
import {
  addDays,
  dayName,
  dayShort,
  getMonday,
  isSameDay,
  isValidDate,
  localISO,
  longDate,
  parseDate,
  relativeDay,
  shortDate,
} from "@/lib/dates";
import type { MenuDay } from "@/lib/services/ecoledirecte";

/* ── Weeks ────────────────────────────────────────────────────────────────── */

export interface MenuWeek {
  /** Monday as "2026-11-30", or "none" for menus whose date could not be read. */
  key: string;
  monday: Date | null;
  days: MenuDay[];
}

export interface WeekDay {
  key: string;
  date: Date;
  menu?: MenuDay;
}

/** The menus split into calendar weeks, oldest first; undated menus last. */
export function menuWeeks(menus: MenuDay[]): MenuWeek[] {
  const map = new Map<string, MenuWeek>();
  for (const day of menus) {
    const d = parseDate(day.date);
    const monday = isValidDate(d) ? getMonday(d) : null;
    const key = monday ? localISO(monday) : "none";
    const week = map.get(key) ?? { key, monday, days: [] };
    week.days.push(day);
    map.set(key, week);
  }
  return [...map.values()].sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : a.key.localeCompare(b.key)));
}

/** This week when it has menus, else the next one published, else the latest. */
export function defaultWeekKey(weeks: MenuWeek[], now: Date): string | null {
  if (weeks.length === 0) return null;
  const thisWeek = localISO(getMonday(now));
  if (weeks.some((w) => w.key === thisWeek)) return thisWeek;
  const dated = weeks.filter((w) => w.key !== "none");
  const upcoming = dated.find((w) => w.key > thisWeek);
  return (upcoming ?? dated[dated.length - 1] ?? weeks[0]).key;
}

/** Monday to Friday always, the weekend only when the canteen serves then. */
export function weekDays(week: MenuWeek): WeekDay[] {
  if (!week.monday) return [];
  const byKey = new Map<string, MenuDay>();
  for (const m of week.days) {
    const key = localISO(parseDate(m.date));
    const prev = byKey.get(key);
    byKey.set(key, prev ? { ...prev, courses: [...prev.courses, ...m.courses] } : m);
  }
  const out: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(week.monday, i);
    const key = localISO(date);
    const menu = byKey.get(key);
    if (i < 5 || menu) out.push({ key, date, menu });
  }
  return out;
}

/** "30 nov. – 4 déc." */
export function weekLabel(week: MenuWeek): string {
  const days = weekDays(week);
  if (days.length === 0) return "Dates non précisées";
  return `${shortDate(days[0].date)} – ${shortDate(days[days.length - 1].date)}`;
}

/** "STEAK HACHÉ" → "Steak haché"; text in mixed case is kept, only its first letter raised. */
function sentence(text: string): string {
  const t = text.trim();
  const shouting = t === t.toUpperCase() && t !== t.toLowerCase();
  if (shouting) return t.charAt(0) + t.slice(1).toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ── View ─────────────────────────────────────────────────────────────────── */

export interface MenuViewProps {
  /** The week on screen; null when nothing has been published. */
  week: MenuWeek | null;
  loading: boolean;
  error?: string | null;
  now: Date;
  /** All days side by side instead of a day picker. */
  wide: boolean;
  onRetry?: () => void;
}

export function MenuView({ week, loading, error, now, wide, onRetry }: MenuViewProps) {
  const days = week ? weekDays(week) : [];
  const withMenu = days.filter((d) => d.menu);
  const todayKey = localISO(now);
  const defaultDay =
    (withMenu.find((d) => d.key === todayKey) ?? withMenu.find((d) => d.key > todayKey) ?? withMenu[0])?.key ??
    days[0]?.key ??
    null;
  // The page keys this view by week, so a new week starts from its default day.
  const [picked, setPicked] = useState<string | null>(null);
  const activeKey = picked ?? defaultDay;
  const active = days.find((d) => d.key === activeKey) ?? null;

  if (error) {
    return (
      <Page>
        {/* Wrapped: the page's stagger would otherwise replace the alert's own entrance. */}
        <div>
          <Alert title="Menus indisponibles">
            <p>{error}</p>
            {onRetry && (
              <Button size="sm" className="mt-2" onClick={onRetry}>
                Réessayer
              </Button>
            )}
          </Alert>
        </div>
      </Page>
    );
  }

  if (loading) {
    return (
      <Page>
        {wide ? (
          <div className="grid grid-cols-5 items-start gap-3" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[280px]" />
            ))}
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-[640px] flex-col gap-3" aria-hidden="true">
            <div className="grid grid-cols-5 gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-[58px]" />
              ))}
            </div>
            <Skeleton className="h-[260px]" />
          </div>
        )}
      </Page>
    );
  }

  if (!week) {
    return (
      <Page>
        <Panel>
          <Empty icon="Cutlery" title="Aucun menu publié">
            La cantine n&apos;a pas encore publié de menu. Revenez un peu plus tard.
          </Empty>
        </Panel>
      </Page>
    );
  }

  // Menus whose date could not be read: listed as they come, under the raw date.
  if (!week.monday) {
    return (
      <Page>
        {week.days.map((day, i) => (
          <Panel key={i} title={day.date || "Date inconnue"} flush>
            <Courses menu={day} />
          </Panel>
        ))}
      </Page>
    );
  }

  if (wide) {
    return (
      <Page>
        <div
          className="sc-stagger grid items-start gap-3"
          style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {days.map((d) => (
            <DayCard key={d.key} day={d} now={now} />
          ))}
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-3">
        <div
          role="group"
          aria-label="Jour affiché"
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {days.map((d) => (
            <DayButton key={d.key} day={d} now={now} on={d.key === activeKey} onSelect={() => setPicked(d.key)} />
          ))}
        </div>

        {active && <DayPanel key={active.key} day={active} now={now} />}
      </div>
    </Page>
  );
}

/* ── Pieces ───────────────────────────────────────────────────────────────── */

function DayButton({ day, now, on, onSelect }: { day: WeekDay; now: Date; on: boolean; onSelect: () => void }) {
  const today = isSameDay(day.date, now);
  const label = `${longDate(day.date)}${today ? ", aujourd'hui" : ""}${day.menu ? "" : ", pas de menu"}`;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={!day.menu}
      onClick={onSelect}
      className={cx(
        "sc-press flex min-w-0 flex-col items-center gap-1 rounded-[8px] border py-2",
        "transition-[background-color,border-color,color,transform] duration-150",
        on
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-surface hover:bg-surface-2 disabled:bg-transparent",
        !day.menu && "opacity-45"
      )}
    >
      <span className={cx("text-[11px]", on ? "opacity-70" : "text-muted")}>{dayShort(day.date)}</span>
      <span className={cx("text-[15px] font-semibold leading-none tabular-nums", today && !on && "text-accent")}>
        {day.date.getDate()}
      </span>
      <span
        aria-hidden="true"
        className={cx("h-1 w-1 rounded-full", today ? (on ? "bg-background" : "bg-accent") : "bg-transparent")}
      />
    </button>
  );
}

function DayPanel({ day, now }: { day: WeekDay; now: Date }) {
  const rel = relativeDay(day.date, now);
  const near = rel === "Aujourd'hui" || rel === "Demain";
  return (
    <Panel
      title={<span className={cx(rel === "Aujourd'hui" && "text-accent")}>{near ? rel : longDate(day.date)}</span>}
      meta={near ? longDate(day.date) : undefined}
      flush
    >
      {day.menu ? (
        <Courses menu={day.menu} />
      ) : (
        <Empty icon="Cutlery" title="Pas de menu">
          Aucun repas n&apos;est prévu ce jour-là.
        </Empty>
      )}
    </Panel>
  );
}

function DayCard({ day, now }: { day: WeekDay; now: Date }) {
  const today = isSameDay(day.date, now);
  return (
    <section
      aria-label={`${longDate(day.date)}${today ? ", aujourd'hui" : ""}`}
      className={cx(
        "min-w-0 overflow-hidden rounded-[8px] border bg-surface shadow-(--shadow-sm)",
        today ? "border-[color-mix(in_oklch,var(--accent)_45%,var(--border))]" : "border-border"
      )}
    >
      <header
        className={cx(
          "flex h-10 items-center gap-2 border-b border-separator px-3.5",
          today && "bg-accent-soft"
        )}
      >
        {today && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
        <h2 className={cx("truncate text-[12.5px] font-semibold", today && "text-accent")}>{dayName(day.date)}</h2>
        <span className="ml-auto shrink-0 text-[12px] tabular-nums text-muted">{shortDate(day.date)}</span>
      </header>
      {day.menu ? (
        <Courses menu={day.menu} />
      ) : (
        <p className="px-3.5 py-8 text-center text-[12px] text-subtle">Pas de menu</p>
      )}
    </section>
  );
}

function Courses({ menu }: { menu: MenuDay }) {
  return (
    <div className="divide-y divide-separator">
      {menu.courses.map((course, i) => (
        <section
          key={i}
          className="sc-rise px-3.5 py-2.5"
          style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}
        >
          <h3 className="mb-1 text-[12px] font-medium text-muted">{sentence(course.label)}</h3>
          <ul className="flex flex-col gap-0.5">
            {course.dishes.map((dish, j) => (
              <li key={j} className="text-[13px] leading-snug">
                {sentence(dish)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
