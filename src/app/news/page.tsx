"use client";

import { useMemo } from "react";
import Header from "@/components/Header";
import { NewsView } from "@/components/news/NewsView";
import { useApiData } from "@/lib/auth-context";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { NewsEntry } from "@/lib/services/types";

export default function NewsPage() {
  const now = useMemo(() => new Date(), []);
  const wide = useMediaQuery("(min-width: 1280px)");
  const { data, loading, error } = useApiData<NewsEntry[]>("/api/news", []);
  const items = Array.isArray(data) ? data : [];

  const urgent = items.filter((n) => n.category === "urgent").length;
  const subtitle =
    loading || error
      ? undefined
      : items.length === 0
        ? "Aucune publication"
        : `${items.length} publication${items.length > 1 ? "s" : ""}${
            urgent ? ` · ${urgent} urgente${urgent > 1 ? "s" : ""}` : ""
          }`;

  return (
    <>
      <Header title="Actualités" subtitle={subtitle} />
      <NewsView items={items} loading={loading} error={error} now={now} wide={wide} />
    </>
  );
}
