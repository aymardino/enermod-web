"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/* What a visitor picked on a page (a country, an indicator, answers) lives in the address, so that
   Back finds the page as it was left and a link shares it. */

const CHANGED = "enermod:address";

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(CHANGED, listener);
  };
}

/** The query string of the address and a way to change it. The page is first drawn without it, as
 *  on the server, then with it. `set` leaves the other parameters alone, removes the empty ones and
 *  adds no history entry: Back leaves the page rather than stepping through every choice. */
export function useAddress(): [URLSearchParams, (patch: Record<string, string | string[] | null | undefined>) => void] {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const set = useCallback((patch: Record<string, string | string[] | null | undefined>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      next.delete(k);
      if (Array.isArray(v)) v.forEach((x) => next.append(k, x));
      else if (v) next.set(k, v);
    }
    const s = next.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${s ? `?${s}` : ""}`);
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [params, set];
}
