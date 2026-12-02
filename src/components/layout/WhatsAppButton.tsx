"use client";

import { usePathname } from "next/navigation";
import { CONTACT, whatsappLink } from "@/lib/site";

/** Floating WhatsApp action. On a project page the message names the project. */
export default function WhatsAppButton({ phone, titles }: { phone?: string; titles: Record<string, string> }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;
  const number = phone?.replace(/\D/g, "") || CONTACT.whatsapp;
  const slug = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  const title = slug ? titles[slug] ?? slug.replaceAll("-", " ") : null;
  const message = title ? `Hi, I want details about ${title}` : "Hi The Project Solution, I want details about final year projects.";

  return (
    <a href={whatsappLink(message, number)} target="_blank" rel="noopener noreferrer"
      aria-label={title ? `Ask about ${title} on WhatsApp (opens WhatsApp)` : "Chat with The Project Solution on WhatsApp (opens WhatsApp)"}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-[45] grid h-14 w-14 place-items-center rounded-2xl bg-[#15803d] text-white shadow-[0_12px_30px_-10px_rgba(5,70,48,.8)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#166534] sm:right-6">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.24 8.24 0 1 1 6.98 3.86Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
      </svg>
    </a>
  );
}
