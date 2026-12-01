"use client";

import Header from "@/components/Header";
import { DocumentsView } from "@/components/documents/DocumentsView";
import { useApiData } from "@/lib/auth-context";
import type { SchoolDocument } from "@/lib/services/ecoledirecte";

export default function DocumentsPage() {
  const { data, loading, error, refetch } = useApiData<SchoolDocument[]>("/api/documents", []);

  const subtitle =
    loading || error
      ? undefined
      : data.length === 0
        ? "Aucun document"
        : `${data.length} document${data.length > 1 ? "s" : ""}`;

  return (
    <>
      <Header title="Documents" subtitle={subtitle} />
      <DocumentsView documents={data} loading={loading} error={error} onRetry={refetch} />
    </>
  );
}
