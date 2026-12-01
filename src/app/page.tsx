"use client";

import { useMemo } from "react";
import Header from "@/components/Header";
import { HomeView } from "@/components/home/HomeView";
import { useCourseLook } from "@/components/schedule/useCourseLook";
import { useApiData, useAuth } from "@/lib/auth-context";
import { addDays, localISO, longDate, startOfDay } from "@/lib/dates";
import type { SchoolPage } from "@/lib/services/ecoledirecte";
import type {
  Grade,
  HomeworkEntry,
  NewsEntry,
  TimelineEvent,
  TimetableEntry,
} from "@/lib/services/types";

export default function Home() {
  const { session } = useAuth();
  const { lookFor } = useCourseLook();
  const now = useMemo(() => new Date(), []);
  const today = startOfDay(now);

  // A week ahead, so "Demain" can fall on Monday when today is Friday.
  const timetable = useApiData<TimetableEntry[]>(
    `/api/timetable?start=${localISO(today)}&end=${localISO(addDays(today, 7))}`,
    []
  );
  const grades = useApiData<Grade[]>("/api/grades", []);
  const homework = useApiData<HomeworkEntry[]>("/api/homework", []);
  const timeline = useApiData<TimelineEvent[]>("/api/timeline", []);
  const notices = useApiData<SchoolPage[]>("/api/school", []);
  const news = useApiData<NewsEntry[]>("/api/news", []);

  const student = session?.student;

  return (
    <>
      <Header title="Accueil" subtitle={longDate(now)} />
      <HomeView
        firstName={student?.firstName || "Élève"}
        className={student?.className}
        schoolName={student?.school}
        schoolLogo={session?.schoolLogo}
        now={now}
        grades={grades}
        timetable={timetable}
        homework={homework}
        timeline={timeline}
        notices={notices}
        news={news}
        lookFor={lookFor}
        onToggleHomework={(id, done) => {
          fetch("/api/homework", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, done }),
          }).catch(() => {
            // The row already shows the new state; a reload reveals what saved.
          });
        }}
      />
    </>
  );
}
