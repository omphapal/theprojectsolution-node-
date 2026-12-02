"use client";
import { useCallback, useSyncExternalStore } from "react";

/**
 * Small browser-only lists (no account needed): saved projects, compare tray, recently viewed.
 * `saved` keeps the original shortlist key so previously saved projects survive the redesign.
 */
const LISTS = {
  saved: { key: "tps:project-shortlist:v1", max: 12 },
  compare: { key: "tps:compare:v1", max: 3 },
  recent: { key: "tps:recent:v1", max: 6 },
} as const;
export type ListName = keyof typeof LISTS;

const EVENT = "tps-list-change";
const EMPTY: string[] = [];
const cache = new Map<string, { raw: string | null; value: string[] }>();

function read(name: ListName): string[] {
  if (typeof window === "undefined") return EMPTY;
  const { key, max } = LISTS[name];
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(key); } catch { return EMPTY; }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  let value: string[] = EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    value = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, max) : EMPTY;
  } catch { value = EMPTY; }
  cache.set(key, { raw, value });
  return value;
}

function write(name: ListName, next: string[]): boolean {
  const { key, max } = LISTS[name];
  try {
    window.localStorage.setItem(key, JSON.stringify([...new Set(next)].slice(0, max)));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch { return false; }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
}

export function useList(name: ListName) {
  const items = useSyncExternalStore(subscribe, () => read(name), () => EMPTY);
  const max = LISTS[name].max;
  /** Returns an error message, or null on success. */
  const toggle = useCallback((slug: string): string | null => {
    const cur = read(name);
    if (cur.includes(slug)) return write(name, cur.filter((s) => s !== slug)) ? null : "This browser blocked local storage.";
    if (cur.length >= max) return name === "compare" ? `Compare up to ${max} projects at a time.` : `You can keep up to ${max} projects.`;
    return write(name, [...cur, slug]) ? null : "This browser blocked local storage.";
  }, [name, max]);
  const remove = useCallback((slug: string) => { write(name, read(name).filter((s) => s !== slug)); }, [name]);
  const clear = useCallback(() => { write(name, []); }, [name]);
  return { items, toggle, remove, clear, max, has: (slug: string) => items.includes(slug) };
}

/** Most-recent-first list of viewed project slugs. */
export function pushRecent(slug: string) {
  write("recent", [slug, ...read("recent").filter((s) => s !== slug)]);
}
