"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Header from "@/components/Header";
import { Button } from "@/components/kit";
import {
  CloudView,
  formatSize,
  resolvePath,
  treeStats,
  type UploadState,
} from "@/components/cloud/CloudView";
import { useApiData } from "@/lib/auth-context";
import type { CloudItem } from "@/lib/services/ecoledirecte";

/** POST with upload progress, which fetch() cannot report. */
function postWithProgress(url: string, body: FormData, onProgress: (ratio: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = "L'envoi a échoué.";
      try {
        const json = JSON.parse(xhr.responseText) as { error?: string };
        if (json.error) message = json.error;
      } catch {
        // Not JSON: keep the generic message.
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("Connexion impossible. Vérifiez votre réseau et réessayez."));
    xhr.send(body);
  });
}

export default function CloudPage() {
  const now = useMemo(() => new Date(), []);
  const { data, loading, error, refetch } = useApiData<CloudItem | null>("/api/cloud", null);
  const root = data?.id ? data : null;

  // Folder ids from the root down; resolved against the tree on every render
  // so a folder that disappears after a refresh simply drops off the path.
  const [path, setPath] = useState<string[]>([]);
  const trail = useMemo(() => resolvePath(root, path), [root, path]);
  const folder = trail.length ? trail[trail.length - 1] : root;
  const inTrash = trail.some((f) => f.isTrash);

  const [upload, setUpload] = useState<UploadState>({ status: "idle" });
  const busy = upload.status === "sending" || upload.status === "saving";
  const inputRef = useRef<HTMLInputElement>(null);
  const last = useRef<{ file: File; folderId: string } | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(doneTimer.current), []);

  const send = async (file: File, folderId: string) => {
    last.current = { file, folderId };
    clearTimeout(doneTimer.current);
    setUpload({ status: "sending", name: file.name, progress: 0 });

    const form = new FormData();
    form.append("file", file);
    form.append("folderId", folderId);
    try {
      await postWithProgress("/api/cloud/upload", form, (ratio) =>
        // Once every byte has left, the server still has to hand it to École Directe.
        setUpload(
          ratio < 1
            ? { status: "sending", name: file.name, progress: ratio }
            : { status: "saving", name: file.name }
        )
      );
      await refetch();
      setUpload({ status: "done", name: file.name });
      doneTimer.current = setTimeout(() => setUpload({ status: "idle" }), 6000);
    } catch (err) {
      setUpload({
        status: "error",
        name: file.name,
        message: err instanceof Error ? err.message : "Erreur inconnue",
      });
    }
  };

  const stats = treeStats(root);
  const subtitle = root
    ? `${stats.files} fichier${stats.files > 1 ? "s" : ""}${stats.bytes ? ` · ${formatSize(stats.bytes)}` : ""}`
    : undefined;

  return (
    <>
      <Header
        title="Cloud"
        subtitle={subtitle}
        actions={
          <Button
            variant="primary"
            size="sm"
            icon="Upload"
            loading={busy}
            disabled={!folder || inTrash}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? "Envoi…" : "Ajouter un fichier"}
          </Button>
        }
      />
      <input
        ref={inputRef}
        type="file"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so choosing the same file again still fires a change.
          e.target.value = "";
          if (file && folder && !busy) void send(file, folder.id);
        }}
      />
      <CloudView
        root={root}
        loading={loading}
        error={error}
        now={now}
        trail={trail}
        onNavigate={setPath}
        upload={upload}
        onRetryUpload={() => {
          if (last.current && !busy) void send(last.current.file, last.current.folderId);
        }}
        onDismissUpload={() => setUpload({ status: "idle" })}
      />
    </>
  );
}
