"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether a media query matches, kept in sync as the window changes.
 *
 * `serverValue` is what the server render assumes; pages behind login render
 * client-side anyway, so it only matters for the very first paint.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  // Stable per query, or useSyncExternalStore would resubscribe every render.
  const subscribe = useCallback(
    (cb: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => serverValue);
}
