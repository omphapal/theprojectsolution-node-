import type { Metadata } from "next";
import { SITE, abs } from "./site";

export function meta(opts: { title: string; description: string; path: string; image?: string; noindex?: boolean }): Metadata {
  const title = opts.title.length > 60 ? opts.title.slice(0, 59) + "…" : opts.title;
  return {
    title,
    description: opts.description.slice(0, 160),
    alternates: { canonical: abs(opts.path) },
    openGraph: {
      title: `${title} | ${SITE.name}`,
      description: opts.description.slice(0, 160),
      url: abs(opts.path),
      siteName: SITE.name,
      type: "website",
      images: [{ url: opts.image ?? "/brand/project-solution-social.png", width: 1200, height: 630, alt: "The Project Solution logo" }],
    },
    twitter: { card: "summary_large_image", title: `${title} | ${SITE.name}`, description: opts.description.slice(0, 160), images: [opts.image ?? "/brand/project-solution-social.png"] },
    robots: opts.noindex ? { index: false, follow: false } : undefined,
  };
}

export const orgJsonLd = (extra?: { email?: string; phone?: string }) => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE.name,
  url: SITE.url,
  logo: abs("/brand/project-solution-mark.png"),
  description: SITE.description,
  address: { "@type": "PostalAddress", streetAddress: "Shop no. 29, Sector 29, Shinde Vasti, near D-Mart, Ravet", addressLocality: "Pune", addressRegion: "Maharashtra", postalCode: "412101", addressCountry: "IN" },
  ...(extra?.email ? { email: extra.email } : {}),
  ...(extra?.phone ? { telephone: extra.phone } : {}),
});

export const breadcrumbJsonLd = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
});

export const faqJsonLd = (faqs: { question: string; answer: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
});
