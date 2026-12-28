"use client";

import { useCallback, useSyncExternalStore } from "react";

const subscribeMounted = () => () => {};
export function useMounted() {
  return useSyncExternalStore(subscribeMounted, () => true, () => false);
}

export function isFutureDeadline(date: Date) {
  return date.getTime() > Date.now();
}

export function usePenaltyBox(until?: string | null) {
  const expiry = Date.parse(until ?? "");
  const subscribe = useCallback((notify: () => void) => {
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const remaining = expiry - Date.now();
      if (remaining > 0) timer = setTimeout(schedule, Math.min(remaining, 2147483647));
      else notify();
    }
    if (expiry > Date.now()) schedule();
    return () => clearTimeout(timer);
  }, [expiry]);
  return useSyncExternalStore(subscribe, () => expiry > Date.now(), () => false);
}
