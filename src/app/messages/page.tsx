"use client";

import { useMemo, useState } from "react";
import Header from "@/components/Header";
import { MessagesView } from "@/components/messages/MessagesView";
import { useApiData } from "@/lib/auth-context";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { MessageEntry, MessageFolder } from "@/lib/services/types";

interface Inbox {
  messages: MessageEntry[];
  folders: MessageFolder[];
}

/**
 * École Directe's school years, as the "millésime" it expects: the year a
 * school year starts in, e.g. "2024" for 2024-2025. Current year first, then
 * back three — ED rarely keeps mailboxes further back than that.
 */
function schoolYearOptions(now: Date): { value: string; label: string }[] {
  // Before July, we're still in the school year that started last calendar year.
  const currentStart = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return Array.from({ length: 4 }, (_, i) => {
    const start = currentStart - i;
    return { value: String(start), label: `${start}-${start + 1}` };
  });
}

export default function MessagesPage() {
  const now = useMemo(() => new Date(), []);
  const years = useMemo(() => schoolYearOptions(now), [now]);
  const wide = useMediaQuery("(min-width: 1024px)");

  const [year, setYear] = useState("");
  const [folder, setFolder] = useState("inbox");
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bodies, setBodies] = useState<Record<string, MessageEntry>>({});
  const [bodyLoading, setBodyLoading] = useState<string | null>(null);
  // ED marks a message read when its body is fetched; mirror that at once.
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());

  const params = new URLSearchParams();
  if (year) params.set("year", year);
  if (folder !== "inbox") params.set("folder", folder);
  const qs = params.toString();
  const { data, loading, error } = useApiData<Inbox>(`/api/messages${qs ? `?${qs}` : ""}`, {
    messages: [],
    folders: [],
  });

  const messages = data.messages.map((m) => (readIds.has(m.id) && !m.read ? { ...m, read: true } : m));
  const unread = messages.filter((m) => !m.read).length;

  /** Bodies aren't in the list response; fetch once, on first open. */
  const open = async (id: string) => {
    setSelectedId(id);
    setReadIds((s) => new Set(s).add(id));
    if (bodies[id]) return;
    setBodyLoading(id);
    try {
      const res = await fetch(`/api/messages?id=${encodeURIComponent(id)}`);
      if (res.ok) {
        const full: MessageEntry | null = await res.json();
        if (full) setBodies((prev) => ({ ...prev, [id]: full }));
      }
    } catch {
      // The preview stays on screen; nothing else to do.
    } finally {
      setBodyLoading(null);
    }
  };

  // The list entry, completed by the full body once it has been fetched.
  const listed = selectedId ? messages.find((m) => m.id === selectedId) : undefined;
  const full = selectedId ? bodies[selectedId] : undefined;
  const selected: MessageEntry | null = listed ? { ...listed, ...full, read: true } : (full ?? null);

  const reset = () => setSelectedId(null);

  return (
    <>
      <Header
        title="Messagerie"
        subtitle={
          loading
            ? undefined
            : unread > 0
              ? `${unread} non lu${unread > 1 ? "s" : ""} · ${messages.length} messages`
              : `${messages.length} message${messages.length > 1 ? "s" : ""}`
        }
      />
      <MessagesView
        messages={messages}
        folders={data.folders}
        loading={loading}
        error={error}
        now={now}
        folder={folder}
        onFolder={(f) => {
          setFolder(f);
          reset();
        }}
        year={year}
        years={years}
        onYear={(y) => {
          setYear(y);
          reset();
        }}
        query={query}
        onQuery={setQuery}
        unreadOnly={unreadOnly}
        onUnreadOnly={setUnreadOnly}
        selected={selected}
        bodyLoading={bodyLoading === selectedId}
        onOpen={open}
        onClose={reset}
        wide={wide}
      />
    </>
  );
}
