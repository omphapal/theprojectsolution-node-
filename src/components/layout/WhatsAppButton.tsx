"use client";

import { MessageCircle, Phone } from "lucide-react";
import { usePathname } from "next/navigation";

const MESSAGE = "Hello, I visited The Project Solution website. I am interested in discussing an engineering project. Please share more details.";

export default function WhatsAppButton({ phone }: { phone?: string }) {
  const pathname = usePathname();
  const number = phone?.replace(/\D/g, "");
  if (!number) return null;
  const projectSlug = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  const message = projectSlug
    ? `Hello, I am interested in the ${projectSlug.replaceAll("-", " ")} project on The Project Solution website. Please share more details.`
    : MESSAGE;

  return (
    <a
      href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with The Project Solution on WhatsApp"
      title="Chat on WhatsApp"
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-[59] grid h-14 w-14 place-items-center rounded-full bg-[#20a46b] text-white shadow-[0_10px_35px_-10px_rgba(5,70,48,.75)] transition duration-200 hover:-translate-y-1 hover:bg-[#168b58] focus-visible:outline-offset-4 sm:right-6"
    >
      <span className="relative grid place-items-center" aria-hidden>
        <MessageCircle size={29} strokeWidth={2.2} />
        <Phone size={12} strokeWidth={3} className="absolute" />
      </span>
      <span className="sr-only">Opens WhatsApp with a prefilled message</span>
    </a>
  );
}
