"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { Alert, Badge, Button, CountUp, Empty, Meter, Skeleton, cx } from "@/components/kit";
import { getSubjectColor, type HomeworkDocument, type HomeworkEntry } from "@/lib/services/types";
import { isValidDate, localISO, longDate, parseDate, relativeDay, shortDate, startOfDay } from "@/lib/dates";

export type HomeworkFilter = "pending" | "done" | "all";

export interface HomeworkViewProps {
  items: HomeworkEntry[];
  loading: boolean;
  error?: string | null;
  now: Date;
  filter: HomeworkFilter;
  /** Two panes (list + detail) instead of rows that open in place. */
  wide: boolean;
  /** Ids whose new state is still being saved. */
  saving: Set<string>;
  saveError?: string | null;
  onToggle: (item: HomeworkEntry) => void;
}

interface Group {
  key: string;
  title: string;
  subtitle?: string;
  tone?: "danger" | "accent";
  items: HomeworkEntry[];
}

/** Due-day buckets, with anything overdue and still to do pulled to the top. */
function groupByDay(items: HomeworkEntry[], now: Date): Group[] {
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

  const groups: Group[] = [];
  if (overdue.length) {
    groups.push({ key: "overdue", title: "En retard", tone: "danger", items: overdue });
  }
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

export function HomeworkView({
  items,
  loading,
  error,
  now,
  filter,
  wide,
  saving,
  saveError,
  onToggle,
}: HomeworkViewProps) {
  const [subject, setSubject] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const subjects = [...new Set(items.map((h) => h.subject))].sort((a, b) => a.localeCompare(b, "fr"));
  const inSubject = subject ? items.filter((h) => h.subject === subject) : items;
  const visible = inSubject.filter((h) => (filter === "all" ? true : filter === "done" ? h.done : !h.done));
  const groups = groupByDay(visible, now);

  const doneCount = inSubject.filter((h) => h.done).length;
  const selected = items.find((h) => h.id === selectedId) ?? null;

  const select = (id: string) => setSelectedId(selectedId === id ? null : id);

  return (
    <main className="mx-auto grid max-w-[1240px] items-start gap-4 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="sc-stagger flex min-w-0 flex-col gap-3">
        <Progress done={doneCount} total={inSubject.length} loading={loading} subject={subject} />

        {subjects.length > 1 && (
          <SubjectFilter
            subjects={subjects}
            items={items}
            value={subject}
            onChange={(s) => {
              setSubject(s);
              setSelectedId(null);
            }}
          />
        )}

        {saveError && <Alert key={saveError}>{saveError}</Alert>}

        {/* overflow-clip, not hidden: hidden would make this box the sticky
            container, pinning each day heading 48px into the list over its rows. */}
        <section className="overflow-clip rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)">
          {loading ? (
            <ListSkeleton />
          ) : error ? (
            <Empty icon="Tasks" title="Devoirs indisponibles">{error}</Empty>
          ) : groups.length === 0 ? (
            <Empty icon="Check" title={filter === "done" ? "Aucun devoir terminé" : "Tout est fait"}>
              {filter === "done"
                ? "Cochez un devoir pour le retrouver ici."
                : subject
                  ? `Rien à rendre en ${subject} pour le moment.`
                  : "Rien à rendre pour le moment."}
            </Empty>
          ) : (
            groups.map((group) => (
              <div key={group.key}>
                <GroupHeader group={group} />
                <ul className="divide-y divide-separator">
                  {group.items.map((hw, i) => (
                    <li key={hw.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                      <HomeworkRow
                        hw={hw}
                        selected={selectedId === hw.id}
                        saving={saving.has(hw.id)}
                        onToggle={() => onToggle(hw)}
                        onSelect={() => select(hw.id)}
                      />
                      {/* Phones and tablets: the detail opens under its row. */}
                      {!wide && (
                        <Collapse open={selectedId === hw.id}>
                          <div className="border-t border-separator bg-background/60 px-3.5 pb-4 pt-3">
                            <HomeworkDetail
                              hw={hw}
                              now={now}
                              saving={saving.has(hw.id)}
                              onToggle={() => onToggle(hw)}
                              compact
                            />
                          </div>
                        </Collapse>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>

      {wide && (
        <aside className="sc-rise sticky top-16 [animation-delay:80ms]">
          {selected ? (
            <section
              key={selected.id}
              className="sc-fade overflow-hidden rounded-[8px] border border-border bg-surface p-4 shadow-(--shadow-sm)"
            >
              <HomeworkDetail
                hw={selected}
                now={now}
                saving={saving.has(selected.id)}
                onToggle={() => onToggle(selected)}
                onClose={() => setSelectedId(null)}
              />
            </section>
          ) : (
            !loading &&
            items.length > 0 && (
              <p className="flex items-center gap-2 rounded-[8px] border border-dashed border-border px-3.5 py-3 text-[12px] text-muted">
                <Icon name="Info" size={14} className="text-subtle" />
                Choisissez un devoir pour lire la consigne et ouvrir les pièces jointes.
              </p>
            )
          )}
        </aside>
      )}
    </main>
  );
}

/* ── Progress ─────────────────────────────────────────────────────────────── */

function Progress({
  done,
  total,
  loading,
  subject,
}: {
  done: number;
  total: number;
  loading: boolean;
  subject: string | null;
}) {
  const complete = total > 0 && done === total;
  return (
    <section className="flex items-center gap-4 rounded-[8px] border border-border bg-surface px-4 py-3 shadow-(--shadow-sm)">
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <p className="truncate text-[12.5px] font-medium">{subject ? `Avancement en ${subject}` : "Avancement"}</p>
          <div className="shrink-0 text-[12px] tabular-nums text-muted">
            {loading ? (
              <Skeleton className="h-3 w-16" />
            ) : (
              <>
                <CountUp value={done} className="font-semibold text-foreground" /> sur {total} fait
                {done > 1 ? "s" : ""}
              </>
            )}
          </div>
        </div>
        {/* Keyed on the ratio so the bar re-grows when it changes. */}
        <Meter
          key={`${done}/${total}`}
          value={total ? done / total : 0}
          color={complete ? "var(--success)" : "var(--accent)"}
          label="Devoirs faits"
        />
      </div>
      {complete && (
        <span className="sc-pop flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success text-white">
          <Icon name="Check" size={16} />
        </span>
      )}
    </section>
  );
}

/* ── Subject filter ───────────────────────────────────────────────────────── */

function SubjectFilter({
  subjects,
  items,
  value,
  onChange,
}: {
  subjects: string[];
  items: HomeworkEntry[];
  value: string | null;
  onChange: (s: string | null) => void;
}) {
  const pendingIn = (s: string | null) => items.filter((h) => !h.done && (!s || h.subject === s)).length;
  const chip = (s: string | null, label: string) => {
    const on = value === s;
    const n = pendingIn(s);
    return (
      <button
        key={s ?? "all"}
        type="button"
        aria-pressed={on}
        onClick={() => onChange(on && s ? null : s)}
        className={cx(
          "sc-press flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium",
          "transition-[background-color,border-color,color,transform] duration-150",
          on
            ? "border-foreground bg-foreground text-background"
            : "border-border bg-surface text-muted hover:border-[color-mix(in_oklch,var(--border),var(--foreground)_20%)] hover:text-foreground"
        )}
      >
        {s && <span className="h-1.5 w-1.5 rounded-full" style={{ background: getSubjectColor(s) }} />}
        <span className="max-w-[160px] truncate">{label}</span>
        {n > 0 && <span className={cx("tabular-nums", on ? "opacity-70" : "text-subtle")}>{n}</span>}
      </button>
    );
  };

  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Filtrer par matière">
      {/* One scrolling line on phones, wrapped lines where there is room. */}
      <div className="flex w-max gap-1.5 pb-0.5 md:w-auto md:flex-wrap">
        {chip(null, "Toutes")}
        {subjects.map((s) => chip(s, s))}
      </div>
    </div>
  );
}

/* ── List ─────────────────────────────────────────────────────────────────── */

function GroupHeader({ group }: { group: Group }) {
  const allDone = group.items.every((h) => h.done);
  const left = group.items.filter((h) => !h.done).length;
  return (
    <div className="sticky top-12 z-10 flex h-8 items-center gap-2 border-b border-separator bg-surface-2/95 px-3.5 backdrop-blur-sm">
      <span
        className={cx(
          "text-[12px] font-semibold",
          group.tone === "danger" ? "text-danger" : group.tone === "accent" ? "text-foreground" : "text-muted"
        )}
      >
        {group.title}
      </span>
      {group.subtitle && <span className="truncate text-[11.5px] text-subtle">{group.subtitle}</span>}
      <span className="ml-auto flex items-center gap-1.5 text-[11.5px] tabular-nums text-subtle">
        {allDone ? (
          <span key="done" className="sc-pop flex items-center gap-1 text-success">
            <Icon name="Check" size={12} />
            Fait
          </span>
        ) : (
          `${left} à faire`
        )}
      </span>
    </div>
  );
}

function HomeworkRow({
  hw,
  selected,
  saving,
  onToggle,
  onSelect,
}: {
  hw: HomeworkEntry;
  selected: boolean;
  saving: boolean;
  onToggle: () => void;
  onSelect: () => void;
}) {
  const color = getSubjectColor(hw.subject);
  const files = hw.documents?.length ?? 0;
  return (
    <div
      className={cx(
        "group flex items-center gap-3 px-3.5 transition-colors duration-100",
        selected ? "bg-accent-soft" : "hover:bg-surface-2"
      )}
    >
      <Checkbox checked={hw.done} saving={saving} label={hw.title || hw.subject} onChange={onToggle} />

      {/* The row itself opens the detail; the checkbox stays a separate target. */}
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={selected}
        className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate text-[13px] font-medium", hw.done && "text-muted")}>
            <Strike on={hw.done}>{hw.title || "Travail à faire"}</Strike>
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-muted">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
            <span className="truncate">{hw.subject}</span>
          </span>
        </span>
        {hw.isTest && <Badge tone="danger">Contrôle</Badge>}
        {files > 0 && (
          <span
            className="flex shrink-0 items-center gap-0.5 text-[11.5px] tabular-nums text-subtle"
            title={`${files} pièce${files > 1 ? "s" : ""} jointe${files > 1 ? "s" : ""}`}
          >
            <Icon name="Paperclip" size={12} />
            {files}
          </span>
        )}
        <Icon
          name="ChevronRight"
          size={13}
          className={cx(
            "shrink-0 text-subtle transition-transform duration-200 ease-(--ease-out)",
            selected ? "rotate-90 xl:translate-x-0.5 xl:rotate-0" : "group-hover:translate-x-0.5"
          )}
        />
      </button>
    </div>
  );
}

/** A line drawn through the text from left to right, instead of popping in. */
function Strike({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span
      className="bg-[linear-gradient(currentColor,currentColor)] bg-no-repeat transition-[background-size] duration-300 ease-(--ease-out)"
      style={{ backgroundPosition: "0 58%", backgroundSize: on ? "100% 1px" : "0% 1px" }}
    >
      {children}
    </span>
  );
}

function Checkbox({
  checked,
  saving,
  label,
  onChange,
}: {
  checked: boolean;
  saving: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-busy={saving || undefined}
      aria-label={`${label} : ${checked ? "fait" : "à faire"}`}
      onClick={onChange}
      disabled={saving}
      className={cx(
        "sc-press relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border",
        "transition-[background-color,border-color,transform] duration-150",
        checked
          ? "border-success bg-success text-white"
          : "border-[color-mix(in_oklch,var(--border),var(--foreground)_24%)] bg-surface hover:border-success",
        saving && "opacity-60"
      )}
    >
      {checked && (
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path
            d="M3.5 8.5l3 3 6-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1}
            style={{ animation: "sc-draw 0.25s var(--ease-out) forwards" }}
          />
        </svg>
      )}
    </button>
  );
}

/** Height animation without measuring: a grid row going from 0fr to 1fr. */
function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cx(
        "grid transition-[grid-template-rows] duration-250 ease-(--ease-out)",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      )}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{open && children}</div>
    </div>
  );
}

/* ── Detail ───────────────────────────────────────────────────────────────── */

function HomeworkDetail({
  hw,
  now,
  saving,
  onToggle,
  onClose,
  compact,
}: {
  hw: HomeworkEntry;
  now: Date;
  saving: boolean;
  onToggle: () => void;
  onClose?: () => void;
  compact?: boolean;
}) {
  const due = parseDate(hw.dueDate);
  const given = hw.givenOn ? parseDate(hw.givenOn) : null;
  const rel = relativeDay(due, now);
  const near = rel === "Aujourd'hui" || rel === "Demain";
  const color = getSubjectColor(hw.subject);
  const docs = hw.documents ?? [];
  const meta = [given && isValidDate(given) ? `Donné le ${shortDate(given)}` : null, hw.teacher || null].filter(
    Boolean
  );

  return (
    <div className="flex flex-col gap-4">
      {!compact && (
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-muted">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
              <span className="truncate">{hw.subject}</span>
              {hw.isTest && <Badge tone="danger">Contrôle</Badge>}
            </p>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
              {!isValidDate(due) ? "Sans date" : near ? `Pour ${rel.toLowerCase()}` : `Pour le ${shortDate(due)}`}
              {isValidDate(due) && <span className="font-normal text-muted"> · {longDate(due)}</span>}
            </h2>
            {meta.length > 0 && <p className="mt-0.5 text-[12px] text-subtle">{meta.join(" · ")}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="sc-press -mr-1.5 -mt-1 flex h-7 w-7 items-center justify-center rounded-(--radius) text-muted transition-[background-color,transform] hover:bg-surface-2 hover:text-foreground"
            >
              <Icon name="Cross" size={14} />
            </button>
          )}
        </header>
      )}
      {compact && meta.length > 0 && <p className="text-[12px] text-subtle">{meta.join(" · ")}</p>}

      {hw.descriptionHtml ? (
        <div
          className="wap-mail text-[13px] [&_img]:my-2 [&_img]:rounded-[6px]"
          // Sanitized server-side: scripts, event handlers and javascript: URLs removed.
          dangerouslySetInnerHTML={{ __html: hw.descriptionHtml }}
        />
      ) : hw.description.trim() ? (
        <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{hw.description}</p>
      ) : (
        <p className="text-[12.5px] italic text-muted">Pas de consigne détaillée.</p>
      )}

      {docs.length > 0 && <Attachments docs={docs} />}

      <Button
        variant={hw.done ? "secondary" : "primary"}
        icon={hw.done ? "ArrowLeft" : "Check"}
        loading={saving}
        onClick={onToggle}
        className={compact ? "self-start" : "w-full"}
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
        <div className="grid grid-cols-3 gap-1.5">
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
        <ul className="divide-y divide-separator overflow-hidden rounded-[6px] border border-border">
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

function ListSkeleton() {
  return (
    <div>
      <div className="h-8 border-b border-separator bg-surface-2" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 border-b border-separator px-3.5 py-3 last:border-0">
          <Skeleton className="h-[18px] w-[18px]" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-3/5" />
            <Skeleton className="h-2.5 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}
