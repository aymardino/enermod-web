"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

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

/** The query string of the address and a way to change it. A page kept ready on the server is first
 *  drawn without it, then with it; a page drawn at each request passes what it was asked for as
 *  `known`, and is right from its first HTML. `set` leaves the other parameters alone, removes the
 *  empty ones and adds no history entry: Back leaves the page rather than stepping through every
 *  choice. */
export function useAddress(known = ""): [URLSearchParams, (patch: Record<string, string | string[] | null | undefined>) => void] {
  const pathname = usePathname();
  // on the way from another page, the new page is drawn before the address changes: the query
  // string still belongs to the page being left
  const here = () => (window.location.pathname === pathname ? window.location.search : known);
  const search = useSyncExternalStore(subscribe, here, () => known);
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
