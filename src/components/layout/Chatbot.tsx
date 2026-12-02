"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle, Send, X } from "lucide-react";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import type { Project } from "@/lib/api/types";

type Msg = { role: "user" | "bot" | "error"; text: string; projects?: Pick<Project, "slug" | "title" | "category">[] };
const SUGGESTIONS = ["Which projects use ESP32?", "Suggest an AI/ML final-year topic", "Can I customise an existing project?"];

/** Subtle launcher. All AI processing happens in Spring Boot; no provider keys exist in the browser. */
export default function Chatbot() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sid] = useState(() => (typeof crypto !== "undefined" ? crypto.randomUUID() : String(Math.random())));
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, open]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, []);

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setMsgs((m) => [...m, { role: "user", text: message }]);
    setText(""); setBusy(true);
    const r = await api.post<{ reply: string; projects?: Msg["projects"] }>(E.chat, { sessionId: sid, message }, { timeoutMs: 30000 });
    setBusy(false);
    setMsgs((m) => [...m, r.ok ? { role: "bot", text: r.data.reply, projects: r.data.projects } : { role: "error", text: "The assistant is unavailable right now. You can still reach us through the contact page." }]);
  }

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Open project assistant" className="fixed bottom-20 right-4 z-[60] inline-flex h-12 items-center gap-2 rounded-full bg-ink px-4 text-sm text-white shadow-xl hover:bg-black">
          <MessageCircle size={18} aria-hidden /> <span className="hidden sm:inline">Ask the assistant</span>
        </button>
      )}
      {open && (
        <section role="dialog" aria-label="Project assistant" className="fixed bottom-0 right-0 z-[60] flex h-[min(34rem,100dvh)] w-full flex-col overflow-hidden border hairline bg-ivory shadow-2xl sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-2xl">
          <header className="flex items-center justify-between bg-ink px-4 py-3 text-white">
            <p className="text-sm font-medium">Project assistant</p>
            <button type="button" aria-label="Close assistant" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><X size={18} /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
            {msgs.length === 0 && (
              <>
                <p className="text-slate-soft">Ask about projects, technologies or customisation.</p>
                <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} className="chip !min-h-9 text-xs" onClick={() => send(s)}>{s}</button>)}</div>
              </>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "ml-8 rounded-2xl rounded-br-sm bg-ink px-3.5 py-2.5 text-white" : m.role === "error" ? "rounded-2xl bg-red-50 px-3.5 py-2.5 text-red-800" : "mr-8 rounded-2xl rounded-bl-sm bg-paper px-3.5 py-2.5"}>
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.projects?.map((p) => <Link key={p.slug} href={`/projects/${p.slug}`} className="mt-2 block rounded-lg border hairline bg-ivory px-3 py-2 text-ink hover:border-ink">{p.title}<span className="block text-xs text-slate-soft">{p.category}</span></Link>)}
              </div>
            ))}
            {busy && <p className="text-slate-soft">Thinking…</p>}
            <div ref={end} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2 border-t hairline p-3">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your question" aria-label="Your message" className="field !min-h-11" maxLength={600} />
            <button className="btn btn-dark !min-h-11 !px-4" aria-label="Send" disabled={busy}><Send size={16} /></button>
          </form>
        </section>
      )}
    </>
  );
}
