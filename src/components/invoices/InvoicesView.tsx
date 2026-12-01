"use client";

import Icon from "@/components/Icon";
import {
  Alert,
  Badge,
  Button,
  Columns,
  CountUp,
  Empty,
  ListSkeleton,
  Meter,
  Page,
  Panel,
  Skeleton,
  Stat,
  StatStrip,
} from "@/components/kit";
import { isValidDate, parseDate, shortDate } from "@/lib/dates";
import type { InvoiceEntry } from "@/lib/services/types";

export type InvoiceFilter = "all" | "due" | "paid";

export interface InvoicesViewProps {
  invoices: InvoiceEntry[];
  loading: boolean;
  error?: string | null;
  /** Billing belongs to the family account: other roles get an explanation instead. */
  locked: boolean;
  filter: InvoiceFilter;
  onRetry?: () => void;
}

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
/** "1 234,50 €" */
export const formatEuros = (amount: number) => EUR.format(Number.isFinite(amount) ? amount : 0);

const FULL_DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
/** "12 sept. 2025", or "" when the date could not be read. */
const fullDate = (d: Date) => (isValidDate(d) ? FULL_DATE.format(d) : "");

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const timeOf = (i: InvoiceEntry) => {
  const t = parseDate(i.date).getTime();
  return Number.isNaN(t) ? 0 : t;
};

const fileUrl = (i: InvoiceEntry) =>
  `/api/homework/document?id=${i.documentId}&name=${encodeURIComponent(i.label)}.pdf`;

/** Totals for the figures and the page header. */
export function invoiceTotals(invoices: InvoiceEntry[]) {
  const unpaid = invoices.filter((i) => !i.paid);
  const paid = invoices.filter((i) => i.paid);
  const sum = (list: InvoiceEntry[]) => list.reduce((s, i) => s + (Number.isFinite(i.amount) ? i.amount : 0), 0);
  return { unpaid, paid, due: sum(unpaid), settled: sum(paid), total: sum(invoices) };
}

interface YearGroup {
  key: string;
  title: string;
  items: InvoiceEntry[];
}

/** French school years run from late August: September 2025 belongs to 2025-2026. */
function groupBySchoolYear(items: InvoiceEntry[]): YearGroup[] {
  const sorted = [...items].sort((a, b) => timeOf(b) - timeOf(a));
  const groups: YearGroup[] = [];
  for (const invoice of sorted) {
    const d = parseDate(invoice.date);
    let key = "none";
    let title = "Sans date";
    if (isValidDate(d)) {
      const start = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
      key = String(start);
      title = `Année ${start}-${start + 1}`;
    }
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, title, items: [] };
      groups.push(group);
    }
    group.items.push(invoice);
  }
  return groups;
}

export function InvoicesView({ invoices, loading, error, locked, filter, onRetry }: InvoicesViewProps) {
  if (locked) {
    return (
      <Page>
        <Panel>
          <Empty icon="Lock" title="Réservé aux comptes parents">
            La facturation est rattachée au compte famille. Connectez-vous avec le compte parent pour la consulter.
          </Empty>
        </Panel>
      </Page>
    );
  }

  if (error) {
    return (
      <Page>
        {/* Wrapped: the page's stagger would otherwise replace the alert's own entrance. */}
        <div>
          <Alert title="Facturation indisponible">
            <p>{error}</p>
            {onRetry && (
              <Button size="sm" className="mt-2" onClick={onRetry}>
                Réessayer
              </Button>
            )}
          </Alert>
        </div>
      </Page>
    );
  }

  const totals = invoiceTotals(invoices);
  const visible = invoices.filter((i) => (filter === "all" ? true : filter === "due" ? !i.paid : i.paid));
  const groups = groupBySchoolYear(visible);
  const anyFile = invoices.some((i) => i.documentId != null);

  return (
    <Page>
      <Figures invoices={invoices} totals={totals} loading={loading} />

      <Columns
        sideWidth={320}
        main={
          // overflow-clip, not hidden: hidden would pin the year headings inside the list.
          <section className="overflow-clip rounded-[8px] border border-border bg-surface shadow-(--shadow-sm)">
            <header className="flex h-10 items-center gap-2 border-b border-separator px-3.5">
              <h2 className="text-[12.5px] font-semibold">
                {filter === "due" ? "Factures à payer" : filter === "paid" ? "Factures payées" : "Historique"}
              </h2>
              {!loading && (
                <span className="truncate text-[12px] tabular-nums text-muted">
                  {plural(visible.length, "facture", "factures")}
                </span>
              )}
            </header>
            {loading ? (
              <ListSkeleton rows={5} />
            ) : invoices.length === 0 ? (
              <Empty icon="PiggyBank" title="Aucune facture">
                Les factures émises par l&apos;établissement apparaîtront ici.
              </Empty>
            ) : groups.length === 0 ? (
              <Empty icon="Check" title={filter === "due" ? "Rien à payer" : "Aucune facture payée"}>
                {filter === "due" ? "Toutes les factures sont réglées." : "Aucune facture n'est encore marquée comme payée."}
              </Empty>
            ) : (
              groups.map((group) => (
                <div key={group.key}>
                  <GroupHeader group={group} />
                  <ul className="divide-y divide-separator">
                    {group.items.map((invoice, i) => (
                      <li
                        key={invoice.id}
                        className="sc-rise"
                        style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}
                      >
                        <InvoiceRow invoice={invoice} fileSlot={anyFile} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>
        }
        side={<Settlement totals={totals} loading={loading} empty={!loading && invoices.length === 0} />}
      />
    </Page>
  );
}

/* ── Key figures ──────────────────────────────────────────────────────────── */

function Figures({
  invoices,
  totals,
  loading,
}: {
  invoices: InvoiceEntry[];
  totals: ReturnType<typeof invoiceTotals>;
  loading: boolean;
}) {
  const latest = [...invoices].sort((a, b) => timeOf(b) - timeOf(a))[0];
  const latestDate = latest ? parseDate(latest.date) : null;
  const money = (n: number) => (loading ? <Skeleton className="h-5 w-20" /> : <CountUp value={n} decimals={2} />);

  return (
    <StatStrip>
      <Stat
        label="Reste à payer"
        value={money(totals.due)}
        unit={loading ? undefined : "€"}
        color={loading ? undefined : totals.due > 0 ? "var(--danger)" : "var(--success)"}
        hint={
          loading
            ? undefined
            : totals.unpaid.length
              ? `${plural(totals.unpaid.length, "facture", "factures")} à régler`
              : "Tout est réglé"
        }
      />
      <Stat
        label="Déjà réglé"
        value={money(totals.settled)}
        unit={loading ? undefined : "€"}
        hint={loading ? undefined : plural(totals.paid.length, "facture payée", "factures payées")}
      />
      <Stat
        label="Total facturé"
        value={money(totals.total)}
        unit={loading ? undefined : "€"}
        hint={loading ? undefined : plural(invoices.length, "facture", "factures")}
      />
      <Stat
        label="Dernière facture"
        value={
          loading ? (
            <Skeleton className="h-5 w-16" />
          ) : latestDate && isValidDate(latestDate) ? (
            shortDate(latestDate)
          ) : (
            "—"
          )
        }
        hint={
          loading || !latest ? undefined : `${formatEuros(latest.amount)} · ${latest.paid ? "payée" : "à payer"}`
        }
      />
    </StatStrip>
  );
}

/* ── List ─────────────────────────────────────────────────────────────────── */

function GroupHeader({ group }: { group: YearGroup }) {
  const { total, due } = invoiceTotals(group.items);
  return (
    <div className="sticky top-12 z-10 flex h-8 items-center gap-2 border-b border-separator bg-surface-2/95 px-3.5 backdrop-blur-sm">
      <span className="text-[12px] font-semibold text-muted">{group.title}</span>
      <span className="ml-auto flex min-w-0 items-center gap-1.5 text-[11.5px] tabular-nums text-subtle">
        {formatEuros(total)}
        {due > 0 && <span className="text-danger">· {formatEuros(due)} à payer</span>}
      </span>
    </div>
  );
}

function DownloadLink({ invoice }: { invoice: InvoiceEntry }) {
  return (
    <a
      href={fileUrl(invoice)}
      download
      aria-label={`Télécharger la facture « ${invoice.label} »`}
      title="Télécharger le PDF"
      className="sc-press group/dl inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius) text-muted transition-[background-color,color,transform] duration-100 hover:bg-surface-2 hover:text-foreground"
    >
      <Icon name="Download" size={15} className="transition-transform duration-200 group-hover/dl:translate-y-0.5" />
    </a>
  );
}

function InvoiceRow({ invoice, fileSlot }: { invoice: InvoiceEntry; fileSlot: boolean }) {
  const date = fullDate(parseDate(invoice.date));
  return (
    <div className="flex items-center gap-3 px-3.5 py-2.5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-(--radius) bg-surface-2 text-muted">
        <Icon name="Document" size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{invoice.label}</span>
        <span className="block truncate text-[12px] text-muted">{date || "Sans date"}</span>
      </span>
      {/* Stacked on phones, one line from sm up: status, then the amount. */}
      <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
        <span className="text-[13.5px] font-semibold tabular-nums sm:w-24 sm:text-right">
          {formatEuros(invoice.amount)}
        </span>
        <Badge tone={invoice.paid ? "success" : "danger"}>{invoice.paid ? "Payée" : "À payer"}</Badge>
      </span>
      {invoice.documentId != null ? (
        <DownloadLink invoice={invoice} />
      ) : (
        fileSlot && <span aria-hidden="true" className="w-8 shrink-0" />
      )}
    </div>
  );
}

/* ── Side ─────────────────────────────────────────────────────────────────── */

function Settlement({
  totals,
  loading,
  empty,
}: {
  totals: ReturnType<typeof invoiceTotals>;
  loading: boolean;
  empty: boolean;
}) {
  if (empty) return null;
  const ratio = totals.total > 0 ? totals.settled / totals.total : 1;
  const complete = totals.unpaid.length === 0;
  // Oldest first: that is the one to settle first.
  const toPay = [...totals.unpaid].sort((a, b) => timeOf(a) - timeOf(b));

  return (
    <Panel
      title="Règlement"
      meta={loading ? undefined : `${Math.round(ratio * 100)} % réglé`}
      flush
    >
      {loading ? (
        <div className="flex flex-col gap-2.5 p-3.5">
          <Skeleton className="h-3 w-3/5" />
          <Skeleton className="h-1 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 px-3.5 py-3">
            <p className="text-[12.5px] text-muted">
              <span className="font-semibold tabular-nums text-foreground">{formatEuros(totals.settled)}</span> réglés
              sur <span className="tabular-nums">{formatEuros(totals.total)}</span>
            </p>
            <Meter
              key={`${totals.settled}/${totals.total}`}
              value={ratio}
              color={complete ? "var(--success)" : "var(--warning)"}
              label="Part des factures réglée"
            />
          </div>
          {complete ? (
            <p className="flex items-center gap-2 border-t border-separator px-3.5 py-3 text-[12.5px] text-muted">
              <Icon name="Check" size={14} className="text-success" />
              Toutes les factures sont réglées.
            </p>
          ) : (
            <div className="border-t border-separator">
              <p className="px-3.5 pb-1 pt-2.5 text-[12px] font-medium text-muted">À régler</p>
              <ul className="divide-y divide-separator">
                {toPay.map((invoice, i) => {
                  const d = parseDate(invoice.date);
                  return (
                    <li
                      key={invoice.id}
                      className="sc-rise flex items-center gap-2.5 px-3.5 py-2"
                      style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium">{invoice.label}</span>
                        <span className="block truncate text-[11.5px] text-subtle">
                          {fullDate(d) || "Sans date"}
                        </span>
                      </span>
                      <span className="shrink-0 text-[12.5px] font-semibold tabular-nums">
                        {formatEuros(invoice.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="flex items-baseline justify-between gap-3 border-t border-separator px-3.5 py-2.5 text-[12.5px]">
                <span className="text-muted">Total à payer</span>
                <span className="font-semibold tabular-nums text-danger">{formatEuros(totals.due)}</span>
              </p>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
