import { Plus } from "lucide-react";
import type { Faq } from "@/lib/api/types";

/** Native <details> = accessible, keyboard friendly, fully crawlable. */
export default function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y hairline border-y hairline">
      {faqs.map((f, i) => (
        <details key={f.id ?? i} className="group py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-medium [&::-webkit-details-marker]:hidden">
            {f.question}
            <Plus size={20} className="shrink-0 transition-transform duration-200 group-open:rotate-45" aria-hidden />
          </summary>
          <p className="mt-3 max-w-3xl leading-relaxed text-slate-soft">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}
