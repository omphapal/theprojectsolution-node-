import Link from "next/link";
import type { Announcement, Promotion } from "@/lib/api/types";

/** Only links an admin could have saved (the API validates the same rule): https://, mailto:, tel: or a path on this site. */
export const safeHref = (v?: string) => (v && (/^https:\/\/[^\s"<>]+$/i.test(v) || /^(mailto|tel):[^\s"<>]+$/i.test(v) || (/^\/(?!\/)[^\s"<>]*$/.test(v) && !v.includes(String.fromCharCode(92)))) ? v : undefined);
const internal = (href: string) => href.startsWith("/");

function SmartLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return internal(href) ? <Link href={href} className={className}>{children}</Link> : <a href={href} className={className} target="_blank" rel="noopener noreferrer">{children}</a>;
}

/** The strip at the top of every page, managed in Website content → Announcement bar. Plain text only. */
export function AnnouncementBar({ items }: { items: Announcement[] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-px" data-testid="announcements">
      {items.map((a) => {
        const href = safeHref(a.linkUrl);
        const tone = a.tone === "important" ? "bg-red-800" : a.tone === "offer" ? "bg-[#b4531f]" : "bg-[#1d2b4f]";
        return (
          <p key={a.id} role="note" className={`${tone} px-4 py-2.5 text-center text-sm font-medium text-white`}>
            <span>{a.text}</span>
            {href && a.linkLabel && <SmartLink href={href} className="ml-3 underline underline-offset-4 hover:no-underline">{a.linkLabel} →</SmartLink>}
          </p>
        );
      })}
    </div>
  );
}

/** Homepage promotion cards, managed in Website content → Promotions. */
export function Promotions({ items }: { items: Promotion[] }) {
  if (!items.length) return null;
  return (
    <section className="container-x pt-16" aria-labelledby="promo-h">
      <h2 id="promo-h" className="t-h2">What&rsquo;s new</h2>
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {items.map((p) => {
          const href = safeHref(p.linkUrl); const img = safeHref(p.image);
          return (
            <article key={p.id} className="card overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded image served by the API */}
              {img && <img src={img} alt={p.imageAlt ?? ""} loading="lazy" className="aspect-[16/9] w-full object-cover" />}
              <div className="p-6">
                <h3 className="text-lg font-semibold tracking-tight">{p.title}</h3>
                {p.text && <p className="mt-2 whitespace-pre-line text-ink-2">{p.text}</p>}
                {href && p.linkLabel && <SmartLink href={href} className="btn btn-ghost mt-4">{p.linkLabel}</SmartLink>}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
