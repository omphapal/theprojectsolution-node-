"use client";
import { useId, useState } from "react";
import { Check, Copy, Paperclip, RotateCcw } from "lucide-react";
import { WaIcon, useWhatsAppNumber } from "@/components/whatsapp/WhatsApp";
import { waUrl } from "@/lib/whatsapp";

/**
 * WhatsApp hand-off for a form: open a chat with the student's details already typed, copy the same text, or retry
 * saving. WhatsApp click-to-chat can only prefill text: it cannot attach files and does not send anything by itself,
 * and this panel says so. `saved` decides the wording; it is never claimed that something was saved when it was not.
 */
export default function WhatsAppFallback({ message, saved, fileNames = [], onRetry, retrying, title }: {
  message: string;
  saved: boolean;
  fileNames?: string[];
  onRetry?: () => void;
  retrying?: boolean;
  title?: string;
}) {
  const number = useWhatsAppNumber();
  const [copied, setCopied] = useState<"" | "ok" | "failed">("");
  const id = useId();

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("ok");
    } catch {
      // Clipboard API blocked (http, old browser, permissions): select the text so the student can copy it.
      const el = document.getElementById(`${id}-msg`) as HTMLTextAreaElement | null;
      el?.focus(); el?.select();
      setCopied("failed");
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="rounded-2xl border border-line bg-card p-5 sm:p-6">
      <h3 id={`${id}-h`} className="text-lg font-semibold">{title ?? (saved ? "Continue on WhatsApp" : "Send your details on WhatsApp instead")}</h3>
      <p className="mt-1 text-sm text-ink-2">
        {saved
          ? "Your request is saved. To talk to a mentor now, open WhatsApp: the message below is typed in for you, and you press send."
          : "Nothing was saved on our side. You can try again, or open WhatsApp with your details typed in and send them yourself."}
      </p>
      <label htmlFor={`${id}-msg`} className="label mt-4">Message</label>
      <textarea id={`${id}-msg`} readOnly rows={Math.min(9, message.split("\n").length + 1)} value={message} className="field font-mono text-sm" />
      {fileNames.length > 0 && (
        <p className="mt-3 flex gap-2 rounded-xl bg-ember-soft px-3 py-2 text-sm text-ember-ink">
          <Paperclip size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>WhatsApp cannot attach files from a link. After the chat opens, attach {fileNames.length === 1 ? "your file" : `your ${fileNames.length} files`} yourself: {fileNames.join(", ")}.</span>
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={waUrl(message, number)} target="_blank" rel="noopener noreferrer" className="btn btn-wa" data-track-label="request-fallback">
          <WaIcon size={18} /> Open WhatsApp<span className="sr-only"> (opens WhatsApp; you send the message yourself)</span>
        </a>
        <button type="button" className="btn btn-ghost" onClick={copy}>
          {copied === "ok" ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {copied === "ok" ? "Copied" : "Copy message"}
        </button>
        {onRetry && (
          <button type="button" className="btn btn-ghost" onClick={onRetry} disabled={retrying}>
            <RotateCcw size={17} aria-hidden /> {retrying ? "Trying again…" : "Try saving again"}
          </button>
        )}
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm text-ink-2">
        {copied === "ok" ? "Message copied." : copied === "failed" ? "Copying was blocked by the browser; the message is selected, press Ctrl+C (or long-press, Copy)." : ""}
      </p>
    </section>
  );
}
