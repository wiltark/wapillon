"use client";

import { useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import {
  Alert,
  Button,
  Empty,
  FilterChips,
  ListSkeleton,
  Page,
  TextField,
  type ChipOption,
} from "@/components/kit";
import { isValidDate, parseDate } from "@/lib/dates";
import type { SchoolDocument } from "@/lib/services/ecoledirecte";

export interface DocumentsViewProps {
  documents: SchoolDocument[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/** Category keys as École Directe names them, with a readable label and a fixed order. */
const CATEGORIES: Record<string, { label: string; icon: IconName; order: number }> = {
  notes: { label: "Bulletins et relevés", icon: "Grades", order: 0 },
  viescolaire: { label: "Vie scolaire", icon: "Shield", order: 1 },
  administratifs: { label: "Administratif", icon: "Folder", order: 2 },
  inscriptions: { label: "Inscriptions", icon: "Pen", order: 3 },
  factures: { label: "Factures", icon: "PiggyBank", order: 4 },
};

function categoryOf(key: string): { label: string; icon: IconName; order: number } {
  const known = CATEGORIES[key];
  if (known) return known;
  // A category this app does not know yet: its key, made readable.
  const label = key ? key.charAt(0).toUpperCase() + key.slice(1) : "Autres";
  return { label, icon: "Document", order: 99 };
}

const FULL_DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
/** "15 janv. 2025", or "" when there is no readable date. */
const fullDate = (raw?: string) => {
  const d = parseDate(raw);
  return isValidDate(d) ? FULL_DATE.format(d) : "";
};

const timeOf = (doc: SchoolDocument) => {
  const t = parseDate(doc.date).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/** Case- and accent-insensitive, so "releve" finds "Relevé". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const fileUrl = (doc: SchoolDocument) => `/api/homework/document?id=${doc.id}&name=${encodeURIComponent(doc.name)}`;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

interface Group {
  key: string;
  label: string;
  icon: IconName;
  items: SchoolDocument[];
}

/** By category in a fixed order, newest first inside each. */
function groupByCategory(docs: SchoolDocument[]): Group[] {
  const map = new Map<string, SchoolDocument[]>();
  for (const doc of docs) map.set(doc.type, [...(map.get(doc.type) ?? []), doc]);
  return [...map.entries()]
    .map(([key, items]) => ({ key, ...categoryOf(key), items: items.sort((a, b) => timeOf(b) - timeOf(a)) }))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "fr"));
}

export function DocumentsView({ documents, loading, error, onRetry }: DocumentsViewProps) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");

  if (error) {
    return (
      <Page>
        {/* Wrapped: the page's stagger would otherwise replace the alert's own entrance. */}
        <div>
          <Alert title="Documents indisponibles">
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

  const all = groupByCategory(documents);
  const needle = fold(query.trim());
  const visible = documents.filter(
    (d) => (category === "all" || d.type === category) && (!needle || fold(d.name).includes(needle))
  );
  const groups = groupByCategory(visible);
  const recent = [...documents]
    .filter((d) => timeOf(d) > 0)
    .sort((a, b) => timeOf(b) - timeOf(a))
    .slice(0, 4);
  const showRecent = !loading && category === "all" && !needle && documents.length > 6 && recent.length === 4;

  const chips: ChipOption<string>[] = [
    { value: "all", label: "Tous", count: documents.length },
    ...all.map((g) => ({ value: g.key, label: g.label, count: g.items.length })),
  ];
  const listTitle = category === "all" ? "Tous les documents" : categoryOf(category).label;

  return (
    <Page>
      {showRecent && <Recent docs={recent} />}

      {!loading && documents.length > 0 && (chips.length > 2 || documents.length > 6) && (
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          {chips.length > 2 && (
            <div className="min-w-0 flex-1">
              <FilterChips
                label="Filtrer par catégorie"
                options={chips}
                value={category}
                allValue="all"
                onChange={setCategory}
              />
            </div>
          )}
          {documents.length > 6 && (
            <TextField
              type="search"
              icon="Search"
              placeholder="Rechercher un document"
              aria-label="Rechercher un document"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="md:ml-auto md:w-64"
            />
          )}
        </div>
      )}

      {/* overflow-clip, not hidden: hidden would pin the category headings inside the list. */}
      <section className="overflow-clip rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)">
        <header className="flex h-10 items-center gap-2 border-b border-separator px-3.5">
          <h2 className="truncate text-[12.5px] font-semibold">{listTitle}</h2>
          {!loading && (
            <span className="shrink-0 text-[12px] tabular-nums text-muted">
              {plural(visible.length, "fichier", "fichiers")}
            </span>
          )}
        </header>
        {loading ? (
          <ListSkeleton rows={6} />
        ) : documents.length === 0 ? (
          <Empty icon="Document" title="Aucun document">
            L&apos;établissement n&apos;a publié aucun document pour le moment.
          </Empty>
        ) : groups.length === 0 ? (
          <Empty
            icon="Search"
            title="Aucun résultat"
            action={
              <Button
                size="sm"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
              >
                Tout afficher
              </Button>
            }
          >
            {needle ? `Aucun document ne correspond à « ${query.trim()} ».` : "Aucun document dans cette catégorie."}
          </Empty>
        ) : (
          groups.map((group) => (
            <div key={group.key}>
              {groups.length > 1 && (
                <div className="sticky top-12 z-10 flex h-8 items-center gap-2 border-b border-separator bg-surface-2/95 px-3.5 backdrop-blur-sm">
                  <span className="truncate text-[12px] font-semibold text-muted">{group.label}</span>
                  <span className="ml-auto shrink-0 text-[11.5px] tabular-nums text-subtle">{group.items.length}</span>
                </div>
              )}
              <ul className="divide-y divide-separator">
                {group.items.map((doc, i) => (
                  <li key={doc.id} className="sc-rise" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
                    <DocumentRow doc={doc} icon={group.icon} />
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </Page>
  );
}

/* ── Rows ─────────────────────────────────────────────────────────────────── */

function DocumentRow({ doc, icon }: { doc: SchoolDocument; icon: IconName }) {
  const date = fullDate(doc.date);
  return (
    <div className="flex items-center gap-1 pr-2 transition-colors duration-100 hover:bg-surface-2">
      {/* The row downloads; opening in a tab is the separate button on the right. */}
      <a
        href={fileUrl(doc)}
        download={doc.name}
        aria-label={`Télécharger « ${doc.name} »${date ? `, ${date}` : ""}`}
        className="group/file flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5 pr-1.5"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
          <Icon name={icon} size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{doc.name}</span>
          {date && <span className="block truncate text-[12px] text-muted">{date}</span>}
        </span>
        <Icon
          name="Download"
          size={14}
          className="text-subtle transition-transform duration-200 group-hover/file:translate-y-0.5"
        />
      </a>
      <a
        href={`${fileUrl(doc)}&view=1`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Ouvrir « ${doc.name} » dans un nouvel onglet`}
        title="Ouvrir dans un nouvel onglet"
        className="sc-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius) text-muted transition-[background-color,color,transform] duration-100 hover:bg-surface-3 hover:text-foreground"
      >
        <Icon name="ExternalLink" size={14} />
      </a>
    </div>
  );
}

function Recent({ docs }: { docs: SchoolDocument[] }) {
  return (
    <section aria-labelledby="recent-docs" className="flex flex-col gap-2">
      <h2 id="recent-docs" className="text-[12.5px] font-semibold">
        Derniers ajouts
      </h2>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {docs.map((doc, i) => {
          const cat = categoryOf(doc.type);
          return (
            <li key={doc.id} className="sc-rise min-w-0" style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}>
              <a
                href={fileUrl(doc)}
                download={doc.name}
                aria-label={`Télécharger « ${doc.name} »`}
                className="group/card flex h-full min-w-0 flex-col gap-2 rounded-[8px] border border-border bg-surface p-3 shadow-(--shadow-sm) transition-[background-color,border-color] duration-100 hover:border-[color-mix(in_oklch,var(--border),var(--foreground)_15%)] hover:bg-surface-2"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
                    <Icon name={cat.icon} size={15} />
                  </span>
                  <Icon
                    name="Download"
                    size={14}
                    className="text-subtle transition-transform duration-200 group-hover/card:translate-y-0.5"
                  />
                </span>
                <span className="line-clamp-2 text-[13px] font-medium leading-snug">{doc.name}</span>
                <span className="mt-auto truncate text-[11.5px] text-muted">
                  {[cat.label, fullDate(doc.date)].filter(Boolean).join(" · ")}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

