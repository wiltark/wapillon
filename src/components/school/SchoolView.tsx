"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import {
  Avatar,
  Badge,
  Button,
  Collapse,
  Columns,
  Empty,
  List,
  ListSkeleton,
  Page,
  Panel,
  RichText,
  Skeleton,
  cx,
} from "@/components/kit";
import { isValidDate, localISO, longDate, parseDate, relativeDay, shortDate } from "@/lib/dates";
import type { SchoolPage } from "@/lib/services/ecoledirecte";
import type { ServiceType } from "@/lib/services/types";

export interface SchoolViewProps {
  pages: SchoolPage[];
  loading: boolean;
  error?: string | null;
  now: Date;
  schoolName?: string;
  schoolLogo?: string;
  classLabel?: string;
  service?: ServiceType;
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

const timeOf = (value?: string) => {
  const t = parseDate(value).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/** "Hier", "28 nov.", or "28 nov. 2025" for another year; "" when unknown. */
function dayLabel(value: string | undefined, now: Date): string {
  const date = parseDate(value);
  if (!isValidDate(date)) return "";
  if (date.getFullYear() !== now.getFullYear()) return `${shortDate(date)} ${date.getFullYear()}`;
  return relativeDay(date, now);
}

/**
 * Whether a notice is long enough to fold behind "Lire la suite". RichText
 * always shows its toggle when folded, so short notices are left open.
 */
const isLong = (html: string) =>
  /<(img|table)\b/i.test(html) || html.replace(/<[^>]*>/g, "").length > 700;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/* ── View ─────────────────────────────────────────────────────────────────── */

export function SchoolView({
  pages,
  loading,
  error,
  now,
  schoolName,
  schoolLogo,
  classLabel,
  service,
}: SchoolViewProps) {
  const notices = pages
    .filter((p) => p.kind === "notice")
    .sort((a, b) => timeOf(b.date) - timeOf(a.date));
  const workspaces = pages
    .filter((p) => p.kind === "workspace")
    .sort((a, b) => Number(!!b.isMember) - Number(!!a.isMember) || a.title.localeCompare(b.title, "fr"));

  const banner = schoolName ? (
    <SchoolBanner name={schoolName} logo={schoolLogo} classLabel={classLabel} />
  ) : null;

  // Nothing at all: one clear message rather than two empty panels.
  if (!loading && (error || pages.length === 0)) {
    return (
      <Page>
        {banner}
        <Panel>
          {error ? (
            <Empty icon="Info" title="Pages indisponibles">
              {error}
            </Empty>
          ) : service === "pronote" ? (
            <Empty
              icon="Info"
              title="Rubrique indisponible"
              action={
                <Button href="/news" size="sm" iconEnd="ChevronRight">
                  Voir les actualités
                </Button>
              }
            >
              Pronote ne propose pas de pages d&apos;établissement. Les actualités restent disponibles.
            </Empty>
          ) : (
            <Empty icon="Info" title="Rien de publié">
              Votre établissement n&apos;a publié aucune page pour le moment.
            </Empty>
          )}
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      {banner}
      <Columns
        main={
          <Panel
            title="Informations"
            meta={loading ? undefined : plural(notices.length, "publication", "publications")}
            flush
          >
            {loading ? (
              <NoticesSkeleton />
            ) : notices.length === 0 ? (
              <Empty icon="Newspaper" title="Aucune information">
                L&apos;établissement n&apos;a pas publié d&apos;information récemment.
              </Empty>
            ) : (
              <ul className="divide-y divide-separator">
                {notices.map((notice, i) => (
                  <li key={notice.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                    <Notice notice={notice} now={now} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        }
        side={
          <Panel
            title="Espaces de travail"
            meta={loading ? undefined : workspaces.length ? `${workspaces.length}` : undefined}
            flush
          >
            {loading ? (
              <ListSkeleton rows={3} />
            ) : workspaces.length === 0 ? (
              <Empty icon="Folder" title="Aucun espace de travail">
                Les clubs et projets ouverts par l&apos;établissement apparaîtront ici.
              </Empty>
            ) : (
              <List>
                {workspaces.map((w, i) => (
                  <div key={w.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                    <WorkspaceRow workspace={w} now={now} />
                  </div>
                ))}
              </List>
            )}
          </Panel>
        }
      />
    </Page>
  );
}

/* ── School identity ──────────────────────────────────────────────────────── */

function SchoolBanner({ name, logo, classLabel }: { name: string; logo?: string; classLabel?: string }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex items-center gap-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-white shadow-(--shadow-sm)">
        {logo && !logoFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="h-full w-full object-contain p-1" onError={() => setLogoFailed(true)} />
        ) : (
          <span className="text-[14px] font-semibold text-accent">{initials || "É"}</span>
        )}
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-[16px] font-semibold tracking-[-0.015em]">{name}</h2>
        <p className="truncate text-[12.5px] text-muted">
          {classLabel ? `Classe de ${classLabel} · ` : ""}Pages et espaces de l&apos;établissement
        </p>
      </div>
    </div>
  );
}

/* ── Notices ──────────────────────────────────────────────────────────────── */

function Notice({ notice, now }: { notice: SchoolPage; now: Date }) {
  const author = notice.author || "Établissement";
  const when = dayLabel(notice.date, now);
  const date = parseDate(notice.date);
  const html = notice.bodyHtml?.trim() ?? "";

  return (
    <article className="px-3.5 py-3.5" aria-label={notice.title}>
      <header className="mb-2.5 flex items-center gap-2">
        <Avatar name={author} size={24} />
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{author}</span>
        {when && (
          <time
            dateTime={localISO(date)}
            title={longDate(date)}
            className="shrink-0 text-[11.5px] tabular-nums text-subtle"
          >
            {when}
          </time>
        )}
      </header>
      {html ? (
        // Sanitized server-side: scripts, handlers and javascript: URLs removed.
        <RichText
          html={html}
          collapsedHeight={isLong(html) ? 240 : undefined}
          className="max-w-[72ch] [&_img]:mx-auto"
        />
      ) : (
        <p className="text-[12.5px] italic text-muted">Aucun contenu détaillé.</p>
      )}
    </article>
  );
}

function NoticesSkeleton() {
  return (
    <div className="divide-y divide-separator" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="flex flex-col gap-2.5 px-3.5 py-3.5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-6 rounded-full" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

/* ── Workspaces ───────────────────────────────────────────────────────────── */

function WorkspaceRow({ workspace: w, now }: { workspace: SchoolPage; now: Date }) {
  const [open, setOpen] = useState(false);
  const html = w.bodyHtml?.trim() ?? "";
  const created = dayLabel(w.date, now);
  const meta = [
    w.memberCount != null ? plural(w.memberCount, "membre", "membres") : null,
    w.author ? `par ${w.author}` : null,
    // "le 28 nov." for a date, "hier" / "aujourd'hui" otherwise.
    created ? `créé ${/^\d/.test(created) ? "le " : ""}${created.toLowerCase()}` : null,
  ].filter(Boolean);

  const body = (
    <>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
        <Icon name="Folder" size={14} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{w.title}</span>
        {meta.length > 0 && <span className="block truncate text-[12px] text-muted">{meta.join(" · ")}</span>}
      </span>
      {w.isMember && <Badge tone="success">Membre</Badge>}
    </>
  );

  if (!html) {
    return <div className="flex items-center gap-2.5 px-3.5 py-2">{body}</div>;
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cx(
          "group flex w-full items-center gap-2.5 px-3.5 py-2 text-left transition-colors duration-100",
          open ? "bg-surface-2" : "hover:bg-surface-2"
        )}
      >
        {body}
        <Icon
          name="ChevronRight"
          size={13}
          className={cx(
            "shrink-0 text-subtle transition-transform duration-200 ease-(--ease-out)",
            open ? "rotate-90" : "group-hover:translate-x-0.5"
          )}
        />
      </button>
      <Collapse open={open}>
        <div className="border-t border-separator bg-background/60 px-3.5 pb-3.5 pt-3">
          {/* Sanitized server-side. */}
          <RichText html={html} className="text-[12.5px]" />
        </div>
      </Collapse>
    </div>
  );
}
