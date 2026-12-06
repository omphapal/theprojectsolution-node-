"use client";
import { createContext, useContext } from "react";
import { DEFAULT_WHATSAPP, waMessage, waPurpose, waUrl, type WaContext } from "@/lib/whatsapp";

const NumberCtx = createContext(DEFAULT_WHATSAPP);

/** Provides the WhatsApp number (admin setting overrides the default) to every CTA. */
export function WhatsAppProvider({ number, children }: { number?: string; children: React.ReactNode }) {
  const n = number?.replace(/\D/g, "") || DEFAULT_WHATSAPP;
  return <NumberCtx.Provider value={n}>{children}</NumberCtx.Provider>;
}

export const useWhatsAppNumber = () => useContext(NumberCtx);

export function WaIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.24 8.24 0 1 1 6.98 3.86Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}

type Variant = "solid" | "glass" | "ghost" | "icon" | "link";

/**
 * Direct WhatsApp chat link with a context-aware prefilled message.
 * Always a real anchor to wa.me — no intermediate page or form.
 */
export function WhatsAppCTA({ ctx, label, variant = "solid", size = "md", className = "", iconOnly }: {
  ctx: WaContext; label?: string; variant?: Variant; size?: "sm" | "md" | "lg"; className?: string; iconOnly?: boolean;
}) {
  const number = useWhatsAppNumber();
  const href = waUrl(waMessage(ctx), number);
  const aria = `Chat on WhatsApp ${waPurpose(ctx)} (opens WhatsApp)`;
  const sizeCls = size === "sm" ? "btn-sm" : size === "lg" ? "btn-lg" : "";
  if (variant === "icon" || iconOnly) {
    return (
      <a href={href} data-track-label={ctx.kind} target="_blank" rel="noopener noreferrer" aria-label={aria} title="Chat on WhatsApp"
        className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-wa text-white transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-wa-hover ${className}`}>
        <WaIcon size={19} />
      </a>
    );
  }
  if (variant === "link") {
    return <a href={href} data-track-label={ctx.kind} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 font-semibold text-wa underline-offset-4 hover:underline ${className}`}><WaIcon size={16} />{label ?? "WhatsApp us"}<span className="sr-only"> {waPurpose(ctx)} (opens WhatsApp)</span></a>;
  }
  const look = variant === "glass" ? "btn-glass" : variant === "ghost" ? "btn-ghost" : "btn-wa";
  return (
    <a href={href} data-track-label={ctx.kind} target="_blank" rel="noopener noreferrer" className={`btn ${look} ${sizeCls} ${className}`}>
      <WaIcon size={size === "sm" ? 17 : 19} />
      {label ?? "Chat on WhatsApp"}
      <span className="sr-only"> {waPurpose(ctx)} (opens WhatsApp)</span>
    </a>
  );
}
