"use client";

import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { Empty, IconButton, Spinner, cx } from "@/components/kit";
import type { CloudItem } from "@/lib/services/ecoledirecte";

/* ── File types ───────────────────────────────────────────────────────────── */

type PreviewKind = "pdf" | "image" | "video" | "audio";

const KINDS = new Map<string, PreviewKind>([
  ["pdf", "pdf"],
  ["jpg", "image"],
  ["jpeg", "image"],
  ["png", "image"],
  ["gif", "image"],
  ["webp", "image"],
  ["svg", "image"],
  ["bmp", "image"],
  ["mp4", "video"],
  ["webm", "video"],
  ["mov", "video"],
  ["m4v", "video"],
  ["mp3", "audio"],
  ["wav", "audio"],
  ["ogg", "audio"],
  ["m4a", "audio"],
]);

/** "pdf" for "Cours.PDF"; "" when the name has no extension. */
export function extOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : "";
}

/** Files the browser can show inline: PDF, images, video and audio. */
export const canPreview = (name: string) => KINDS.has(extOf(name));

/** Download link through our proxy; `view` asks for an inline render instead. */
export function fileUrl(file: Pick<CloudItem, "id" | "name">, view = false): string {
  return `/api/homework/document?id=${encodeURIComponent(file.id)}&name=${encodeURIComponent(file.name)}${
    view ? "&view=1" : ""
  }`;
}

/* ── Viewer ───────────────────────────────────────────────────────────────── */

/**
 * Full-screen viewer for the previewable files of a folder. Arrows move
 * between them, Escape closes, and focus returns where it was on close.
 */
export function FilePreview({
  files,
  index,
  onIndex,
  onClose,
  describe,
}: {
  files: CloudItem[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** One line under the name: size and date. */
  describe: (file: CloudItem) => string;
}) {
  const file = files[index];
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const many = files.length > 1;
  // Wraps around, so neither arrow is ever disabled (and focus never drops).
  const prev = () => onIndex((index - 1 + files.length) % files.length);
  const next = () => onIndex((index + 1) % files.length);

  // Focus moves into the dialog and the page behind stops scrolling; both are
  // restored on close.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  // On the document rather than the dialog: Escape must work even when focus
  // has left it (a click on the dark backdrop of an image, for instance).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (!many || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      // Arrows seek inside a focused video or audio player.
      if (e.target instanceof Element && e.target.closest("video, audio")) return;
      e.preventDefault();
      const step = e.key === "ArrowLeft" ? -1 : 1;
      onIndex((index + step + files.length) % files.length);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [many, index, files.length, onClose, onIndex]);

  if (!file) return null;
  const meta = describe(file);

  return (
    <div className="fixed inset-0 z-[60] flex justify-center sm:p-6">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fermer l'aperçu"
        onClick={onClose}
        className="sc-fade-in absolute inset-0 cursor-default bg-black/60"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(e) => e.key === "Tab" && trapFocus(e, dialogRef.current)}
        className="sc-rise relative flex w-full max-w-[1100px] flex-col overflow-hidden bg-surface shadow-(--shadow-md) outline-none sm:rounded-[8px] sm:border sm:border-border"
      >
        <header className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-2 sm:px-3">
          <IconButton icon="Cross" label="Fermer l'aperçu" onClick={onClose} />
          <div className="min-w-0 flex-1 px-1.5">
            <h2 id={titleId} className="truncate text-[13px] font-semibold leading-tight">
              {file.name}
            </h2>
            {meta && <p className="truncate text-[11.5px] leading-tight text-muted">{meta}</p>}
          </div>
          {many && (
            <>
              <span className="hidden px-1 text-[12px] tabular-nums text-muted sm:inline">
                {index + 1} sur {files.length}
              </span>
              <IconButton icon="ChevronLeft" label="Fichier précédent" onClick={prev} />
              <IconButton icon="ChevronRight" label="Fichier suivant" onClick={next} />
            </>
          )}
          <a
            href={fileUrl(file)}
            download={file.name}
            aria-label={`Télécharger ${file.name}`}
            className="sc-press ml-1 inline-flex h-8 shrink-0 items-center gap-2 rounded-(--radius) bg-accent px-2.5 text-[13px] font-medium text-(--accent-foreground) shadow-(--shadow-sm) transition-[filter,transform] duration-100 hover:brightness-[1.08]"
          >
            <Icon name="Download" size={15} />
            <span className="hidden sm:inline">Télécharger</span>
          </a>
        </header>

        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-surface-2 p-2 sm:p-4">
          {/* Keyed so the loading state starts over for each file. */}
          <PreviewBody key={file.id} file={file} />
        </div>
      </div>
    </div>
  );
}

function PreviewBody({ file }: { file: CloudItem }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const kind = KINDS.get(extOf(file.name));
  const src = fileUrl(file, true);
  const ready = () => setState("ready");
  const failed = () => setState("error");

  if (!kind || state === "error") {
    return (
      <div className="rounded-[8px] border border-border bg-surface">
        <Empty icon="Document" title="Aperçu impossible">
          Ce fichier ne peut pas être affiché ici. Téléchargez-le pour l&apos;ouvrir.
        </Empty>
      </div>
    );
  }

  return (
    <>
      {state === "loading" && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted">
          <Spinner size={18} />
          <span className="sr-only">Chargement de l&apos;aperçu…</span>
        </span>
      )}
      {kind === "pdf" && (
        <iframe
          src={src}
          title={file.name}
          onLoad={ready}
          className="h-full w-full rounded-[6px] border border-border bg-surface"
        />
      )}
      {kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={file.name}
          onLoad={ready}
          onError={failed}
          className={cx(
            "max-h-full max-w-full rounded-[6px] object-contain transition-opacity duration-200",
            state === "loading" && "opacity-0"
          )}
        />
      )}
      {kind === "video" && (
        <video
          src={src}
          controls
          autoPlay
          onLoadedMetadata={ready}
          onError={failed}
          className="max-h-full max-w-full rounded-[6px]"
        />
      )}
      {kind === "audio" && (
        <audio src={src} controls onLoadedMetadata={ready} onError={failed} className="w-full max-w-lg" />
      )}
    </>
  );
}

/** Keeps Tab and Shift+Tab inside the dialog. */
function trapFocus(e: React.KeyboardEvent, root: HTMLElement | null) {
  if (!root) return;
  const nodes = [
    ...root.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), iframe, video[controls], audio[controls]"),
  ];
  if (nodes.length === 0) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === root)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}
