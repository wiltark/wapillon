"use client";

import { useMemo, useState } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import Header from "@/components/Header";
import { Button, IconButton } from "@/components/kit";
import { TimetableView } from "@/components/schedule/TimetableView";
import { useCourseLook } from "@/components/schedule/useCourseLook";
import { useApiData } from "@/lib/auth-context";
import { addDays, getMonday, localISO, shortDate } from "@/lib/dates";
import type { TimetableEntry } from "@/lib/services/types";

export default function TimetablePage() {
  const now = useMemo(() => new Date(), []);
  const [offset, setOffset] = useState(0);
  const narrow = useMediaQuery("(max-width: 639px)");
  const { lookFor, prefs, setSubject, resetSubject } = useCourseLook();

  const monday = useMemo(() => addDays(getMonday(now), offset * 7), [now, offset]);
  // Saturday included: some schools teach on Saturday mornings.
  const { data, loading, error } = useApiData<TimetableEntry[]>(
    `/api/timetable?start=${localISO(monday)}&end=${localISO(addDays(monday, 5))}`,
    []
  );

  const label = `${shortDate(monday)} – ${shortDate(addDays(monday, 4))}`;

  return (
    <>
      <Header
        title="Emploi du temps"
        subtitle={offset === 0 ? `Cette semaine · ${label}` : label}
        actions={
          <>
            {offset !== 0 && (
              <Button size="sm" onClick={() => setOffset(0)} className="sc-fade">
                Aujourd&apos;hui
              </Button>
            )}
            <IconButton icon="ChevronLeft" label="Semaine précédente" size="sm" onClick={() => setOffset((o) => o - 1)} />
            <IconButton icon="ChevronRight" label="Semaine suivante" size="sm" onClick={() => setOffset((o) => o + 1)} />
          </>
        }
      />
      <TimetableView
        key={localISO(monday)}
        monday={monday}
        now={now}
        entries={data}
        loading={loading}
        error={error}
        narrow={narrow}
        lookFor={lookFor}
        prefs={prefs}
        onStyle={setSubject}
        onResetStyle={resetSubject}
      />
    </>
  );
}
