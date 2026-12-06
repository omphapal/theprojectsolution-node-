"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { normaliseProject, toDiscovery, type DiscoveryItem, type RawProject } from "@/lib/catalogue";
import UnlockForm, { type Prefill } from "@/components/access/UnlockForm";

/**
 * Catalogue access for the whole public site.
 *
 * The project catalogue is locked until the visitor submits one short form. The server decides: it issues an HttpOnly
 * session only after the lead is stored, and only then does GET /catalogue/projects return names. This provider asks the
 * server once per page load (GET /leads/me), loads the readable list through that session, and owns the one unlock dialog
 * every locked list opens. Nothing about the visitor is kept in localStorage.
 *
 * status: "loading" (first render, server HTML), "locked", "unlocked", or "offline" (the API could not be reached).
 * Locked UI is rendered while loading so the server HTML never contains names and returning visitors see it swap in place.
 */
export type AccessStatus = "loading" | "locked" | "unlocked" | "offline";
export type CatalogueCounts = { total: number; domains: Record<string, number> };

type Ctx = {
  status: AccessStatus;
  prefill: Prefill | null;
  counts: CatalogueCounts;
  openUnlock: (domain?: string) => void;
  refresh: () => Promise<boolean>;
  forget: () => Promise<void>;
};

const AccessContext = createContext<Ctx | null>(null);

type ItemsResult = DiscoveryItem[] | "locked" | "error";
let itemsPromise: Promise<ItemsResult> | null = null;
function loadItems(): Promise<ItemsResult> {
  itemsPromise ??= api.get<{ locked?: boolean; items: RawProject[] }>("/catalogue/projects?pageSize=1000", { timeoutMs: 15000 }).then((r) => {
    const out: ItemsResult = !r.ok ? "error" : r.data.locked ? "locked" : toDiscovery(r.data.items.map(normaliseProject));
    if (!Array.isArray(out)) itemsPromise = null; // try again next time
    return out;
  });
  return itemsPromise;
}

export function CatalogueAccessProvider({ counts, children }: { counts: CatalogueCounts; children: React.ReactNode }) {
  const [status, setStatus] = useState<AccessStatus>("loading");
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [dialogDomain, setDialogDomain] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<HTMLElement | null>(null);

  const refresh = useCallback(async () => {
    const me = await api.get<{ known: boolean; prefill?: Prefill }>("/leads/me", { timeoutMs: 8000 });
    if (!me.ok) { setStatus("offline"); return false; }
    setPrefill(me.data.known ? me.data.prefill ?? null : null);
    itemsPromise = null;
    setStatus(me.data.known ? "unlocked" : "locked");
    return me.data.known;
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const forget = useCallback(async () => {
    await api.post("/leads/forget", {});
    itemsPromise = null;
    setPrefill(null);
    setStatus("locked");
  }, []);

  const openUnlock = useCallback((domain?: string) => {
    origin.current = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-gated]") ?? null;
    setDialogDomain(domain);
    setFormKey((k) => k + 1);
    setOpen(true);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  const done = () => {
    setOpen(false);
    // The locked list has become the real one in place: move focus to it.
    requestAnimationFrame(() => {
      const region = origin.current?.isConnected ? origin.current : document.querySelector<HTMLElement>("[data-gated]");
      const target = region?.querySelector<HTMLElement>("[data-gated-focus]") ?? region;
      target?.focus({ preventScroll: false });
    });
  };

  const value = useMemo(() => ({ status, prefill, counts, openUnlock, refresh, forget }), [status, prefill, counts, openUnlock, refresh, forget]);

  return (
    <AccessContext.Provider value={value}>
      {children}
      <dialog ref={dialog} aria-labelledby="unlock-title" onClose={() => setOpen(false)}
        className="gate-dialog m-auto w-[min(100%-1.5rem,40rem)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[24px] border border-line bg-card p-0 text-ink shadow-[0_40px_90px_-30px_rgba(20,16,23,.55)] backdrop:bg-night/60 backdrop:backdrop-blur-sm">
        {open && (
          <UnlockForm key={formKey} titleId="unlock-title" target={{ type: "catalogue", domain: dialogDomain, total: counts.total, domains: counts.domains }} prefill={prefill}
            onClose={() => setOpen(false)} onForget={forget} onDone={done}
            onSaved={async () => { if (!(await refresh())) return false; return Array.isArray(await loadItems()); }} />
        )}
      </dialog>
    </AccessContext.Provider>
  );
}

export function useCatalogueAccess(): Ctx {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error("useCatalogueAccess must be used inside CatalogueAccessProvider");
  return ctx;
}

/** The readable catalogue, once unlocked. state "locked" covers loading/locked/offline access. */
export function useCatalogueItems(): { items: DiscoveryItem[] | null; state: "locked" | "loading" | "ready" | "error"; retry: () => void } {
  const { status, refresh } = useCatalogueAccess();
  const [items, setItems] = useState<DiscoveryItem[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (status !== "unlocked") { setItems(null); return; }
    let live = true;
    setState("loading");
    void loadItems().then((r) => {
      if (!live) return;
      if (r === "locked") { void refresh(); return; } // the session expired or was revoked
      if (r === "error") { setState("error"); return; }
      setItems(r); setState("ready");
    });
    return () => { live = false; };
  }, [status, attempt, refresh]);
  if (status !== "unlocked") return { items: null, state: "locked", retry: () => {} };
  return { items, state, retry: () => setAttempt((a) => a + 1) };
}
