"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { Badge, Button, Empty, IconButton, Panel, Segmented, Skeleton, TextField, cx } from "@/components/kit";
import { PRESET_COLORS, type SubjectStyle } from "@/lib/subject-prefs";
import type { TimetableEntry } from "@/lib/services/types";
import {
  addDays,
  dayName,
  dayShort,
  formatDuration,
  formatHM,
  isSameDay,
  localISO,
  minutesOfDay,
  parseDate,
  shortDate,
} from "@/lib/dates";
import { TimeGrid, type CourseLook, type GridDay } from "./TimeGrid";

export interface TimetableViewProps {
  monday: Date;
  now: Date;
  entries: TimetableEntry[];
  loading: boolean;
  error?: string | null;
  /** Phones show one day at a time. */
  narrow: boolean;
  lookFor: (entry: Pick<TimetableEntry, "subject" | "color">) => CourseLook;
  prefs: Record<string, SubjectStyle>;
  onStyle: (subject: string, style: SubjectStyle) => void;
  onResetStyle: (subject: string) => void;
}

/** Keyed on the week by its parent, so a new week starts fresh on its first day (or today). */
export function TimetableView({
  monday,
  now,
  entries,
  loading,
  error,
  narrow,
  lookFor,
  prefs,
  onStyle,
  onResetStyle,
}: TimetableViewProps) {
  const hasSaturday = entries.some((e) => parseDate(e.start).getDay() === 6);
  const week = Array.from({ length: hasSaturday ? 6 : 5 }, (_, i) => addDays(monday, i));

  const todayIndex = week.findIndex((d) => isSameDay(d, now));
  const [dayIndex, setDayIndex] = useState(Math.max(0, todayIndex));
  const [selected, setSelected] = useState<TimetableEntry | null>(null);

  const entriesOf = (d: Date) => entries.filter((e) => isSameDay(parseDate(e.start), d));

  const days: GridDay[] = week.map((d) => ({
    key: localISO(d),
    date: d,
    label: (
      <span className="flex items-baseline gap-1.5">
        <span>{dayName(d)}</span>
        <span className="tabular-nums text-subtle">{d.getDate()}</span>
      </span>
    ),
    entries: entriesOf(d),
  }));

  const active = entries.filter((e) => e.status !== "cancelled");
  const minutes = active.reduce(
    (sum, e) => sum + Math.max(0, minutesOfDay(parseDate(e.end)) - minutesOfDay(parseDate(e.start))),
    0
  );
  const cancelled = entries.length - active.length;

  const summary = loading
    ? undefined
    : [`${active.length} cours`, formatDuration(minutes), cancelled ? `${cancelled} annulé${cancelled > 1 ? "s" : ""}` : null]
        .filter(Boolean)
        .join(" · ");

  return (
    <main className="mx-auto grid max-w-[1400px] items-start gap-4 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="sc-rise flex min-w-0 flex-col gap-3">
        {narrow && (
          <Segmented
            label="Jour"
            block
            value={String(dayIndex)}
            onChange={(v) => setDayIndex(Number(v))}
            options={week.map((d, i) => ({
              value: String(i),
              label: (
                <span className="flex flex-col items-center leading-tight">
                  <span className="text-[10.5px] text-muted">{dayShort(d).replace(".", "")}</span>
                  <span className={cx("tabular-nums", i === todayIndex && "text-accent")}>{d.getDate()}</span>
                </span>
              ),
            }))}
          />
        )}

        <Panel title={narrow ? dayName(week[dayIndex]) : "Semaine"} meta={summary} flush>
          {loading ? (
            <div className="flex flex-col gap-2 p-3.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-11" />
              ))}
            </div>
          ) : error ? (
            <Empty icon="Calendar" title="Emploi du temps indisponible">{error}</Empty>
          ) : entries.length === 0 ? (
            <Empty icon="Calendar" title="Aucun cours cette semaine">Vacances, ou rien n&apos;est encore publié.</Empty>
          ) : (
            <TimeGrid
              days={narrow ? [days[dayIndex]] : days}
              lookFor={lookFor}
              hourHeight={narrow ? 52 : 48}
              selectedId={selected?.id}
              onSelect={(e) => setSelected(selected?.id === e.id ? null : e)}
            />
          )}
        </Panel>
      </div>

      <aside className="sc-rise flex flex-col gap-4 [animation-delay:60ms] xl:sticky xl:top-16">
        {selected ? (
          <CourseDetails
            key={selected.id}
            entry={selected}
            look={lookFor(selected)}
            style={prefs[selected.subject] ?? {}}
            onStyle={(s) => onStyle(selected.subject, s)}
            onReset={() => onResetStyle(selected.subject)}
            onClose={() => setSelected(null)}
          />
        ) : (
          !loading &&
          entries.length > 0 && (
            <p className="hidden items-center gap-2 rounded-[8px] border border-dashed border-border px-3.5 py-3 text-[12px] text-muted xl:flex">
              <Icon name="Info" size={14} className="text-subtle" />
              Cliquez sur un cours pour voir le détail et personnaliser la matière.
            </p>
          )
        )}
      </aside>
    </main>
  );
}

/* ── Selected course ──────────────────────────────────────────────────────── */

function CourseDetails({
  entry,
  look,
  style,
  onStyle,
  onReset,
  onClose,
}: {
  entry: TimetableEntry;
  look: CourseLook;
  style: SubjectStyle;
  onStyle: (s: SubjectStyle) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const start = parseDate(entry.start);
  const end = parseDate(entry.end);
  const [alias, setAlias] = useState(style.alias ?? "");
  const [image, setImage] = useState(style.image ?? "");
  const customised = Boolean(style.color || style.alias || style.image);

  const facts: [string, string][] = [
    ["Horaire", `${dayName(start)} ${shortDate(start)}, ${formatHM(start)}–${formatHM(end)}`],
    ["Durée", formatDuration(minutesOfDay(end) - minutesOfDay(start))],
    ["Salle", entry.room || "—"],
    ["Professeur", entry.teacher || "—"],
  ];

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <span className="sc-pop h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: look.color }} />
          <span className="truncate">{look.alias || entry.subject}</span>
        </span>
      }
      actions={<IconButton icon="Cross" label="Fermer" size="sm" onClick={onClose} className="-mr-1.5" />}
      className="sc-fade"
    >
      <div className="flex flex-col gap-4">
        {entry.status !== "normal" && (
          <Badge tone={entry.status === "cancelled" ? "danger" : "warning"}>
            {entry.status === "cancelled" ? "Cours annulé" : "Cours modifié"}
          </Badge>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 truncate">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2 border-t border-separator pt-4">
          <p className="text-[12px] font-medium">Couleur de la matière</p>
          <div className="grid grid-cols-8 gap-1.5">
            {PRESET_COLORS.slice(0, 15).map((color) => {
              const on = look.color.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  type="button"
                  aria-label={`Couleur ${color}`}
                  aria-pressed={on}
                  onClick={() => onStyle({ color })}
                  className="sc-press flex aspect-square items-center justify-center rounded-[5px] transition-transform duration-150 ease-(--ease-spring) hover:scale-110"
                  style={{ background: color }}
                >
                  {on && <Icon name="Check" size={12} className="sc-pop text-white" />}
                </button>
              );
            })}
          </div>
        </div>

        <TextField
          label="Nom court"
          value={alias}
          placeholder={entry.subject}
          maxLength={60}
          onChange={(e) => setAlias(e.target.value)}
          onBlur={() => alias !== (style.alias ?? "") && onStyle({ alias })}
          hint="Affiché à la place du nom officiel."
        />
        <TextField
          label="Image de fond"
          type="url"
          value={image}
          placeholder="https://…"
          onChange={(e) => setImage(e.target.value)}
          onBlur={() => image !== (style.image ?? "") && onStyle({ image })}
          autoCapitalize="none"
          spellCheck={false}
        />

        {customised && (
          <Button variant="ghost" size="sm" icon="ArrowLeft" onClick={onReset} className="-ml-2 self-start">
            Rétablir l&apos;apparence par défaut
          </Button>
        )}
      </div>
    </Panel>
  );
}
