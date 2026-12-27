"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * Small in-memory data cache for the admin screens.
 *
 * - First visit: fetch and show a shimmer once.
 * - Coming back to a page: show the remembered data instantly, then refresh
 *   it quietly in the background (no second shimmer).
 * - Screens that use the same address share the data (Home and Donations both
 *   use /api/admin/donations, for example).
 */

type Entry = { data?: unknown; error?: string };

const EMPTY: Entry = {};
const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Fetch (or re-fetch) an address and update everyone showing it. */
function revalidate(url: string): Promise<void> {
  const running = inflight.get(url);
  if (running) return running;

  const prev = entries.get(url) ?? EMPTY;
  entries.set(url, prev);

  const job = (async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      const json = (await res.json()) as { error?: string };
      entries.set(
        url,
        res.ok
          ? { data: json }
          : { data: prev.data, error: json.error || "!" },
      );
    } catch {
      entries.set(url, { data: prev.data, error: "!" });
    } finally {
      inflight.delete(url);
      emit();
    }
  })();
  inflight.set(url, job);
  return job;
}

/** Load an address ahead of time, so the screen that needs it opens already filled. */
export function preload(url: string) {
  if (!entries.has(url)) void revalidate(url);
}

/** Re-fetch every cached address that starts with one of these prefixes (after saving). */
export function revalidateMatching(...prefixes: string[]) {
  for (const key of entries.keys()) {
    if (prefixes.some((p) => key.startsWith(p))) void revalidate(key);
  }
}

export function useCachedJson<T>(url: string | null) {
  const entry = useSyncExternalStore(
    subscribe,
    () => (url ? entries.get(url) ?? EMPTY : EMPTY),
    () => EMPTY,
  );

  useEffect(() => {
    if (url) void revalidate(url); // always refresh quietly when a screen opens
  }, [url]);

  const reload = useCallback(() => (url ? revalidate(url) : Promise.resolve()), [url]);

  return {
    data: entry.data as T | undefined,
    /** "!" means a network problem; otherwise the server's message. */
    error: entry.data === undefined ? entry.error ?? "" : "",
    /** True only while there is nothing to show yet (first visit). */
    loading: url !== null && entry.data === undefined && !entry.error,
    reload,
  };
}
