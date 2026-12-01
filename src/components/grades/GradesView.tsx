"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import {
  Badge,
  Collapse,
  Columns,
  CountUp,
  Empty,
  FilterChips,
  ListSkeleton,
  Meter,
  Page,
  Panel,
  Segmented,
  Skeleton,
  Stat,
  StatStrip,
  cx,
  formatNumber,
  scoreColor,
} from "@/components/kit";
import { addDays, isValidDate, parseDate, shortDate } from "@/lib/dates";
import {
  computeGeneralAverage,
  computeSubjectAverages,
  getSubjectColor,
  type Grade,
} from "@/lib/services/types";

export type SortMode = "recent" | "value";

export interface GradesViewProps {
  grades: Grade[];
  loading: boolean;
  error?: string | null;
  now: Date;
  /** Period code to show, or "all" for the whole year. */
  period: string;
  sort: SortMode;
  onSort: (s: SortMode) => void;
}

const out20 = (g: Grade) => (g.value / g.outOf) * 20;

/** Mean of the class averages the school sends with each grade of a subject. */
function classAverageOf(grades: Grade[]): number | null {
  const values = grades.filter((g) => g.classAverage != null && g.significant !== false).map((g) => (g.classAverage! / g.outOf) * 20);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function GradesView({ grades: all, loading, error, now, period, sort, onSort }: GradesViewProps) {
  const [subject, setSubject] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const grades = period === "all" ? all : all.filter((g) => g.period === period);
  const average = computeGeneralAverage(grades);
  const counted = grades.filter((g) => g.significant !== false);
  const subjects = computeSubjectAverages(grades).sort((a, b) => b.average - a.average);
  const classAvg = classAverageOf(grades);
  const best = subjects[0];
  const weekAgo = addDays(now, -7);
  const thisWeek = grades.filter((g) => parseDate(g.date) >= weekAgo).length;

  const inSubject = subject === "all" ? grades : grades.filter((g) => g.subject === subject);
  const list = [...inSubject].sort((a, b) =>
    sort === "value" ? out20(b) - out20(a) : b.date.localeCompare(a.date)
  );

  return (
    <Page>
      <StatStrip>
        {[
          <Stat
            key="avg"
            label="Moyenne générale"
            value={loading ? <Skeleton className="h-5 w-16" /> : counted.length ? <CountUp value={average} decimals={2} /> : "—"}
            unit={counted.length ? "/20" : undefined}
            color={counted.length ? scoreColor(average) : undefined}
            hint={counted.length ? `${counted.length} note${counted.length > 1 ? "s" : ""} comptée${counted.length > 1 ? "s" : ""}` : "Pas encore de note"}
          />,
          <Stat
            key="class"
            label="Moyenne de la classe"
            value={loading ? <Skeleton className="h-5 w-16" /> : classAvg != null ? <CountUp value={classAvg} decimals={2} /> : "—"}
            unit={classAvg != null ? "/20" : undefined}
            hint={
              classAvg != null && counted.length ? (
                <Delta value={average - classAvg} suffix="par rapport à la classe" />
              ) : (
                "Non communiquée"
              )
            }
          />,
          <Stat
            key="best"
            label="Meilleure matière"
            value={loading ? <Skeleton className="h-5 w-16" /> : best ? formatNumber(best.average, 1) : "—"}
            color={best ? scoreColor(best.average) : undefined}
            hint={best ? best.subject : undefined}
          />,
          <Stat
            key="count"
            label="Évaluations"
            value={loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={grades.length} />}
            hint={thisWeek ? `dont ${thisWeek} cette semaine` : "aucune cette semaine"}
          />,
        ]}
      </StatStrip>

      <Columns
        sideWidth={360}
        main={
          <>
            <Evolution grades={grades} average={average} loading={loading} />
            <Panel
              title={subject === "all" ? "Toutes les notes" : subject}
              meta={loading ? undefined : `${list.length}`}
              flush
              actions={
                <Segmented
                  size="sm"
                  label="Trier les notes"
                  value={sort}
                  onChange={onSort}
                  options={[
                    { value: "recent", label: "Récentes" },
                    { value: "value", label: "Par note" },
                  ]}
                />
              }
            >
              {subjects.length > 1 && (
                <div className="border-b border-separator px-3.5 py-2.5">
                  <FilterChips
                    label="Filtrer par matière"
                    value={subject}
                    onChange={(v) => {
                      setSubject(v);
                      setOpenId(null);
                    }}
                    allValue="all"
                    options={[
                      { value: "all", label: "Toutes", count: grades.length },
                      ...subjects.map((s) => ({
                        value: s.subject,
                        label: s.subject,
                        color: getSubjectColor(s.subject),
                        count: s.gradeCount,
                      })),
                    ]}
                  />
                </div>
              )}
              {loading ? (
                <ListSkeleton rows={6} leading={false} />
              ) : error ? (
                <Empty icon="Grades" title="Notes indisponibles">{error}</Empty>
              ) : list.length === 0 ? (
                <Empty icon="Grades" title="Aucune note">Elles apparaîtront ici dès leur publication.</Empty>
              ) : (
                <ul className="divide-y divide-separator">
                  {list.map((g, i) => (
                    <li key={g.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                      <GradeRow
                        grade={g}
                        fresh={parseDate(g.date) >= weekAgo}
                        open={openId === g.id}
                        onToggle={() => setOpenId(openId === g.id ? null : g.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        }
        side={
          <Panel title="Moyennes par matière" meta={loading ? undefined : `${subjects.length}`} flush>
            {loading ? (
              <ListSkeleton rows={7} leading={false} />
            ) : subjects.length === 0 ? (
              <Empty icon="Grades" title="Pas encore de moyenne" />
            ) : (
              <ul className="divide-y divide-separator">
                {subjects.map((s, i) => {
                  const color = getSubjectColor(s.subject);
                  const cls = classAverageOf(grades.filter((g) => g.subject === s.subject));
                  const on = subject === s.subject;
                  return (
                    <li key={s.subject} className="sc-rise" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setSubject(on ? "all" : s.subject);
                          setOpenId(null);
                        }}
                        className={cx(
                          "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-100",
                          on ? "bg-accent-soft" : "hover:bg-surface-2"
                        )}
                      >
                        <span className="w-[3px] self-stretch rounded-full" style={{ background: color }} />
                        <span className="min-w-0 flex-1">
                          <span className="mb-1.5 flex items-baseline justify-between gap-2">
                            <span className="truncate text-[12.5px] font-medium">{s.subject}</span>
                            <span className="shrink-0 text-[14px] font-semibold tabular-nums" style={{ color: scoreColor(s.average) }}>
                              {formatNumber(s.average, 2)}
                            </span>
                          </span>
                          <Meter value={s.average} max={20} color={color} label={`${s.subject} : ${formatNumber(s.average, 2)} sur 20`} />
                          <span className="mt-1 flex items-center justify-between gap-2 text-[11.5px] text-subtle">
                            <span>
                              {s.gradeCount} note{s.gradeCount > 1 ? "s" : ""}
                            </span>
                            {cls != null && (
                              <span className="flex items-center gap-1.5">
                                classe {formatNumber(cls, 1)}
                                <Delta value={s.average - cls} compact />
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        }
      />
    </Page>
  );
}

/* ── Evolution ────────────────────────────────────────────────────────────── */

/** Bars for the most recent grades, oldest on the left, with the average as a line. */
function Evolution({ grades, average, loading }: { grades: Grade[]; average: number; loading: boolean }) {
  const series = grades
    .filter((g) => g.significant !== false && g.outOf > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-28);
  const H = 120;

  return (
    <Panel title="Évolution" meta={series.length ? `${series.length} dernières notes` : undefined}>
      {loading ? (
        <Skeleton className="h-[120px]" />
      ) : series.length < 2 ? (
        <p className="py-6 text-center text-[12.5px] text-muted">Pas encore assez de notes pour tracer une évolution.</p>
      ) : (
        <div className="flex gap-2">
          <div className="flex flex-col justify-between py-px text-right text-[10.5px] tabular-nums text-subtle" style={{ height: H }}>
            <span>20</span>
            <span>10</span>
            <span>0</span>
          </div>
          <div className="relative flex-1" style={{ height: H }}>
            {/* Guides at 0, 10 and 20. */}
            {[0, 0.5, 1].map((f) => (
              <span key={f} className="absolute inset-x-0 h-px bg-separator" style={{ top: `${f * 100}%` }} />
            ))}
            {/* Average line. */}
            <span
              className="sc-fade-in absolute inset-x-0 z-10 border-t border-dashed [animation-delay:300ms]"
              style={{ top: `${(1 - average / 20) * 100}%`, borderColor: scoreColor(average) }}
              title={`Moyenne ${formatNumber(average, 2)}`}
            />
            <div className="absolute inset-0 flex items-end gap-[3px]">
              {series.map((g, i) => {
                const v = out20(g);
                return (
                  <span
                    key={g.id}
                    className="sc-grow-y min-w-[4px] flex-1 rounded-t-[3px] opacity-85 transition-opacity hover:opacity-100"
                    style={{
                      height: `${Math.max(3, (v / 20) * 100)}%`,
                      background: scoreColor(v),
                      animationDelay: `${Math.min(i, 20) * 18}ms`,
                    }}
                    title={`${g.subject} · ${g.title} · ${formatNumber(g.value)}/${formatNumber(g.outOf)} · ${shortDate(parseDate(g.date))}`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ── One grade ────────────────────────────────────────────────────────────── */

function GradeRow({
  grade: g,
  fresh,
  open,
  onToggle,
}: {
  grade: Grade;
  fresh: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const v = out20(g);
  const color = getSubjectColor(g.subject);
  const date = parseDate(g.date);
  const muted = g.significant === false;
  const classOut20 = g.classAverage != null ? (g.classAverage / g.outOf) * 20 : null;

  return (
    <div className={cx(open && "bg-surface-2/50")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="group flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-100 hover:bg-surface-2"
      >
        <span className="w-[3px] self-stretch rounded-full" style={{ background: color }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium">{g.title}</span>
            {fresh && <span className="sc-pop h-1.5 w-1.5 shrink-0 rounded-full bg-accent" title="Nouvelle note" />}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-muted">
            <span className="truncate">{g.subject}</span>
            {isValidDate(date) && <span className="shrink-0 text-subtle">· {shortDate(date)}</span>}
          </span>
        </span>
        {g.coefficient !== 1 && <Badge>×{formatNumber(g.coefficient)}</Badge>}
        {muted && <Badge>Non comptée</Badge>}
        {classOut20 != null && (
          <span className="hidden w-16 shrink-0 text-right sm:block">
            <Delta value={v - classOut20} compact />
          </span>
        )}
        <span className={cx("w-16 shrink-0 text-right tabular-nums", muted && "opacity-60")}>
          <span className="text-[15px] font-semibold" style={{ color: scoreColor(v) }}>
            {formatNumber(g.value)}
          </span>
          <span className="text-[11.5px] text-subtle">/{formatNumber(g.outOf)}</span>
        </span>
        <Icon
          name="ChevronDown"
          size={13}
          className={cx("shrink-0 text-subtle transition-transform duration-200 ease-(--ease-out)", open && "rotate-180")}
        />
      </button>

      <Collapse open={open}>
        <div className="flex flex-col gap-3 px-3.5 pb-3.5 pl-[26px] pt-1">
          {g.classMin != null && g.classMax != null ? (
            <Distribution grade={g} />
          ) : (
            <p className="text-[12px] text-muted">La classe n&apos;a pas de statistiques pour cette évaluation.</p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
            {g.kind && (
              <>
                <dt className="text-muted">Type</dt>
                <dd>{g.kind}</dd>
              </>
            )}
            <dt className="text-muted">Coefficient</dt>
            <dd className="tabular-nums">{formatNumber(g.coefficient)}</dd>
            <dt className="text-muted">Sur 20</dt>
            <dd className="tabular-nums">{formatNumber(v, 2)}</dd>
            {g.periodLabel && (
              <>
                <dt className="text-muted">Période</dt>
                <dd>{g.periodLabel}</dd>
              </>
            )}
          </dl>
          {g.comment && (
            <p className="rounded-(--radius) border border-border bg-surface px-3 py-2 text-[12.5px]">
              <span className="text-muted">Commentaire : </span>
              {g.comment}
            </p>
          )}
        </div>
      </Collapse>
    </div>
  );
}

/** Where the grade sits in the class: min–max band, class average tick, your mark. */
function Distribution({ grade: g }: { grade: Grade }) {
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / g.outOf) * 100))}%`;
  const min = g.classMin!;
  const max = g.classMax!;
  const avg = g.classAverage;
  const color = scoreColor(out20(g));

  return (
    <div>
      <div className="relative h-6">
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-surface-3" />
        <span
          className="sc-grow-x absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-[color-mix(in_oklch,var(--muted)_35%,transparent)]"
          style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }}
        />
        {avg != null && (
          <span className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted" style={{ left: pct(avg) }} />
        )}
        <span
          className="sc-pop absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow-(--shadow-sm) [animation-delay:200ms]"
          style={{ left: pct(g.value), background: color }}
          title={`Votre note : ${formatNumber(g.value)}`}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[11px] tabular-nums text-subtle">
        <span>min {formatNumber(min)}</span>
        {avg != null && <span>moyenne {formatNumber(avg)}</span>}
        <span>max {formatNumber(max)}</span>
      </div>
    </div>
  );
}

/** Signed difference with the class, green above and red below. */
function Delta({ value, suffix, compact }: { value: number; suffix?: string; compact?: boolean }) {
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  const tone = rounded > 0 ? "text-success" : rounded < 0 ? "text-danger" : "text-subtle";
  return (
    <span className={cx("inline-flex items-center gap-0.5 tabular-nums", tone, compact ? "text-[11.5px] font-medium" : "")}>
      {rounded !== 0 && <Icon name={rounded > 0 ? "ArrowUp" : "ArrowDown"} size={10} />}
      {rounded > 0 ? "+" : ""}
      {formatNumber(rounded, 1)}
      {suffix && <span className="ml-1 text-subtle">{suffix}</span>}
    </span>
  );
}
