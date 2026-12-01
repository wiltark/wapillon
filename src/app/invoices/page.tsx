"use client";

import { useState } from "react";
import Header from "@/components/Header";
import { Segmented } from "@/components/kit";
import {
  InvoicesView,
  formatEuros,
  invoiceTotals,
  type InvoiceFilter,
} from "@/components/invoices/InvoicesView";
import { useApiData, useAuth } from "@/lib/auth-context";
import type { InvoiceEntry } from "@/lib/services/types";

export default function InvoicesPage() {
  const { session } = useAuth();
  const { data, loading, error, refetch } = useApiData<InvoiceEntry[]>("/api/invoices", []);
  const [filter, setFilter] = useState<InvoiceFilter>("all");

  // The nav hides this page for other roles, but a direct URL should still
  // explain itself rather than showing an empty list.
  const locked = !!session && session.role !== "parent";

  const { due, unpaid } = invoiceTotals(data);
  const subtitle =
    locked || loading || error
      ? undefined
      : data.length === 0
        ? "Aucune facture"
        : due > 0
          ? `${formatEuros(due)} à payer · ${unpaid.length} facture${unpaid.length > 1 ? "s" : ""}`
          : `${data.length} facture${data.length > 1 ? "s" : ""} · tout est réglé`;

  return (
    <>
      <Header
        title="Facturation"
        subtitle={subtitle}
        actions={
          !locked &&
          !error &&
          (loading || data.length > 0) && (
            <Segmented
              size="sm"
              label="Afficher"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Toutes" },
                { value: "due", label: "À payer" },
                { value: "paid", label: "Payées" },
              ]}
            />
          )
        }
      />
      <InvoicesView
        invoices={data}
        loading={loading}
        error={error}
        locked={locked}
        filter={filter}
        onRetry={refetch}
      />
    </>
  );
}
