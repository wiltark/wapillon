"use client";

import Icon from "@/components/Icon";
import {
  Avatar,
  Badge,
  Empty,
  FilterChips,
  ListSkeleton,
  Page,
  RichText,
  Skeleton,
  TextField,
  cx,
  textToHtml,
} from "@/components/kit";
import { isValidDate, parseDate, relativeDay, longDate, formatHM } from "@/lib/dates";
import type { MessageEntry, MessageFolder } from "@/lib/services/types";

export interface MessagesViewProps {
  messages: MessageEntry[];
  folders: MessageFolder[];
  loading: boolean;
  error?: string | null;
  now: Date;
  /** Folder id as a string, or "inbox". */
  folder: string;
  onFolder: (folder: string) => void;
  year: string;
  years: { value: string; label: string }[];
  onYear: (year: string) => void;
  query: string;
  onQuery: (q: string) => void;
  unreadOnly: boolean;
  onUnreadOnly: (v: boolean) => void;
  selected: MessageEntry | null;
  bodyLoading: boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
  /** Two panes side by side; otherwise the reader replaces the list. */
  wide: boolean;
}

export function MessagesView(p: MessagesViewProps) {
  const needle = p.query.trim().toLowerCase();
  const unread = p.messages.filter((m) => !m.read).length;
  const visible = p.messages.filter((m) => {
    if (p.unreadOnly && m.read) return false;
    if (!needle) return true;
    return [m.subject, m.from, m.preview].some((t) => t.toLowerCase().includes(needle));
  });

  const showList = p.wide || !p.selected;
  const showReader = p.wide || !!p.selected;

  return (
    <Page wide>
      <div className="grid items-start gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
        {showList && (
          <section className="sc-rise flex min-w-0 flex-col overflow-hidden rounded-[8px] border border-border bg-surface shadow-(--shadow-sm) lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5.5rem)]">
            <div className="flex shrink-0 flex-col gap-2.5 border-b border-separator p-3">
              <TextField
                aria-label="Rechercher un message"
                type="search"
                icon="Search"
                value={p.query}
                onChange={(e) => p.onQuery(e.target.value)}
                placeholder="Rechercher un message, un expéditeur…"
              />
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <FilterChips
                    label="Afficher"
                    value={p.unreadOnly ? "unread" : "all"}
                    onChange={(v) => p.onUnreadOnly(v === "unread")}
                    options={[
                      { value: "all", label: "Tous" },
                      { value: "unread", label: "Non lus", count: unread },
                    ]}
                  />
                </div>
                <YearSelect value={p.year} years={p.years} onChange={p.onYear} />
              </div>
              {p.folders.length > 0 && (
                <FilterChips
                  label="Dossier"
                  value={p.folder}
                  onChange={p.onFolder}
                  options={[
                    { value: "inbox", label: "Réception" },
                    ...p.folders.map((f) => ({ value: String(f.id), label: f.name })),
                  ]}
                />
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {p.loading ? (
                <ListSkeleton rows={8} leading={false} />
              ) : p.error ? (
                <Empty icon="Envelope" title="Messagerie indisponible">{p.error}</Empty>
              ) : visible.length === 0 ? (
                <Empty icon="Envelope" title={needle || p.unreadOnly ? "Aucun message trouvé" : "Aucun message"}>
                  {needle ? `Rien ne correspond à « ${p.query.trim()} ».` : p.unreadOnly ? "Tout est lu." : undefined}
                </Empty>
              ) : (
                <ul className="divide-y divide-separator">
                  {visible.map((m, i) => (
                    <li key={m.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}>
                      <MessageRow message={m} now={p.now} active={p.selected?.id === m.id} onOpen={() => p.onOpen(m.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {showReader && (
          <section className="sc-rise min-w-0 overflow-hidden rounded-[8px] border border-border bg-surface shadow-(--shadow-sm) [animation-delay:60ms]">
            {p.selected ? (
              <Reader key={p.selected.id} message={p.selected} loading={p.bodyLoading} wide={p.wide} onClose={p.onClose} />
            ) : (
              <Empty icon="Envelope" title="Aucun message ouvert">
                Choisissez un message dans la liste pour le lire ici.
              </Empty>
            )}
          </section>
        )}
      </div>
    </Page>
  );
}

function YearSelect({
  value,
  years,
  onChange,
}: {
  value: string;
  years: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="relative flex h-7 shrink-0 items-center rounded-full border border-border bg-surface pl-2.5 pr-6 text-[12px] font-medium text-muted transition-colors focus-within:border-accent hover:text-foreground">
      <span className="sr-only">Année scolaire</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer appearance-none bg-transparent outline-none"
      >
        <option value="">Cette année</option>
        {years.map((y) => (
          <option key={y.value} value={y.value}>
            {y.label}
          </option>
        ))}
      </select>
      <Icon name="ChevronDown" size={12} className="pointer-events-none absolute right-2" />
    </label>
  );
}

function MessageRow({
  message: m,
  now,
  active,
  onOpen,
}: {
  message: MessageEntry;
  now: Date;
  active: boolean;
  onOpen: () => void;
}) {
  const date = parseDate(m.date);
  const when = isValidDate(date)
    ? relativeDay(date, now) === "Aujourd'hui"
      ? formatHM(date)
      : relativeDay(date, now)
    : "";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? "true" : undefined}
      className={cx(
        "flex w-full gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-100",
        active ? "bg-accent-soft" : "hover:bg-surface-2"
      )}
    >
      <span className="relative mt-0.5 shrink-0">
        <Avatar name={m.from} size={28} />
        {!m.read && (
          <span className="sc-pop absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent" aria-label="Non lu" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cx("truncate text-[12.5px]", m.read ? "text-muted" : "font-semibold text-foreground")}>{m.from}</span>
          <span className="shrink-0 text-[11px] tabular-nums text-subtle">{when}</span>
        </span>
        <span className={cx("mt-px flex items-center gap-1.5 text-[13px]", m.read ? "font-medium" : "font-semibold")}>
          <span className="truncate">{m.subject}</span>
          {m.hasAttachments && <Icon name="Paperclip" size={12} className="shrink-0 text-subtle" />}
        </span>
        <span className="mt-px block truncate text-[12px] text-muted">{m.preview || "—"}</span>
      </span>
    </button>
  );
}

function Reader({
  message: m,
  loading,
  wide,
  onClose,
}: {
  message: MessageEntry;
  loading: boolean;
  wide: boolean;
  onClose: () => void;
}) {
  const date = parseDate(m.date);
  const files = m.files ?? [];
  return (
    <article className="sc-fade">
      <header className="border-b border-separator px-4 py-3.5 sm:px-5">
        {!wide && (
          <button
            type="button"
            onClick={onClose}
            className="sc-press -ml-1 mb-2 flex items-center gap-1 rounded-(--radius) px-1 py-0.5 text-[12.5px] font-medium text-muted transition-[color,transform] hover:text-foreground"
          >
            <Icon name="ArrowLeft" size={13} />
            Messages
          </button>
        )}
        <h2 className="text-[16px] font-semibold leading-snug tracking-[-0.01em]">{m.subject}</h2>
        <div className="mt-2.5 flex items-center gap-2.5">
          <Avatar name={m.from} size={30} active />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[12.5px] font-medium">{m.from}</p>
            {isValidDate(date) && (
              <p className="text-[11.5px] text-subtle">
                {longDate(date)} à {formatHM(date)}
              </p>
            )}
          </div>
          {m.hasAttachments && <Badge>{files.length || ""} pièce{files.length > 1 ? "s" : ""} jointe{files.length > 1 ? "s" : ""}</Badge>}
        </div>
      </header>

      <div className="px-4 py-4 sm:px-5">
        {loading && !m.bodyHtml ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <Skeleton className="h-3 w-11/12" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
            <span className="sr-only">Chargement du message…</span>
          </div>
        ) : m.bodyHtml ? (
          // Sanitized server-side: scripts, handlers and javascript: URLs removed.
          <RichText html={m.bodyHtml} />
        ) : (
          <RichText html={textToHtml(m.preview || "(message vide)")} />
        )}

        {files.length > 0 && (
          <div className="mt-5 border-t border-separator pt-4">
            <p className="mb-2 text-[12px] font-medium">
              Pièces jointes <span className="font-normal text-subtle">{files.length}</span>
            </p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {files.map((f) => (
                <li key={f.id}>
                  <a
                    href={`/api/homework/document?id=${f.id}&name=${encodeURIComponent(f.name)}`}
                    download={f.name}
                    className="group flex items-center gap-2.5 rounded-(--radius) border border-border px-2.5 py-2 text-[12.5px] transition-colors hover:bg-surface-2"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-surface-2 text-muted">
                      <Icon name="Document" size={14} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <Icon name="Download" size={14} className="shrink-0 text-subtle transition-transform duration-200 group-hover:translate-y-0.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </article>
  );
}
