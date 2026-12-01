"use client";

import { useEffect, useState } from "react";
import type { TimetableEntry } from "@/lib/services/types";
import { formatHM, isSameDay, minutesOfDay, parseDate } from "@/lib/dates";
import { cx } from "../kit";

export interface GridDay {
  key: string;
  date: Date;
  /** Column heading, e.g. "Aujourd'hui" or "Lun. 30". */
  label: React.ReactNode;
  entries: TimetableEntry[];
}

export interface CourseLook {
  color: string;
  /** Short name the user chose for this subject. */
  alias?: string;
  /** Background picture the user chose for this subject. */
  image?: string;
}

interface Placed {
  entry: TimetableEntry;
  start: Date;
  end: Date;
  lane: number;
  lanes: number;
}

/**
 * Courses that overlap share the column side by side. Each cluster of
 * overlapping courses gets as many lanes as it needs, and no more.
 */
function layout(entries: TimetableEntry[]): Placed[] {
  const items = entries
    .map((entry) => ({ entry, start: parseDate(entry.start), end: parseDate(entry.end) }))
    .filter((i) => !Number.isNaN(i.start.getTime()) && i.end > i.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());

  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = 0;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((p) => p.lane + 1));
    cluster.forEach((p) => (p.lanes = lanes));
    cluster = [];
  };

  for (const item of items) {
    if (cluster.length && item.start.getTime() >= clusterEnd) flush();
    const taken = new Set(cluster.filter((p) => p.end > item.start).map((p) => p.lane));
    let lane = 0;
    while (taken.has(lane)) lane++;
    const p: Placed = { ...item, lane, lanes: 1 };
    cluster.push(p);
    placed.push(p);
    clusterEnd = Math.max(clusterEnd, item.end.getTime());
  }
  flush();
  return placed;
}

/** Re-renders once a minute so the "now" line and "en cours" stay true. */
function useNow(enabled: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [enabled]);
  return now;
}

/**
 * Calendar-style day grid: hours down the left, one column per day, each
 * course placed at its real time and height. The same component draws the
 * home page's today/tomorrow view and the timetable's week.
 */
export function TimeGrid({
  days,
  lookFor,
  onSelect,
  selectedId,
  hourHeight = 44,
  minHour = 8,
  maxHour = 17,
  now: fixedNow,
}: {
  days: GridDay[];
  lookFor: (entry: TimetableEntry) => CourseLook;
  onSelect?: (entry: TimetableEntry) => void;
  selectedId?: string;
  hourHeight?: number;
  /** The grid always covers at least this range, and grows to fit courses. */
  minHour?: number;
  maxHour?: number;
  /** The page's clock, so the grid agrees with what the rest of the page says. */
  now?: Date;
}) {
  const showsToday = days.some((d) => isSameDay(d.date, fixedNow ?? new Date()));
  const liveNow = useNow(showsToday && !fixedNow);
  const now = fixedNow ?? liveNow;

  const all = days.flatMap((d) => d.entries);
  let from = minHour;
  let to = maxHour;
  for (const e of all) {
    const s = parseDate(e.start);
    const en = parseDate(e.end);
    if (!Number.isNaN(s.getTime())) from = Math.min(from, s.getHours());
    if (!Number.isNaN(en.getTime())) to = Math.max(to, en.getHours() + (en.getMinutes() > 0 ? 1 : 0));
  }
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const height = (to - from) * hourHeight;
  const y = (minutes: number) => ((minutes - from * 60) / 60) * hourHeight;

  const nowMin = minutesOfDay(now);
  const nowVisible = showsToday && nowMin >= from * 60 && nowMin <= to * 60;

  let blockIndex = 0;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-fit" style={{ minWidth: days.length > 2 ? days.length * 112 + 44 : undefined }}>
        {/* Day headings */}
        <div className="sticky top-0 z-20 flex border-b border-separator bg-surface">
          <div className="w-11 shrink-0" />
          {days.map((d) => {
            const today = isSameDay(d.date, now);
            return (
              <div
                key={d.key}
                className={cx(
                  "flex-1 border-l border-separator px-2 py-2 text-[12px] font-medium",
                  today ? "text-accent" : "text-muted"
                )}
              >
                {d.label}
              </div>
            );
          })}
        </div>

        <div className="relative flex" style={{ height }}>
          {/* Hour gutter */}
          <div className="relative w-11 shrink-0">
            {hours.map((h, i) =>
              i === 0 ? null : (
                <span
                  key={h}
                  className="absolute right-2 -translate-y-1/2 text-[10.5px] tabular-nums text-subtle"
                  style={{ top: i * hourHeight }}
                >
                  {String(h).padStart(2, "0")}:00
                </span>
              )
            )}
            {nowVisible && (
              <span
                className="absolute right-1 z-10 -translate-y-1/2 rounded-[3px] bg-danger px-1 text-[10px] font-semibold tabular-nums text-white"
                style={{ top: y(nowMin) }}
              >
                {formatHM(now)}
              </span>
            )}
          </div>

          {days.map((d) => {
            const today = isSameDay(d.date, now);
            const placed = layout(d.entries);
            return (
              <div
                key={d.key}
                className={cx("relative flex-1 border-l border-separator", today && "bg-accent-soft/40")}
                // Hour lines full, half-hours dotted: enough to read a time at a glance.
                style={{
                  backgroundImage: `linear-gradient(to bottom, var(--separator) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklch, var(--separator) 55%, transparent) 1px, transparent 1px)`,
                  backgroundSize: `100% ${hourHeight}px, 100% ${hourHeight / 2}px`,
                }}
              >
                {placed.map((p) => {
                  const look = lookFor(p.entry);
                  const top = y(minutesOfDay(p.start));
                  const h = Math.max(18, y(minutesOfDay(p.end)) - top - 2);
                  const cancelled = p.entry.status === "cancelled";
                  const modified = p.entry.status === "modified";
                  const current = today && p.start <= now && now < p.end && !cancelled;
                  const past = today && p.end <= now;
                  const tight = h < 40;
                  const name = look.alias || p.entry.subject;
                  const time = `${formatHM(p.start)}–${formatHM(p.end)}`;
                  // Capped so a full week still settles in about a fifth of a second.
                  const delay = Math.min(blockIndex++, 8) * 22;
                  const Tag = onSelect ? "button" : "div";

                  return (
                    <Tag
                      key={p.entry.id}
                      {...(onSelect && { type: "button" as const, onClick: () => onSelect(p.entry) })}
                      aria-label={`${name}, ${time}${p.entry.room ? `, salle ${p.entry.room}` : ""}${
                        cancelled ? ", annulé" : modified ? ", modifié" : ""
                      }`}
                      className={cx(
                        "sc-rise group absolute overflow-hidden rounded-[5px] text-left",
                        "transition-[box-shadow,transform,opacity] duration-150 ease-(--ease-out)",
                        onSelect && "hover:z-10 hover:-translate-y-px hover:shadow-(--shadow-md)",
                        current && "ring-[1.5px] ring-accent",
                        selectedId === p.entry.id && "ring-2 ring-foreground",
                        past && "opacity-60",
                        cancelled && "opacity-50"
                      )}
                      style={{
                        top,
                        height: h,
                        left: `calc(${(p.lane / p.lanes) * 100}% + 3px)`,
                        width: `calc(${100 / p.lanes}% - 6px)`,
                        background: cancelled
                          ? `repeating-linear-gradient(135deg, var(--surface-secondary) 0 6px, var(--surface) 6px 12px)`
                          : look.image
                            ? // The picture sits under a wash of the subject colour so text stays legible.
                              `linear-gradient(90deg, color-mix(in oklch, ${look.color} 88%, black), color-mix(in oklch, ${look.color} 45%, transparent)), center / cover no-repeat url(${JSON.stringify(look.image)})`
                            : `color-mix(in oklch, ${look.color} 16%, var(--surface))`,
                        color: look.image && !cancelled ? "white" : undefined,
                        borderLeft: `3px solid ${look.color}`,
                        animationDelay: `${delay}ms`,
                      }}
                    >
                      <span className={cx("flex h-full flex-col px-1.5", tight ? "justify-center" : "py-1")}>
                        <span
                          className={cx(
                            "truncate text-[11.5px] font-semibold leading-tight",
                            cancelled && "line-through"
                          )}
                        >
                          {name}
                        </span>
                        {!tight && (
                          <span className={cx("truncate text-[10.5px] leading-tight", look.image ? "opacity-85" : "text-muted")}>
                            {time}
                            {p.entry.room && ` · ${p.entry.room}`}
                          </span>
                        )}
                        {!tight && h >= 60 && p.entry.teacher && (
                          <span className={cx("truncate text-[10.5px] leading-tight", look.image ? "opacity-75" : "text-subtle")}>
                            {p.entry.teacher}
                          </span>
                        )}
                        {(cancelled || modified) && h >= 52 && (
                          <span
                            className={cx(
                              "mt-auto mb-0.5 w-fit rounded-[3px] px-1 text-[9.5px] font-semibold",
                              cancelled ? "bg-danger/15 text-danger" : "bg-warning/20 text-warning"
                            )}
                          >
                            {cancelled ? "Annulé" : "Modifié"}
                          </span>
                        )}
                      </span>
                    </Tag>
                  );
                })}

                {today && nowVisible && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                    style={{ top: y(nowMin) }}
                  >
                    <span className="sc-now -ml-[3px] h-1.5 w-1.5 rounded-full bg-danger" />
                    <span className="h-px flex-1 bg-danger" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
