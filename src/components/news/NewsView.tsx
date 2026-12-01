"use client";

import { useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import {
  Avatar,
  Badge,
  Collapse,
  Empty,
  FilterChips,
  ListSkeleton,
  Panel,
  Page,
  RichText,
  Skeleton,
  cx,
  textToHtml,
} from "@/components/kit";
import { formatHM, isValidDate, localISO, longDate, parseDate, relativeDay, shortDate } from "@/lib/dates";
import type { NewsEntry } from "@/lib/services/types";

type Category = NewsEntry["category"];
type CategoryFilter = Category | "all";

const CATEGORIES: Record<Category, { label: string; icon: IconName; tone: "neutral" | "danger" }> = {
  info: { label: "Information", icon: "Info", tone: "neutral" },
  event: { label: "Événement", icon: "Calendar", tone: "neutral" },
  menu: { label: "Cantine", icon: "Cutlery", tone: "neutral" },
  urgent: { label: "Urgent", icon: "Bell", tone: "danger" },
};

export interface NewsViewProps {
  items: NewsEntry[];
  loading: boolean;
  error?: string | null;
  now: Date;
  /** Reading pane beside the list instead of items that open in place. */
  wide: boolean;
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

const timeOf = (n: NewsEntry) => {
  const t = parseDate(n.date).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/** "Hier", "28 nov.", or "28 nov. 2025" for another year; "" when unknown. */
function dayLabel(date: Date, now: Date): string {
  if (!isValidDate(date)) return "";
  if (date.getFullYear() !== now.getFullYear()) return `${shortDate(date)} ${date.getFullYear()}`;
  return relativeDay(date, now);
}

/** "Mardi 1 décembre à 14:32" — the time only when the source gave one. */
function publishedOn(value: string, now: Date): string {
  const d = parseDate(value);
  if (!isValidDate(d)) return "";
  const year = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : "";
  const time = d.getHours() || d.getMinutes() ? ` à ${formatHM(d)}` : "";
  return `${longDate(d)}${year}${time}`;
}

/** Sanitized HTML from École Directe, or escaped plain text (Pronote). */
function bodyOf(n: NewsEntry): string {
  if (n.contentHtml?.trim()) return n.contentHtml;
  return n.content.trim() ? textToHtml(n.content.trim()) : "";
}

const excerptOf = (n: NewsEntry) => n.content.replace(/\s+/g, " ").trim();

/* ── View ─────────────────────────────────────────────────────────────────── */

export function NewsView({ items, loading, error, now, wide }: NewsViewProps) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sorted = [...items].sort((a, b) => timeOf(b) - timeOf(a));
  const urgent = sorted.filter((n) => n.category === "urgent");
  const feed = sorted.filter((n) => n.category !== "urgent");

  const categories = (Object.keys(CATEGORIES) as Category[]).filter(
    (c) => c !== "urgent" && feed.some((n) => n.category === c)
  );
  const active: CategoryFilter = category !== "all" && categories.includes(category) ? category : "all";
  const visible = active === "all" ? feed : feed.filter((n) => n.category === active);

  // On wide screens the reading pane is never blank: it opens on the latest item.
  const selected = visible.find((n) => n.id === selectedId) ?? (wide ? (visible[0] ?? null) : null);

  const select = (id: string) => setSelectedId(!wide && selected?.id === id ? null : id);

  if (!loading && (error || items.length === 0)) {
    return (
      <Page>
        <Panel>
          {error ? (
            <Empty icon="Newspaper" title="Actualités indisponibles">
              {error}
            </Empty>
          ) : (
            <Empty icon="Newspaper" title="Aucune actualité">
              L&apos;établissement n&apos;a rien publié pour le moment.
            </Empty>
          )}
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      {urgent.length > 0 && (
        <section aria-label="Actualités urgentes" className="flex flex-col gap-2">
          {urgent.map((n, i) => (
            <UrgentNotice key={n.id} item={n} now={now} index={i} />
          ))}
        </section>
      )}

      {categories.length > 1 && (
        <FilterChips
          label="Filtrer par catégorie"
          value={active}
          allValue="all"
          onChange={(c) => {
            setCategory(c);
            setSelectedId(null);
          }}
          options={[
            { value: "all", label: "Toutes", count: feed.length },
            ...categories.map((c) => ({
              value: c,
              label: CATEGORIES[c].label,
              count: feed.filter((n) => n.category === c).length,
            })),
          ]}
        />
      )}

      {(loading || feed.length > 0) && (
        <div className="grid items-start gap-4 xl:grid-cols-[400px_minmax(0,1fr)]">
          <Panel
            title="Publications"
            meta={loading ? undefined : `${visible.length}`}
            flush
            className="min-w-0"
          >
            {loading ? (
              <ListSkeleton rows={6} />
            ) : (
              <ul className="divide-y divide-separator">
                {visible.map((n, i) => {
                  const open = selected?.id === n.id;
                  return (
                    <li key={n.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                      <NewsRow item={n} now={now} selected={open} wide={wide} onSelect={() => select(n.id)} />
                      {/* Phones and tablets: the article opens under its row. */}
                      {!wide && (
                        <Collapse open={open}>
                          <div className="border-t border-separator bg-background/60 px-3.5 pb-4 pt-3">
                            <NewsDetail item={n} now={now} compact />
                          </div>
                        </Collapse>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {wide && (
            <aside className="sticky top-16 min-w-0">
              {loading ? (
                <section className="flex flex-col gap-3 rounded-[8px] border border-border bg-surface p-5 shadow-(--shadow-sm)">
                  <Skeleton className="h-3 w-40" />
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="mt-2 h-3 w-full" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                </section>
              ) : (
                selected && (
                  <article
                    key={selected.id}
                    aria-label={selected.title}
                    className="sc-fade max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-[8px] border border-border bg-surface p-5 shadow-(--shadow-sm)"
                  >
                    <NewsDetail item={selected} now={now} />
                  </article>
                )
              )}
            </aside>
          )}
        </div>
      )}
    </Page>
  );
}

/* ── Urgent items, pinned above the feed and shown in full ────────────────── */

function UrgentNotice({ item, now, index }: { item: NewsEntry; now: Date; index: number }) {
  const html = bodyOf(item);
  const published = publishedOn(item.date, now);
  return (
    <article
      className="sc-rise rounded-[8px] border px-3.5 py-3"
      style={{
        animationDelay: `${Math.min(index, 6) * 30}ms`,
        borderColor: "color-mix(in oklch, var(--danger) 40%, var(--border))",
        background: "color-mix(in oklch, var(--danger) 6%, var(--surface))",
      }}
    >
      <header className="flex items-start gap-2.5">
        <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-danger text-(--danger-foreground)">
          <Icon name="Bell" size={11} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[13.5px] font-semibold leading-snug">{item.title}</h2>
          <p className="text-[12px] text-muted">
            {item.author}
            {published && ` · ${published}`}
          </p>
        </div>
        <Badge tone="danger">Urgent</Badge>
      </header>
      {html && (
        <div className="mt-2 sm:pl-7.5">
          {/* Sanitized server-side, or escaped plain text. */}
          <RichText html={html} />
        </div>
      )}
    </article>
  );
}

/* ── List ─────────────────────────────────────────────────────────────────── */

function NewsRow({
  item,
  now,
  selected,
  wide,
  onSelect,
}: {
  item: NewsEntry;
  now: Date;
  selected: boolean;
  wide: boolean;
  onSelect: () => void;
}) {
  const date = parseDate(item.date);
  const when = dayLabel(date, now);
  const excerpt = excerptOf(item);
  const cat = CATEGORIES[item.category] ?? CATEGORIES.info;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-expanded={wide ? undefined : selected}
      aria-current={wide && selected ? "true" : undefined}
      className={cx(
        "group flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors duration-100",
        selected ? "bg-accent-soft" : "hover:bg-surface-2"
      )}
    >
      <span className="mt-0.5">
        <Avatar name={item.author || "Établissement"} size={26} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium leading-snug">{item.title}</span>
          {when && (
            <time
              dateTime={localISO(date)}
              title={longDate(date)}
              className="shrink-0 text-[11.5px] tabular-nums text-subtle"
            >
              {when}
            </time>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[12px]">
          <span className="font-medium text-muted">{item.author}</span>
          {excerpt && <span className="text-subtle"> · {excerpt}</span>}
        </span>
      </span>
      {item.category !== "info" && (
        <span className="mt-0.5">
          <Badge tone={cat.tone}>{cat.label}</Badge>
        </span>
      )}
      <Icon
        name="ChevronRight"
        size={13}
        className={cx(
          "mt-1 shrink-0 text-subtle transition-transform duration-200 ease-(--ease-out)",
          selected && !wide ? "rotate-90" : "group-hover:translate-x-0.5"
        )}
      />
    </button>
  );
}

/* ── Article ──────────────────────────────────────────────────────────────── */

function NewsDetail({ item, now, compact }: { item: NewsEntry; now: Date; compact?: boolean }) {
  const html = bodyOf(item);
  const published = publishedOn(item.date, now);
  const cat = CATEGORIES[item.category] ?? CATEGORIES.info;

  return (
    <div className="flex flex-col gap-4">
      {compact ? (
        <p className="text-[12px] text-subtle">
          Publié par {item.author}
          {published && ` · ${published}`}
        </p>
      ) : (
        <header className="flex flex-col gap-2.5">
          <div className="flex min-w-0 items-center gap-2 text-[12px]">
            <Avatar name={item.author || "Établissement"} size={22} />
            <span className="min-w-0 truncate">
              <span className="font-medium">{item.author}</span>
              {published && <span className="text-subtle"> · {published}</span>}
            </span>
            {item.category !== "info" && (
              <span className="ml-auto">
                <Badge tone={cat.tone}>{cat.label}</Badge>
              </span>
            )}
          </div>
          <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.015em]">{item.title}</h2>
        </header>
      )}

      {html ? (
        // Sanitized server-side, or escaped plain text.
        <RichText html={html} className="max-w-[72ch]" />
      ) : (
        <p className="text-[12.5px] italic text-muted">Pas de contenu détaillé.</p>
      )}
    </div>
  );
}
