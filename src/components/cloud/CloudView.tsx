"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import {
  Alert,
  Badge,
  Button,
  Empty,
  IconButton,
  ListSkeleton,
  Meter,
  Page,
  Panel,
  Spinner,
  cx,
  formatNumber,
} from "@/components/kit";
import { formatHM, isValidDate, localISO, longDate, parseDate, relativeDay, shortDate } from "@/lib/dates";
import type { CloudItem } from "@/lib/services/ecoledirecte";
import { FilePreview, canPreview, extOf, fileUrl } from "./FilePreview";

/** Where the current upload is at; drives the status strip above the list. */
export type UploadState =
  | { status: "idle" }
  | { status: "sending"; name: string; progress: number }
  | { status: "saving"; name: string }
  | { status: "done"; name: string }
  | { status: "error"; name: string; message: string };

export interface CloudViewProps {
  root: CloudItem | null;
  loading: boolean;
  error?: string | null;
  now: Date;
  /** Folders from the root down to the one on screen, root excluded. */
  trail: CloudItem[];
  onNavigate: (ids: string[]) => void;
  upload: UploadState;
  onRetryUpload: () => void;
  onDismissUpload: () => void;
}

/* ── Helpers (also used by the page) ──────────────────────────────────────── */

/** "1,4 Mo" — French units and decimal comma; "" when unknown. */
export function formatSize(bytes?: number): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 ** 2) return `${formatNumber(bytes / 1024, 1)} Ko`;
  if (bytes < 1024 ** 3) return `${formatNumber(bytes / 1024 ** 2, 1)} Mo`;
  return `${formatNumber(bytes / 1024 ** 3, 1)} Go`;
}

/** The folders `ids` still points to, stopping at the first one that is gone. */
export function resolvePath(root: CloudItem | null, ids: string[]): CloudItem[] {
  const trail: CloudItem[] = [];
  let node = root;
  for (const id of ids) {
    const next = node?.children?.find((c) => c.kind === "folder" && c.id === id);
    if (!next) break;
    trail.push(next);
    node = next;
  }
  return trail;
}

/** Files and bytes below a folder, the trash left out. */
export function treeStats(node: CloudItem | null): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const child of node?.children ?? []) {
    if (child.isTrash) continue;
    if (child.kind === "file") {
      files += 1;
      bytes += child.size ?? 0;
    } else {
      const sub = treeStats(child);
      files += sub.files;
      bytes += sub.bytes;
    }
  }
  return { files, bytes };
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const nameOf = (item: CloudItem) => (item.isTrash ? "Corbeille" : item.name);

/** "Hier", "28 nov.", or "28 nov. 2025" for another year; "" when unknown. */
function dayLabel(value: string | undefined, now: Date): string {
  const date = parseDate(value);
  if (!isValidDate(date)) return "";
  if (date.getFullYear() !== now.getFullYear()) return `${shortDate(date)} ${date.getFullYear()}`;
  return relativeDay(date, now);
}

type SortKey = "name" | "date" | "size";
interface Sort {
  key: SortKey;
  dir: 1 | -1;
}

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const timeOf = (item: CloudItem) => {
  const t = parseDate(item.date).getTime();
  return Number.isNaN(t) ? 0 : t;
};

function sortItems(items: CloudItem[], { key, dir }: Sort): CloudItem[] {
  return [...items].sort((a, b) => {
    const primary =
      key === "date" ? timeOf(a) - timeOf(b) : key === "size" ? (a.size ?? 0) - (b.size ?? 0) : collator.compare(a.name, b.name);
    // Ties fall back to the name, always A→Z.
    return primary !== 0 ? primary * dir : collator.compare(a.name, b.name);
  });
}

/* ── View ─────────────────────────────────────────────────────────────────── */

export function CloudView({
  root,
  loading,
  error,
  now,
  trail,
  onNavigate,
  upload,
  onRetryUpload,
  onDismissUpload,
}: CloudViewProps) {
  const [sort, setSort] = useState<Sort>({ key: "name", dir: 1 });
  const [previewId, setPreviewId] = useState<string | null>(null);

  const folder = trail.length ? trail[trail.length - 1] : root;
  const inTrash = trail.some((f) => f.isTrash);
  const children = folder?.children ?? [];
  // The trash is a regular child ("CORBEILLE"), kept last instead of sorted in.
  const trash = children.find((c) => c.isTrash);
  const folders = sortItems(
    children.filter((c) => c.kind === "folder" && !c.isTrash),
    sort
  );
  const files = sortItems(
    children.filter((c) => c.kind === "file" && !c.isTrash),
    sort
  );
  const previewable = files.filter((f) => canPreview(f.name));
  const previewIndex = previewable.findIndex((f) => f.id === previewId);

  const ids = trail.map((f) => f.id);
  const go = (next: string[]) => {
    setPreviewId(null);
    onNavigate(next);
  };
  const justAdded = upload.status === "done" ? upload.name : null;
  const firstLoad = loading && !root;

  const changeSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));

  const describe = (item: CloudItem) => [formatSize(item.size), dayLabel(item.date, now)].filter(Boolean).join(" · ");

  const summary = [
    folders.length ? plural(folders.length, "dossier", "dossiers") : null,
    files.length ? plural(files.length, "fichier", "fichiers") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Page>
        {/* Where we are: ancestors as links, the current folder as the heading. */}
        <div className="flex min-w-0 flex-col gap-1">
          {trail.length > 0 && (
            <nav aria-label="Emplacement">
              <ol className="flex flex-wrap items-center gap-0.5 text-[12px] text-muted">
                <li className="flex min-w-0 items-center">
                  <CrumbButton onClick={() => go([])}>MonCloud</CrumbButton>
                </li>
                {trail.slice(0, -1).map((f, i) => (
                  <li key={f.id} className="flex min-w-0 items-center gap-0.5">
                    <Icon name="ChevronRight" size={11} className="text-subtle" />
                    <CrumbButton onClick={() => go(ids.slice(0, i + 1))}>{nameOf(f)}</CrumbButton>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="flex min-h-8 min-w-0 items-center gap-2">
            {trail.length > 0 && (
              <IconButton
                icon="ArrowLeft"
                label="Dossier parent"
                size="sm"
                onClick={() => go(ids.slice(0, -1))}
                className="-ml-1"
              />
            )}
            <h2 className="min-w-0 truncate text-[16px] font-semibold tracking-[-0.015em]">
              {trail.length ? nameOf(trail[trail.length - 1]) : "MonCloud"}
            </h2>
            {loading && root && (
              <span className="text-subtle">
                <Spinner size={13} />
                <span className="sr-only">Actualisation…</span>
              </span>
            )}
            {summary && <span className="ml-auto shrink-0 text-[12px] tabular-nums text-muted">{summary}</span>}
          </div>
          {inTrash && (
            <p className="text-[12px] text-muted">
              Fichiers supprimés de votre cloud. L&apos;ajout de fichiers est désactivé dans la corbeille.
            </p>
          )}
        </div>

        {/* Wrapped: the Page's own entrance would otherwise replace the alerts' animation. */}
        {upload.status !== "idle" && (
          <div>
            <UploadStatus upload={upload} onRetry={onRetryUpload} onDismiss={onDismissUpload} />
          </div>
        )}
        {error && root && (
          <div>
            <Alert tone="warning">Impossible d&apos;actualiser le cloud. La liste affichée peut être ancienne.</Alert>
          </div>
        )}

        <Panel flush>
          {firstLoad ? (
            <ListSkeleton rows={6} />
          ) : !root ? (
            <Empty icon="Folder" title="Cloud indisponible">
              {error || "Ce compte n'a pas d'espace de stockage, ou l'établissement ne l'a pas activé."}
            </Empty>
          ) : children.length === 0 ? (
            <Empty icon={inTrash ? "Trash" : "Folder"} title={inTrash ? "Corbeille vide" : "Dossier vide"}>
              {inTrash
                ? "Aucun fichier supprimé."
                : "Ajoutez-y un document avec le bouton « Ajouter un fichier »."}
            </Empty>
          ) : (
            <>
              <ColumnHeader sort={sort} onSort={changeSort} />
              <ul className="divide-y divide-separator">
                {folders.map((f, i) => (
                  <FolderRow key={f.id} folder={f} now={now} index={i} onOpen={() => go([...ids, f.id])} />
                ))}
                {files.map((f, i) => (
                  <FileRow
                    key={f.id}
                    file={f}
                    now={now}
                    index={folders.length + i}
                    isNew={f.name === justAdded}
                    onPreview={canPreview(f.name) ? () => setPreviewId(f.id) : undefined}
                  />
                ))}
                {trash && (
                  <FolderRow
                    folder={trash}
                    now={now}
                    index={folders.length + files.length}
                    onOpen={() => go([...ids, trash.id])}
                  />
                )}
              </ul>
            </>
          )}
        </Panel>
      </Page>

      {previewIndex >= 0 && (
        <FilePreview
          files={previewable}
          index={previewIndex}
          onIndex={(i) => setPreviewId(previewable[i]?.id ?? null)}
          onClose={() => setPreviewId(null)}
          describe={describe}
        />
      )}
    </>
  );
}

function CrumbButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="max-w-[180px] truncate rounded-[4px] px-1 py-0.5 transition-colors duration-100 hover:bg-surface-2 hover:text-foreground"
    >
      {children}
    </button>
  );
}

/* ── Upload feedback ──────────────────────────────────────────────────────── */

function UploadStatus({
  upload,
  onRetry,
  onDismiss,
}: {
  upload: UploadState;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  if (upload.status === "sending" || upload.status === "saving") {
    const pct = upload.status === "sending" ? Math.round(upload.progress * 100) : 100;
    return (
      <section
        role="status"
        className="flex flex-col gap-2 rounded-[8px] border border-border bg-surface px-3.5 py-2.5 shadow-(--shadow-sm)"
      >
        <div className="flex items-center gap-2.5 text-[12.5px]">
          <span className="text-accent">
            <Spinner size={14} />
          </span>
          <span className="min-w-0 flex-1 truncate">
            {upload.status === "sending" ? "Envoi de " : "Enregistrement dans le cloud de "}
            <span className="font-medium">«&nbsp;{upload.name}&nbsp;»</span>
          </span>
          <span className="shrink-0 tabular-nums text-muted">
            {upload.status === "sending" ? `${pct} %` : "Presque terminé…"}
          </span>
        </div>
        <Meter value={pct} max={100} label="Progression de l'envoi" />
      </section>
    );
  }

  if (upload.status === "done") {
    return (
      <Alert tone="success">
        <span className="font-medium">«&nbsp;{upload.name}&nbsp;»</span> a été ajouté à ce dossier.
      </Alert>
    );
  }

  if (upload.status === "error") {
    return (
      <Alert key={upload.message} title={`Échec de l'envoi de « ${upload.name} »`}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span>{upload.message}</span>
          <span className="flex gap-1">
            <Button size="sm" icon="Upload" onClick={onRetry}>
              Réessayer
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              Fermer
            </Button>
          </span>
        </span>
      </Alert>
    );
  }

  return null;
}

/* ── List ─────────────────────────────────────────────────────────────────── */

const LABELS: Record<SortKey, string> = { name: "Nom", date: "Modifié", size: "Taille" };

function ColumnHeader({ sort, onSort }: { sort: Sort; onSort: (key: SortKey) => void }) {
  const column = (key: SortKey, className: string) => {
    const on = sort.key === key;
    return (
      <span className={cx("flex shrink-0", className)}>
        <button
          type="button"
          onClick={() => onSort(key)}
          aria-pressed={on}
          aria-label={`Trier par ${LABELS[key].toLowerCase()}${
            on ? (sort.dir === 1 ? ", ordre croissant" : ", ordre décroissant") : ""
          }`}
          className={cx(
            "-mx-1 flex items-center gap-1 rounded-[4px] px-1 py-0.5 transition-colors duration-100 hover:text-foreground",
            on && "text-foreground"
          )}
        >
          {LABELS[key]}
          {on && <Icon name={sort.dir === 1 ? "ArrowUp" : "ArrowDown"} size={11} />}
        </button>
      </span>
    );
  };

  return (
    <div className="hidden h-8 items-center gap-3 border-b border-separator bg-surface-2 pl-3.5 pr-2 text-[12px] font-medium text-muted sm:flex">
      {column("name", "min-w-0 flex-1")}
      {column("date", "w-28")}
      {column("size", "w-24 justify-end")}
      <span className="w-8 shrink-0" aria-hidden="true" />
    </div>
  );
}

const ROW = "flex min-w-0 flex-1 items-center gap-3 py-2 pl-3.5 text-left";

function Glyph({ item }: { item: CloudItem }) {
  const tile = "flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius)";
  if (item.isTrash) {
    return (
      <span className={cx(tile, "bg-surface-2 text-muted")}>
        <Icon name="Trash" size={14} />
      </span>
    );
  }
  if (item.kind === "folder") {
    return (
      <span className={cx(tile, "bg-accent-soft text-accent")}>
        <Icon name="Folder" size={14} />
      </span>
    );
  }
  const ext = extOf(item.name);
  return (
    <span className={cx(tile, "bg-surface-2 text-muted")} aria-hidden="true">
      {ext && ext.length <= 4 ? (
        <span className="text-[9px] font-semibold leading-none">{ext.toUpperCase()}</span>
      ) : (
        <Icon name="Document" size={14} />
      )}
    </span>
  );
}

function DateCell({ value, now }: { value?: string; now: Date }) {
  const date = parseDate(value);
  const label = dayLabel(value, now);
  return (
    <span className="hidden w-28 shrink-0 truncate text-[12px] tabular-nums text-muted sm:block">
      {label ? (
        <time dateTime={localISO(date)} title={`${longDate(date)} à ${formatHM(date)}`}>
          {label}
        </time>
      ) : (
        "—"
      )}
    </span>
  );
}

function FolderRow({
  folder,
  now,
  index,
  onOpen,
}: {
  folder: CloudItem;
  now: Date;
  index: number;
  onOpen: () => void;
}) {
  const count = folder.children?.length ?? 0;
  const contents = count ? plural(count, "élément", "éléments") : "Vide";
  const date = dayLabel(folder.date, now);
  return (
    <li className="sc-rise" style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}>
      <button
        type="button"
        onClick={onOpen}
        className={cx(
          ROW,
          "group w-full pr-2 transition-colors duration-100 hover:bg-surface-2",
          folder.isTrash && "text-muted"
        )}
      >
        <Glyph item={folder} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{nameOf(folder)}</span>
          <span className="block truncate text-[12px] text-muted sm:hidden">
            {[contents, date].filter(Boolean).join(" · ")}
          </span>
        </span>
        <DateCell value={folder.date} now={now} />
        <span className="hidden w-24 shrink-0 text-right text-[12px] tabular-nums text-muted sm:block">{contents}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center text-subtle">
          <Icon
            name="ChevronRight"
            size={13}
            className="transition-transform duration-150 ease-(--ease-out) group-hover:translate-x-0.5"
          />
        </span>
      </button>
    </li>
  );
}

function FileRow({
  file,
  now,
  index,
  isNew,
  onPreview,
}: {
  file: CloudItem;
  now: Date;
  index: number;
  isNew: boolean;
  /** Absent when the browser cannot show the file: the row downloads it. */
  onPreview?: () => void;
}) {
  const size = formatSize(file.size);
  const date = dayLabel(file.date, now);
  const href = fileUrl(file);

  const content = (
    <>
      <Glyph item={file} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-medium">{file.name}</span>
          {isNew && <Badge tone="accent">Ajouté</Badge>}
        </span>
        {(size || date) && (
          <span className="block truncate text-[12px] text-muted sm:hidden">{[size, date].filter(Boolean).join(" · ")}</span>
        )}
      </span>
      <DateCell value={file.date} now={now} />
      <span className="hidden w-24 shrink-0 text-right text-[12px] tabular-nums text-muted sm:block">{size || "—"}</span>
    </>
  );

  return (
    <li
      className={cx(
        "sc-rise group flex items-center transition-colors duration-100",
        isNew ? "bg-accent-soft" : "hover:bg-surface-2"
      )}
      style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}
    >
      {onPreview ? (
        <>
          <button type="button" onClick={onPreview} aria-haspopup="dialog" title="Aperçu" className={ROW}>
            {content}
          </button>
          <a
            href={href}
            download={file.name}
            aria-label={`Télécharger ${file.name}`}
            title="Télécharger"
            className="sc-press ml-3 mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius) text-subtle transition-[background-color,color,transform] duration-100 hover:bg-surface-3 hover:text-foreground"
          >
            <Icon name="Download" size={15} />
          </a>
        </>
      ) : (
        <a href={href} download={file.name} title="Télécharger" className={cx(ROW, "pr-2")}>
          {content}
          <span className="flex h-8 w-8 shrink-0 items-center justify-center text-subtle">
            <Icon
              name="Download"
              size={15}
              className="transition-transform duration-150 ease-(--ease-out) group-hover:translate-y-0.5"
            />
          </span>
        </a>
      )}
    </li>
  );
}
