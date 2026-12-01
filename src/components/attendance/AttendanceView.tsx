"use client";

import { Fragment, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import {
  Alert,
  Badge,
  Button,
  Collapse,
  Columns,
  CountUp,
  Empty,
  FilterChips,
  ListSkeleton,
  Meter,
  Page,
  Panel,
  Skeleton,
  Stat,
  StatStrip,
  cx,
  type ChipOption,
} from "@/components/kit";
import { dayShort, isSameDay, isValidDate, longDate, parseDate, shortDate } from "@/lib/dates";
import type { AttendanceEntry } from "@/lib/services/types";

type Kind = AttendanceEntry["type"];
export type AttendanceFilter = "all" | Kind | "unjustified";

export interface AttendanceViewProps {
  records: AttendanceEntry[];
  loading: boolean;
  error?: string | null;
  now: Date;
  onRetry?: () => void;
}

const KINDS: Kind[] = ["absence", "late", "departure", "punishment"];

const TYPES: Record<Kind, { label: string; plural: string; icon: IconName; feminine: boolean }> = {
  absence: { label: "Absence", plural: "Absences", icon: "Cross", feminine: true },
  late: { label: "Retard", plural: "Retards", icon: "Clock", feminine: false },
  departure: { label: "Départ anticipé", plural: "Départs anticipés", icon: "Logout", feminine: false },
  punishment: { label: "Punition", plural: "Punitions", icon: "Bell", feminine: true },
};

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Punishments are given, not excused: only the others can be justified. */
const canJustify = (r: AttendanceEntry) => r.type !== "punishment";

/** What the page header and the figures need, shared with the page. */
export function attendanceSummary(records: AttendanceEntry[]) {
  const justifiable = records.filter(canJustify);
  const justified = justifiable.filter((r) => r.justified).length;
  return {
    total: records.length,
    justifiable: justifiable.length,
    justified,
    unjustified: justifiable.length - justified,
  };
}

/* ── Formatting ───────────────────────────────────────────────────────────── */

const MONTH = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const monthLabel = (d: Date) => {
  if (!isValidDate(d)) return "";
  const text = MONTH.format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** "RETENUE" → "Retenue"; text already in mixed case only gets its first letter raised. */
function sentence(text: string): string {
  const t = text.trim();
  const shouting = t === t.toUpperCase() && t !== t.toLowerCase();
  if (shouting) return t.charAt(0) + t.slice(1).toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const BARE_TIME = /^\d{1,2}[:h]\d{2}$/;
const ANY_TIME = /(\d{1,2})[:h](\d{2})/g;
const times = (text: string) => [...text.matchAll(ANY_TIME)].map((m) => `${m[1].padStart(2, "0")}:${m[2]}`);

/**
 * Pronote sends "08:30" and "12:30"; École Directe sends a sentence such as
 * "le lundi 15 janvier 2024 de 08:00 à 12:00" in `startTime`. Both end up as
 * a short range for the row, and ED's sentence is kept for the detail.
 */
function timing(r: AttendanceEntry): { range: string; period?: string; multiDay: boolean } {
  const start = r.startTime?.trim() ?? "";
  const end = r.endTime?.trim() ?? "";
  if (!start) return { range: "", multiDay: false };
  if (BARE_TIME.test(start)) {
    const s = times(start)[0];
    const e = BARE_TIME.test(end) ? times(end)[0] : undefined;
    return { range: e && e !== s ? `${s}–${e}` : s, multiDay: false };
  }
  const found = times(start);
  const multiDay = /^du\s/i.test(start);
  const range = multiDay ? "" : found.length >= 2 ? `${found[0]}–${found[1]}` : (found[0] ?? "");
  return { range, period: sentence(start), multiDay };
}

function statusLabel(r: AttendanceEntry): string {
  const f = TYPES[r.type]?.feminine ?? false;
  return r.justified ? (f ? "Justifiée" : "Justifié") : f ? "Non justifiée" : "Non justifié";
}

/** Everything the row cannot show in one line, for the part that opens under it. */
function detailsOf(r: AttendanceEntry, t: ReturnType<typeof timing>): [string, string][] {
  const out: [string, string][] = [];
  const punishment = r.type === "punishment";
  if (t.period) out.push(["Période", t.period]);
  if (r.label && !punishment) out.push(["Durée", r.label]);
  if (r.subject) out.push(["Matière", r.subject]);
  if (r.reason && !(punishment && r.reason === r.label)) out.push(["Motif", r.reason]);
  if (r.givenBy) out.push([punishment ? "Donnée par" : "Saisie par", r.givenBy]);
  if (r.work) out.push(["Travail à faire", r.work]);
  if (r.comment) out.push(["Commentaire", r.comment]);
  return out;
}

/* ── Grouping ─────────────────────────────────────────────────────────────── */

interface MonthGroup {
  key: string;
  title: string;
  items: AttendanceEntry[];
}

const timeOf = (r: AttendanceEntry) => {
  const t = parseDate(r.date).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/** Newest first, one bucket per calendar month; undated entries last. */
function groupByMonth(items: AttendanceEntry[]): MonthGroup[] {
  const sorted = [...items].sort((a, b) => timeOf(b) - timeOf(a));
  const groups: MonthGroup[] = [];
  for (const r of sorted) {
    const d = parseDate(r.date);
    const key = isValidDate(d) ? `${d.getFullYear()}-${d.getMonth()}` : "none";
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, title: key === "none" ? "Sans date" : monthLabel(d), items: [] };
      groups.push(group);
    }
    group.items.push(r);
  }
  return groups;
}

const matches = (r: AttendanceEntry, filter: AttendanceFilter) =>
  filter === "all" ? true : filter === "unjustified" ? canJustify(r) && !r.justified : r.type === filter;

/* ── View ─────────────────────────────────────────────────────────────────── */

export function AttendanceView({ records, loading, error, now, onRetry }: AttendanceViewProps) {
  const [filter, setFilter] = useState<AttendanceFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  if (error) {
    return (
      <Page>
        {/* Wrapped: the page's stagger would otherwise replace the alert's own entrance. */}
        <div>
          <Alert title="Vie scolaire indisponible">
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

  const summary = attendanceSummary(records);
  const counts = Object.fromEntries(KINDS.map((k) => [k, records.filter((r) => r.type === k).length])) as Record<
    Kind,
    number
  >;
  const visible = records.filter((r) => matches(r, filter));
  const groups = groupByMonth(visible);

  const options: ChipOption<AttendanceFilter>[] = [
    { value: "all", label: "Tout", count: records.length },
    ...KINDS.filter((k) => counts[k] > 0).map((k) => ({ value: k, label: TYPES[k].plural, count: counts[k] })),
    ...(summary.unjustified > 0
      ? [{ value: "unjustified" as const, label: "Non justifiés", count: summary.unjustified }]
      : []),
  ];

  return (
    <Page>
      <Figures records={records} counts={counts} summary={summary} loading={loading} />

      <Columns
        sideWidth={320}
        main={
          <>
            {!loading && summary.unjustified > 0 && (
              <div>
                <Alert
                  tone="warning"
                  title={plural(summary.unjustified, "événement non justifié", "événements non justifiés")}
                >
                  Pensez à régulariser la situation auprès de la vie scolaire.
                  {filter !== "unjustified" && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilter("unjustified");
                        setOpenId(null);
                      }}
                      className="mt-1 flex items-center gap-1 text-[12px] font-medium text-accent transition-opacity hover:opacity-75"
                    >
                      Afficher uniquement ceux-ci
                      <Icon name="ChevronRight" size={12} />
                    </button>
                  )}
                </Alert>
              </div>
            )}

            {!loading && options.length > 2 && (
              <FilterChips
                label="Filtrer les événements"
                options={options}
                value={filter}
                allValue="all"
                onChange={(v) => {
                  setFilter(v);
                  setOpenId(null);
                }}
              />
            )}

            {/* overflow-clip, not hidden: hidden would make this box the sticky
                container and pin each month heading inside the list. */}
            <section className="overflow-clip rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)">
              <header className="flex h-10 items-center gap-2 border-b border-separator px-3.5">
                <h2 className="text-[12.5px] font-semibold">Historique</h2>
                {!loading && (
                  <span className="truncate text-[12px] tabular-nums text-muted">
                    {plural(visible.length, "événement", "événements")}
                  </span>
                )}
              </header>
              {loading ? (
                <ListSkeleton rows={6} />
              ) : records.length === 0 ? (
                <Empty icon="Check" title="Aucun événement">
                  Rien n&apos;a été signalé par la vie scolaire pour le moment.
                </Empty>
              ) : groups.length === 0 ? (
                <Empty
                  icon="Check"
                  title="Rien à afficher"
                  action={
                    <Button size="sm" onClick={() => setFilter("all")}>
                      Tout afficher
                    </Button>
                  }
                >
                  Aucun événement ne correspond à ce filtre.
                </Empty>
              ) : (
                groups.map((group) => (
                  <div key={group.key}>
                    <GroupHeader group={group} />
                    <ul className="divide-y divide-separator">
                      {group.items.map((r, i) => (
                        <li key={r.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                          <EventRow
                            record={r}
                            now={now}
                            open={openId === r.id}
                            onToggle={() => setOpenId(openId === r.id ? null : r.id)}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </section>
          </>
        }
        side={
          <>
            <Justification records={records} summary={summary} loading={loading} />
            {!loading && <ByMonth records={visible} />}
          </>
        }
      />
    </Page>
  );
}

/* ── Key figures ──────────────────────────────────────────────────────────── */

function Figures({
  records,
  counts,
  summary,
  loading,
}: {
  records: AttendanceEntry[];
  counts: Record<Kind, number>;
  summary: ReturnType<typeof attendanceSummary>;
  loading: boolean;
}) {
  const unjustifiedOf = (k: Kind) => records.filter((r) => r.type === k && !r.justified).length;
  const absencesLeft = unjustifiedOf("absence");
  const latesLeft = unjustifiedOf("late");
  const lastPunishment = records
    .filter((r) => r.type === "punishment")
    .map((r) => parseDate(r.date))
    .filter(isValidDate)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const value = (n: number) => (loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={n} />);

  return (
    <StatStrip>
      <Stat
        label="Absences"
        value={value(counts.absence)}
        hint={
          loading
            ? undefined
            : counts.absence === 0
              ? "Aucune absence"
              : absencesLeft
                ? `dont ${absencesLeft} non justifiée${absencesLeft > 1 ? "s" : ""}`
                : "toutes justifiées"
        }
      />
      <Stat
        label="Retards"
        value={value(counts.late)}
        hint={
          loading
            ? undefined
            : counts.late === 0
              ? "Aucun retard"
              : latesLeft
                ? `dont ${latesLeft} non justifié${latesLeft > 1 ? "s" : ""}`
                : "tous justifiés"
        }
      />
      <Stat
        label="Non justifiés"
        value={value(summary.unjustified)}
        color={loading ? undefined : summary.unjustified > 0 ? "var(--danger)" : "var(--success)"}
        hint={loading ? undefined : summary.unjustified > 0 ? "à régulariser" : "Tout est en ordre"}
      />
      <Stat
        label="Punitions"
        value={value(counts.punishment)}
        color={!loading && counts.punishment > 0 ? "var(--warning)" : undefined}
        hint={
          loading
            ? undefined
            : lastPunishment
              ? `dernière le ${shortDate(lastPunishment)}`
              : counts.punishment === 0
                ? "Aucune punition"
                : undefined
        }
      />
    </StatStrip>
  );
}

/* ── List ─────────────────────────────────────────────────────────────────── */

function GroupHeader({ group }: { group: MonthGroup }) {
  const left = group.items.filter((r) => canJustify(r) && !r.justified).length;
  return (
    <div className="sticky top-12 z-10 flex h-8 items-center gap-2 border-b border-separator bg-surface-2/95 px-3.5 backdrop-blur-sm">
      <span className="text-[12px] font-semibold text-muted">{group.title}</span>
      <span className="ml-auto flex items-center gap-1.5 text-[11.5px] tabular-nums text-subtle">
        {plural(group.items.length, "événement", "événements")}
        {left > 0 && <span className="text-danger">· {left} à justifier</span>}
      </span>
    </div>
  );
}

function DateBlock({ date, now }: { date: Date; now: Date }) {
  const valid = isValidDate(date);
  const today = valid && isSameDay(date, now);
  return (
    <span className="flex w-8 shrink-0 flex-col items-center leading-none">
      <span className={cx("text-[15px] font-semibold tabular-nums", today && "text-accent")}>
        {valid ? date.getDate() : "–"}
      </span>
      <span className="mt-1 text-[11px] text-subtle">{dayShort(date)}</span>
    </span>
  );
}

function EventRow({
  record: r,
  now,
  open,
  onToggle,
}: {
  record: AttendanceEntry;
  now: Date;
  open: boolean;
  onToggle: () => void;
}) {
  const cfg = TYPES[r.type] ?? TYPES.absence;
  const date = parseDate(r.date);
  const t = timing(r);
  const details = detailsOf(r, t);
  const expandable = details.length > 0;
  const punishment = r.type === "punishment";

  // A punishment's own name ("Retenue") says more than its type.
  const title = punishment && r.label ? sentence(r.label) : cfg.label;
  const motive = punishment && r.reason === r.label ? undefined : r.reason;
  const description = [t.range || (t.multiDay ? t.period : ""), r.subject, motive].filter(Boolean).join(" · ");

  const body = (
    <>
      <DateBlock date={date} now={now} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <Icon name={cfg.icon} size={13} className="text-subtle" />
          <span className="truncate text-[13px] font-medium">{title}</span>
          {!punishment && r.label && <span className="hidden truncate text-[12px] text-subtle sm:inline">· {r.label}</span>}
        </span>
        {description && <span className="mt-0.5 block truncate text-[12px] text-muted">{description}</span>}
      </span>
      {canJustify(r) ? (
        <Badge tone={r.justified ? "success" : "danger"}>{statusLabel(r)}</Badge>
      ) : (
        title !== cfg.label && <Badge tone="warning">{cfg.label}</Badge>
      )}
    </>
  );

  if (!expandable) {
    return (
      <div className="flex items-center gap-3 px-3.5 py-2.5">
        {body}
        {/* Keeps the badges in line with the rows that have a chevron. */}
        <span aria-hidden="true" className="w-[13px] shrink-0" />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cx(
          "flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-100",
          open ? "bg-accent-soft" : "hover:bg-surface-2"
        )}
      >
        {body}
        <Icon
          name="ChevronDown"
          size={13}
          className={cx("text-subtle transition-transform duration-200 ease-(--ease-out)", open && "rotate-180")}
        />
      </button>
      <Collapse open={open}>
        <div className="border-t border-separator bg-background/60 py-3 pl-[58px] pr-3.5">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[12.5px]">
            {isValidDate(date) && (
              <>
                <dt className="text-muted">Date</dt>
                <dd>
                  {longDate(date)} {date.getFullYear()}
                </dd>
              </>
            )}
            {details.map(([term, text]) => (
              <Fragment key={term}>
                <dt className="text-muted">{term}</dt>
                <dd className="whitespace-pre-wrap break-words">{text}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
      </Collapse>
    </>
  );
}

/* ── Side ─────────────────────────────────────────────────────────────────── */

function Justification({
  records,
  summary,
  loading,
}: {
  records: AttendanceEntry[];
  summary: ReturnType<typeof attendanceSummary>;
  loading: boolean;
}) {
  const ratio = summary.justifiable > 0 ? summary.justified / summary.justifiable : 1;
  const complete = summary.unjustified === 0;
  const kinds = KINDS.filter((k) => k !== "punishment" && records.some((r) => r.type === k));

  return (
    <Panel
      title="Justification"
      meta={loading || summary.justifiable === 0 ? undefined : `${summary.justified} sur ${summary.justifiable}`}
    >
      {loading ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-1 w-full" />
          <Skeleton className="h-3 w-3/5" />
        </div>
      ) : summary.justifiable === 0 ? (
        <p className="flex items-center gap-2 text-[12.5px] text-muted">
          <Icon name="Check" size={14} className="text-success" />
          Aucune absence ni aucun retard à justifier.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline gap-1">
            <span
              className="text-[22px] font-semibold leading-none tracking-[-0.02em]"
              style={{ color: complete ? "var(--success)" : "var(--warning)" }}
            >
              <CountUp value={Math.round(ratio * 100)} />
            </span>
            <span className="text-[12px] text-subtle">% justifiés</span>
          </div>
          <Meter
            key={`${summary.justified}/${summary.justifiable}`}
            value={ratio}
            color={complete ? "var(--success)" : "var(--warning)"}
            label="Taux de justification"
          />
          <ul className="flex flex-col gap-1.5 text-[12.5px]">
            {kinds.map((k) => {
              const all = records.filter((r) => r.type === k);
              const ok = all.filter((r) => r.justified).length;
              return (
                <li key={k} className="flex items-baseline justify-between gap-3">
                  <span className="text-muted">{TYPES[k].plural}</span>
                  <span className="tabular-nums">
                    {ok}
                    <span className="text-subtle"> / {all.length} justifié{TYPES[k].feminine ? "e" : ""}{ok > 1 ? "s" : ""}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function ByMonth({ records }: { records: AttendanceEntry[] }) {
  const groups = groupByMonth(records).filter((g) => g.key !== "none");
  if (groups.length < 2) return null;
  const max = Math.max(...groups.map((g) => g.items.length));

  return (
    <Panel title="Par mois" flush>
      <ul className="flex flex-col gap-2 px-3.5 py-3">
        {groups.map((g, i) => (
          <li
            key={g.key}
            className="sc-rise grid grid-cols-[88px_minmax(0,1fr)_24px] items-center gap-3 text-[12px]"
            style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}
          >
            <span className="truncate text-muted">{g.title}</span>
            <Meter value={g.items.length} max={max} label={`${g.title} : ${g.items.length}`} />
            <span className="text-right font-medium tabular-nums">{g.items.length}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
