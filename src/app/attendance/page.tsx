"use client";

import { useMemo } from "react";
import Header from "@/components/Header";
import { AttendanceView, attendanceSummary } from "@/components/attendance/AttendanceView";
import { useApiData } from "@/lib/auth-context";
import type { AttendanceEntry } from "@/lib/services/types";

export default function AttendancePage() {
  const now = useMemo(() => new Date(), []);
  const { data, loading, error, refetch } = useApiData<AttendanceEntry[]>("/api/attendance", []);

  const { total, justifiable, unjustified } = attendanceSummary(data);
  const status = unjustified
    ? ` · ${unjustified} non justifié${unjustified > 1 ? "s" : ""}`
    : justifiable
      ? " · tout est justifié"
      : "";
  const subtitle =
    loading || error
      ? undefined
      : total === 0
        ? "Aucun événement"
        : `${total} événement${total > 1 ? "s" : ""}${status}`;

  return (
    <>
      <Header title="Vie scolaire" subtitle={subtitle} />
      <AttendanceView records={data} loading={loading} error={error} now={now} onRetry={refetch} />
    </>
  );
}
