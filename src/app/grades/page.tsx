"use client";

import { useMemo, useState } from "react";
import Header from "@/components/Header";
import { Segmented } from "@/components/kit";
import { GradesView, type SortMode } from "@/components/grades/GradesView";
import { useApiData } from "@/lib/auth-context";
import type { Grade } from "@/lib/services/types";

/** Periods present in the grades, in school-year order, labelled as the school names them. */
function periodsOf(grades: Grade[]) {
  const seen = new Map<string, string>();
  for (const g of grades) if (g.period && !seen.has(g.period)) seen.set(g.period, g.periodLabel || g.period);
  return [...seen.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([value, label]) => ({ value, label }));
}

/** "1er Trimestre" → "T1", "2ème semestre" → "S2", anything else kept short. */
function shortPeriod(label: string): string {
  const n = label.match(/\d/)?.[0];
  if (n && /trimestre/i.test(label)) return `T${n}`;
  if (n && /semestre/i.test(label)) return `S${n}`;
  return label.length > 12 ? `${label.slice(0, 11)}…` : label;
}

export default function GradesPage() {
  const now = useMemo(() => new Date(), []);
  const { data, loading, error } = useApiData<Grade[]>("/api/grades", []);
  const [sort, setSort] = useState<SortMode>("recent");
  const [picked, setPicked] = useState<string | null>(null);

  const periods = periodsOf(data);
  // Until the user picks one, show the period of the most recent grade.
  const latest = [...data].sort((a, b) => b.date.localeCompare(a.date))[0]?.period;
  const period = picked ?? (periods.length > 1 && latest ? latest : "all");
  const label = period === "all" ? "Année" : periods.find((p) => p.value === period)?.label;

  return (
    <>
      <Header
        title="Notes"
        subtitle={loading ? undefined : label}
        actions={
          periods.length > 1 && (
            <Segmented
              size="sm"
              label="Période"
              value={period}
              onChange={setPicked}
              options={[
                ...periods.map((p) => ({ value: p.value, label: shortPeriod(p.label) })),
                { value: "all", label: "Année" },
              ]}
            />
          )
        }
      />
      <GradesView
        grades={data}
        loading={loading}
        error={error}
        now={now}
        period={period}
        sort={sort}
        onSort={setSort}
      />
    </>
  );
}
