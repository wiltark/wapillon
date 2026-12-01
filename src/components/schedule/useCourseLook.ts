"use client";

import { useCallback } from "react";
import { useSubjectPrefs } from "@/lib/subject-prefs";
import { getSubjectColor, type TimetableEntry } from "@/lib/services/types";
import type { CourseLook } from "./TimeGrid";

/**
 * How a course is drawn: the user's own colour and short name first, then the
 * colour École Directe assigns to the subject, then a generated one.
 */
export function useCourseLook() {
  const subjectPrefs = useSubjectPrefs();
  const { prefs } = subjectPrefs;

  const lookFor = useCallback(
    (entry: Pick<TimetableEntry, "subject" | "color">): CourseLook => {
      const custom = prefs[entry.subject] ?? {};
      return {
        color: custom.color || entry.color || getSubjectColor(entry.subject),
        alias: custom.alias,
        image: custom.image,
      };
    },
    [prefs]
  );

  return { lookFor, ...subjectPrefs };
}
