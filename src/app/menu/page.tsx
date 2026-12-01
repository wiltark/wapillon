"use client";

import { useMemo, useState } from "react";
import Header from "@/components/Header";
import { Button, IconButton } from "@/components/kit";
import { MenuView, defaultWeekKey, menuWeeks, weekLabel } from "@/components/menu/MenuView";
import { useApiData } from "@/lib/auth-context";
import { getMonday, localISO } from "@/lib/dates";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { MenuDay } from "@/lib/services/ecoledirecte";

export default function MenuPage() {
  const now = useMemo(() => new Date(), []);
  const wide = useMediaQuery("(min-width: 1280px)");
  const { data, loading, error, refetch } = useApiData<MenuDay[]>("/api/menu", []);

  const weeks = useMemo(() => menuWeeks(data), [data]);
  const fallback = defaultWeekKey(weeks, now);
  // The week the reader moved to, if it still exists after a reload.
  const [picked, setPicked] = useState<string | null>(null);
  const activeKey = picked && weeks.some((w) => w.key === picked) ? picked : fallback;
  const index = weeks.findIndex((w) => w.key === activeKey);
  const week = index >= 0 ? weeks[index] : null;

  const thisWeek = localISO(getMonday(now));
  const hasThisWeek = weeks.some((w) => w.key === thisWeek);

  const subtitle =
    loading || error
      ? undefined
      : !week
        ? "Aucun menu publié"
        : week.key === thisWeek
          ? `Cette semaine · ${weekLabel(week)}`
          : weekLabel(week);

  return (
    <>
      <Header
        title="Menus"
        subtitle={subtitle}
        actions={
          !loading &&
          weeks.length > 1 && (
            <>
              {hasThisWeek && activeKey !== thisWeek && (
                <Button size="sm" onClick={() => setPicked(thisWeek)} className="sc-fade">
                  Cette semaine
                </Button>
              )}
              <IconButton
                icon="ChevronLeft"
                label="Semaine précédente"
                size="sm"
                disabled={index <= 0}
                onClick={() => {
                  if (index > 0) setPicked(weeks[index - 1].key);
                }}
              />
              <IconButton
                icon="ChevronRight"
                label="Semaine suivante"
                size="sm"
                disabled={index < 0 || index >= weeks.length - 1}
                onClick={() => {
                  if (index >= 0 && index < weeks.length - 1) setPicked(weeks[index + 1].key);
                }}
              />
            </>
          )
        }
      />
      <MenuView
        key={week?.key ?? "empty"}
        week={week}
        loading={loading}
        error={error}
        now={now}
        wide={wide}
        onRetry={refetch}
      />
    </>
  );
}
