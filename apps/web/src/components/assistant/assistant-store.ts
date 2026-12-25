"use client";

import { useEffect, useSyncExternalStore } from "react";

/** The assistant has one panel and several buttons (header, mobile menu). This small store links
 *  them, and lets a page add context to the questions (the recommender adds its ranking). */
type State = { open: boolean; context: string };

let state: State = { open: false, context: "" };
const CLOSED: State = { open: false, context: "" };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useAssistant(): State {
  return useSyncExternalStore(subscribe, () => state, () => CLOSED);
}

export const openAssistant = () => set({ open: true });
export const closeAssistant = () => set({ open: false });

/** Context sent with every question while the calling page is on screen. */
export function useAssistantContext(context: string) {
  useEffect(() => {
    set({ context });
    return () => set({ context: "" });
  }, [context]);
}
