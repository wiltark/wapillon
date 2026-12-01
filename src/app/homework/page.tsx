"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Header from "@/components/Header";
import { Segmented } from "@/components/kit";
import { HomeworkView, type HomeworkFilter } from "@/components/homework/HomeworkView";
import { useApiData } from "@/lib/auth-context";
import { addDays, isSameDay, parseDate, startOfDay } from "@/lib/dates";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { HomeworkEntry } from "@/lib/services/types";

export default function HomeworkPage() {
  const now = useMemo(() => new Date(), []);
  const wide = useMediaQuery("(min-width: 1280px)");
  const { data, loading, error } = useApiData<HomeworkEntry[]>("/api/homework", []);

  // Local overrides on top of the server list, so a tick shows at once.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [saveError, setSaveError] = useState<string | null>(null);
  const [filter, setFilter] = useState<HomeworkFilter>("pending");

  const items = data.map((h) => (h.id in overrides ? { ...h, done: overrides[h.id] } : h));
  const pending = items.filter((h) => !h.done);
  const tomorrow = addDays(startOfDay(now), 1);
  const forTomorrow = pending.filter((h) => isSameDay(parseDate(h.dueDate), tomorrow)).length;

  const errorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(errorTimer.current), []);

  const toggle = async (hw: HomeworkEntry) => {
    if (saving.has(hw.id)) return;
    const next = !hw.done;
    setOverrides((o) => ({ ...o, [hw.id]: next }));
    setSaving((s) => new Set(s).add(hw.id));
    setSaveError(null);
    try {
      const res = await fetch("/api/homework", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: hw.id, done: next }),
      });
      if (!res.ok) throw new Error();
    } catch {
      // Put it back the way the server still has it, and say so.
      setOverrides((o) => ({ ...o, [hw.id]: !next }));
      setSaveError("Le changement n'a pas pu être enregistré. Réessayez.");
      clearTimeout(errorTimer.current);
      errorTimer.current = setTimeout(() => setSaveError(null), 5000);
    } finally {
      setSaving((s) => {
        const copy = new Set(s);
        copy.delete(hw.id);
        return copy;
      });
    }
  };

  const subtitle = loading
    ? undefined
    : pending.length === 0
      ? "Tout est fait"
      : `${pending.length} à faire${forTomorrow ? ` · ${forTomorrow} pour demain` : ""}`;

  return (
    <>
      <Header
        title="Devoirs"
        subtitle={subtitle}
        actions={
          <Segmented
            size="sm"
            label="Afficher"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "pending", label: "À faire" },
              { value: "done", label: "Faits" },
              { value: "all", label: "Tous" },
            ]}
          />
        }
      />
      <HomeworkView
        items={items}
        loading={loading}
        error={error}
        now={now}
        filter={filter}
        wide={wide}
        saving={saving}
        saveError={saveError}
        onToggle={toggle}
      />
    </>
  );
}
