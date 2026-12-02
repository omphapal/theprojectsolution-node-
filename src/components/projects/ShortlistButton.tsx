"use client";

import { useEffect, useState } from "react";

export const SHORTLIST_KEY = "tps:project-shortlist:v1";
const CHANGE_EVENT = "tps-project-shortlist-change";
const MAX_SHORTLIST = 12;

export function readShortlist(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(SHORTLIST_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, MAX_SHORTLIST) : [];
  } catch {
    return [];
  }
}

export function updateShortlist(slugs: string[]): boolean {
  try {
    window.localStorage.setItem(SHORTLIST_KEY, JSON.stringify([...new Set(slugs)].slice(0, MAX_SHORTLIST)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export default function ShortlistButton({ slug }: { slug: string }) {
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const sync = () => setSaved(readShortlist().includes(slug));
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [slug]);

  function toggle() {
    setMessage("");
    const current = readShortlist();
    if (current.includes(slug)) {
      if (!updateShortlist(current.filter((item) => item !== slug))) setMessage("This browser could not update the shortlist. Check its storage settings.");
      return;
    }
    if (current.length >= MAX_SHORTLIST) {
      setMessage(`You can save up to ${MAX_SHORTLIST} projects in this browser.`);
      return;
    }
    if (!updateShortlist([...current, slug])) {
      setMessage("This browser could not save the shortlist. Check its storage settings.");
    }
  }

  return <span className="inline-flex flex-col items-start gap-1"><button type="button" aria-pressed={saved} onClick={toggle} className="text-sm font-medium text-cobalt underline-offset-4 hover:underline">{saved ? "Remove from shortlist" : "Save to shortlist"}</button>{message && <span role="status" className="text-xs text-slate-soft">{message}</span>}</span>;
}
