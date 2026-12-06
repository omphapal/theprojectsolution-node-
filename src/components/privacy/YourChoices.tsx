"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { CONSENT_OPEN_EVENT } from "@/lib/analytics";

type Me = { known: boolean; shareActivity?: boolean };

/**
 * Two separate permissions, each changeable at any time:
 *  - analytics cookies (anonymous visit counts), stored in this browser;
 *  - for students who left their details: whether the team may see which projects they open. Turning it off also
 *    deletes the project history already recorded.
 */
export default function YourChoices() {
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { void api.get<Me>("/leads/me").then((r) => setMe(r.ok ? r.data : { known: false })); }, []);
  async function setShare(share: boolean) {
    setBusy(true); setMsg("");
    const r = await api.post<{ shareActivity: boolean; removedViews: number }>("/leads/activity", { share });
    setBusy(false);
    if (!r.ok) { setMsg(`Could not change it: ${r.error}`); return; }
    setMe((m) => ({ ...(m ?? { known: true }), shareActivity: r.data.shareActivity }));
    setMsg(share ? "Done. The team can now see which projects you open." : `Done. Project history is no longer recorded${r.data.removedViews ? ` and ${r.data.removedViews} saved entr${r.data.removedViews === 1 ? "y was" : "ies were"} deleted` : ""}.`);
  }
  return (
    <div className="mt-4 grid gap-4">
      <div className="rounded-2xl border border-line bg-card p-5">
        <p className="font-semibold">Analytics cookies</p>
        <p className="mt-1 text-sm text-ink-2">Anonymous visit counts that help us improve the site. Never linked to your name or number.</p>
        <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}>Change cookie choice</button>
      </div>
      <div className="rounded-2xl border border-line bg-card p-5" data-testid="activity-choice">
        <p className="font-semibold">Projects you open</p>
        {me === null ? <p className="mt-1 text-sm text-muted">Checking…</p> : !me.known ? (
          <p className="mt-1 text-sm text-ink-2">This only applies after you leave your details in one of our forms. Until then nothing links your browsing to you.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-ink-2">{me.shareActivity ? "You allowed our team to see which projects you open, so they can suggest similar ones." : "Our team cannot see which projects you open."}</p>
            <button type="button" className="btn btn-ghost btn-sm mt-3" disabled={busy} onClick={() => void setShare(!me.shareActivity)}>{me.shareActivity ? "Stop sharing and delete my project history" : "Allow the team to see which projects I open"}</button>
          </>
        )}
        <p className="mt-2 text-sm" role="status">{msg}</p>
      </div>
    </div>
  );
}
