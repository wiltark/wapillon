"use client";

import { useState } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import Icon, { type IconName } from "@/components/Icon";
import {
  Badge,
  CountUp,
  Empty,
  List,
  Panel,
  Row,
  Segmented,
  Skeleton,
  Stat,
  cx,
} from "@/components/kit";
import { TimeGrid, type GridDay } from "@/components/schedule/TimeGrid";
import type { CourseLook } from "@/components/schedule/TimeGrid";
import type { SchoolPage } from "@/lib/services/ecoledirecte";
import {
  computeGeneralAverage,
  getSubjectColor,
  type Grade,
  type HomeworkEntry,
  type NewsEntry,
  type TimelineEvent,
  type TimetableEntry,
} from "@/lib/services/types";
import {
  addDays,
  dayName,
  formatHM,
  inMinutes,
  isSameDay,
  localISO,
  longDate,
  minutesOfDay,
  parseDate,
  relativeDay,
  shortDate,
  startOfDay,
} from "@/lib/dates";

export interface Loadable<T> {
  data: T;
  loading: boolean;
  error?: string | null;
}

export interface HomeData {
  firstName: string;
  className?: string;
  schoolName?: string;
  schoolLogo?: string;
  now: Date;
  grades: Loadable<Grade[]>;
  timetable: Loadable<TimetableEntry[]>;
  homework: Loadable<HomeworkEntry[]>;
  timeline: Loadable<TimelineEvent[]>;
  notices: Loadable<SchoolPage[]>;
  news: Loadable<NewsEntry[]>;
  lookFor: (entry: Pick<TimetableEntry, "subject" | "color">) => CourseLook;
  onToggleHomework?: (id: string, done: boolean) => void;
}

/** 0–20 scale colour: the usual French bands. */
export function scoreColor(out20: number): string {
  if (out20 < 8) return "var(--danger)";
  if (out20 < 12) return "var(--warning)";
  return "var(--success)";
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const byDay = (entries: TimetableEntry[], day: Date) =>
  entries.filter((e) => isSameDay(parseDate(e.start), day));

export function HomeView(d: HomeData) {
  const today = startOfDay(d.now);
  const entries = d.timetable.data;
  const todays = byDay(entries, today).sort((a, b) => a.start.localeCompare(b.start));

  // "Demain" is the next day that actually has classes, within the week.
  let next = addDays(today, 1);
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    if (byDay(entries, day).length) {
      next = day;
      break;
    }
  }

  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-4 p-4 sm:p-5">
      <SchoolBanner {...d} />

      <div className="sc-stagger flex flex-col gap-4">
        <Stats {...d} todays={todays} />

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="sc-stagger flex min-w-0 flex-col gap-4">
            <Schedule {...d} today={today} next={next} />
            <div className="grid items-start gap-4 md:grid-cols-2">
              <HomeworkPanel {...d} />
              <GradesPanel {...d} />
            </div>
          </div>
          <div className="sc-stagger flex min-w-0 flex-col gap-4">
            <WhatsNew {...d} />
            <Informations {...d} />
          </div>
        </div>
      </div>
    </main>
  );
}

/* ── School identity ──────────────────────────────────────────────────────── */

function SchoolBanner({ firstName, className, schoolName, schoolLogo, now }: HomeData) {
  const [logoFailed, setLogoFailed] = useState(false);
  const initials = (schoolName || "Scoly")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="sc-rise flex items-center gap-3.5">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-white shadow-(--shadow-sm)">
        {schoolLogo && !logoFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={schoolLogo}
            alt=""
            className="h-full w-full object-contain p-1"
            onError={() => setLogoFailed(true)}
          />
        ) : (
          <span className="text-[14px] font-semibold text-[#3b55e6]">{initials || "S"}</span>
        )}
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-[17px] font-semibold tracking-[-0.015em]">Bonjour, {firstName}</h2>
        <p className="truncate text-[12.5px] text-muted">
          {[schoolName, className, longDate(now)].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
  );
}

/* ── Key figures ──────────────────────────────────────────────────────────── */

function Stats({
  grades,
  homework,
  timeline,
  timetable,
  todays,
  now,
  lookFor,
}: HomeData & { todays: TimetableEntry[] }) {
  const average = computeGeneralAverage(grades.data);
  const pending = homework.data.filter((h) => !h.done);
  const tomorrow = addDays(startOfDay(now), 1);
  const dueTomorrow = pending.filter((h) => isSameDay(parseDate(h.dueDate), tomorrow)).length;

  const nowMin = minutesOfDay(now);
  const current = todays.find(
    (c) => c.status !== "cancelled" && parseDate(c.start) <= now && now < parseDate(c.end)
  );
  const upcoming = todays.find((c) => c.status !== "cancelled" && parseDate(c.start) > now);

  const weekAgo = addDays(now, -7);
  const recent = timeline.data.length
    ? timeline.data.filter((e) => parseDate(e.date) >= weekAgo).length
    : grades.data.filter((g) => parseDate(g.date) >= weekAgo).length;

  const cells: React.ReactNode[] = [
    <Stat
      key="avg"
      label="Moyenne générale"
      value={grades.loading ? <Skeleton className="h-5 w-16" /> : grades.data.length ? <CountUp value={average} decimals={2} /> : "—"}
      unit={grades.data.length ? "/20" : undefined}
      color={grades.data.length ? scoreColor(average) : undefined}
      hint={grades.data.length ? `${grades.data.length} notes` : "Pas encore de note"}
    />,
    <Stat
      key="next"
      label={current ? "En cours jusqu'à" : "Prochain cours"}
      value={
        timetable.loading ? (
          <Skeleton className="h-5 w-16" />
        ) : current ? (
          formatHM(parseDate(current.end))
        ) : upcoming ? (
          formatHM(parseDate(upcoming.start))
        ) : (
          "—"
        )
      }
      color={current || upcoming ? "var(--accent)" : undefined}
      hint={
        current ? (
          <SubjectHint name={lookFor(current).alias || current.subject} color={lookFor(current).color} />
        ) : upcoming ? (
          <SubjectHint
            name={lookFor(upcoming).alias || upcoming.subject}
            color={lookFor(upcoming).color}
            suffix={inMinutes(minutesOfDay(parseDate(upcoming.start)) - nowMin)}
          />
        ) : (
          "Plus de cours aujourd'hui"
        )
      }
    />,
    <Stat
      key="hw"
      label="Devoirs à faire"
      value={homework.loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={pending.length} />}
      color={pending.length ? undefined : "var(--success)"}
      hint={dueTomorrow ? `dont ${dueTomorrow} pour demain` : pending.length ? "rien pour demain" : "Tout est fait"}
    />,
    <Stat
      key="new"
      label="Nouveautés"
      value={timeline.loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={recent} />}
      hint="ces 7 derniers jours"
    />,
  ];

  return (
    <section className="grid grid-cols-2 overflow-hidden rounded-[8px] border border-border bg-surface shadow-(--shadow-sm) lg:grid-cols-4">
      {cells.map((cell, i) => (
        <div
          key={i}
          className={cx(
            "px-4 py-3.5",
            i % 2 === 1 && "border-l border-separator",
            i >= 2 && "border-t border-separator lg:border-t-0",
            i === 2 && "lg:border-l"
          )}
        >
          {cell}
        </div>
      ))}
    </section>
  );
}

function SubjectHint({ name, color, suffix }: { name: string; color: string; suffix?: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
      <span className="truncate">{name}</span>
      {suffix && <span className="shrink-0">· {suffix}</span>}
    </span>
  );
}

/* ── Today / next day ─────────────────────────────────────────────────────── */

function Schedule({
  timetable,
  lookFor,
  today,
  next,
  now,
}: HomeData & { today: Date; next: Date }) {
  const wide = useMediaQuery("(min-width: 640px)", true);
  const [pick, setPick] = useState<"today" | "next">("today");
  const nextLabel = relativeDay(next, today);

  const days: GridDay[] = [
    { key: localISO(today), date: today, label: `Aujourd'hui · ${dayName(today)}`, entries: byDay(timetable.data, today) },
    { key: localISO(next), date: next, label: `${nextLabel}${nextLabel === "Demain" ? ` · ${dayName(next)}` : ""}`, entries: byDay(timetable.data, next) },
  ];
  const shown = wide ? days : [days[pick === "today" ? 0 : 1]];
  const empty = shown.every((day) => day.entries.length === 0);

  return (
    <Panel
      title="Emploi du temps"
      href="/timetable"
      hrefLabel="Semaine"
      flush
      actions={
        !wide && (
          <Segmented
            size="sm"
            label="Jour affiché"
            value={pick}
            onChange={setPick}
            options={[
              { value: "today", label: "Aujourd'hui" },
              { value: "next", label: nextLabel },
            ]}
          />
        )
      }
    >
      {timetable.loading ? (
        <div className="flex flex-col gap-2 p-3.5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : timetable.error ? (
        <Empty icon="Calendar" title="Emploi du temps indisponible">{timetable.error}</Empty>
      ) : empty && !wide ? (
        <Empty icon="Calendar" title="Pas de cours">Profitez-en.</Empty>
      ) : (
        <TimeGrid days={shown} lookFor={lookFor} hourHeight={40} now={now} />
      )}
    </Panel>
  );
}

/* ── Homework ─────────────────────────────────────────────────────────────── */

function HomeworkPanel({ homework, now, onToggleHomework }: HomeData) {
  const today = startOfDay(now);
  const pending = homework.data
    .filter((h) => !h.done && parseDate(h.dueDate) >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <Panel title="Devoirs" meta={homework.loading ? undefined : `${pending.length} à faire`} href="/homework" flush>
      {homework.loading ? (
        <RowsSkeleton />
      ) : pending.length === 0 ? (
        <Empty icon="Check" title="Rien à faire">Tous les devoirs sont faits.</Empty>
      ) : (
        <List>
          {pending.slice(0, 5).map((hw) => {
            const due = parseDate(hw.dueDate);
            const label = relativeDay(due, now);
            const soon = label === "Aujourd'hui" || label === "Demain";
            return (
              <HomeworkRow
                key={hw.id}
                hw={hw}
                label={label}
                soon={soon}
                onToggle={onToggleHomework}
              />
            );
          })}
        </List>
      )}
    </Panel>
  );
}

function HomeworkRow({
  hw,
  label,
  soon,
  onToggle,
}: {
  hw: HomeworkEntry;
  label: string;
  soon: boolean;
  onToggle?: (id: string, done: boolean) => void;
}) {
  const [done, setDone] = useState(hw.done);
  const color = getSubjectColor(hw.subject);
  return (
    <div className={cx("flex items-center gap-2.5 px-3.5 py-2 transition-opacity duration-300", done && "opacity-50")}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`Marquer « ${hw.title || hw.subject} » comme ${done ? "à faire" : "fait"}`}
        onClick={() => {
          setDone(!done);
          onToggle?.(hw.id, !done);
        }}
        className={cx(
          "sc-press flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-[background-color,border-color,transform] duration-150",
          done ? "border-success bg-success text-white" : "border-[color-mix(in_oklch,var(--border),var(--foreground)_22%)] hover:border-success"
        )}
      >
        {done && <Icon name="Check" size={11} className="sc-pop" />}
      </button>
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate text-[13px] font-medium", done && "line-through")}>
          {hw.title || hw.description || "Travail à faire"}
        </span>
        <span className="flex items-center gap-1.5 text-[12px] text-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
          <span className="truncate">{hw.subject}</span>
        </span>
      </span>
      <Badge tone={soon ? "warning" : "neutral"}>{label}</Badge>
    </div>
  );
}

/* ── Grades ───────────────────────────────────────────────────────────────── */

function GradesPanel({ grades, now }: HomeData) {
  const recent = [...grades.data].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const weekAgo = addDays(now, -7);
  return (
    <Panel title="Dernières notes" href="/grades" flush>
      {grades.loading ? (
        <RowsSkeleton />
      ) : recent.length === 0 ? (
        <Empty icon="Grades" title="Aucune note">Elles apparaîtront ici dès leur publication.</Empty>
      ) : (
        <List>
          {recent.map((g) => {
            const out20 = (g.value / g.outOf) * 20;
            const fresh = parseDate(g.date) >= weekAgo;
            return (
              <Row
                key={g.id}
                accent={getSubjectColor(g.subject)}
                title={g.title || g.subject}
                description={`${g.subject} · ${shortDate(parseDate(g.date))}`}
                trailing={
                  <span className="flex shrink-0 items-center gap-2">
                    {fresh && <span className="sc-pop h-1.5 w-1.5 rounded-full bg-accent" title="Nouvelle note" />}
                    <span className="text-right tabular-nums">
                      <span className="text-[14px] font-semibold" style={{ color: scoreColor(out20) }}>
                        {String(g.value).replace(".", ",")}
                      </span>
                      <span className="text-[11px] text-subtle">/{g.outOf}</span>
                    </span>
                  </span>
                }
              />
            );
          })}
        </List>
      )}
    </Panel>
  );
}

/* ── "Quoi de neuf" ───────────────────────────────────────────────────────── */

const KIND: Record<TimelineEvent["kind"], { icon: IconName; color: string }> = {
  grade: { icon: "Grades", color: "var(--accent)" },
  absence: { icon: "Clock", color: "var(--danger)" },
  document: { icon: "Document", color: "var(--muted)" },
  message: { icon: "Envelope", color: "var(--muted)" },
  schoollife: { icon: "Shield", color: "var(--warning)" },
  other: { icon: "Bell", color: "var(--muted)" },
};

function WhatsNew({ timeline, now }: HomeData) {
  const [all, setAll] = useState(false);
  const events = timeline.data;
  const shown = all ? events : events.slice(0, 6);

  return (
    <Panel title="Quoi de neuf" meta={events.length ? `${events.length}` : undefined} flush>
      {timeline.loading ? (
        <RowsSkeleton rows={4} />
      ) : events.length === 0 ? (
        <Empty icon="Bell" title="Rien de nouveau">Les nouvelles notes, absences et messages s&apos;afficheront ici.</Empty>
      ) : (
        <>
          <ol className="relative px-3.5 py-2">
            {/* The thread joining the events, behind the icons. */}
            <span aria-hidden="true" className="absolute bottom-5 left-[27px] top-5 w-px bg-separator" />
            {shown.map((e, i) => {
              const kind = KIND[e.kind];
              return (
                <li
                  key={e.id}
                  className="sc-rise relative flex gap-3 py-2"
                  style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
                >
                  <span
                    className="relative z-10 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-border bg-surface"
                    style={{ color: kind.color }}
                  >
                    <Icon name={kind.icon} size={13} />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[12.5px] font-semibold">{e.title}</p>
                      <time className="shrink-0 text-[11px] tabular-nums text-subtle" dateTime={e.date}>
                        {relativeDay(parseDate(e.date), now)}
                      </time>
                    </div>
                    {e.subtitle && <p className="truncate text-[12px] font-medium text-muted">{e.subtitle}</p>}
                    {e.detail && <p className="line-clamp-2 text-[12px] text-muted">{e.detail}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {events.length > 6 && (
            <button
              type="button"
              onClick={() => setAll(!all)}
              className="flex w-full items-center justify-center gap-1 border-t border-separator py-2 text-[12px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
            >
              {all
                ? "Afficher moins"
                : events.length - 6 === 1
                  ? "Afficher 1 autre"
                  : `Afficher les ${events.length - 6} autres`}
              <Icon
                name="ChevronDown"
                size={12}
                className={cx("transition-transform duration-200", all && "rotate-180")}
              />
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

/* ── School notices ───────────────────────────────────────────────────────── */

function Informations({ notices, news }: HomeData) {
  const items = [
    ...notices.data
      .filter((p) => p.kind === "notice" && p.bodyHtml)
      .map((p) => ({ id: p.id, html: p.bodyHtml!, author: p.author, date: p.date })),
    // Plain-text sources are escaped, never injected as markup.
    ...news.data.map((n) => ({
      id: `news-${n.id}`,
      html: n.contentHtml ?? escapeHtml(n.content).replace(/\n/g, "<br>"),
      author: n.author,
      date: n.date,
      title: n.title,
    })),
  ];
  const loading = notices.loading || news.loading;

  return (
    <Panel title="Informations" meta={items.length ? `${items.length}` : undefined} href="/school" hrefLabel="Établissement" flush>
      {loading ? (
        <div className="flex flex-col gap-2 p-3.5">
          <Skeleton className="h-40" />
        </div>
      ) : items.length === 0 ? (
        <Empty icon="Newspaper" title="Aucune information">L&apos;établissement n&apos;a rien publié pour le moment.</Empty>
      ) : (
        <List>
          {items.slice(0, 4).map((item) => (
            <Notice key={item.id} {...item} />
          ))}
        </List>
      )}
    </Panel>
  );
}

function Notice({ html, author, date, title }: { html: string; author?: string; date?: string; title?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="px-3.5 py-3">
      <header className="mb-2 flex items-baseline justify-between gap-2 text-[11.5px] text-muted">
        <span className="truncate font-medium">{title || author || "Établissement"}</span>
        {date && <time className="shrink-0 tabular-nums text-subtle">{shortDate(parseDate(date))}</time>}
      </header>
      <div className="relative">
        <div
          className={cx(
            "wap-mail overflow-hidden text-[12.5px] transition-[max-height] duration-300 ease-(--ease-out) [&_img]:mx-auto [&_img]:rounded-[6px]",
            open ? "max-h-[2000px]" : "max-h-[260px]"
          )}
          // Sanitized server-side (scripts, handlers and javascript: URLs removed).
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {!open && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-surface to-transparent" />
        )}
      </div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="mt-1.5 flex items-center gap-1 text-[12px] font-medium text-accent transition-opacity hover:opacity-75"
      >
        {open ? "Réduire" : "Lire la suite"}
        <Icon name="ChevronDown" size={12} className={cx("transition-transform duration-200", open && "rotate-180")} />
      </button>
    </article>
  );
}

/* ── Shared ───────────────────────────────────────────────────────────────── */

function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col divide-y divide-separator">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-2.5">
          <Skeleton className="h-4 w-4" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-3/5" />
            <Skeleton className="h-2.5 w-2/5" />
          </div>
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  );
}
