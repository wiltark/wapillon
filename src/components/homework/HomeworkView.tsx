"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Collapse,
  Columns,
  CountUp,
  Empty,
  FilterChips,
  ListSkeleton,
  Meter,
  Page,
  Panel,
  RichText,
  Skeleton,
  Stat,
  StatStrip,
  Strike,
  cx,
  textToHtml,
} from "@/components/kit";
import { getSubjectColor, type HomeworkDocument, type HomeworkEntry } from "@/lib/services/types";
import {
  addDays,
  dayShort,
  isSameDay,
  isValidDate,
  localISO,
  longDate,
  parseDate,
  relativeDay,
  shortDate,
  startOfDay,
} from "@/lib/dates";

export type HomeworkFilter = "pending" | "done" | "all";

export interface HomeworkViewProps {
  items: HomeworkEntry[];
  loading: boolean;
  error?: string | null;
  now: Date;
  filter: HomeworkFilter;
  /** Ids whose new state is still being saved. */
  saving: Set<string>;
  saveError?: string | null;
  onToggle: (item: HomeworkEntry) => void;
}

interface DayGroup {
  key: string;
  title: string;
  subtitle?: string;
  tone?: "danger" | "accent";
  items: HomeworkEntry[];
}

/** One panel per due day, with anything overdue and still to do first. */
function groupByDay(items: HomeworkEntry[], now: Date): DayGroup[] {
  const today = startOfDay(now);
  const overdue: HomeworkEntry[] = [];
  const byDay = new Map<string, HomeworkEntry[]>();

  for (const item of items) {
    const due = parseDate(item.dueDate);
    if (isValidDate(due) && due < today && !item.done) {
      overdue.push(item);
      continue;
    }
    const key = isValidDate(due) ? localISO(due) : "none";
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }

  const groups: DayGroup[] = [];
  if (overdue.length) groups.push({ key: "overdue", title: "En retard", tone: "danger", items: overdue });
  for (const key of [...byDay.keys()].sort()) {
    if (key === "none") continue;
    const date = parseDate(key);
    const rel = relativeDay(date, now);
    const near = rel === "Aujourd'hui" || rel === "Demain";
    groups.push({
      key,
      title: near ? rel : longDate(date),
      subtitle: near ? longDate(date) : undefined,
      tone: near ? "accent" : undefined,
      items: byDay.get(key)!,
    });
  }
  if (byDay.has("none")) groups.push({ key: "none", title: "Sans date", items: byDay.get("none")! });
  return groups;
}

export function HomeworkView({ items, loading, error, now, filter, saving, saveError, onToggle }: HomeworkViewProps) {
  const [subject, setSubject] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const inSubject = subject ? items.filter((h) => h.subject === subject) : items;
  const visible = inSubject.filter((h) => (filter === "all" ? true : filter === "done" ? h.done : !h.done));
  const groups = groupByDay(visible, now);

  const pending = items.filter((h) => !h.done);
  const overdue = pending.filter((h) => {
    const d = parseDate(h.dueDate);
    return isValidDate(d) && d < today;
  });
  const forTomorrow = pending.filter((h) => isSameDay(parseDate(h.dueDate), tomorrow));
  const tests = items
    .filter((h) => h.isTest && parseDate(h.dueDate) >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = items.filter((h) => h.done).length;
  const ratio = items.length ? done / items.length : 0;

  const subjects = [...new Set(items.map((h) => h.subject))].sort((a, b) => a.localeCompare(b, "fr"));
  const load = subjects
    .map((s) => ({ subject: s, count: pending.filter((h) => h.subject === s).length }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);
  const maxLoad = load[0]?.count ?? 1;

  const tomorrowSubjects = [...new Set(forTomorrow.map((h) => h.subject))];

  return (
    <Page>
      <StatStrip>
        {[
          <Stat
            key="todo"
            label="À faire"
            value={loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={pending.length} />}
            color={!loading && pending.length === 0 ? "var(--success)" : undefined}
            hint={overdue.length ? <span className="text-danger">dont {overdue.length} en retard</span> : `sur ${items.length} au total`}
          />,
          <Stat
            key="tomorrow"
            label="Pour demain"
            value={loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={forTomorrow.length} />}
            color={forTomorrow.length ? "var(--warning)" : undefined}
            hint={tomorrowSubjects.length ? tomorrowSubjects.join(", ") : "Rien pour demain"}
          />,
          <Stat
            key="tests"
            label="Contrôles à venir"
            value={loading ? <Skeleton className="h-5 w-10" /> : <CountUp value={tests.length} />}
            color={tests.length ? "var(--danger)" : undefined}
            hint={tests[0] ? `${tests[0].subject} · ${relativeDay(parseDate(tests[0].dueDate), now).toLowerCase()}` : "Aucun annoncé"}
          />,
          <Stat
            key="progress"
            label="Avancement"
            value={loading ? <Skeleton className="h-5 w-12" /> : <CountUp value={Math.round(ratio * 100)} />}
            unit="%"
            color={ratio === 1 && items.length ? "var(--success)" : undefined}
            hint={
              <span className="flex items-center gap-2">
                <Meter key={`${done}/${items.length}`} value={ratio} color={ratio === 1 ? "var(--success)" : "var(--accent)"} label="Devoirs faits" className="w-16" />
                {done} sur {items.length}
              </span>
            }
          />,
        ]}
      </StatStrip>

      {subjects.length > 1 && (
        <FilterChips
          label="Filtrer par matière"
          value={subject}
          allValue=""
          onChange={(s) => {
            setSubject(s);
            setOpenId(null);
          }}
          options={[
            { value: "", label: "Toutes", count: pending.length },
            ...subjects.map((s) => ({
              value: s,
              label: s,
              color: getSubjectColor(s),
              count: pending.filter((h) => h.subject === s).length,
            })),
          ]}
        />
      )}

      {saveError && <Alert key={saveError}>{saveError}</Alert>}

      <Columns
        main={
          loading ? (
            <div className="grid items-start gap-4 md:grid-cols-2">
              {[0, 1].map((i) => (
                <Panel key={i} title={<Skeleton className="h-3 w-24" />} flush>
                  <ListSkeleton rows={3} />
                </Panel>
              ))}
            </div>
          ) : error ? (
            <Panel flush>
              <Empty icon="Tasks" title="Devoirs indisponibles">{error}</Empty>
            </Panel>
          ) : groups.length === 0 ? (
            <Panel flush>
              <Empty icon="Check" title={filter === "done" ? "Aucun devoir terminé" : "Tout est fait"}>
                {filter === "done"
                  ? "Cochez un devoir pour le retrouver ici."
                  : subject
                    ? `Rien à rendre en ${subject} pour le moment.`
                    : "Rien à rendre pour le moment."}
              </Empty>
            </Panel>
          ) : (
            <div className="sc-stagger grid items-start gap-4 md:grid-cols-2">
              {groups.map((group) => (
                <DayPanel
                  key={group.key}
                  group={group}
                  now={now}
                  openId={openId}
                  saving={saving}
                  onOpen={(id) => setOpenId(openId === id ? null : id)}
                  onToggle={onToggle}
                />
              ))}
            </div>
          )
        }
        side={
          <>
            <Panel title="Contrôles à venir" meta={tests.length ? `${tests.length}` : undefined} flush>
              {loading ? (
                <ListSkeleton rows={2} leading={false} />
              ) : tests.length === 0 ? (
                <p className="px-3.5 py-4 text-[12.5px] text-muted">Aucun contrôle annoncé dans le cahier de textes.</p>
              ) : (
                <ul className="divide-y divide-separator">
                  {tests.map((t, i) => {
                    const due = parseDate(t.dueDate);
                    const rel = relativeDay(due, now);
                    const soon = rel === "Aujourd'hui" || rel === "Demain";
                    return (
                      <li key={t.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenId(t.id);
                            // Bring the opened homework into view in its day panel.
                            requestAnimationFrame(() =>
                              document.getElementById(`hw-${t.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
                            );
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-100 hover:bg-surface-2"
                        >
                          <span className="flex w-9 shrink-0 flex-col items-center rounded-[6px] border border-border py-1 leading-none">
                            <span className="text-[10px] uppercase text-subtle">{dayShort(due).replace(".", "")}</span>
                            <span className="mt-0.5 text-[14px] font-semibold tabular-nums">{due.getDate()}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium">{t.title || "Contrôle"}</span>
                            <span className="flex items-center gap-1.5 text-[12px] text-muted">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: getSubjectColor(t.subject) }} />
                              <span className="truncate">{t.subject}</span>
                            </span>
                          </span>
                          <Badge tone={soon ? "danger" : "neutral"}>{rel}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel title="Charge par matière" meta={load.length ? `${pending.length} à faire` : undefined}>
              {loading ? (
                <Skeleton className="h-24" />
              ) : load.length === 0 ? (
                <p className="text-[12.5px] text-muted">Rien en attente : bravo.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {load.map((l) => (
                    <li key={l.subject}>
                      <button
                        type="button"
                        aria-pressed={subject === l.subject}
                        onClick={() => setSubject(subject === l.subject ? "" : l.subject)}
                        className="group w-full text-left"
                      >
                        <span className="mb-1 flex items-baseline justify-between gap-2 text-[12.5px]">
                          <span className={cx("truncate", subject === l.subject ? "font-semibold" : "font-medium group-hover:text-foreground")}>
                            {l.subject}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">{l.count}</span>
                        </span>
                        <Meter value={l.count} max={maxLoad} color={getSubjectColor(l.subject)} label={`${l.subject} : ${l.count} à faire`} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        }
      />
    </Page>
  );
}

/* ── One due day ──────────────────────────────────────────────────────────── */

function DayPanel({
  group,
  now,
  openId,
  saving,
  onOpen,
  onToggle,
}: {
  group: DayGroup;
  now: Date;
  openId: string | null;
  saving: Set<string>;
  onOpen: (id: string) => void;
  onToggle: (item: HomeworkEntry) => void;
}) {
  const left = group.items.filter((h) => !h.done).length;
  return (
    <Panel
      title={
        <span className={cx(group.tone === "danger" ? "text-danger" : group.tone === "accent" ? "text-accent" : "")}>
          {group.title}
        </span>
      }
      meta={group.subtitle}
      flush
      actions={
        left === 0 ? (
          <span key="done" className="sc-pop flex items-center gap-1 text-[12px] font-medium text-success">
            <Icon name="Check" size={12} />
            Fait
          </span>
        ) : (
          <span className="text-[12px] tabular-nums text-subtle">{left} à faire</span>
        )
      }
    >
      <ul className="divide-y divide-separator">
        {group.items.map((hw, i) => {
          const open = openId === hw.id;
          return (
            <li key={hw.id} id={`hw-${hw.id}`} className="sc-rise scroll-mt-16" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
              <HomeworkRow hw={hw} open={open} saving={saving.has(hw.id)} onToggle={() => onToggle(hw)} onOpen={() => onOpen(hw.id)} />
              <Collapse open={open}>
                <div className="border-t border-separator bg-background/60 px-3.5 pb-3.5 pt-3">
                  <HomeworkDetail hw={hw} now={now} saving={saving.has(hw.id)} onToggle={() => onToggle(hw)} />
                </div>
              </Collapse>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function HomeworkRow({
  hw,
  open,
  saving,
  onToggle,
  onOpen,
}: {
  hw: HomeworkEntry;
  open: boolean;
  saving: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const files = hw.documents?.length ?? 0;
  return (
    <div className={cx("group flex items-center gap-3 px-3.5 transition-colors duration-100", open ? "bg-accent-soft" : "hover:bg-surface-2")}>
      <Checkbox checked={hw.done} busy={saving} label={hw.title || hw.subject} onChange={onToggle} />
      {/* The row opens the detail; the checkbox stays its own target. */}
      <button type="button" onClick={onOpen} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate text-[13px] font-medium", hw.done && "text-muted")}>
            <Strike on={hw.done}>{hw.title || "Travail à faire"}</Strike>
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-muted">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: getSubjectColor(hw.subject) }} />
            <span className="truncate">{hw.subject}</span>
          </span>
        </span>
        {hw.isTest && <Badge tone="danger">Contrôle</Badge>}
        {files > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-[11.5px] tabular-nums text-subtle" title={`${files} pièce${files > 1 ? "s" : ""} jointe${files > 1 ? "s" : ""}`}>
            <Icon name="Paperclip" size={12} />
            {files}
          </span>
        )}
        <Icon
          name="ChevronDown"
          size={13}
          className={cx("shrink-0 text-subtle transition-transform duration-200 ease-(--ease-out)", open && "rotate-180")}
        />
      </button>
    </div>
  );
}

/* ── Detail ───────────────────────────────────────────────────────────────── */

function HomeworkDetail({
  hw,
  now,
  saving,
  onToggle,
}: {
  hw: HomeworkEntry;
  now: Date;
  saving: boolean;
  onToggle: () => void;
}) {
  const given = hw.givenOn ? parseDate(hw.givenOn) : null;
  const due = parseDate(hw.dueDate);
  const meta = [
    isValidDate(due) ? `Pour le ${shortDate(due)}` : null,
    given && isValidDate(given) ? `donné ${relativeDay(given, now) === "Hier" ? "hier" : `le ${shortDate(given)}`}` : null,
    hw.teacher || null,
  ].filter(Boolean);
  const docs = hw.documents ?? [];

  return (
    <div className="flex flex-col gap-3.5">
      {meta.length > 0 && <p className="text-[12px] text-subtle">{meta.join(" · ")}</p>}

      {hw.descriptionHtml ? (
        <RichText html={hw.descriptionHtml} />
      ) : hw.description.trim() ? (
        <RichText html={textToHtml(hw.description)} />
      ) : (
        <p className="text-[12.5px] italic text-muted">Pas de consigne détaillée.</p>
      )}

      {docs.length > 0 && <Attachments docs={docs} />}

      <Button
        variant={hw.done ? "secondary" : "primary"}
        size="sm"
        icon={hw.done ? "ArrowLeft" : "Check"}
        loading={saving}
        onClick={onToggle}
        className="self-start"
      >
        {hw.done ? "Remettre à faire" : "Marquer comme fait"}
      </Button>
    </div>
  );
}

const IMAGE = /\.(jpe?g|png|gif|webp|bmp)$/i;

function Attachments({ docs }: { docs: HomeworkDocument[] }) {
  const url = (d: HomeworkDocument) => `/api/homework/document?id=${d.id}&name=${encodeURIComponent(d.name)}`;
  const images = docs.filter((d) => IMAGE.test(d.name));
  const files = docs.filter((d) => !IMAGE.test(d.name));

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] font-medium">
        Pièces jointes <span className="font-normal text-subtle">{docs.length}</span>
      </p>
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {images.map((d) => (
            <a
              key={d.id}
              href={url(d)}
              target="_blank"
              rel="noopener noreferrer"
              title={d.name}
              className="group/img relative aspect-square overflow-hidden rounded-[6px] border border-border bg-surface-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url(d)}
                alt={d.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 ease-(--ease-out) group-hover/img:scale-105"
              />
            </a>
          ))}
        </div>
      )}
      {files.length > 0 && (
        <ul className="divide-y divide-separator overflow-hidden rounded-[6px] border border-border bg-surface">
          {files.map((d) => (
            <li key={d.id}>
              <a
                href={url(d)}
                download={d.name}
                className="group/file flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] transition-colors hover:bg-surface-2"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-surface-2 text-muted">
                  <Icon name="Document" size={14} />
                </span>
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <Icon
                  name="Download"
                  size={14}
                  className="shrink-0 text-subtle transition-transform duration-200 group-hover/file:translate-y-0.5"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
