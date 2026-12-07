import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SITE } from "@/lib/site";
import Providers from "@/components/layout/Providers";
import ConsentAndTracking from "@/components/layout/ConsentAndTracking";

// Fonts are self-hosted (src/app/fonts, SIL Open Font License) so builds never depend on fetching Google Fonts.
// Same families, weights and CSS variables as before.
// Headlines and body: Geist, a precise neo-grotesque (variable weight).
const body = localFont({ src: "./fonts/Geist-Variable.woff2", weight: "100 900", style: "normal", variable: "--font-body", display: "swap" });
// Editorial emphasis: one serif-italic phrase per heading.
const accent = localFont({
  src: [
    { path: "./fonts/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-accent", display: "swap", adjustFontFallback: "Times New Roman",
});
// Technical metadata: stacks, file types, step numbers.
const code = localFont({
  src: [
    { path: "./fonts/GeistMono-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/GeistMono-Medium.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-code", display: "swap",
});

const title = `${SITE.name} — Final-Year Project Discovery & Guidance`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: title, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  icons: { icon: "/brand/project-solution-mark.png", apple: "/brand/apple-touch-icon.png" },
  openGraph: {
    title,
    description: SITE.description,
    siteName: SITE.name,
    locale: "en_IN",
    type: "website",
    images: [{ url: "/brand/project-solution-social.png", width: 1200, height: 630, alt: "The Project Solution logo" }],
  },
  twitter: { card: "summary_large_image", images: ["/brand/project-solution-social.png"] },
};

export const viewport: Viewport = { themeColor: "#f5f2ed", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${body.variable} ${accent.variable} ${code.variable}`}>
      <body>
        {/* Scroll reveals start transparent; without JavaScript they must simply be visible. */}
        <noscript><style>{"[data-reveal]{opacity:1!important;transform:none!important}"}</style></noscript>
        <Providers>{children}</Providers>
        <ConsentAndTracking />
      </body>
    </html>
  );
}
