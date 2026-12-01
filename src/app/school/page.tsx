"use client";

import { useMemo } from "react";
import Header from "@/components/Header";
import { SchoolView } from "@/components/school/SchoolView";
import { useApiData, useAuth } from "@/lib/auth-context";
import type { SchoolPage } from "@/lib/services/ecoledirecte";

export default function SchoolPagesPage() {
  const { session } = useAuth();
  const now = useMemo(() => new Date(), []);
  const { data, loading, error } = useApiData<SchoolPage[]>("/api/school", []);
  const pages = Array.isArray(data) ? data : [];

  const notices = pages.filter((p) => p.kind === "notice").length;
  const workspaces = pages.length - notices;
  const subtitle =
    loading || error || pages.length === 0
      ? session?.student?.school || undefined
      : [
          notices ? `${notices} information${notices > 1 ? "s" : ""}` : null,
          workspaces ? `${workspaces} espace${workspaces > 1 ? "s" : ""}` : null,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <>
      <Header title="Vie de la classe" subtitle={subtitle} />
      <SchoolView
        pages={pages}
        loading={loading}
        error={error}
        now={now}
        schoolName={session?.student?.school || undefined}
        schoolLogo={session?.schoolLogo}
        classLabel={session?.student?.className || undefined}
        service={session?.service}
      />
    </>
  );
}
